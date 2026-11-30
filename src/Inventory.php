<?php

declare(strict_types=1);

namespace Biscuit;

/**
 * Inventaire assisté : parcourt quelques pages des origines autorisées du projet, sans exécuter de JavaScript,
 * et relève les domaines tiers chargés, les identifiants de balises et les noms des cookies posés par le serveur.
 * Aucune valeur de cookie, aucun paramètre d’URL ni contenu de page n’est conservé.
 *
 * Protection contre les requêtes vers le réseau interne : seules les origines du projet sont visitées, chaque
 * adresse IP résolue doit être publique (sauf instance locale de recette) et la connexion est épinglée sur cette IP.
 */
final class Inventory
{
    private const MAX_PAGES = 12;
    private const MAX_BYTES = 2_000_000;
    private const BUDGET = 40;
    /** Identifiants de balises reconnus dans le HTML : ils sont publics et aident à rattacher la balise au bon compte. */
    private const SIGNATURES = [
        'google-tag' => '/\b(G-[A-Z0-9]{6,12})\b/', 'google-ads' => '/\b(AW-\d{6,12})\b/', 'gtm' => '/\b(GTM-[A-Z0-9]{4,10})\b/',
        'meta-pixel' => '/fbq\(\s*[\'"]init[\'"]\s*,\s*[\'"](\d{6,20})/', 'hotjar' => '/hjid\s*:\s*(\d{5,10})/',
        'clarity' => '/clarity\.ms\/tag\/([a-z0-9]{6,12})/i', 'matomo' => '/_paq\.push\(\s*\[\s*[\'"]setSiteId[\'"]\s*,\s*[\'"]?(\d+)/',
    ];

    private float $started;
    private bool $local;

    public function __construct(private readonly Config $config)
    {
        $this->local = (bool) preg_match('~^http://(?:localhost|127\.0\.0\.1)(?::\d+)?$~', $config->url());
    }

    public function scan(array $origins): array
    {
        set_time_limit(self::BUDGET + 20);
        $this->started = microtime(true);
        $queue = [];
        foreach (array_slice($origins, 0, 3) as $origin) {
            $queue[] = $origin . '/';
        }
        $seen = [];
        $pages = [];
        $hosts = [];
        $cookies = [];
        $signatures = [];
        $errors = [];
        while ($queue && count($pages) < self::MAX_PAGES && microtime(true) - $this->started < self::BUDGET) {
            $url = array_shift($queue);
            if (isset($seen[$url])) {
                continue;
            }
            $seen[$url] = true;
            $origin = $this->originOf($url);
            $page = $this->fetch($url, $origin);
            if (isset($page['error'])) {
                $errors[] = parse_url($url, PHP_URL_PATH) . ' · ' . $page['error'];
                continue;
            }
            $path = parse_url($page['url'], PHP_URL_PATH) ?: '/';
            $pages[] = ['origin' => $origin, 'path' => $path, 'status' => $page['status']];
            foreach ($page['cookies'] as $name) {
                $cookies[$name]['pages'] = ($cookies[$name]['pages'] ?? 0) + 1;
                $cookies[$name]['source'] = 'serveur';
            }
            $body = $page['body'];
            foreach (self::SIGNATURES as $kind => $pattern) {
                if (preg_match_all($pattern, $body, $found)) {
                    foreach (array_unique($found[1]) as $value) {
                        $signatures[$kind . ':' . $value] = ['kind' => $kind, 'value' => $value];
                    }
                }
            }
            // Ressources chargées : scripts, iframes, images, feuilles de style, médias.
            if (preg_match_all('~<(script|iframe|img|link|source|embed|video|audio)\b[^>]*?\s(?:src|href)\s*=\s*["\']([^"\'>]+)~i', $body, $found, PREG_SET_ORDER)) {
                foreach ($found as [, $tag, $src]) {
                    $resolved = $this->resolve(html_entity_decode($src, ENT_QUOTES), $page['url']);
                    $host = $resolved ? strtolower((string) parse_url($resolved, PHP_URL_HOST)) : '';
                    if ($host === '' || $this->originOf($resolved) === $origin) {
                        continue;
                    }
                    $hosts[$host]['types'][strtolower($tag)] = true;
                    $hosts[$host]['pages'][$path] = true;
                    $hosts[$host]['example'] ??= $host . (parse_url($resolved, PHP_URL_PATH) ?: '/');
                }
            }
            // Liens internes pour poursuivre la visite (sans paramètres ni ancre).
            if (preg_match_all('~<a\b[^>]*?\shref\s*=\s*["\']([^"\'#>]+)~i', $body, $links)) {
                foreach ($links[1] as $href) {
                    $next = $this->resolve(html_entity_decode($href, ENT_QUOTES), $page['url']);
                    if ($next && $this->originOf($next) === $origin && !preg_match('~\.(?:pdf|jpe?g|png|gif|webp|svg|zip|docx?|xlsx?|mp4)$~i', $next)) {
                        $clean = $origin . (parse_url($next, PHP_URL_PATH) ?: '/');
                        if (!isset($seen[$clean]) && count($queue) < 200) {
                            $queue[] = $clean;
                        }
                    }
                }
            }
        }
        ksort($hosts);
        ksort($cookies);
        return [
            'scannedAt' => timestamp(), 'pages' => $pages, 'errors' => array_slice($errors, 0, 10),
            'hosts' => array_map(static fn(string $host, array $data): array => ['host' => $host, 'types' => array_keys($data['types']),
                'pages' => count($data['pages']), 'example' => $data['example']], array_keys($hosts), $hosts),
            'cookies' => array_map(static fn(string $name, array $data): array => ['name' => $name] + $data, array_keys($cookies), $cookies),
            'signatures' => array_values($signatures),
        ];
    }

