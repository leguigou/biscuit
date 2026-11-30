<?php

declare(strict_types=1);

namespace Biscuit;

use RuntimeException;

const ROOT = __DIR__ . '/..';

spl_autoload_register(static function (string $class): void {
    if (str_starts_with($class, 'Biscuit\\')) {
        require ROOT . '/src/' . str_replace('\\', '/', substr($class, 8)) . '.php';
    }
});

function encode(mixed $value): string
{
    return json_encode($value, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_LINE_TERMINATORS);
}

function timestamp(): string
{
    return gmdate('Y-m-d\TH:i:s\Z');
}

function asset(string $name): string
{
    $content = file_get_contents(ROOT . '/public/' . $name);
    if ($content === false) {
        throw new RuntimeException('Fichier de l’application indisponible.');
    }
    return $content;
}
