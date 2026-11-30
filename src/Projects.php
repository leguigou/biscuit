<?php

declare(strict_types=1);

namespace Biscuit;

final class Projects
{
    public const FLAGS = ['analytics_storage', 'ad_storage', 'ad_user_data', 'ad_personalization'];
    public const COUNTS = ['affichages', 'acceptations', 'partiels', 'refus'];
    private const KINDS = ['script', 'iframe', 'pixel', 'google', 'gtm', 'integration'];
    private const STATUSES = ['observé', 'déclaré', 'à vérifier', 'configuré'];
    private const DEVICES = ['global', 'ordinateur', 'mobile', 'tablette', 'autre'];

    public static function id(int $length = 12): string
    {
        return bin2hex(random_bytes($length));
    }

    public static function create(string $name, string $environment, array $origins): array
    {
        return ['id' => self::id(), 'token' => 'bc_' . self::id(18), 'name' => $name, 'environment' => $environment,
            'revisions' => [], 'audits' => [], 'draft' => [
                'site' => $name, 'controller' => $name, 'policy' => '', 'origins' => $origins, 'theme' => 'auto',
                'banner' => ['title' => '', 'intro' => '', 'necessary' => ''],
                'purposes' => [
                    ['id' => 'analytics', 'name' => 'Mesure d’audience', 'description' => 'Mesurer la fréquentation et comprendre comment le site est utilisé.'],
                    ['id' => 'marketing', 'name' => 'Publicité', 'description' => 'Mesurer les campagnes et personnaliser la publicité.'],
                    ['id' => 'experience', 'name' => 'Services externes', 'description' => 'Afficher des contenus externes et activer des fonctionnalités facultatives.'],
                ],
                'google' => array_combine(self::FLAGS, ['analytics', 'marketing', 'marketing', 'marketing']), 'services' => [],
            ]];
    }

    public static function initial(Config $config): array
    {
        if (!$config->enabled('DEMO_ENABLED')) {
            return ['demoId' => null, 'projects' => []];
        }
        $url = $config->url();
        $demo = self::create('Biscuit · Démo', 'Test', [$url]);
        $demo['draft']['services'] = [
            ['name' => 'Mesure de démonstration', 'purpose' => 'analytics', 'kind' => 'script', 'url' => $url . '/demo-service.js',
                'target' => '', 'cleanup' => ['localStorage:biscuit_demo_hits'], 'note' => 'Déclenche un compteur local sur cette page.'],
            ['name' => 'Cadre de démonstration', 'purpose' => 'experience', 'kind' => 'iframe', 'url' => $url . '/demo-frame',
                'target' => 'demo-frame', 'cleanup' => [], 'note' => 'Affiche un cadre local de démonstration.'],
        ];
        foreach ($demo['draft']['services'] as &$service) {
            $service += ['id' => self::id(), 'controller' => 'Biscuit · Démo', 'enabled' => true, 'status' => 'configuré'];
        }
        unset($service);
        $demo['draft'] = self::validate($demo['draft']);
        $demo['revisions'][] = self::publish($demo['draft'], 1);
        return ['demoId' => $demo['id'], 'projects' => [$demo]];
    }

    public static function hash(array $value): string
    {
        return hash('sha256', encode($value));
    }

    public static function visible(array $services): array
    {
        return array_values(array_filter($services, static fn(array $s): bool => $s['enabled'] || $s['purpose'] === 'necessary'));
    }

    public static function publish(array $draft, int $number): array
    {
        foreach ($draft['services'] as $service) {
            if (!$service['enabled'] || $service['kind'] !== 'google') {
                continue;
            }
            $purpose = array_column($draft['purposes'], null, 'id')[$service['purpose']];
            $mapped = array_values($draft['google']);
            if (!in_array('service:' . ($service['code'] ?? $service['id']), $mapped, true) &&
                (!empty($purpose['byService']) || !in_array($purpose['id'], $mapped, true))) {
                throw new HttpError(400, 'Associez au moins un signal Google à la balise « ' . $service['name'] . ' » ou à sa finalité si le choix se fait par finalité.');
            }
        }
        $scope = array_intersect_key($draft, array_flip(['controller', 'policy', 'banner', 'purposes', 'google']));
        $scope['services'] = array_map(static fn(array $s): array => array_intersect_key($s, array_flip([
            'id', 'name', 'controller', 'purpose', 'kind', 'url', 'target', 'note', 'cleanup', 'code', 'summary', 'website', 'policy', 'trackers',
        ])), self::visible($draft['services']));
        $sources = ['biscuit.js' => asset('runtime.js'), 'biscuit.css' => asset('biscuit.css')];
        return ['number' => $number, 'publishedAt' => timestamp(), 'scope' => self::hash($scope), 'configHash' => self::hash($draft),
            'hashes' => array_map(static fn(string $content): string => hash('sha256', $content), $sources), 'config' => $draft, 'sources' => $sources];
    }

