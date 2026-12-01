<?php

declare(strict_types=1);

namespace Biscuit;

use PDO;
use RuntimeException;
use Throwable;

/**
 * Accès à la base. Chaque projet, publication et preuve a sa propre ligne : une page publique ne lit
 * que la dernière publication du projet demandé. Les écritures administratives passent par lock(),
 * qui sérialise les modifications dans une transaction.
 */
final class Store
{
    public const SCHEMA = 2;
    public readonly PDO $pdo;
    private readonly bool $sqlite;

    public function __construct(Config $config)
    {
        $driver = $config->get('DB_DRIVER', 'mysql');
        $this->sqlite = $driver === 'sqlite';
        $options = [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION, PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC];
        if ($this->sqlite) {
            $path = $config->get('SQLITE_PATH', 'var/biscuit.sqlite');
            if (!preg_match('~^(?:[A-Za-z]:[/\\\\]|/)~', $path)) {
                $path = ROOT . '/' . $path;
            }
            $this->pdo = new PDO('sqlite:' . $path, options: $options);
            $this->pdo->exec('PRAGMA busy_timeout=5000');
        } elseif ($driver === 'mysql') {
            $dsn = sprintf('mysql:host=%s;port=%d;dbname=%s;charset=utf8mb4', $config->get('DB_HOST', '127.0.0.1'),
                (int) $config->get('DB_PORT', '3306'), $config->get('DB_NAME', 'biscuit'));
            $this->pdo = new PDO($dsn, $config->get('DB_USER', 'biscuit'), $config->get('DB_PASSWORD'), $options + [PDO::ATTR_EMULATE_PREPARES => false]);
        } else {
            throw new RuntimeException('DB_DRIVER doit être mysql ou sqlite.');
        }
    }

    /* ---------- Installation et migration ---------- */

    private function createSchema(): void
    {
        foreach (explode(';', (string) file_get_contents(ROOT . '/database/schema.sql')) as $sql) {
            if (trim($sql) !== '') {
                $this->pdo->exec(trim($sql) . ($this->sqlite ? '' : ' ENGINE=InnoDB DEFAULT CHARSET=utf8mb4'));
            }
        }
        $this->pdo->exec(($this->sqlite ? 'INSERT OR IGNORE' : 'INSERT IGNORE') . " INTO biscuit_meta (name, value) VALUES ('lock', '0')");
    }

    /** Indique si la base contient déjà une instance Biscuit, dans le nouveau ou l’ancien format. */
    public function hasData(): bool
    {
        try {
            if ($this->meta('initialized') !== null) {
                return true;
            }
            return $this->pdo->query('SELECT COUNT(*) FROM biscuit_state')->fetchColumn() > 0;
        } catch (\PDOException) {
            return false;
        }
    }

    /**
     * Crée ou complète le schéma (rejouable). Migre l’ancien état JSON unique s’il existe, sinon initialise
     * l’instance avec $initial. Renvoie created, migrated ou kept.
     */
    public function install(array $initial): string
    {
        $this->createSchema();
        return $this->transaction(function () use ($initial): string {
            $this->lock();
            if ($this->meta('initialized') !== null) {
                $this->setMeta('schema', (string) self::SCHEMA);
                return 'kept';
            }
            $legacy = $this->pdo->query('SELECT payload FROM biscuit_state WHERE id=1')->fetchColumn();
            $state = $legacy !== false ? json_decode($legacy, true, 512, JSON_THROW_ON_ERROR) : $initial;
            $this->import($state);
            $this->setMeta('initialized', timestamp());
            $this->setMeta('schema', (string) self::SCHEMA);
            if ($legacy !== false) {
                // L’ancien état reste en place, en lecture seule, comme sauvegarde de la migration.
                $this->setMeta('legacy_migrated', timestamp());
                return 'migrated';
            }
            return 'created';
        });
    }

    private function import(array $state): void
    {
        foreach ($state['projects'] ?? [] as $project) {
            $this->insertProject($project);
            foreach ($project['revisions'] ?? [] as $revision) {
                $this->insertRevision($project['id'], $revision);
            }
            foreach (array_reverse($project['audits'] ?? []) as $audit) {
                $hash = $audit['imageHash'] ?? ($audit['attachment']['sha256'] ?? null);
                if (isset($audit['attachment']['data'])) {
                    $image = base64_decode($audit['attachment']['data'], true);
                    if ($image !== false) {
                        $this->insertImage($audit['id'], $project['id'], $image);
                        $hash ??= hash('sha256', $image);
                    }
                }
                $this->insertAudit($project['id'], $audit + ['imageHash' => $hash]);
            }
        }
        if (!empty($state['demoId'])) {
            $this->setMeta('demo_id', $state['demoId']);
        }
    }

