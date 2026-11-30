// Catalogue des services courants pour l’inventaire assisté.
// Les durées et responsables sont indicatifs : vérifiez-les dans la documentation de chaque partenaire avant publication.
// hosts : domaine (et sous-domaines), éventuellement suivi d’un début de chemin. cookies : nom exact, ou préfixe terminé par *.
const GOOGLE_POLICY = 'https://policies.google.com/privacy';
export const catalog = [
  { id: 'google-analytics', summary: 'Nous aide à mesurer notre audience', name: 'Google Analytics 4', controller: 'Google Ireland Limited', purpose: 'analytics', kind: 'google', signature: 'google-tag',
    aliases: ['google analytics', 'ga4'], hosts: ['google-analytics.com', 'analytics.google.com', 'googletagmanager.com/gtag'],
    cookies: ['_ga', '_ga_*', '_gid'], trackers: [['_ga', '2 ans'], ['_ga_<ID>', '2 ans']], website: 'https://marketingplatform.google.com/about/analytics/', policy: GOOGLE_POLICY },
  { id: 'google-ads', summary: 'Mesure les performances des campagnes Google', name: 'Google Advertising Products', controller: 'Google Ireland Limited', purpose: 'marketing', kind: 'google', signature: 'google-ads',
    aliases: ['google ads', 'adwords', 'doubleclick', 'google advertising'], hosts: ['googleadservices.com', 'doubleclick.net', 'googlesyndication.com'],
    cookies: ['_gcl_au', '_gcl_aw', '_gcl_dc', 'IDE', 'test_cookie'], trackers: [['_gcl_au', '90 jours']], website: 'https://ads.google.com/', policy: GOOGLE_POLICY },
  { id: 'google-tag-manager', summary: 'Gestionnaire des balises du site', name: 'Google Tag Manager', controller: 'Google Ireland Limited', purpose: 'analytics', kind: 'gtm', signature: 'gtm',
    aliases: ['tag manager', 'gtm'], hosts: ['googletagmanager.com/gtm'], cookies: [],
    note: 'Le conteneur ne dépose pas de cookie lui-même : déclarez aussi chaque balise qu’il contient.', policy: GOOGLE_POLICY },
  { id: 'meta-pixel', summary: 'Identifie les visiteurs venant de Facebook et Instagram', name: 'Facebook Pixel (Meta)', controller: 'Meta Platforms Ireland Limited', purpose: 'marketing', kind: 'script', signature: 'meta-pixel',
    aliases: ['meta pixel', 'facebook'], hosts: ['connect.facebook.net', 'facebook.com/tr'], cookies: ['_fbp', '_fbc', 'fr'], trackers: [['_fbp', '90 jours']],
    website: 'https://www.facebook.com/business/tools/meta-pixel', policy: 'https://www.facebook.com/privacy/policy/' },
  { id: 'hotjar', summary: 'Analyse la navigation et recueille des avis', name: 'Hotjar', controller: 'Hotjar Ltd', purpose: 'analytics', kind: 'script', signature: 'hotjar',
    aliases: ['hotjar'], hosts: ['hotjar.com', 'hotjar.io'], cookies: ['_hj*'], trackers: [['_hjSessionUser_<ID>', '1 an'], ['_hjSession_<ID>', '30 minutes']],
    website: 'https://www.hotjar.com/', policy: 'https://www.hotjar.com/legal/policies/privacy/' },
  { id: 'microsoft-clarity', summary: 'Analyse votre comportement sur ce site', name: 'Microsoft Clarity', controller: 'Microsoft Ireland Operations Limited', purpose: 'analytics', kind: 'integration', signature: 'clarity',
    aliases: ['clarity'], hosts: ['clarity.ms'], cookies: ['_clck', '_clsk', 'CLID'], trackers: [['_clck', '1 an'], ['_clsk', '1 jour']],
    note: 'Utilisez l’API de consentement Clarity : intégration manuelle.', website: 'https://clarity.microsoft.com/', policy: 'https://privacy.microsoft.com/fr-fr/privacystatement' },
  { id: 'microsoft-ads', summary: 'Mesure les performances des campagnes Microsoft', name: 'Microsoft Advertising (UET)', controller: 'Microsoft Ireland Operations Limited', purpose: 'marketing', kind: 'integration',
    aliases: ['bing', 'uet', 'microsoft advertising'], hosts: ['bat.bing.com', 'bat.bing.net'], cookies: ['_uetsid', '_uetvid', 'MUID'],
    trackers: [['_uetsid', '1 jour'], ['_uetvid', '13 mois']], website: 'https://ads.microsoft.com/', policy: 'https://privacy.microsoft.com/fr-fr/privacystatement' },
  { id: 'tiktok-pixel', summary: 'Mesure les performances des campagnes TikTok', name: 'TikTok Pixel', controller: 'TikTok Technology Limited', purpose: 'marketing', kind: 'script',
    aliases: ['tiktok'], hosts: ['analytics.tiktok.com'], cookies: ['_ttp', '_tt_enable_cookie'], website: 'https://ads.tiktok.com/', policy: 'https://www.tiktok.com/legal/page/eea/privacy-policy/fr' },
  { id: 'linkedin-insight', summary: 'Mesure les performances des campagnes LinkedIn', name: 'LinkedIn Insight Tag', controller: 'LinkedIn Ireland Unlimited Company', purpose: 'marketing', kind: 'script',
    aliases: ['linkedin'], hosts: ['snap.licdn.com', 'px.ads.linkedin.com'], cookies: ['li_*', 'bcookie', 'lidc', 'UserMatchHistory', 'AnalyticsSyncHistory'],
    website: 'https://business.linkedin.com/', policy: 'https://www.linkedin.com/legal/privacy-policy' },
  { id: 'pinterest-tag', summary: 'Mesure les performances des campagnes Pinterest', name: 'Pinterest Tag', controller: 'Pinterest Europe Limited', purpose: 'marketing', kind: 'script',
    aliases: ['pinterest'], hosts: ['ct.pinterest.com', 's.pinimg.com'], cookies: ['_pin_unauth', '_pinterest_*'], website: 'https://business.pinterest.com/' },
  { id: 'criteo', summary: 'Affiche des publicités personnalisées', name: 'Criteo', controller: 'Criteo SA', purpose: 'marketing', kind: 'script',
    aliases: ['criteo'], hosts: ['criteo.net', 'criteo.com'], cookies: ['cto_bundle', 'cto_*'], website: 'https://www.criteo.com/fr/' },
  { id: 'brevo', summary: 'E-mail et automatisation du marketing', name: 'Brevo (suivi marketing)', controller: 'Brevo', purpose: 'marketing', kind: 'script',
    aliases: ['brevo', 'sendinblue'], hosts: ['sibautomation.com', 'brevo.com'], cookies: ['sib_cuid'], website: 'https://www.brevo.com/fr/' },
  { id: 'klaviyo', summary: 'E-mail et automatisation du marketing', name: 'Klaviyo', controller: 'Klaviyo', purpose: 'marketing', kind: 'script',
    aliases: ['klaviyo'], hosts: ['klaviyo.com'], cookies: ['__kla_id'], website: 'https://www.klaviyo.com/' },
  { id: 'contentsquare', summary: 'Analyse l’expérience de navigation', name: 'Contentsquare', controller: 'Contentsquare', purpose: 'analytics', kind: 'script',
    aliases: ['contentsquare'], hosts: ['contentsquare.net'], cookies: ['_cs_*'], website: 'https://contentsquare.com/fr-fr/' },
  { id: 'ab-tasty', summary: 'Teste des variantes de pages', name: 'AB Tasty', controller: 'AB Tasty', purpose: 'analytics', kind: 'script',
    aliases: ['ab tasty', 'abtasty'], hosts: ['abtasty.com'], cookies: ['ABTasty*'], website: 'https://www.abtasty.com/fr/' },
  { id: 'matomo', summary: 'Mesure l’audience du site', name: 'Matomo', controller: 'Votre organisation (hébergeur Matomo)', purpose: 'analytics', kind: 'script', signature: 'matomo',
    aliases: ['matomo', 'piwik'], hosts: ['matomo.cloud', 'innocraft.cloud'], cookies: ['_pk_*', 'mtm_*'], trackers: [['_pk_id.*', '13 mois'], ['_pk_ses.*', '30 minutes']],
    note: 'Matomo peut être exempté de consentement s’il est configuré selon les recommandations de la CNIL.', website: 'https://matomo.org/' },
  { id: 'youtube', summary: 'Affiche des vidéos YouTube', name: 'YouTube', controller: 'Google Ireland Limited', purpose: 'experience', kind: 'iframe',
    aliases: ['youtube'], hosts: ['youtube.com', 'youtube-nocookie.com', 'ytimg.com'], cookies: ['YSC', 'VISITOR_INFO1_LIVE', 'VISITOR_PRIVACY_METADATA'],
    note: 'Vidéos intégrées : chargez l’iframe après consentement (type Iframe).', website: 'https://www.youtube.com/', policy: GOOGLE_POLICY },
  { id: 'vimeo', summary: 'Affiche des vidéos Vimeo', name: 'Vimeo', controller: 'Vimeo.com, Inc.', purpose: 'experience', kind: 'iframe',
    aliases: ['vimeo'], hosts: ['player.vimeo.com', 'vimeocdn.com'], cookies: ['vuid'], website: 'https://vimeo.com/', policy: 'https://vimeo.com/privacy' },
  { id: 'google-maps', summary: 'Affiche des cartes interactives', name: 'Google Maps', controller: 'Google Ireland Limited', purpose: 'experience', kind: 'iframe',
    aliases: ['google maps', 'maps'], hosts: ['maps.googleapis.com', 'maps.gstatic.com', 'google.com/maps'], cookies: [], policy: GOOGLE_POLICY },
  { id: 'google-recaptcha', summary: 'Protège les formulaires contre les robots', name: 'Google reCAPTCHA', controller: 'Google Ireland Limited', purpose: 'experience', kind: 'integration',
    aliases: ['recaptcha'], hosts: ['recaptcha.net', 'google.com/recaptcha', 'gstatic.com/recaptcha'], cookies: ['_GRECAPTCHA'],
    note: 'Protection des formulaires : sa qualification (nécessaire ou non) doit être analysée avec le DPO.', policy: GOOGLE_POLICY },
  { id: 'google-fonts', summary: 'Polices d’écriture', name: 'Google Fonts', controller: 'Google Ireland Limited', purpose: 'experience', kind: 'integration',
    aliases: ['google fonts'], hosts: ['fonts.googleapis.com', 'fonts.gstatic.com'], cookies: [],
    note: 'Pas de cookie, mais l’adresse IP du visiteur est transmise à Google : préférez héberger les polices sur votre domaine.', policy: GOOGLE_POLICY },
  { id: 'trustpilot', summary: 'Affiche les avis clients', name: 'Trustpilot', controller: 'Trustpilot A/S', purpose: 'experience', kind: 'script',
    aliases: ['trustpilot'], hosts: ['widget.trustpilot.com', 'trustpilot.com'], cookies: [], website: 'https://fr.trustpilot.com/' },
  { id: 'zendesk', summary: 'Assistance et discussion en ligne', name: 'Zendesk (chat)', controller: 'Zendesk', purpose: 'experience', kind: 'script',
    aliases: ['zendesk', 'zopim'], hosts: ['zdassets.com', 'zopim.com', 'zendesk.com'], cookies: ['__zlcmid'], website: 'https://www.zendesk.fr/' },
  { id: 'intercom', summary: 'Discussion en ligne', name: 'Intercom', controller: 'Intercom', purpose: 'experience', kind: 'script',
    aliases: ['intercom'], hosts: ['intercom.io', 'intercomcdn.com'], cookies: ['intercom-*'], website: 'https://www.intercom.com/' },
  { id: 'new-relic', summary: 'Plateforme d’analyse de performance des API et de l’infrastructure', name: 'New Relic', controller: 'New Relic, Inc.', purpose: 'analytics', kind: 'integration',
    aliases: ['new relic', 'newrelic'], hosts: ['js-agent.newrelic.com', 'bam.nr-data.net', 'bam-cell.nr-data.net'], cookies: [], website: 'https://newrelic.com/',
    note: 'Mesure de performance du site : vérifiez avec le DPO si elle peut être exemptée de consentement.' },
  { id: 'wonderpush', summary: 'Envoi de notifications push sur les applications et sites web', name: 'WonderPush', controller: 'WonderPush', purpose: 'experience', kind: 'integration',
    aliases: ['wonderpush'], hosts: ['wonderpush.com'], cookies: [], website: 'https://www.wonderpush.com/' },
  { id: 'avis-verifies', summary: 'Recueillir les avis des utilisateurs', name: 'Avis Vérifiés', controller: 'Skeepers', purpose: 'experience', kind: 'integration',
    aliases: ['avis vérifiés', 'avis verifies', 'skeepers'], hosts: ['avis-verifies.com', 'skeepers.io'], cookies: [], website: 'https://www.avis-verifies.com/' },
  { id: 'axeptio', summary: 'Ancien outil de gestion du consentement', name: 'Axeptio (ancien outil de consentement)', controller: 'Axeptio', purpose: 'experience', kind: 'integration',
    aliases: ['axeptio'], hosts: ['axept.io'], cookies: ['axeptio_*'], note: 'À retirer du site lors du passage à Biscuit. Ajoutez ses cookies au nettoyage.' }
];

