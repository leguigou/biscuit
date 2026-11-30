<?php

declare(strict_types=1);

namespace Biscuit;

use RuntimeException;
use Throwable;

/**
 * Mises à jour et retour arrière de l’application à partir des GitHub Releases stables.
 * Le compte PHP ne fait que mettre une demande en file ; le service CLI (compte de déploiement) l’applique.
 */
final class Updates
{
    /**
     * Version la plus ancienne vers laquelle un retour arrière est possible. Les versions antérieures
     * utilisent l’ancien stockage en un seul bloc et ne liraient pas les données actuelles.
     */
    public const ROLLBACK_FLOOR = '0.3.0';

    public function __construct(private readonly Config $config, private readonly Store $store)
    {
    }

    public static function version(): string
    {
        return trim((string) file_get_contents(ROOT . '/VERSION'));
    }

    private function repo(): string
    {
        $repo = $this->config->get('GITHUB_REPOSITORY');
        if ($repo !== '' && !preg_match('~^[A-Za-z0-9][A-Za-z0-9.-]*/[A-Za-z0-9][A-Za-z0-9_.-]*$~D', $repo)) {
            throw new HttpError(503, 'Configurez GITHUB_REPOSITORY au format propriétaire/dépôt.');
        }
        return $repo;
    }

    public static function versionFromTag(string $tag): ?string
    {
        return preg_match('/^v?(\d{1,9}\.\d{1,9}\.\d{1,9})$/D', $tag, $match) ? $match[1] : null;
    }

    /** @return list<array{tag: string, version: string, url: string, date: string}> Releases stables, de la plus récente à la plus ancienne. */
    private function releases(string $repo): array
    {
        $headers = ['Accept: application/vnd.github+json'];
        $token = $this->config->get('GITHUB_TOKEN');
        if ($token !== '' && preg_match('/^[a-zA-Z0-9_]+$/D', $token)) {
            $headers[] = 'Authorization: Bearer ' . $token;
        }
        $curl = curl_init('https://api.github.com/repos/' . $repo . '/releases?per_page=50');
        curl_setopt_array($curl, [
            CURLOPT_HTTPHEADER => $headers, CURLOPT_USERAGENT => 'Biscuit/' . self::version(),
            CURLOPT_RETURNTRANSFER => true, CURLOPT_CONNECTTIMEOUT => 4, CURLOPT_TIMEOUT => 8,
            CURLOPT_FOLLOWLOCATION => false,
        ]);
        if (PHP_OS_FAMILY === 'Windows' && defined('CURLSSLOPT_NATIVE_CA')) {
            curl_setopt($curl, CURLOPT_SSL_OPTIONS, CURLSSLOPT_NATIVE_CA);
        }
        $raw = curl_exec($curl);
        $status = curl_getinfo($curl, CURLINFO_RESPONSE_CODE);
        if ($status === 404) {
            return [];
        }
        if ($status !== 200 || !is_string($raw)) {
            throw new HttpError(502, 'La vérification GitHub a échoué. Réessayez ou vérifiez la configuration du dépôt.');
        }
        $list = [];
        foreach (json_decode($raw, true) ?: [] as $release) {
            $tag = (string) ($release['tag_name'] ?? '');
            $version = self::versionFromTag($tag);
            if ($version && empty($release['draft']) && empty($release['prerelease'])) {
                $list[] = ['tag' => $tag, 'version' => $version, 'url' => 'https://github.com/' . $repo . '/releases/tag/' . rawurlencode($tag),
                    'date' => (string) ($release['published_at'] ?? '')];
            }
        }
        usort($list, static fn(array $a, array $b): int => version_compare($b['version'], $a['version']));
        return $list;
    }

    /** Dernière version publiée et version précédant celle installée (cible d’un retour arrière). */
    private function targets(string $repo): array
    {
        $current = self::version();
        $releases = $this->releases($repo);
        $previous = null;
        foreach ($releases as $release) {
            if (version_compare($release['version'], $current, '<') && version_compare($release['version'], self::ROLLBACK_FLOOR, '>=')) {
                $previous = $release;
                break;
            }
        }
        return ['release' => $releases[0] ?? null, 'previous' => $previous];
    }

    public function status(bool $check): array
    {
        $repo = $this->repo();
        $job = $this->store->pdo->query('SELECT id, tag, status, requested_at, finished_at FROM biscuit_updates ORDER BY requested_at DESC, id DESC LIMIT 1')->fetch() ?: null;
        $targets = $check && $repo !== '' ? $this->targets($repo) : ['release' => null, 'previous' => null];
        $release = $targets['release'];
        return ['version' => self::version(), 'repository' => $repo, 'enabled' => $repo !== '' && $this->config->enabled('UPDATE_ENABLED'),
            'checked' => $check && $repo !== '', 'release' => $release, 'previous' => $targets['previous'], 'rollbackFloor' => self::ROLLBACK_FLOOR,
            'available' => $release && version_compare($release['version'], self::version(), '>'), 'job' => $job, 'health' => Health::last()];
    }