    /* ---------- Transactions et verrou ---------- */

    public function transaction(callable $work): mixed
    {
        if ($this->sqlite) {
            $this->pdo->exec('BEGIN IMMEDIATE');
        } else {
            $this->pdo->beginTransaction();
        }
        try {
            $result = $work();
            $this->sqlite ? $this->pdo->exec('COMMIT') : $this->pdo->commit();
            return $result;
        } catch (Throwable $exception) {
            $this->sqlite ? $this->pdo->exec('ROLLBACK') : $this->pdo->rollBack();
            throw $exception;
        }
    }

    /** Verrou applicatif global, à appeler dans une transaction avant une écriture. */
    public function lock(): void
    {
        $query = $this->pdo->query("SELECT value FROM biscuit_meta WHERE name='lock'" . ($this->sqlite ? '' : ' FOR UPDATE'));
        if ($query->fetchColumn() === false) {
            throw new RuntimeException('Lancez php bin/console install.');
        }
    }

    public function check(): void
    {
        if ($this->meta('initialized') === null) {
            throw new RuntimeException('Lancez php bin/console install.');
        }
    }

    public function meta(string $name): ?string
    {
        $query = $this->pdo->prepare('SELECT value FROM biscuit_meta WHERE name=?');
        $query->execute([$name]);
        $value = $query->fetchColumn();
        return $value === false ? null : (string) $value;
    }

    public function setMeta(string $name, string $value): void
    {
        $this->pdo->prepare('DELETE FROM biscuit_meta WHERE name=?')->execute([$name]);
        $this->pdo->prepare('INSERT INTO biscuit_meta (name, value) VALUES (?, ?)')->execute([$name, $value]);
    }

    /* ---------- Projets ---------- */

    private static function decodeProject(array $row): array
    {
        return ['id' => $row['id'], 'token' => $row['token'], 'name' => $row['name'], 'environment' => $row['environment'],
            'draft' => json_decode($row['draft'], true, 512, JSON_THROW_ON_ERROR),
            'analytics' => json_decode($row['analytics'], true, 512, JSON_THROW_ON_ERROR)];
    }

    /** @return list<array> */
    public function projects(): array
    {
        return array_map([self::class, 'decodeProject'], $this->pdo->query('SELECT * FROM biscuit_projects ORDER BY position, id')->fetchAll());
    }

    public function project(string $id): ?array
    {
        $query = $this->pdo->prepare('SELECT * FROM biscuit_projects WHERE id=?');
        $query->execute([$id]);
        $row = $query->fetch();
        return $row ? self::decodeProject($row) : null;
    }

    public function projectByToken(string $token): ?array
    {
        $query = $this->pdo->prepare('SELECT * FROM biscuit_projects WHERE token=?');
        $query->execute([$token]);
        $row = $query->fetch();
        return $row ? self::decodeProject($row) : null;
    }

    public function insertProject(array $project): void
    {
        $position = (int) $this->pdo->query('SELECT COALESCE(MAX(position), 0) FROM biscuit_projects')->fetchColumn() + 1;
        $this->pdo->prepare('INSERT INTO biscuit_projects (id, token, name, environment, position, draft, analytics) VALUES (?, ?, ?, ?, ?, ?, ?)')
            ->execute([$project['id'], $project['token'], $project['name'], $project['environment'], $position,
                encode($project['draft']), encode($project['analytics'] ?? [])]);
    }

    public function updateDraft(string $id, array $draft): void
    {
        $this->pdo->prepare('UPDATE biscuit_projects SET draft=?, name=? WHERE id=?')->execute([encode($draft), $draft['site'], $id]);
    }

    public function updateAnalytics(string $id, array $rows): void
    {
        $this->pdo->prepare('UPDATE biscuit_projects SET analytics=? WHERE id=?')->execute([encode($rows), $id]);
    }

    /* ---------- Publications ---------- */

