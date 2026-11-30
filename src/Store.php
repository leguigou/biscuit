<?php

declare(strict_types=1);

namespace Biscuit;

use PDO;
use RuntimeException;
use Throwable;

final class Store
{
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

    public function install(array $state): bool
    {
        foreach (explode(';', (string) file_get_contents(ROOT . '/database/schema.sql')) as $sql) {
            if (trim($sql) !== '') {
                $this->pdo->exec(trim($sql) . ($this->sqlite ? '' : ' ENGINE=InnoDB DEFAULT CHARSET=utf8mb4'));
            }
        }
        $sql = $this->sqlite ? 'INSERT OR IGNORE' : 'INSERT IGNORE';
        $stmt = $this->pdo->prepare($sql . ' INTO biscuit_state (id, payload) VALUES (1, ?)');
        $stmt->execute([encode($state)]);
        return $stmt->rowCount() === 1;
    }

    public function read(bool $locked = false): array
    {
        $payload = $this->pdo->query('SELECT payload FROM biscuit_state WHERE id=1' . ($locked && !$this->sqlite ? ' FOR UPDATE' : ''))->fetchColumn();
        if ($payload === false) {
            throw new RuntimeException('Lancez php bin/console install.');
        }
        return json_decode($payload, true, 512, JSON_THROW_ON_ERROR);
    }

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

    public function modify(callable $work): array
    {
        return $this->transaction(function () use ($work): array {
            $state = $this->read(true);
            $result = $work($state);
            $this->pdo->prepare('UPDATE biscuit_state SET payload=? WHERE id=1')->execute([encode($state)]);
            return $result;
        });
    }

    public function authenticate(string $key, string $password, string $expected): int
    {
        return $this->transaction(function () use ($key, $password, $expected): int {
            $this->read(true);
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