    private function originOf(string $url): string
    {
        $parts = parse_url($url);
        $port = $parts['port'] ?? null;
        $scheme = strtolower($parts['scheme'] ?? '');
        return $scheme . '://' . strtolower($parts['host'] ?? '') . ($port && !in_array([$scheme, $port], [['https', 443], ['http', 80]], true) ? ':' . $port : '');
    }

    private function resolve(string $href, string $base): ?string
    {
        $href = trim($href);
        if ($href === '' || preg_match('~^(?:data|javascript|mailto|tel|blob):~i', $href)) {
            return null;
        }
        if (str_starts_with($href, '//')) {
            return parse_url($base, PHP_URL_SCHEME) . ':' . $href;
        }
        if (preg_match('~^https?://~i', $href)) {
            return $href;
        }
        $origin = $this->originOf($base);
        if (str_starts_with($href, '/')) {
            return $origin . $href;
        }
        $dir = preg_replace('~/[^/]*$~', '/', parse_url($base, PHP_URL_PATH) ?: '/');
        return $origin . $dir . $href;
    }

    /** Adresse IP publique de l’hôte, ou null si l’hôte est interne, réservé ou introuvable. */
    private function address(string $host): ?string
    {
        if ($this->local && in_array($host, ['localhost', '127.0.0.1'], true)) {
            return '127.0.0.1';
        }
        $ips = gethostbynamel($host) ?: [];
        foreach ($ips as $ip) {
            if (!filter_var($ip, FILTER_VALIDATE_IP, FILTER_FLAG_NO_PRIV_RANGE | FILTER_FLAG_NO_RES_RANGE)) {
                return null;
            }
        }
        return $ips[0] ?? null;
    }

    private function fetch(string $url, string $origin, int $redirects = 0): array
    {
        $parts = parse_url($url);
        $host = strtolower($parts['host'] ?? '');
        $scheme = $parts['scheme'] ?? '';
        $port = $parts['port'] ?? ($scheme === 'https' ? 443 : 80);
        if (!in_array($scheme, ['https', 'http'], true) || ($scheme === 'http' && !$this->local)) {
            return ['error' => 'adresse non HTTPS ignorée'];
        }
        $ip = $this->address($host);
        if ($ip === null) {
            return ['error' => 'hôte introuvable ou adresse interne refusée'];
        }
        $cookies = [];
        $body = '';
        $curl = curl_init($url);
        curl_setopt_array($curl, [
            CURLOPT_RESOLVE => [$host . ':' . $port . ':' . $ip], CURLOPT_PROTOCOLS => CURLPROTO_HTTP | CURLPROTO_HTTPS,
            CURLOPT_FOLLOWLOCATION => false, CURLOPT_CONNECTTIMEOUT => 4, CURLOPT_TIMEOUT => 8, CURLOPT_ENCODING => '',
            CURLOPT_USERAGENT => 'Mozilla/5.0 (compatible; Biscuit-Inventaire/' . Updates::version() . ')',
            CURLOPT_HTTPHEADER => ['Accept: text/html,application/xhtml+xml', 'Accept-Language: fr-FR,fr;q=0.9,en;q=0.5'],
            CURLOPT_HEADERFUNCTION => static function ($handle, string $line) use (&$cookies): int {
                if (preg_match('/^set-cookie:\s*([^=;\s]+)=/i', $line, $match)) {
                    $cookies[] = $match[1];
                }
                return strlen($line);
            },
            CURLOPT_WRITEFUNCTION => static function ($handle, string $chunk) use (&$body): int {
                $body .= $chunk;
                return strlen($body) > self::MAX_BYTES ? 0 : strlen($chunk);
            },
        ]);
        curl_exec($curl);
        $status = (int) curl_getinfo($curl, CURLINFO_RESPONSE_CODE);
        $location = (string) curl_getinfo($curl, CURLINFO_REDIRECT_URL);
        if (!$status) {
            return ['error' => 'page inaccessible'];
        }
        if ($status >= 300 && $status < 400 && $location !== '') {
            if ($redirects >= 3 || $this->originOf($location) !== $origin) {
                return ['error' => 'redirection hors du site ignorée'];
            }
            $next = $this->fetch($location, $origin, $redirects + 1);
            if (!isset($next['error'])) {
                $next['cookies'] = array_values(array_unique([...$cookies, ...$next['cookies']]));
            }
            return $next;
        }
        return ['url' => $url, 'status' => $status, 'cookies' => array_values(array_unique($cookies)), 'body' => $body];
    }
}
