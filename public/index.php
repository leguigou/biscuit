<?php

declare(strict_types=1);

namespace Biscuit;

use JsonException;
use Throwable;

require __DIR__ . '/../src/bootstrap.php';

function reply(mixed $data, int $status = 200, string $type = 'application/json; charset=utf-8', array $headers = []): never
{
    http_response_code($status);
    foreach ($headers + ['Content-Type' => $type, 'Cache-Control' => 'no-store', 'X-Content-Type-Options' => 'nosniff',
        'Referrer-Policy' => 'no-referrer'] as $key => $value) {
        header($key . ': ' . $value);
    }
    echo str_starts_with($type, 'application/json') ? encode($data) : $data;
    exit;
}

function requestBody(): array
{
    if (strtolower(trim(explode(';', $_SERVER['CONTENT_TYPE'] ?? '')[0])) !== 'application/json') {
        throw new HttpError(415, 'Envoyez du JSON.');
    }
    $raw = file_get_contents('php://input', false, null, 0, 2_600_001);
    if ($raw === false || strlen($raw) > 2_600_000) {
        throw new HttpError(413, 'Le contenu dépasse la taille autorisée.');
    }
    try {
        $value = json_decode($raw, true, 64, JSON_THROW_ON_ERROR);
    } catch (JsonException) {
        throw new HttpError(400, 'JSON invalide.');
    }
    if (!is_array($value) || !str_starts_with(ltrim($raw), '{')) {
        throw new HttpError(400, 'Un objet JSON est attendu.');
    }
    return $value;
}

/** Cookie de connexion : jeton aléatoire, HttpOnly, SameSite=Strict, Secure en HTTPS. $expires = 1 l’efface. */
function sessionCookie(bool $secure, string $value, int $expires): void
{
    setcookie($secure ? '__Host-biscuit-admin' : 'biscuit-admin', $value,
        ['expires' => $expires, 'path' => '/', 'secure' => $secure, 'httponly' => true, 'samesite' => 'Strict']);
}

function attachment(string $filename): array
{
    return ['Content-Disposition' => 'attachment; filename="' . $filename . '"'];
}

function audit(Store $store, array $project, array $revisions, array $input): void
{
    $revision = (int) ($input['revision'] ?? 0) ?: null;
    if ($revision && !in_array($revision, array_column($revisions, 'number'), true)) {
        throw new HttpError(400, 'Version inconnue.');
    }
    $id = Projects::id();
    $hash = null;
    if (!empty($input['png'])) {
        $data = Projects::str($input['png'], 2_500_000, true);
        $image = base64_decode($data, true);
        if ($image === false || strlen($image) < 33 || strlen($image) > 1_800_000 || !str_starts_with($image, "\x89PNG\r\n\x1a\n") ||
            substr($image, 12, 4) !== 'IHDR') {
            throw new HttpError(400, 'Fournissez une capture PNG de moins de 1,8 Mo.');
        }
        $store->insertImage($id, $project['id'], $image);
        $hash = hash('sha256', $image);
    }
    $store->insertAudit($project['id'], ['id' => $id, 'date' => timestamp(), 'revision' => $revision,
        'type' => Projects::str($input['type'] ?? '', 70, true), 'title' => Projects::str($input['title'] ?? '', 200, true),
        'notes' => Projects::str($input['notes'] ?? '', 22000, true), 'imageHash' => $hash]);
}