// Cookies techniques courants posés par le site lui-même (CMS, e-commerce, CDN). À qualifier : souvent strictement nécessaires.
const technical = ['PHPSESSID', 'JSESSIONID', 'form_key', 'mage-*', 'private_content_version', 'section_data_ids', 'X-Magento-Vary', 'store',
  'product_data_storage', 'recently_*', 'persistent_shopping_cart', 'login_redirect', '__cf_bm', 'cf_clearance', '__cfruid', 'wp-*', 'wordpress_*',
  'woocommerce_*', 'wp_woocommerce_*', 'XSRF-TOKEN', 'laravel_session', 'csrftoken', 'sessionid'];

const matchesCookie = (pattern, name) => pattern.endsWith('*') ? name.startsWith(pattern.slice(0, -1)) : pattern === name;
const matchesHost = (pattern, host, path = '/') => {
  const [domain, ...rest] = pattern.split('/');
  const prefix = rest.length ? '/' + rest.join('/') : '';
  return (host === domain || host.endsWith('.' + domain)) && (!prefix || path.startsWith(prefix));
};
const hostOf = url => { try { return new URL(url).hostname.toLowerCase(); } catch { return ''; } };
const plain = text => String(text ?? '').toLocaleLowerCase('fr').normalize('NFD').replace(/[̀-ͯ]/g, '');

