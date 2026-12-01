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
    public const LANGUAGES = ['fr' => 'Français', 'en' => 'English', 'de' => 'Deutsch', 'es' => 'Español', 'it' => 'Italiano', 'nl' => 'Nederlands'];
    /** Textes de bannière modifiables et longueur maximale. Les trois premiers sont toujours stockés. */
    private const BANNER = ['title' => 160, 'intro' => 800, 'necessary' => 800, 'necessaryTitle' => 160, 'necessarySubtitle' => 200, 'message' => 1200,
        'reject' => 40, 'accept' => 40, 'customize' => 40, 'save' => 60, 'close' => 40, 'policyLabel' => 80, 'dpoLabel' => 80,
        'checkAll' => 40, 'back' => 40, 'acceptAll' => 40, 'next' => 40, 'finish' => 40, 'googleTitle' => 160, 'googleIntro' => 800];
    /** Parties d’une configuration qu’on peut copier d’un projet à un autre. */
    public const COPY_PARTS = ['catalog' => ['purposes', 'services', 'google', 'googleStep', 'onlyUsedPurposes'], 'texts' => ['banner', 'theme', 'languages', 'translations'],
        'appearance' => ['appearance'], 'settings' => ['controller', 'policy', 'dpo']];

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
                'google' => array_combine(self::FLAGS, ['analytics', 'marketing', 'marketing', 'marketing']), 'services' => [], 'onlyUsedPurposes' => true,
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

    /**
     * Entrée du journal de recette envoyée par la bannière. Seuls l’identifiant masqué, le statut, les choix par
     * finalité, la version et la langue sont acceptés ; aucune adresse IP ni donnée du navigateur n’est enregistrée.
     */
    public static function logEntry(mixed $input, array $revision): array
    {
        if (!is_array($input) || !preg_match('/^[a-f0-9]{4}\*{4}[a-f0-9]{4}$/D', (string) ($input['visitor'] ?? ''))
            || !in_array($input['status'] ?? '', ['accepted', 'partial', 'refused'], true)) {
            throw new HttpError(400, 'Entrée de journal invalide.');
        }
        $purposes = array_column($revision['config']['purposes'], 'id');
        $choices = [];
        foreach (is_array($input['choices'] ?? null) ? $input['choices'] : [] as $id => $value) {
            if (in_array($id, $purposes, true) && is_bool($value)) {
                $choices[$id] = $value;
            }
        }
        foreach (['services', 'servicesAccepted', 'signals', 'signalsAccepted'] as $key) {
            if (is_int($input[$key] ?? null) && $input[$key] >= 0 && $input[$key] <= 500) {
                $choices['#' . $key] = $input[$key];
            }
        }
        $lang = is_string($input['lang'] ?? null) && preg_match('/^[a-z]{2}$/D', $input['lang']) ? $input['lang'] : '';
        return ['visitor' => $input['visitor'], 'status' => $input['status'], 'revision' => $revision['number'], 'lang' => $lang, 'choices' => $choices];
    }

    /** Fichiers de la bannière figés à chaque publication. */
    public static function sources(): array
    {
        return ['biscuit.js' => asset('runtime.js'), 'biscuit.css' => asset('biscuit.css')];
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
        $sources = self::sources();
        return ['number' => $number, 'publishedAt' => timestamp(), 'scope' => self::scope($draft), 'configHash' => self::hash($draft),
            'hashes' => array_map(static fn(string $content): string => hash('sha256', $content), $sources), 'config' => $draft, 'sources' => $sources];
    }

    /**
     * Empreinte de la portée du consentement : ce que le visiteur a accepté. Si elle change, le choix est redemandé.
     * Les couleurs et la mise en page n’en font pas partie. Les langues n’y entrent que lorsqu’elles sont configurées.
     */
    public static function scope(array $draft): string
    {
        $scope = array_intersect_key($draft, array_flip(['controller', 'policy', 'banner', 'purposes', 'google', 'googleStep', 'languages', 'translations']));
        $scope['services'] = array_map(static fn(array $s): array => array_intersect_key($s, array_flip([
            'id', 'name', 'controller', 'purpose', 'kind', 'url', 'target', 'note', 'cleanup', 'code', 'summary', 'website', 'policy', 'trackers',
        ])), self::visible($draft['services']));
        if (!empty($draft['onlyUsedPurposes'])) {
            $scope['onlyUsedPurposes'] = true;
            $active = array_column($scope['services'], 'purpose');
            $scope['purposes'] = array_values(array_filter($scope['purposes'], static fn(array $p): bool => in_array($p['id'], $active, true)));
        }
        return self::hash($scope);
    }

    /** Liste lisible des différences entre la dernière configuration publiée et le brouillon. */
    public static function changes(?array $published, array $draft): array
    {
        $changes = [];
        $add = static function (string $section, string $item, string $change, string $detail = '') use (&$changes): void {
            $changes[] = compact('section', 'item', 'change') + ($detail !== '' ? ['detail' => $detail] : []);
        };
        $old = $published ?? [];
        $settings = ['site' => 'Nom du projet', 'controller' => 'Responsable de traitement', 'policy' => 'Politique de confidentialité',
            'dpo' => 'Contact du DPO', 'origins' => 'Origines autorisées', 'theme' => 'Thème de la bannière', 'languages' => 'Langues'];
        foreach ($settings as $key => $label) {
            if (($old[$key] ?? null) != ($draft[$key] ?? null)) {
                $add('Paramètres', $label, 'modifié');
            }
        }
        $texts = ['title' => 'Titre', 'message' => 'Message principal', 'intro' => 'Message complémentaire', 'reject' => 'Bouton « refuser »',
            'accept' => 'Bouton « accepter »', 'customize' => 'Bouton « personnaliser »', 'save' => 'Bouton « enregistrer »', 'close' => 'Bouton « fermer »',
            'policyLabel' => 'Lien politique', 'dpoLabel' => 'Lien DPO', 'necessaryTitle' => 'Titre de la section nécessaire',
            'necessarySubtitle' => 'Sous-titre de la section nécessaire', 'necessary' => 'Description de la section nécessaire'];
        $texts += ['checkAll' => 'Bouton « tout cocher »', 'back' => 'Bouton « retour »', 'acceptAll' => 'Bouton « j’accepte tout »', 'next' => 'Bouton « suivant »',
            'finish' => 'Bouton « terminer »', 'googleTitle' => 'Titre de l’étape Google', 'googleIntro' => 'Texte de l’étape Google'];
        foreach ($texts as $key => $label) {
            if (($old['banner'][$key] ?? '') !== ($draft['banner'][$key] ?? '')) {
                $add('Textes', $label, 'modifié');
            }
        }
        $byId = static fn(array $list): array => array_column($list, null, 'id');
        foreach ([['Finalités', 'purposes', ['name' => 'nom', 'description' => 'description', 'byService' => 'choix par partenaire']],
            ['Services', 'services', ['name' => 'nom', 'controller' => 'responsable', 'purpose' => 'finalité', 'kind' => 'type', 'url' => 'URL ou identifiant',
                'target' => 'conteneur', 'enabled' => 'activation', 'status' => 'inventaire', 'code' => 'identifiant technique', 'summary' => 'description courte',
                'note' => 'description', 'website' => 'site du partenaire', 'policy' => 'politique du partenaire', 'trackers' => 'traceurs', 'cleanup' => 'nettoyage', 'icon' => 'icône']]]
            as [$section, $key, $fields]) {
            $before = $byId($old[$key] ?? []);
            $after = $byId($draft[$key] ?? []);
            foreach ($after as $id => $item) {
                if (!isset($before[$id])) {
                    $add($section, $item['name'], 'ajouté');
                    continue;
                }
                $diff = array_values(array_filter(array_keys($fields), static fn(string $f): bool => ($before[$id][$f] ?? null) != ($item[$f] ?? null)));
                if ($diff) {
                    $add($section, $item['name'], 'modifié', implode(', ', array_map(static fn(string $f): string => $fields[$f], $diff)));
                }
            }
            foreach (array_diff_key($before, $after) as $item) {
                $add($section, $item['name'], 'supprimé');
            }
        }
        if (($old['googleStep'] ?? false) !== ($draft['googleStep'] ?? false)) {
            $add('Consent Mode v2', 'Étape des signaux Google dans la bannière', !empty($draft['googleStep']) ? 'ajouté' : 'supprimé');
        }
        if (($old['testLog'] ?? false) !== ($draft['testLog'] ?? false)) {
            $add('Paramètres', 'Journal de recette des consentements', !empty($draft['testLog']) ? 'ajouté' : 'supprimé');
        }
        if (($old['onlyUsedPurposes'] ?? false) !== ($draft['onlyUsedPurposes'] ?? false)) {
            $add('Finalités', 'Affichage des finalités sans service actif', 'modifié');
        }
        foreach (self::FLAGS as $flag) {
            if (($old['google'][$flag] ?? '') !== ($draft['google'][$flag] ?? '')) {
                $add('Consent Mode v2', $flag, 'modifié');
            }
        }
        foreach (array_unique([...array_keys($old['translations'] ?? []), ...array_keys($draft['translations'] ?? [])]) as $code) {
            $before = $old['translations'][$code] ?? null;
            $after = $draft['translations'][$code] ?? null;
            if ($before != $after) {
                $add('Traductions', self::LANGUAGES[$code] ?? $code, $before === null ? 'ajouté' : ($after === null ? 'supprimé' : 'modifié'));
            }
        }
        $appearance = array_unique([...array_keys($old['appearance'] ?? []), ...array_keys($draft['appearance'] ?? [])]);
        $changed = array_values(array_filter($appearance, static fn(string $k): bool => ($old['appearance'][$k] ?? null) !== ($draft['appearance'][$k] ?? null)));
        if ($changed) {
            $add('Apparence', count($changed) . ' réglage' . (count($changed) > 1 ? 's' : ''), 'modifié', implode(', ', $changed));
        }
        return $changes;
    }

    /** Recopie les parties choisies d’une configuration source dans une configuration cible (à valider ensuite). */
    public static function copy(array $source, array $target, array $parts): array
    {
        foreach ($parts as $part) {
            foreach (self::COPY_PARTS[$part] ?? [] as $key) {
                if (array_key_exists($key, $source)) {
                    $target[$key] = $source[$key];
                } else {
                    unset($target[$key]);
                }
            }
        }
        return $target;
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
        foreach (['light', 'dark', 'bgLight', 'textLight', 'accentLight', 'bgDark', 'textDark', 'accentDark', 'buttonTextLight', 'buttonTextDark', 'acceptHover'] as $key) {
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
            'reopenStyle' => ['label', 'icon'], 'position' => ['bottom-right', 'bottom-left', 'bottom-center', 'center', 'top-center'],
            'logoPosition' => ['right', 'left', 'top', 'top-center', 'bottom'], 'flow' => ['single', 'steps']] as $key => $allowed) {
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
        // Voile sombre derrière la fenêtre centrée : la page reste visible, le choix reste libre.
        if (in_array($input['backdrop'] ?? false, [true, 'on', 'true'], true)) {
            $result['backdrop'] = true;
        }
        foreach (['radius' => [0, 28], 'padding' => [10, 24], 'panelRadius' => [0, 28], 'width' => [320, 640], 'logoHeight' => [20, 96]] as $key => [$min, $max]) {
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
        $banner = self::bannerTexts($input['banner'] ?? [], true);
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
        // Étape dédiée aux signaux Google dans la bannière : le visiteur choisit chaque signal.
        if (($input['googleStep'] ?? false) === true) {
            $result['googleStep'] = true;
        }
        if (($input['onlyUsedPurposes'] ?? false) === true) {
            $result['onlyUsedPurposes'] = true;
        }
        // Journal de recette : n’a d’effet que pour un projet Test (contrôlé à la publication et à la réception).
        if (($input['testLog'] ?? false) === true) {
            $result['testLog'] = true;
        }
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
        $languages = [];
        foreach (self::list($input['languages'] ?? [], count(self::LANGUAGES)) as $code) {
            if (!is_string($code) || !isset(self::LANGUAGES[$code]) || in_array($code, $languages, true)) {
                throw new HttpError(400, 'Langue inconnue ou en double.');
            }
            $languages[] = $code;
        }
        if ($languages && $languages !== ['fr']) {
            $result['languages'] = $languages;
        }
        // Traductions des langues secondaires : seuls les textes renseignés sont conservés, la bannière complète le reste.
        $translations = [];
        foreach (array_slice($languages, 1) as $code) {
            $source = $input['translations'][$code] ?? [];
            if (!is_array($source)) {
                throw new HttpError(400, 'Traduction invalide.');
            }
            $entry = [];
            if ($texts = self::bannerTexts(is_array($source['banner'] ?? null) ? $source['banner'] : [], false)) {
                $entry['banner'] = $texts;
            }
            foreach ($purposes as $id => $purpose) {
                $item = $source['purposes'][$id] ?? [];
                $translated = array_filter(['name' => self::str($item['name'] ?? '', 100), 'description' => self::str($item['description'] ?? '', 600)],
                    static fn(string $value): bool => $value !== '');
                if ($translated) {
                    $entry['purposes'][$id] = $translated;
                }
            }
            if (($label = self::str($source['label'] ?? '', 60)) !== '') {
                $entry['label'] = $label;
            }
            if ($entry) {
                $translations[$code] = $entry;
            }
        }
        if ($translations) {
            $result['translations'] = $translations;
        }
        return $result;
    }

    private static function bannerTexts(mixed $input, bool $required): array
    {
        if (!is_array($input)) {
            throw new HttpError(400, 'Textes de bannière invalides.');
        }
        $texts = [];
        foreach (self::BANNER as $field => $limit) {
            $text = self::str($input[$field] ?? '', $limit);
            if ($text !== '' || ($required && in_array($field, ['title', 'intro', 'necessary'], true))) {
                $texts[$field] = $text;
            }
        }
        return $texts;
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
        foreach (['summary', 'website', 'policy', 'icon'] as $field) {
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