    public static function admin(array $project): array
    {
        $project['draftHash'] = self::hash($project['draft']);
        $project['revisions'] = array_map(static fn(array $r): array => array_diff_key($r, ['sources' => true, 'config' => true]), $project['revisions']);
        $project['audits'] = array_map(static function (array $audit): array {
            $audit['attachment'] = !empty($audit['attachment']);
            return $audit;
        }, $project['audits']);
        return $project;
    }

    public static function str(mixed $value, int $maximum = 200, bool $required = false): string
    {
        if (!is_string($value) || mb_strlen($value) > $maximum || ($required && trim($value) === '')) {
            throw new HttpError(400, 'Champ texte invalide ou obligatoire.');
        }
        return trim($value);
    }

    public static function list(mixed $value, int $maximum): array
    {
        if (!is_array($value) || !array_is_list($value) || count($value) > $maximum) {
            throw new HttpError(400, 'Format ou taille de liste invalide.');
        }
        return $value;
    }

    public static function url(string $value): array
    {
        $url = parse_url($value);
        if (strpbrk($value, "\\\r\n\t ") !== false || !is_array($url) || empty($url['host']) || isset($url['user']) ||
            isset($url['pass']) || !preg_match('/^[a-z0-9.-]+$/iD', $url['host']) ||
            (($url['scheme'] ?? '') !== 'https' && (($url['scheme'] ?? '') !== 'http' || !in_array(strtolower($url['host']), ['localhost', '127.0.0.1'], true)))) {
            throw new HttpError(400, 'Indiquez une URL HTTPS absolue ou une adresse de test locale.');
        }
        return $url;
    }

    public static function origin(mixed $value): string
    {
        $url = self::url(self::str($value, 512, true));
        if (isset($url['query']) || isset($url['fragment']) || !in_array($url['path'] ?? '', ['', '/'], true)) {
            throw new HttpError(400, 'Indiquez une origine sans chemin ni paramètres.');
        }
        $port = $url['port'] ?? null;
        return $url['scheme'] . '://' . strtolower($url['host']) . ($port && !in_array([$url['scheme'], $port], [['https', 443], ['http', 80]], true) ? ':' . $port : '');
    }

    private static function link(mixed $value): string
    {
        $url = self::str($value ?? '', 2048);
        if ($url !== '') {
            self::url($url);
        }
        return $url;
    }

    private static function appearance(array $input): array
    {
        $result = [];
        foreach (['light', 'dark', 'bgLight', 'textLight', 'accentLight', 'bgDark', 'textDark', 'accentDark'] as $key) {
            $value = self::str($input[$key] ?? '', 7);
            if ($value !== '') {
                if (!preg_match('/^#[a-f0-9]{6}$/iD', $value)) {
                    throw new HttpError(400, 'Saisissez une couleur hexadécimale à six chiffres.');
                }
                $result[$key] = strtolower($value);
            }
        }
        if (($label = self::str($input['label'] ?? '', 60)) !== '') {
            $result['label'] = $label;
        }
        if (($input['side'] ?? '') === 'left') {
            $result['side'] = 'left';
        }
        // Options de présentation : la première valeur de chaque liste est la valeur par défaut, non stockée.
        foreach (['layout' => ['stacked', 'bar'], 'font' => ['system', 'site', 'serif'], 'reopenMode' => ['always', 'until-choice', 'never'],
            'reopenStyle' => ['label', 'icon']] as $key => $allowed) {
            $value = $input[$key] ?? '';
            if ($value !== '' && $value !== $allowed[0]) {
                if (!in_array($value, $allowed, true)) {
                    throw new HttpError(400, 'Option d’apparence invalide.');
                }
                $result[$key] = $value;
            }
        }
        if (($logo = self::link($input['logo'] ?? '')) !== '') {
            $result['logo'] = $logo;
        }
        $legacy = self::str($input['legacyOpen'] ?? '', 60);
        if ($legacy !== '') {
            if (!preg_match('/^[A-Za-z_$][A-Za-z0-9_$]*$/D', $legacy)) {
                throw new HttpError(400, 'Nom de fonction de réouverture invalide.');
            }
            $result['legacyOpen'] = $legacy;
        }
        foreach (['radius' => [0, 28], 'padding' => [10, 24], 'panelRadius' => [0, 28], 'width' => [320, 640]] as $key => [$min, $max]) {
            if (array_key_exists($key, $input)) {
                if (!is_int($input[$key]) || $input[$key] < $min || $input[$key] > $max) {
                    throw new HttpError(400, 'Dimensions du bouton hors limites.');
                }
                $result[$key] = $input[$key];
            }
        }
        return $result;
    }

