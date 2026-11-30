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

function adminSession(bool $secure): void
{
    ini_set('session.use_strict_mode', '1');
    ini_set('session.use_only_cookies', '1');
    ini_set('session.gc_maxlifetime', '28800');
    session_name($secure ? '__Host-biscuit-admin' : 'biscuit-admin');
    session_set_cookie_params(['path' => '/', 'lifetime' => 28800, 'secure' => $secure, 'httponly' => true, 'samesite' => 'Strict']);
    session_start();
}

function attachment(string $filename): array
{
    return ['Content-Disposition' => 'attachment; filename="' . $filename . '"'];
}

function audit(Store $store, array &$project, array $input): void
{
    $revision = (int) ($input['revision'] ?? 0) ?: null;
    if ($revision && !in_array($revision, array_column($project['revisions'], 'number'), true)) {
        throw new HttpError(400, 'Version inconnue.');
    }
    $id = Projects::id();
    $attachment = null;
    if (!empty($input['png'])) {
        $data = Projects::str($input['png'], 2_500_000, true);
        $image = base64_decode($data, true);
        if ($image === false || strlen($image) < 33 || strlen($image) > 1_800_000 || !str_starts_with($image, "\x89PNG\r\n\x1a\n") ||
            substr($image, 12, 4) !== 'IHDR') {
            throw new HttpError(400, 'Fournissez une capture PNG de moins de 1,8 Mo.');
        }
        $query = $store->pdo->prepare('INSERT INTO biscuit_audit_images (id, project_id, image) VALUES (?, ?, ?)');
        $query->bindValue(1, $id);
        $query->bindValue(2, $project['id']);
        $query->bindValue(3, $image, \PDO::PARAM_LOB);
        $query->execute();
        $attachment = ['sha256' => hash('sha256', $image)];
    }
    array_unshift($project['audits'], [
        'id' => $id, 'date' => timestamp(), 'revision' => $revision,
        'type' => Projects::str($input['type'] ?? '', 70, true), 'title' => Projects::str($input['title'] ?? '', 200, true),
        'notes' => Projects::str($input['notes'] ?? '', 22000, true), 'attachment' => $attachment, 'imageHash' => $attachment['sha256'] ?? null,
    ]);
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
    $csp = "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; frame-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors ";
    $demoEnabled = $config->enabled('DEMO_ENABLED');
    if ($method === 'GET') {
        $fixed = [
            '/' => ['index.html', $html], '/index.html' => ['index.html', $html], '/admin.js' => ['admin.js', $js],
            '/reports.js' => ['reports.js', $js], '/admin.css' => ['admin.css', $css],
            '/preview' => ['preview.html', $html], '/preview.html' => ['preview.html', $html], '/preview.js' => ['preview.js', $js],
            '/biscuit-preview.js' => ['runtime.js', $js], '/biscuit.css' => ['biscuit.css', $css],
        ];
        // Icônes de l’onglet et de l’écran d’accueil, servies avec un cache d’une semaine.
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
    }
    $store = new Store($config);
    if ($method === 'GET' && $path === '/health') {
        $store->read();
        reply(['ok' => true, 'version' => Updates::version()]);
    }
    if ($method === 'GET' && $path === '/api/demo' && $demoEnabled) {
        $state = $store->read();
        foreach ($state['projects'] as $project) {
            if ($project['id'] === $state['demoId']) {
                reply(['token' => $project['token']]);
            }
        }
        throw new HttpError(404, 'Démonstration indisponible.');
    }
    if ($method === 'GET' && preg_match('~^/embed/(bc_[a-f0-9]{36})/(config|style\.css|runtime\.js)$~D', $path, $match)) {
        foreach ($store->read()['projects'] as $project) {
            if ($project['token'] !== $match[1] || !$project['revisions']) {
                continue;
            }
            $revision = end($project['revisions']);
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
            $view['services'] = Projects::visible($view['services']);
            reply($view + ['scope' => $revision['scope'], 'version' => $revision['number']], 200, 'application/json; charset=utf-8',
                ['Access-Control-Allow-Origin' => $siteOrigin, 'Vary' => 'Origin', 'Cache-Control' => 'private, max-age=60']);
        }
        throw new HttpError(404, 'Configuration indisponible.');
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
        adminSession($secure);
        session_regenerate_id(true);
        $_SESSION['expires'] = time() + 28800;
        session_write_close();
        reply(['ok' => true]);
    }
    if (!isset($_COOKIE[$secure ? '__Host-biscuit-admin' : 'biscuit-admin'])) {
        throw new HttpError(401, 'Connectez-vous au back-office.');
    }
    adminSession($secure);
    if (($_SESSION['expires'] ?? 0) < time()) {
        session_write_close();
        throw new HttpError(401, 'Connectez-vous au back-office.');
    }
    if ($method === 'POST' && $path === '/api/admin/logout') {
        $_SESSION = [];
        session_destroy();
        setcookie(session_name(), '', ['expires' => 1, 'path' => '/', 'secure' => $secure, 'httponly' => true, 'samesite' => 'Strict']);
        reply(['ok' => true]);
    }
    session_write_close();
    if ($method === 'GET' && $path === '/api/admin/state') {
        $state = $store->read();
        reply(['base' => $base, 'demoEnabled' => $demoEnabled && !empty($state['demoId']),
            'projects' => array_map([Projects::class, 'admin'], $state['projects'])]);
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
        reply($store->modify(static function (array &$state) use ($project): array {
            $state['projects'][] = $project;
            return Projects::admin($project);
        }), 201);
    }
    if (!preg_match('~^/api/admin/projects/([a-f0-9]{24})/(draft|publish|audits|history|analytics)(?:/([\w-]+))?$~D', $path, $match)) {
        throw new HttpError(404, 'Opération inconnue.');
    }
    [, $id, $action] = $match;
    $sub = $match[3] ?? '';
    if ($method === 'GET') {
        $project = array_column($store->read()['projects'], null, 'id')[$id] ?? null;
        if (!$project) {
            throw new HttpError(404, 'Projet introuvable.');
        }
        if ($action === 'draft' && $sub === '') {
            $draft = $project['draft'];
            $draft['services'] = Projects::visible($draft['services']);
            reply($draft + ['scope' => 'preview']);
        }
        if ($action === 'history' && ctype_digit($sub)) {
            $revision = array_column($project['revisions'], null, 'number')[(int) $sub] ?? null;
            if (!$revision) {
                throw new HttpError(404, 'Version introuvable.');
            }
            reply($revision, headers: attachment('biscuit-v' . $revision['number'] . '.json'));
        }
        if ($action === 'analytics' && $sub === '') {
            $fields = ['date', 'appareil', ...Projects::COUNTS];
            $rows = [implode(';', $fields)];
            foreach ($project['analytics'] ?? [] as $row) {
                $rows[] = implode(';', array_map(static fn(string $field): string => (string) $row[$field], $fields));
            }
            reply(implode("\r\n", $rows), 200, 'text/csv; charset=utf-8', attachment('biscuit-statistiques.csv'));
        }
        if ($action === 'audits') {
            if ($sub === '') {
                reply(['project' => $project['name'], 'exportedAt' => timestamp(), 'audits' => Projects::admin($project)['audits']],
                    headers: attachment('biscuit-audits.json'));
            }
            $record = array_column($project['audits'], null, 'id')[$sub] ?? null;
            if (empty($record['attachment'])) {
                throw new HttpError(404, 'Capture introuvable.');
            }
            if (isset($record['attachment']['data'])) {
                $image = base64_decode($record['attachment']['data'], true);
            } else {
                $query = $store->pdo->prepare('SELECT image FROM biscuit_audit_images WHERE id=? AND project_id=?');
                $query->execute([$sub, $id]);
                $image = $query->fetchColumn();
                if (is_resource($image)) {
                    $image = stream_get_contents($image);
                }
            }
            if (!is_string($image)) {
                throw new HttpError(404, 'Capture introuvable.');
            }
            reply($image, 200, 'image/png', attachment('biscuit-' . $sub . '.png'));
        }
        throw new HttpError(404, 'Opération inconnue.');
    }
    $input = requestBody();
    $result = $store->modify(static function (array &$state) use ($store, $method, $id, $action, $sub, $input): array {
        $keys = array_column($state['projects'], 'id');
        $index = array_search($id, $keys, true);
        if ($index === false || $sub !== '') {
            throw new HttpError(404, 'Projet ou opération introuvable.');
        }
        $project =& $state['projects'][$index];
        if (($method === 'PUT' && $action === 'draft') || ($method === 'POST' && $action === 'publish')) {
            if (($input['expected'] ?? '') !== Projects::hash($project['draft'])) {
                throw new HttpError(409, 'Le brouillon a changé. Rechargez le projet.');
            }
            if ($action === 'draft') {
                $project['draft'] = Projects::validate($input['config'] ?? []);
                $project['name'] = $project['draft']['site'];
            } else {
                $draft = Projects::validate($project['draft']);
                $revision = Projects::publish($draft, count($project['revisions']) + 1);
                $last = end($project['revisions']);
                if ($last && $last['configHash'] === $revision['configHash'] && $last['hashes'] === $revision['hashes']) {
                    throw new HttpError(409, 'Cette configuration et ses fichiers sont déjà publiés.');
                }
                $project['revisions'][] = $revision;
            }
        } elseif ($method === 'POST' && $action === 'analytics') {
            $project['analytics'] = Projects::analytics($input['rows'] ?? null, $project['analytics'] ?? []);
        } elseif ($method === 'POST' && $action === 'audits') {
            audit($store, $project, $input);
        } else {
            throw new HttpError(404, 'Opération inconnue.');
        }
        return Projects::admin($project);
    });
    reply($result);
} catch (HttpError $error) {
    reply(['error' => $error->getMessage()], $error->status);
} catch (Throwable $error) {
    error_log('Biscuit ' . get_class($error) . ' (' . basename($error->getFile()) . ':' . $error->getLine() . ')');
    reply(['error' => 'Erreur interne. Vérifiez la configuration et les journaux du serveur.'], 500);
}