    private static function decodeRevision(array $row, bool $full): array
    {
        $revision = ['number' => (int) $row['number'], 'publishedAt' => $row['published_at'], 'scope' => $row['scope'],
            'configHash' => $row['config_hash'], 'hashes' => json_decode($row['hashes'], true, 8, JSON_THROW_ON_ERROR)];
        if ($full) {
            $revision['config'] = json_decode($row['config'], true, 512, JSON_THROW_ON_ERROR);
            $revision['sources'] = json_decode($row['sources'], true, 8, JSON_THROW_ON_ERROR);
        }
        return $revision;
    }

    /** @return list<array> Métadonnées des publications, de la plus ancienne à la plus récente. */
    public function revisions(string $projectId): array
    {
        $query = $this->pdo->prepare('SELECT number, published_at, scope, config_hash, hashes FROM biscuit_revisions WHERE project_id=? ORDER BY number');
        $query->execute([$projectId]);
        return array_map(static fn(array $row): array => self::decodeRevision($row, false), $query->fetchAll());
    }

    public function revision(string $projectId, ?int $number = null): ?array
    {
        $sql = 'SELECT * FROM biscuit_revisions WHERE project_id=?' . ($number === null ? ' ORDER BY number DESC LIMIT 1' : ' AND number=?');
        $query = $this->pdo->prepare($sql);
        $query->execute($number === null ? [$projectId] : [$projectId, $number]);
        $row = $query->fetch();
        return $row ? self::decodeRevision($row, true) : null;
    }