    public static function validate(array $input): array
    {
        $site = self::str($input['site'] ?? null, 200, true);
        $controller = self::str($input['controller'] ?? null, 200, true);
        $policy = self::link($input['policy'] ?? '');
        $origins = array_values(array_unique(array_map([self::class, 'origin'], self::list($input['origins'] ?? null, 30))));
        if (!$origins) {
            throw new HttpError(400, 'Ajoutez au moins une origine.');
        }
        $theme = in_array($input['theme'] ?? '', ['light', 'dark'], true) ? $input['theme'] : 'auto';
        $banner = [];
        foreach (['title' => 160, 'intro' => 800, 'necessary' => 800, 'necessaryTitle' => 160, 'necessarySubtitle' => 200, 'message' => 1200,
            'reject' => 40, 'accept' => 40, 'customize' => 40, 'save' => 60, 'close' => 40, 'policyLabel' => 80, 'dpoLabel' => 80] as $field => $limit) {
            $text = self::str($input['banner'][$field] ?? '', $limit);
            if ($text !== '' || in_array($field, ['title', 'intro', 'necessary'], true)) {
                $banner[$field] = $text;
            }
        }
        $purposes = [];
        foreach (self::list($input['purposes'] ?? null, 12) as $purpose) {
            $id = self::str($purpose['id'] ?? '', 60, true);
            if (!preg_match('/^[a-z0-9-]+$/D', $id) || $id === 'necessary' || isset($purposes[$id])) {
                throw new HttpError(400, 'Identifiant de finalité invalide ou en double.');
            }
            $purposes[$id] = ['id' => $id, 'name' => self::str($purpose['name'] ?? '', 100, true),
                'description' => self::str($purpose['description'] ?? '', 600, true)];
            if (($purpose['byService'] ?? false) === true) {
                $purposes[$id]['byService'] = true;
            }
        }
        $services = [];
        $byCode = [];
        foreach (self::list($input['services'] ?? null, 100) as $row) {
            $service = self::validateService($row, $purposes);
            $code = $service['code'] ?? $service['id'];
            if (isset($services[$service['id']]) || isset($byCode[$code])) {
                throw new HttpError(400, 'Les identifiants des services doivent être uniques.');
            }
            $services[$service['id']] = $service;
            $byCode[$code] = $service;
        }
        $google = [];
        foreach (self::FLAGS as $flag) {
            $target = self::str($input['google'][$flag] ?? '', 100);
            if ($target !== '' && !isset($purposes[$target])) {
                $service = str_starts_with($target, 'service:') ? ($byCode[substr($target, 8)] ?? null) : null;
                if (!$service || !$service['enabled'] || !in_array($service['kind'], ['google', 'integration'], true)) {
                    throw new HttpError(400, 'Un signal Google référence une finalité ou un service indisponible.');
                }
            }
            $google[$flag] = $target;
        }
        $result = compact('site', 'controller', 'policy', 'origins', 'theme', 'banner', 'google');
        $result['purposes'] = array_values($purposes);
        $result['services'] = array_values($services);
        $dpo = self::str($input['dpo'] ?? '', 254);
        if ($dpo !== '') {
            if (!preg_match('/^[a-z0-9._+-]+@[a-z0-9.-]+\.[a-z]{2,}$/iD', $dpo)) {
                throw new HttpError(400, 'Adresse publique du DPO invalide.');
            }
            $result['dpo'] = $dpo;
        }
        $appearance = self::appearance($input['appearance'] ?? []);
        if ($appearance) {
            $result['appearance'] = $appearance;
        }
        return $result;
    }