    /** Met en file l’installation de la dernière version, ou le retour à la version précédente. */
    public function queue(string $tag): array
    {
        $repo = $this->repo();
        if ($repo === '' || !$this->config->enabled('UPDATE_ENABLED')) {
            throw new HttpError(403, 'Le lancement des mises à jour est désactivé.');
        }
        $targets = $this->targets($repo);
        $upgrade = $targets['release'] && $targets['release']['tag'] === $tag && version_compare($targets['release']['version'], self::version(), '>');
        $rollback = $targets['previous'] && $targets['previous']['tag'] === $tag;
        if (!$upgrade && !$rollback) {
            throw new HttpError(409, 'Cette version ne correspond plus à la dernière publication ni à la version précédente.');
        }
        $this->store->transaction(function () use ($tag): void {
            $this->store->lock();
            if ($this->store->pdo->query("SELECT COUNT(*) FROM biscuit_updates WHERE status IN ('pending','running')")->fetchColumn()) {
                throw new HttpError(409, 'Une mise à jour est déjà en attente ou en cours.');
            }
            $this->store->pdo->prepare('INSERT INTO biscuit_updates (id, tag, status, requested_at) VALUES (?, ?, ?, ?)')
                ->execute([Projects::id(16), $tag, 'pending', timestamp()]);
        });
        return $this->status(false);
    }

    /** Lance une commande sans shell. Renvoie la sortie, ou lève une exception si $strict et code non nul. */
    private static function run(array $command, bool $strict = true, ?int &$code = null): string
    {
        $process = proc_open($command, [0 => ['pipe', 'r'], 1 => ['pipe', 'w'], 2 => ['redirect', 1]], $pipes, ROOT);
        if (!is_resource($process)) {
            throw new RuntimeException('Impossible de lancer le processus de déploiement.');
        }
        fclose($pipes[0]);
        $output = stream_get_contents($pipes[1]);
        fclose($pipes[1]);
        $code = proc_close($process);
        if ($strict && $code !== 0) {
            throw new RuntimeException('Échec de la commande ' . $command[0] . ' ' . ($command[1] ?? '') . '. Consultez les journaux du déploiement.');
        }
        return trim((string) $output);
    }

    private function deploy(string $tag, string $repo): void
    {
        $version = self::versionFromTag($tag);
        $current = self::version();
        $rollback = $version && version_compare($version, $current, '<');
        if (!$version || $version === $current || ($rollback && version_compare($version, self::ROLLBACK_FLOOR, '<'))) {
            throw new RuntimeException('Le tag demandé doit être une version stable différente, au moins ' . self::ROLLBACK_FLOOR . ' pour un retour arrière.');
        }
        $remote = self::run(['git', 'config', '--get', 'remote.origin.url']);
        if (!in_array(strtolower(preg_replace('/\.git$/i', '', $remote)), [
            strtolower('https://github.com/' . $repo), strtolower('git@github.com:' . $repo),
        ], true)) {
            throw new RuntimeException('Le dépôt Git origin ne correspond pas à GITHUB_REPOSITORY.');
        }
        if (self::run(['git', 'status', '--porcelain']) !== '') {
            throw new RuntimeException('Le répertoire Git de déploiement contient des modifications.');
        }
        putenv('GIT_TERMINAL_PROMPT=0');
        self::run(['git', 'fetch', '--no-tags', 'origin', 'refs/tags/' . $tag]);
        $commit = self::run(['git', 'rev-parse', 'FETCH_HEAD^{commit}']);
        if (!preg_match('/^[a-f0-9]{40,64}$/D', $commit) || self::run(['git', 'show', $commit . ':VERSION']) !== $version) {
            throw new RuntimeException('La version contenue dans le tag ne correspond pas à la publication GitHub.');
        }
        $oldCommit = self::run(['git', 'rev-parse', 'HEAD']);
        if ($rollback) {
            // Retour arrière : uniquement vers une version déjà présente dans l’historique installé.
            self::run(['git', 'merge-base', '--is-ancestor', $commit, 'HEAD'], false, $code);
            if ($code !== 0) {
                throw new RuntimeException('La version demandée ne fait pas partie de l’historique installé.');
            }
            self::run(['git', 'reset', '--keep', $commit]);
        } else {
            self::run(['git', 'merge', '--ff-only', '--no-edit', $commit]);
        }
        try {
            self::run([PHP_BINARY, '-l', 'public/index.php']);
            self::run([PHP_BINARY, 'bin/console', 'install']);
        } catch (Throwable $error) {
            self::run(['git', 'reset', '--keep', $oldCommit]);
            throw $error;
        }
    }

    public function work(): bool
    {
        if (!$this->config->enabled('UPDATE_ENABLED') || ($repo = $this->repo()) === '') {
            return false;
        }
        $lock = fopen(ROOT . '/var/update.lock', 'c');
        if (!$lock || !flock($lock, LOCK_EX | LOCK_NB)) {
            return false;
        }
        try {
            $job = $this->store->transaction(function (): ?array {
                $this->store->lock();
                $this->store->pdo->prepare("UPDATE biscuit_updates SET status='failed', finished_at=? WHERE status='running'")->execute([timestamp()]);
                $job = $this->store->pdo->query("SELECT id, tag FROM biscuit_updates WHERE status='pending' ORDER BY requested_at LIMIT 1")->fetch();
                if ($job) {
                    $this->store->pdo->prepare("UPDATE biscuit_updates SET status='running' WHERE id=?")->execute([$job['id']]);
                }
                return $job ?: null;
            });
            if (!$job) {
                return false;
            }
            $status = 'succeeded';
            try {
                $this->deploy($job['tag'], $repo);
            } catch (Throwable $error) {
                $status = 'failed';
                fwrite(STDERR, $error->getMessage() . PHP_EOL);
            }
            $this->store->pdo->prepare('UPDATE biscuit_updates SET status=?, finished_at=? WHERE id=?')->execute([$status, timestamp(), $job['id']]);
            return true;
        } finally {
            fclose($lock);
        }
    }
}