/** Un service du catalogue est-il déjà déclaré dans le brouillon ? (nom, domaine de l’URL, traceurs, identifiant) */
function declaredService(entry, services) {
  return services.find(service => {
    const name = plain(service.name);
    if (entry.aliases.some(alias => name.includes(plain(alias)))) return true;
    if (service.code === entry.id) return true;
    const host = hostOf(service.url);
    if (host && entry.hosts.some(pattern => matchesHost(pattern.split('/')[0], host))) return true;
    return (service.trackers || []).some(tracker => entry.cookies.some(pattern => matchesCookie(pattern, tracker.name)));
  }) || null;
}

/**
 * Rapproche des relevés (exploration du site ou HAR) du catalogue et des services déclarés.
 * findings : { hosts: [{ host, example }], cookies: [{ name }], signatures: [{ kind, value }] }
 */
export function analyse(findings, services, siteHosts = []) {
  const results = new Map();
  const claimedHosts = new Set();
  const claimedCookies = new Set();
  const hit = entry => {
    if (!results.has(entry.id)) results.set(entry.id, { entry, hosts: new Set(), cookies: new Set(), ids: new Set() });
    return results.get(entry.id);
  };
  for (const { host, example = '' } of findings.hosts || []) {
    const path = example.slice(example.indexOf('/')) || '/';
    for (const entry of catalog) {
      if (entry.hosts.some(pattern => matchesHost(pattern, host, path))) { hit(entry).hosts.add(host); claimedHosts.add(host); }
    }
  }
  for (const { name } of findings.cookies || []) {
    for (const entry of catalog) {
      if (entry.cookies.some(pattern => matchesCookie(pattern, name))) { hit(entry).cookies.add(name); claimedCookies.add(name); }
    }
  }
  for (const { kind, value } of findings.signatures || []) {
    const entry = catalog.find(item => item.signature === kind);
    if (entry) hit(entry).ids.add(value);
  }
  const detected = [...results.values()].map(result => ({ ...result, hosts: [...result.hosts], cookies: [...result.cookies], ids: [...result.ids],
    declared: declaredService(result.entry, services) }));
  detected.sort((a, b) => Number(Boolean(a.declared)) - Number(Boolean(b.declared)) || a.entry.name.localeCompare(b.entry.name));
  const own = host => siteHosts.some(site => host === site || host.endsWith('.' + site) || site.endsWith('.' + host));
  const declaredHosts = services.map(service => hostOf(service.url)).filter(Boolean);
  const unknownHosts = (findings.hosts || []).filter(({ host }) => !claimedHosts.has(host) && !own(host))
    .map(item => ({ ...item, declared: declaredHosts.some(h => h === item.host || item.host.endsWith('.' + h)) }));
  const unclaimed = (findings.cookies || []).filter(({ name }) => !claimedCookies.has(name));
  const declaredCookies = services.flatMap(service => (service.trackers || []).map(t => t.name));
  return {
    detected, unknownHosts,
    technicalCookies: unclaimed.filter(({ name }) => technical.some(pattern => matchesCookie(pattern, name))),
    unknownCookies: unclaimed.filter(({ name }) => !technical.some(pattern => matchesCookie(pattern, name)))
      .map(item => ({ ...item, declared: declaredCookies.includes(item.name) }))
  };
}

/** Fiche de service pré-remplie à partir d’un élément du catalogue, à compléter puis activer. */
export function serviceFromCatalog(entry, ids, purposes) {
  const purpose = purposes.some(p => p.id === entry.purpose) ? entry.purpose : purposes[0]?.id;
  const id = ids.find(value => (entry.kind === 'gtm' ? /^GTM-/ : /^(G|AW|GT|DC)-/).test(value));
  return {
    id: crypto.randomUUID(), name: entry.name, controller: entry.controller, code: entry.id, purpose, kind: entry.kind,
    status: 'observé', enabled: false, url: ['google', 'gtm'].includes(entry.kind) && id ? id : '', target: '',
    summary: entry.summary || '', note: entry.note || '', website: entry.website || '', policy: entry.policy || '',
    trackers: (entry.trackers || entry.cookies.filter(c => !c.endsWith('*')).map(c => [c, ''])).map(([name, duration]) => ({ name, domain: '', duration })),
    cleanup: entry.cookies.filter(c => !c.endsWith('*')).map(c => 'cookie:' + c)
  };
}
