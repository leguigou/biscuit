<?php

declare(strict_types=1);

namespace Biscuit;

use RuntimeException;

final class Config
{
    private array $values;

    public function __construct(string $file = ROOT . '/.env')
    {
        $this->values = is_file($file) ? (parse_ini_file($file, false, INI_SCANNER_RAW) ?: []) : [];
    }

    public function get(string $name, string $default = ''): string
    {
        $env = getenv($name);
        return $env === false ? (string) ($this->values[$name] ?? $default) : $env;
    }

    public function enabled(string $name): bool
    {
        return filter_var($this->get($name), FILTER_VALIDATE_BOOL);
    }

    public function url(): string
    {
        $url = rtrim($this->get('APP_URL'), '/');
        if (!preg_match('~^(https://[a-z0-9.-]+(?::[0-9]+)?|http://(?:localhost|127\.0\.0\.1)(?::[0-9]+)?)$~iD', $url)) {
            throw new RuntimeException('Configurez APP_URL en HTTPS, ou sur localhost pour la recette.');
        }
        return Projects::origin(strtolower($url));
    }

    /** Durée de la connexion au back-office, en jours (ADMIN_SESSION_DAYS, 30 par défaut, de 1 à 90). */
    public function sessionDays(): int
    {
        $days = (int) ($this->get('ADMIN_SESSION_DAYS', '30') ?: 30);
        return max(1, min(90, $days));
    }

    /** Empreinte du mot de passe liée aux connexions : changer ADMIN_PASSWORD déconnecte tous les appareils. */
    public function passwordTag(): string
    {
        return hash_hmac('sha256', 'biscuit-admin-session', $this->password());
    }

    public function password(): string
    {
        $password = $this->get('ADMIN_PASSWORD');
        if (strlen($password) < 24) {
            throw new RuntimeException('Configurez ADMIN_PASSWORD (24 caractères minimum).');
        }
        return $password;
    }
}
