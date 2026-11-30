<?php

declare(strict_types=1);

namespace Biscuit;

/**
 * Surveillance de l’instance : interroge /health comme le ferait un visiteur, mémorise le dernier état
 * dans var/health.json et prévient un webhook (Teams, Slack, Google Chat…) lors d’une panne ou d’un retour à la normale.
 */
final class Health
{
    private const FILE = ROOT . '/var/health.json';
    /** Pendant une panne, rappel au plus toutes les heures. */
    private const REMIND = 3600;

    public function __construct(private readonly Config $config)
    {
    }

    /** Dernier contrôle automatique, ou null s’il n’a jamais tourné. */
    public static function last(): ?array
    {
        $raw = is_readable(self::FILE) ? file_get_contents(self::FILE) : false;
        $data = $raw ? json_decode($raw, true) : null;
        return is_array($data) ? array_intersect_key($data, array_flip(['ok', 'checkedAt', 'since', 'message'])) : null;
    }

    /** @return array{ok: bool, message: string} */
    public function probe(): array
    {
        $curl = curl_init($this->config->url() . '/health');
        curl_setopt_array($curl, [CURLOPT_RETURNTRANSFER => true, CURLOPT_CONNECTTIMEOUT => 5, CURLOPT_TIMEOUT => 10,
            CURLOPT_FOLLOWLOCATION => false, CURLOPT_USERAGENT => 'Biscuit-Surveillance/' . Updates::version()]);
        $raw = curl_exec($curl);
        $status = curl_getinfo($curl, CURLINFO_RESPONSE_CODE);
        $data = is_string($raw) ? json_decode($raw, true) : null;
        if ($status === 200 && ($data['ok'] ?? false) === true) {
            return ['ok' => true, 'message' => 'Biscuit ' . ($data['version'] ?? '?') . ' répond normalement.'];
        }
        if (!$status) {
            return ['ok' => false, 'message' => 'Biscuit ne répond pas (' . (curl_error($curl) ?: 'connexion impossible') . ').'];
        }
        $failed = array_keys(array_filter($data['checks'] ?? [], static fn($ok): bool => $ok !== true));
        return ['ok' => false, 'message' => 'Biscuit répond avec le code HTTP ' . $status . ($failed ? ' · contrôle en échec : ' . implode(', ', $failed) : '') . '.'];
    }

    /** Contrôle, enregistrement de l’état et notification. Renvoie true si l’instance est en bonne santé. */
    public function watch(bool $notify): bool
    {
        $result = $this->probe();
        $previous = self::last() ?? [];
        $raw = is_readable(self::FILE) ? json_decode((string) file_get_contents(self::FILE), true) : [];
        $now = time();
        $changed = ($previous['ok'] ?? null) !== $result['ok'];
        $state = ['ok' => $result['ok'], 'checkedAt' => timestamp(), 'message' => $result['message'],
            'since' => $changed ? timestamp() : ($previous['since'] ?? timestamp()), 'notifiedAt' => $raw['notifiedAt'] ?? 0];
        $remind = !$result['ok'] && $now - (int) $state['notifiedAt'] >= self::REMIND;
        if ($notify && (($changed && ($previous !== [] || !$result['ok'])) || $remind)) {
            $text = ($result['ok'] ? '✅ Biscuit est de nouveau disponible. ' : '🚨 Biscuit est indisponible. ') . $result['message'] . ' (' . $this->config->url() . ')';
            if ($this->send($text)) {
                $state['notifiedAt'] = $now;
            }
        }
        file_put_contents(self::FILE, encode($state), LOCK_EX);
        return $result['ok'];
    }

    private function send(string $text): bool
    {
        $url = $this->config->get('HEALTH_WEBHOOK_URL');
        if ($url === '' || !str_starts_with($url, 'https://')) {
            return false;
        }
        $curl = curl_init($url);
        curl_setopt_array($curl, [CURLOPT_POST => true, CURLOPT_POSTFIELDS => encode(['text' => $text]), CURLOPT_RETURNTRANSFER => true,
            CURLOPT_HTTPHEADER => ['Content-Type: application/json'], CURLOPT_CONNECTTIMEOUT => 5, CURLOPT_TIMEOUT => 10, CURLOPT_FOLLOWLOCATION => false]);
        curl_exec($curl);
        $status = curl_getinfo($curl, CURLINFO_RESPONSE_CODE);
        return $status >= 200 && $status < 300;
    }
}