    public function insertRevision(string $projectId, array $revision): void
    {
        $this->pdo->prepare('INSERT INTO biscuit_revisions (project_id, number, published_at, scope, config_hash, hashes, config, sources) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
            ->execute([$projectId, $revision['number'], $revision['publishedAt'], $revision['scope'], $revision['configHash'],
                encode($revision['hashes']), encode($revision['config']), encode($revision['sources'])]);
    }

    /* ---------- Preuves et audits ---------- */

    /** @return list<array> Du plus récent au plus ancien. */
    public function audits(string $projectId): array
    {
        $query = $this->pdo->prepare('SELECT * FROM biscuit_audits WHERE project_id=? ORDER BY created_at DESC, id DESC');
        $query->execute([$projectId]);
        return array_map(static fn(array $row): array => ['id' => $row['id'], 'date' => $row['created_at'],
            'revision' => $row['revision'] === null ? null : (int) $row['revision'], 'type' => $row['type'], 'title' => $row['title'],
            'notes' => $row['notes'], 'attachment' => $row['image_hash'] !== null, 'imageHash' => $row['image_hash']], $query->fetchAll());
    }

    public function insertAudit(string $projectId, array $audit): void
    {
        $this->pdo->prepare('INSERT INTO biscuit_audits (id, project_id, created_at, revision, type, title, notes, image_hash) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
            ->execute([$audit['id'], $projectId, $audit['date'], $audit['revision'] ?: null, $audit['type'], $audit['title'], $audit['notes'], $audit['imageHash'] ?? null]);
    }

    public function insertImage(string $id, string $projectId, string $image): void
    {
        $query = $this->pdo->prepare('INSERT INTO biscuit_audit_images (id, project_id, image) VALUES (?, ?, ?)');
        $query->bindValue(1, $id);
        $query->bindValue(2, $projectId);
        $query->bindValue(3, $image, PDO::PARAM_LOB);
        $query->execute();
    }

    public function image(string $id, string $projectId): ?string
    {
        $query = $this->pdo->prepare('SELECT image FROM biscuit_audit_images WHERE id=? AND project_id=?');
        $query->execute([$id, $projectId]);
        $image = $query->fetchColumn();
        if (is_resource($image)) {
            $image = stream_get_contents($image);
        }
        return is_string($image) ? $image : null;
    }

    /* ---------- Journal de recette (projets Test uniquement) ---------- */

    public const LOG_DAYS = 7;
    public const LOG_MAX = 1000;

    /** Supprime les entrées de plus de 7 jours et garde au plus 1 000 lignes par projet. */
    private function purgeLog(string $projectId): void
    {
        $this->pdo->prepare('DELETE FROM biscuit_consent_log WHERE created_at < ?')->execute([time() - self::LOG_DAYS * 86400]);
        $query = $this->pdo->prepare('SELECT created_at FROM biscuit_consent_log WHERE project_id=? ORDER BY created_at DESC, id DESC LIMIT 1 OFFSET ' . (self::LOG_MAX - 1));
        $query->execute([$projectId]);
        $limit = $query->fetchColumn();
        if ($limit !== false) {
            $this->pdo->prepare('DELETE FROM biscuit_consent_log WHERE project_id=? AND created_at < ?')->execute([$projectId, $limit]);
        }
    }

    public function logConsent(string $projectId, array $entry): void
    {
        $this->purgeLog($projectId);
        $this->pdo->prepare('INSERT INTO biscuit_consent_log (id, project_id, created_at, visitor, status, revision, lang, choices) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
            ->execute([Projects::id(), $projectId, time(), $entry['visitor'], $entry['status'], $entry['revision'], $entry['lang'], encode($entry['choices'])]);
    }

    /** @return list<array> Entrées récentes, de la plus récente à la plus ancienne. */
    public function consentLog(string $projectId, int $limit = 300): array
    {
        $this->purgeLog($projectId);
        $query = $this->pdo->prepare('SELECT * FROM biscuit_consent_log WHERE project_id=? ORDER BY created_at DESC, id DESC LIMIT ' . max(1, min(self::LOG_MAX, $limit)));
        $query->execute([$projectId]);
        return array_map(static fn(array $row): array => ['at' => gmdate('Y-m-d\TH:i:s\Z', (int) $row['created_at']), 'visitor' => $row['visitor'],
            'status' => $row['status'], 'revision' => (int) $row['revision'], 'lang' => $row['lang'],
            'choices' => json_decode($row['choices'], true) ?: []], $query->fetchAll());
    }

    public function clearConsentLog(string $projectId): void
    {
        $this->pdo->prepare('DELETE FROM biscuit_consent_log WHERE project_id=?')->execute([$projectId]);
    }

    /* ---------- Vue administrateur ---------- */

    /** Projet complet tel que l’extranet l’attend : brouillon, métadonnées des publications, preuves. */
    public function adminProject(string $id): ?array
    {
        $project = $this->project($id);
        if (!$project) {
            return null;
        }
        return $project + ['revisions' => $this->revisions($id), 'audits' => $this->audits($id), 'draftHash' => Projects::hash($project['draft'])];
    }

    /* ---------- Connexion ---------- */

    public function createSession(string $hash, int $expires, string $passwordTag): void
    {
        $this->pdo->prepare('DELETE FROM biscuit_admin_sessions WHERE expires_at < ?')->execute([time()]);
        $this->pdo->prepare('INSERT INTO biscuit_admin_sessions (token_hash, password_tag, created_at, expires_at) VALUES (?, ?, ?, ?)')
            ->execute([$hash, $passwordTag, time(), $expires]);
    }

    /** Connexion valide : jeton connu, non expiré et émis avec le mot de passe actuel. */
    public function validSession(string $hash, string $passwordTag): bool
    {
        $query = $this->pdo->prepare('SELECT password_tag, expires_at FROM biscuit_admin_sessions WHERE token_hash=?');
        $query->execute([$hash]);
        $row = $query->fetch();
        return $row && (int) $row['expires_at'] > time() && hash_equals($row['password_tag'], $passwordTag);
    }

    public function deleteSession(string $hash): void
    {
        $this->pdo->prepare('DELETE FROM biscuit_admin_sessions WHERE token_hash=?')->execute([$hash]);
    }

    public function authenticate(string $key, string $password, string $expected): int
    {
        return $this->transaction(function () use ($key, $password, $expected): int {
            $this->lock();
            $now = time();
            $this->pdo->prepare('DELETE FROM biscuit_login_attempts WHERE expires_at < ?')->execute([$now]);
            $query = $this->pdo->prepare('SELECT attempts, expires_at FROM biscuit_login_attempts WHERE ip_key=?');
            $query->execute([$key]);
            $row = $query->fetch();
            $count = (int) ($row['attempts'] ?? 0);
            if ($count >= 12) {
                return 429;
            }
            if (hash_equals($expected, $password)) {
                $this->pdo->prepare('DELETE FROM biscuit_login_attempts WHERE ip_key=?')->execute([$key]);
                return 200;
            }
            if ($row) {
                $this->pdo->prepare('UPDATE biscuit_login_attempts SET attempts=? WHERE ip_key=?')->execute([$count + 1, $key]);
            } else {
                $this->pdo->prepare('INSERT INTO biscuit_login_attempts (ip_key, expires_at, attempts) VALUES (?, ?, 1)')->execute([$key, $now + 300]);
            }
            return 401;
        });
    }
}