try {
    $config = new Config();
    $base = $config->url();
    $authority = parse_url($base, PHP_URL_HOST) . (($port = parse_url($base, PHP_URL_PORT)) ? ':' . $port : '');
    if (strtolower($_SERVER['HTTP_HOST'] ?? '') !== strtolower($authority)) {
        throw new HttpError(421, 'Utilisez l’adresse configurée de Biscuit.');
    }
    $path = explode('?', $_SERVER['REQUEST_URI'] ?? '/', 2)[0];
    $method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
    $origin = $_SERVER['HTTP_ORIGIN'] ?? '';
    $secure = str_starts_with($base, 'https:');
    $html = 'text/html; charset=utf-8';
    $js = 'text/javascript; charset=utf-8';
    $css = 'text/css; charset=utf-8';
    $public = ['Access-Control-Allow-Origin' => '*', 'Cross-Origin-Resource-Policy' => 'cross-origin'];
    // Ressources chargées à chaque page des sites clients : cache court pour limiter la charge, une publication se propage en quelques minutes.
    $cached = $public + ['Cache-Control' => 'public, max-age=300'];
    $csp = "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data: https:; frame-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors ";
    $demoEnabled = $config->enabled('DEMO_ENABLED');
    if ($method === 'GET') {
        $fixed = [
            '/' => ['index.html', $html], '/index.html' => ['index.html', $html], '/admin.js' => ['admin.js', $js], '/admin.css' => ['admin.css', $css],
            '/preview' => ['preview.html', $html], '/preview.html' => ['preview.html', $html], '/preview.js' => ['preview.js', $js],
            '/biscuit-preview.js' => ['runtime.js', $js], '/biscuit.css' => ['biscuit.css', $css],
        ];
        // Modules de l’extranet (public/admin/…), servis avec la même politique de sécurité que la page.
        if (preg_match('~^/admin/(?:pages/)?[a-z0-9-]+\.js$~D', $path) && is_file(ROOT . '/public' . $path)) {
            $fixed[$path] = [substr($path, 1), $js];
        }
        $icons = ['/favicon.svg' => ['favicon.svg', 'image/svg+xml'], '/favicon.ico' => ['favicon.ico', 'image/x-icon'],
            '/apple-touch-icon.png' => ['apple-touch-icon.png', 'image/png']];
        if (isset($icons[$path])) {
            [$file, $type] = $icons[$path];
            reply(asset($file), 200, $type, ['Cache-Control' => 'public, max-age=604800']);
        }
        if (isset($fixed[$path])) {
            [$file, $type] = $fixed[$path];
            $preview = $file === 'preview.html';
            reply(asset($file), 200, $type, ['X-Frame-Options' => $preview ? 'SAMEORIGIN' : 'DENY',
                'Content-Security-Policy' => $csp . ($preview ? "'self'" : "'none'")]);
        }
        $demoAssets = ['/demo' => ['demo.html', $html], '/demo.js' => ['demo.js', $js], '/demo-service.js' => ['demo-service.js', $js],
            '/demo-frame' => ['demo-frame.html', $html]];
        if ($demoEnabled && isset($demoAssets[$path])) {
            [$file, $type] = $demoAssets[$path];
            reply(asset($file), 200, $type);
        }
        if ($path === '/biscuit.js') {
            reply(asset('loader.js'), 200, $js, $cached);
        }
        if ($path === '/health') {
            // Surveillance : 200 si l’application et la base répondent, 503 sinon. Aucune donnée sensible.
            $checks = ['database' => false];
            try {
                (new Store($config))->check();
                $checks['database'] = true;
            } catch (Throwable) {
            }
            $ok = !in_array(false, $checks, true);
            reply(['ok' => $ok, 'version' => Updates::version(), 'checks' => $checks], $ok ? 200 : 503);
        }
    }
    $store = new Store($config);
    if ($method === 'GET' && $path === '/api/demo' && $demoEnabled) {
        $demo = ($id = $store->meta('demo_id')) ? $store->project($id) : null;
        if (!$demo) {
            throw new HttpError(404, 'Démonstration indisponible.');
        }
        reply(['token' => $demo['token']]);
    }
    // Journal de recette : la bannière d’un projet Test signale chaque choix (identifiant masqué, aucune IP).
    if (preg_match('~^/embed/(bc_[a-f0-9]{36})/log$~D', $path, $match) && in_array($method, ['POST', 'OPTIONS'], true)) {
        $project = $store->projectByToken($match[1]);
        $revision = $project ? $store->revision($project['id']) : null;
        if (!$revision || $project['environment'] !== 'Test' || empty($revision['config']['testLog']) || !in_array($origin, $revision['config']['origins'], true)) {
            throw new HttpError(403, 'Journal indisponible.');
        }
        $cors = ['Access-Control-Allow-Origin' => $origin, 'Vary' => 'Origin', 'Access-Control-Allow-Methods' => 'POST', 'Access-Control-Allow-Headers' => 'Content-Type'];
        if ($method === 'OPTIONS') {
            reply('', 204, 'text/plain; charset=utf-8', $cors);
        }
        $raw = file_get_contents('php://input', false, null, 0, 4097);
        if ($raw === false || strlen($raw) > 4096) {
            throw new HttpError(413, 'Entrée trop volumineuse.');
        }
        $store->logConsent($project['id'], Projects::logEntry(json_decode($raw, true), $revision));
        reply('', 204, 'text/plain; charset=utf-8', $cors);
    }
    if ($method === 'GET' && preg_match('~^/embed/(bc_[a-f0-9]{36})/(config|style\.css|runtime\.js)$~D', $path, $match)) {
        $project = $store->projectByToken($match[1]);
        $revision = $project ? $store->revision($project['id']) : null;
        if (!$revision) {
            throw new HttpError(404, 'Configuration indisponible.');
        }
        if ($match[2] === 'style.css') {
            reply($revision['sources']['biscuit.css'], 200, $css, $cached);
        }
        if ($match[2] === 'runtime.js') {
            reply($revision['sources']['biscuit.js'], 200, $js, $cached);
        }
        $siteOrigin = $origin ?: (($_SERVER['HTTP_SEC_FETCH_SITE'] ?? '') === 'same-origin' ? $base : '');
        if (!in_array($siteOrigin, $revision['config']['origins'], true)) {
            throw new HttpError(403, 'Domaine non autorisé.');
        }
        $view = $revision['config'];
        unset($view['origins']);
        if (($project['environment'] ?? '') !== 'Test') {
            unset($view['testLog']);
        }
        $view['services'] = Projects::visible($view['services']);
        reply($view + ['scope' => $revision['scope'], 'version' => $revision['number']], 200, 'application/json; charset=utf-8',
            ['Access-Control-Allow-Origin' => $siteOrigin, 'Vary' => 'Origin', 'Cache-Control' => 'private, max-age=60']);
    }
    if ($path !== '/api/login' && !str_starts_with($path, '/api/admin/')) {
        throw new HttpError(404, 'Page introuvable.');
    }
    if ($method !== 'GET' && $origin !== $base) {
        throw new HttpError(403, 'Origine administrative non autorisée.');
    }
    if ($method === 'POST' && $path === '/api/login') {
        $input = requestBody();
        $expected = $config->password();
        $attemptKey = hash_hmac('sha256', $_SERVER['REMOTE_ADDR'] ?? '', $expected);
        $status = $store->authenticate($attemptKey, is_string($input['password'] ?? null) ? $input['password'] : '', $expected);
        if ($status !== 200) {
            throw new HttpError($status, $status === 429 ? 'Réessayez dans quelques minutes.' : 'Mot de passe incorrect.');
        }
        // Connexion persistante enregistrée en base (seule l’empreinte du jeton est stockée).
        $token = bin2hex(random_bytes(32));
        $expires = time() + $config->sessionDays() * 86400;
        $store->createSession(hash('sha256', $token), $expires, $config->passwordTag());
        sessionCookie($secure, $token, $expires);
        reply(['ok' => true, 'expires' => gmdate('Y-m-d\TH:i:s\Z', $expires)]);
    }
    $token = (string) ($_COOKIE[$secure ? '__Host-biscuit-admin' : 'biscuit-admin'] ?? '');
    if (!preg_match('/^[a-f0-9]{64}$/D', $token) || !$store->validSession(hash('sha256', $token), $config->passwordTag())) {
        if ($token !== '') {
            sessionCookie($secure, '', 1);
        }
        throw new HttpError(401, 'Connectez-vous au back-office.');
    }
    if ($method === 'POST' && $path === '/api/admin/logout') {
        $store->deleteSession(hash('sha256', $token));
        sessionCookie($secure, '', 1);
        reply(['ok' => true]);
    }
    if ($method === 'GET' && $path === '/api/admin/state') {
        $store->check();
        reply(['base' => $base, 'demoEnabled' => $demoEnabled && $store->meta('demo_id') !== null, 'languages' => Projects::LANGUAGES,
            'projects' => array_map(static fn(array $p): array => $store->adminProject($p['id']), $store->projects())]);
    }
    if ($method === 'GET' && $path === '/api/admin/updates') {
        reply((new Updates($config, $store))->status(isset($_GET['check'])));
    }
    if ($method === 'POST' && $path === '/api/admin/updates') {
        $input = requestBody();
        reply((new Updates($config, $store))->queue(Projects::str($input['tag'] ?? '', 40, true)), 202);
    }
    if ($method === 'POST' && $path === '/api/admin/projects') {
        $input = requestBody();
        $project = Projects::create(Projects::str($input['name'] ?? '', 200, true),
            ($input['environment'] ?? '') === 'Production' ? 'Production' : 'Test', [Projects::origin($input['origin'] ?? '')]);
        reply($store->transaction(static function () use ($store, $project): array {
            $store->lock();
            $store->insertProject($project);
            return $store->adminProject($project['id']);
        }), 201);
    }
    if (!preg_match('~^/api/admin/projects/([a-f0-9]{24})/(draft|publish|changes|copy|scan|audits|history|analytics|consents)(?:/([\w-]+))?$~D', $path, $match)) {
        throw new HttpError(404, 'Opération inconnue.');
    }
    [, $id, $action] = $match;
    $sub = $match[3] ?? '';
    if ($method === 'GET') {
        $project = $store->project($id);
        if (!$project) {
            throw new HttpError(404, 'Projet introuvable.');
        }
        if ($action === 'draft' && $sub === '') {
            $draft = $project['draft'];
            $draft['services'] = Projects::visible($draft['services']);
            reply($draft + ['scope' => 'preview']);
        }
        if ($action === 'changes' && $sub === '') {
            $last = $store->revision($id);
            $draftHash = Projects::hash($project['draft']);
            reply(['first' => $last === null, 'number' => $last['number'] ?? 0, 'draftHash' => $draftHash,
                'identical' => $last !== null && $last['configHash'] === $draftHash && $last['sources'] == Projects::sources(),
                'scopeChanged' => $last === null || Projects::scope($project['draft']) !== $last['scope'],
                'changes' => Projects::changes($last['config'] ?? null, $project['draft'])]);
        }
        if ($action === 'consents' && $sub === '') {
            $enabled = $project['environment'] === 'Test';
            $published = $enabled ? $store->revision($id) : null;
            reply(['enabled' => $enabled, 'days' => Store::LOG_DAYS,
                'publishedVersion' => $published['number'] ?? null, 'publishedEnabled' => !empty($published['config']['testLog']),
                'entries' => $enabled ? $store->consentLog($id) : []]);
        }
        if ($action === 'history' && ctype_digit($sub)) {
            $revision = $store->revision($id, (int) $sub);
            if (!$revision) {
                throw new HttpError(404, 'Version introuvable.');
            }
            reply($revision, headers: attachment('biscuit-v' . $revision['number'] . '.json'));
        }
        if ($action === 'analytics' && $sub === '') {
            $fields = ['date', 'appareil', ...Projects::COUNTS];
            $rows = [implode(';', $fields)];
            foreach ($project['analytics'] as $row) {
                $rows[] = implode(';', array_map(static fn(string $field): string => (string) $row[$field], $fields));
            }
            reply(implode("\r\n", $rows), 200, 'text/csv; charset=utf-8', attachment('biscuit-statistiques.csv'));
        }
        if ($action === 'audits') {
            if ($sub === '') {
                reply(['project' => $project['name'], 'exportedAt' => timestamp(), 'audits' => $store->audits($id)],
                    headers: attachment('biscuit-audits.json'));
            }
            $image = preg_match('/^[a-f0-9]{24}$/D', $sub) ? $store->image($sub, $id) : null;
            if ($image === null) {
                throw new HttpError(404, 'Capture introuvable.');
            }
            reply($image, 200, 'image/png', attachment('biscuit-' . $sub . '.png'));
        }
        throw new HttpError(404, 'Opération inconnue.');
    }
    if ($sub !== '') {
        throw new HttpError(404, 'Opération inconnue.');
    }
    $input = requestBody();
    if ($method === 'POST' && $action === 'scan') {
        // Exploration hors transaction : elle peut durer plusieurs secondes.
        $project = $store->project($id) ?? throw new HttpError(404, 'Projet introuvable.');
        reply((new Inventory($config))->scan($project['draft']['origins']));
    }
    $result = $store->transaction(static function () use ($store, $method, $id, $action, $input): array {
        $store->lock();
        $project = $store->project($id) ?? throw new HttpError(404, 'Projet introuvable.');
        if (($method === 'PUT' && $action === 'draft') || ($method === 'POST' && $action === 'publish')) {
            if (($input['expected'] ?? '') !== Projects::hash($project['draft'])) {
                throw new HttpError(409, 'Le brouillon a changé. Rechargez le projet.');
            }
            if ($action === 'draft') {
                $store->updateDraft($id, Projects::validate($input['config'] ?? []));
            } else {
                $draft = Projects::validate($project['draft']);
                $last = $store->revision($id);
                $revision = Projects::publish($draft, ($last['number'] ?? 0) + 1);
                if ($last && $last['configHash'] === $revision['configHash'] && $last['hashes'] === $revision['hashes']) {
                    throw new HttpError(409, 'Cette configuration et ses fichiers sont déjà publiés.');
                }
                $store->insertRevision($id, $revision);
            }
        } elseif ($method === 'POST' && $action === 'copy') {
            $parts = Projects::list($input['parts'] ?? null, count(Projects::COPY_PARTS));
            if (!$parts || array_diff($parts, array_keys(Projects::COPY_PARTS))) {
                throw new HttpError(400, 'Choisissez les éléments à copier.');
            }
            if (($input['target'] ?? '') === 'new') {
                $target = Projects::create(Projects::str($input['name'] ?? '', 200, true),
                    ($input['environment'] ?? '') === 'Production' ? 'Production' : 'Test', [Projects::origin($input['origin'] ?? '')]);
                $target['draft'] = Projects::validate(Projects::copy($project['draft'], $target['draft'], $parts));
                $store->insertProject($target);
                return $store->adminProject($target['id']);
            }
            $targetId = is_string($input['target'] ?? null) ? $input['target'] : '';
            $target = $targetId !== $id ? $store->project($targetId) : null;
            if (!$target) {
                throw new HttpError(400, 'Choisissez un projet de destination différent du projet source.');
            }
            $store->updateDraft($targetId, Projects::validate(Projects::copy($project['draft'], $target['draft'], $parts)));
            return $store->adminProject($targetId);
        } elseif ($method === 'POST' && $action === 'consents') {
            $store->clearConsentLog($id);
        } elseif ($method === 'POST' && $action === 'analytics') {
            $store->updateAnalytics($id, Projects::analytics($input['rows'] ?? null, $project['analytics']));
        } elseif ($method === 'POST' && $action === 'audits') {
            audit($store, $project, $store->revisions($id), $input);
        } else {
            throw new HttpError(404, 'Opération inconnue.');
        }
        return $store->adminProject($id);
    });
    reply($result);
} catch (HttpError $error) {
    reply(['error' => $error->getMessage()], $error->status);
} catch (Throwable $error) {
    error_log('Biscuit ' . get_class($error) . ' (' . basename($error->getFile()) . ':' . $error->getLine() . ')');
    reply(['error' => 'Erreur interne. Vérifiez la configuration et les journaux du serveur.'], 500);
}