    private static function validateService(array $row, array $purposes): array
    {
        $kind = $row['kind'] ?? '';
        $status = $row['status'] ?? '';
        $purpose = self::str($row['purpose'] ?? '', 60, true);
        $enabled = ($row['enabled'] ?? false) === true;
        if (!in_array($kind, self::KINDS, true) || !in_array($status, self::STATUSES, true) || (!isset($purposes[$purpose]) && $purpose !== 'necessary')) {
            throw new HttpError(400, 'Choisissez un type, un état et une finalité valides pour chaque service.');
        }
        if ($purpose === 'necessary' && ($enabled || $kind !== 'integration')) {
            throw new HttpError(400, 'Un service strictement nécessaire est une intégration manuelle déclarative.');
        }
        $url = self::str($row['url'] ?? '', 2048);
        if (in_array($kind, ['google', 'gtm'], true)) {
            $pattern = $kind === 'google' ? '/^(G|AW|GT|DC)-[A-Z0-9]+$/D' : '/^GTM-[A-Z0-9]+$/D';
            if (($enabled || $url !== '') && !preg_match($pattern, $url)) {
                throw new HttpError(400, 'Identifiant Google ou GTM invalide.');
            }
        } elseif ($url !== '' || ($enabled && $kind !== 'integration')) {
            self::url($url);
        }
        $target = self::str($row['target'] ?? '', 100);
        if ($kind === 'iframe' && ($enabled || $target !== '') && !preg_match('/^[A-Za-z][\w-]*$/D', $target)) {
            throw new HttpError(400, 'Indiquez l’ID HTML du conteneur de l’iframe.');
        }
        $cleanup = [];
        foreach (self::list($row['cleanup'] ?? [], 30) as $value) {
            if (!preg_match('/^(cookie|localStorage|sessionStorage):[A-Za-z0-9_.$-]+$/D', self::str($value, 160))) {
                throw new HttpError(400, 'Indiquez le type et le nom exact de chaque traceur à effacer.');
            }
            $cleanup[] = $value;
        }
        $result = ['id' => self::str($row['id'] ?? '', 60, true), 'name' => self::str($row['name'] ?? '', 200, true),
            'controller' => self::str($row['controller'] ?? '', 200, true), 'purpose' => $purpose, 'kind' => $kind,
            'status' => $status, 'note' => self::str($row['note'] ?? '', 2000), 'url' => $url, 'target' => $target,
            'cleanup' => array_values(array_unique($cleanup)), 'enabled' => $enabled];
        $code = self::str($row['code'] ?? '', 60);
        if ($code !== '') {
            if (!preg_match('/^[a-z0-9][a-z0-9_-]*$/D', $code)) {
                throw new HttpError(400, 'Identifiant technique invalide.');
            }
            $result['code'] = $code;
        }
        foreach (['summary', 'website', 'policy'] as $field) {
            $value = $field === 'summary' ? self::str($row[$field] ?? '', 200) : self::link($row[$field] ?? '');
            if ($value !== '') {
                $result[$field] = $value;
            }
        }
        foreach (self::list($row['trackers'] ?? [], 30) as $tracker) {
            $name = self::str($tracker['name'] ?? '', 150, true);
            $domain = self::str($tracker['domain'] ?? '', 253);
            $duration = self::str($tracker['duration'] ?? '', 120);
            if ($domain !== '' && !preg_match('/^\.?[a-z0-9]+(?:[.-][a-z0-9]+)*$/iD', $domain)) {
                throw new HttpError(400, 'Indiquez un domaine de traceur sans protocole ni chemin.');
            }
            $result['trackers'][] = compact('name', 'domain', 'duration');
        }
        return $result;
    }

    public static function analytics(mixed $input, array $existing): array
    {
        $rows = [];
        foreach ($existing as $row) {
            $rows[$row['date'] . ':' . $row['appareil']] = $row;
        }
        $incoming = [];
        foreach (self::list($input, 1000) as $row) {
            $day = self::str($row['date'] ?? '', 10);
            $device = $row['appareil'] ?? '';
            if (!preg_match('/^(\d{4})-(\d{2})-(\d{2})$/D', $day, $match) ||
                !checkdate((int) $match[2], (int) $match[3], (int) $match[1]) || !in_array($device, self::DEVICES, true)) {
                throw new HttpError(400, 'Indiquez une date et un appareil valides.');
            }
            foreach (self::COUNTS as $field) {
                if (!is_int($row[$field] ?? null) || $row[$field] < 0 || $row[$field] > 1_000_000_000) {
                    throw new HttpError(400, 'Les compteurs doivent être des entiers positifs ou nuls.');
                }
            }
            $key = $day . ':' . $device;
            if (isset($incoming[$key]) || $row['acceptations'] + $row['partiels'] + $row['refus'] > $row['affichages']) {
                throw new HttpError(400, 'Doublon ou nombre de décisions supérieur aux affichages pour le ' . $day . '.');
            }
            $incoming[$key] = true;
            $rows[$key] = array_intersect_key($row, array_flip(['date', 'appareil', ...self::COUNTS]));
        }
        if (!$incoming || count($rows) > 5000) {
            throw new HttpError(400, 'Importez de 1 à 1 000 lignes par lot, dans la limite de 5 000 lignes par projet.');
        }
        foreach ($rows as $row) {
            if ($row['appareil'] !== 'global' && isset($rows[$row['date'] . ':global'])) {
                throw new HttpError(400, 'Choisissez une ligne globale ou une ventilation par appareil pour le ' . $row['date'] . '.');
            }
        }
        ksort($rows);
        return array_values($rows);
    }
}
