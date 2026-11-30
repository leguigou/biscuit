import { cases, csvHeader, deviceLabels, parseCsv, pct, rowsInPeriod, summarizeHar, totals } from './reports.js';

const app = document.querySelector('#app');
const editor = document.querySelector('#editor');
const toast = document.querySelector('#toast');
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const date = value => new Intl.DateTimeFormat('fr-FR', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Europe/Paris' }).format(new Date(value));
const kinds = { script: 'JavaScript / SDK', iframe: 'Iframe', pixel: 'Pixel', google: 'Balise Google', gtm: 'Google Tag Manager', integration: 'Intégration manuelle' };
const flags = { analytics_storage: 'Mesure d’audience', ad_storage: 'Stockage publicitaire', ad_user_data: 'Données publicitaires', ad_personalization: 'Publicité personnalisée' };
const serviceKey = service => service.code || service.id;
const pages = [
  ['home', 'Vue d’ensemble', '▦'], ['services', 'Services', '◫'], ['banner', 'Bannière', '▤'],
  ['style', 'Apparence', '◐'], ['integration', 'Intégration', '⌘'], ['google', 'Consent Mode v2', '◈'],
  ['analytics', 'Statistiques', '▥'], ['history', 'Historique', '◷'], ['audits', 'Preuves et audits', '▣'],
  ['updates', 'Mises à jour', '↻']
];
const number = new Intl.NumberFormat('fr-FR');
const preferenceSnippet = '<button type="button" data-biscuit-preferences>Gérer mes cookies</button>';
const embedSnippet = p => '<script defer src="' + state.base + '/biscuit.js" data-project="' + p.token + '"></script>';
let state;
let selected;
let page = 'home';
let integrationMode = 'html';
let period = 30;
let device = '';
let timer;
let updateInfo;
let updateTimer;
const project = () => state.projects.find(p => p.id === selected) || state.projects[0];
const endpoint = suffix => '/api/admin/projects/' + project().id + '/' + suffix;
const split = text => String(text).split(/[\n,]+/).map(v => v.trim()).filter(Boolean);
const option = (value, label, current) => '<option value="' + esc(value) + '"' + (value === current ? ' selected' : '') + '>' + esc(label) + '</option>';
const field = (label, name, value = '', attrs = '') => '<label>' + esc(label) + '<input name="' + name + '" value="' + esc(value) + '" ' + attrs + '></label>';
const area = (label, name, value = '', attrs = '') => '<label>' + esc(label) + '<textarea name="' + name + '" ' + attrs + '>' + esc(value) + '</textarea></label>';
const select = (label, name, options, current) => '<label>' + esc(label) + '<select name="' + name + '">' +
  options.map(([key, text]) => option(key, text, current)).join('') + '</select></label>';
const action = (label, id, className = 'btn') => '<button type="button" class="' + className + '" data-action="' + id + '">' + esc(label) + '</button>';
const link = (label, url) => '<a class="btn" href="' + esc(url) + '" target="_blank" rel="noopener">' + esc(label) + '</a>';
const brand = () => '<div class="brand"><span class="mark" aria-hidden="true"><i></i><i></i><i></i></span><div><strong>Biscuit</strong><small>Gestion du consentement</small></div></div>';
const errorBox = () => '<p class="form-error" role="alert" hidden></p>';
document.documentElement.dataset.theme = localStorage.getItem('biscuit.admin.theme') === 'light' ? 'light' : 'dark';

async function api(path, method = 'GET', payload) {
  const response = await fetch(path, { method, headers: payload ? { 'Content-Type': 'application/json' } : {}, body: payload ? JSON.stringify(payload) : undefined });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error);
  return data;
}
function flash(message) {
  clearTimeout(timer);
  toast.textContent = message;
  toast.hidden = false;
  timer = setTimeout(() => { toast.hidden = true; }, 3800);
}
function showError(form, err) {
  const box = form.querySelector('.form-error');
  box.textContent = err.message;
  box.hidden = false;
}
function withForm(form, submit) {
  form.addEventListener('submit', async event => {
    event.preventDefault();
    const button = form.querySelector('[type=submit]');
    button.disabled = true;
    form.querySelector('.form-error').hidden = true;
    try { await submit(new FormData(form)); }
    catch (error) { showError(form, error); }
    finally { button.disabled = false; }
  });
}
function login() {
  app.innerHTML = '<main class="login"><section class="card login-card">' + brand() +
    '<h1>Connexion</h1><p>Accédez au back-office Biscuit.</p><form id="login">' +
    field('Mot de passe', 'password', '', 'type="password" required autocomplete="current-password"') + errorBox() +
    '<button type="submit" class="btn primary">Se connecter</button></form></section></main>';
  withForm(document.querySelector('#login'), async data => { await api('/api/login', 'POST', { password: data.get('password') }); await start(); });
}
async function start() {
  try {
    state = await api('/api/admin/state');
    selected = project()?.id;
    render();
  } catch { login(); }
}
function replaceProject(updated) {
  const index = state.projects.findIndex(p => p.id === updated.id);
  if (index < 0) state.projects.push(updated);
  else state.projects[index] = updated;
  selected = updated.id;
}
async function save(config) {
  replaceProject(await api(endpoint('draft'), 'PUT', { config, expected: project().draftHash }));
  flash('Brouillon enregistré.');
}
function modal(title, inner, label, submit) {
  editor.innerHTML = '<form><div class="dialog-heading"><h2>' + esc(title) + '</h2><button type="button" class="btn small" aria-label="Fermer">×</button></div>' + inner +
    errorBox() + '<footer><button type="button" class="btn" data-cancel>Annuler</button><button class="btn primary" type="submit">' + esc(label) + '</button></footer></form>';
  editor.querySelector('.dialog-heading button').onclick = () => editor.close();
  editor.querySelector('[data-cancel]').onclick = () => editor.close();
  withForm(editor.querySelector('form'), async data => { await submit(data); editor.close(); render(); });
  editor.showModal();
}
function render() {
  clearTimeout(updateTimer);
  const navOffset = app.querySelector('.sidebar nav')?.scrollLeft || 0;
  const p = project();
  const latest = p?.revisions.at(-1);
  const name = pages.find(([key]) => key === page)[1];
  const content = { home, services, banner, style: appearance, integration, google, analytics, history, audits, updates };
  const canPublish = p && page !== 'updates';
  app.innerHTML = '<div class="shell"><aside class="sidebar">' + brand() + '<div class="project-title">PROJETS</div><div class="project-list">' +
    state.projects.map(item => '<button class="project' + (item.id === p?.id ? ' selected' : '') + '" data-project="' + item.id + '"' +
      (item.id === p?.id ? ' aria-current="true"' : '') + '><span class="project-dot ' + (item.environment === 'Production' ? 'prod' : '') +
      '"></span><span><strong>' + esc(item.name) + '</strong><small>' + esc(item.environment) + '</small></span></button>').join('') +
    action('+ Nouveau projet', 'new-project', 'add-project') + '</div><div class="project-title separator">ESPACE PROJET</div><nav>' +
    pages.filter(([key]) => p || ['home', 'updates'].includes(key)).map(([key, label, icon]) => '<button data-page="' + key + '"' + (key === page ? ' aria-current="page"' : '') +
      '><span aria-hidden="true">' + icon + '</span>' + esc(label) + '</button>').join('') +
    '</nav><div class="sidebar-footer">' + (state.demoEnabled ? '<a href="/demo" target="_blank" rel="noopener">Ouvrir la démo publique</a>' : '') +
    action('Déconnexion', 'logout', 'plain') + '</div></aside><div class="workspace"><header class="topbar"><div class="breadcrumb">' +
    (p && page !== 'updates' ? esc(p.name) + '<span> / </span>' : '') + esc(name) + '</div><div class="row">' +
    action(document.documentElement.dataset.theme === 'dark' ? 'Thème clair' : 'Thème sombre', 'theme', 'btn small') +
    (canPublish ? action('Publier', 'publish', 'btn primary small') : '') + '</div></header><main class="content">' +
    (p || page === 'updates' ? content[page](p, latest) : heading('Créez votre premier projet', 'Ajoutez le site qui accueillera votre bannière de consentement.') +
      '<section class="card">' + action('+ Nouveau projet', 'new-project', 'btn primary') + '</section>') + '</main></div></div>';
  app.querySelector('.sidebar nav').scrollLeft = navOffset;
  if (page === 'updates' && ['pending', 'running'].includes(updateInfo?.job?.status)) {
    updateTimer = setTimeout(() => loadUpdates(false), 3500);
  }
  const form = app.querySelector('[data-form]');
  if (form) withForm(form, async data => {
    const draft = structuredClone(project().draft);
    if (form.dataset.form === 'settings') {
      for (const key of ['site', 'controller', 'policy', 'dpo']) draft[key] = data.get(key);
      draft.origins = split(data.get('origins'));
    } else if (form.dataset.form === 'banner') {
      draft.theme = data.get('theme');
      draft.banner = Object.fromEntries(['title', 'intro', 'necessaryTitle', 'necessarySubtitle', 'necessary'].map(key => [key, data.get(key)]));
    } else if (form.dataset.form === 'appearance') {
      draft.appearance = Object.fromEntries(['light', 'dark', 'side', 'label'].map(key => [key, data.get(key)]));
      for (const key of ['radius', 'padding']) if (data.get(key) !== '') draft.appearance[key] = Number(data.get(key));
    } else for (const flag of Object.keys(flags)) draft.google[flag] = data.get(flag);
    await save(draft);
    render();
  });
  const filter = app.querySelector('#filter');
  if (filter) filter.oninput = () => {
    const query = filter.value.trim().toLocaleLowerCase('fr');
    for (const row of app.querySelectorAll('[data-filter]')) row.hidden = !row.dataset.filter.toLocaleLowerCase('fr').includes(query);
  };
  for (const item of app.querySelectorAll('[data-analytics-filter] select')) item.onchange = () => {
    if (item.name === 'period') period = Number(item.value);
    else device = item.value;
    render();
    app.querySelector('[data-analytics-filter] select[name="' + item.name + '"]').focus();
  };
}
function heading(title, detail, buttons = '') {
  return '<div class="page-heading"><div><h1>' + esc(title) + '</h1><p>' + esc(detail) + '</p></div><div class="row">' + buttons + '</div></div>';
}
function home(p, latest) {
  const embed = embedSnippet(p);
  return '<section class="hero"><div><span class="pill">' + esc(p.environment) + '</span><h1>' + esc(p.name) + '</h1><p>' +
    esc(p.draft.origins.join(' · ')) + '</p></div><div class="hero-status"><span class="pill">' +
    (latest ? 'Version ' + latest.number + ' publiée' : 'Brouillon') + '</span>' +
    link('Prévisualiser la bannière', '/preview?project=' + p.id) + '</div></section>' +
    '<div class="stats"><div class="card"><span>Services inventoriés</span><strong>' + p.draft.services.length +
    '</strong></div><div class="card"><span>Activés dans le brouillon</span><strong>' + p.draft.services.filter(s => s.enabled).length +
    '</strong></div><div class="card"><span>Audits et observations</span><strong>' + p.audits.length + '</strong></div></div>' +
    '<div class="home-grid"><section class="card"><h2>Intégration au site</h2><p>Le jeton public identifie le projet. Le script lit uniquement la dernière configuration publiée.</p>' +
    '<div class="copyrow"><code>' + esc(p.token) + '</code>' + action('Copier le jeton', 'copy-token', 'btn small') + '</div>' +
    '<pre>' + esc(embed) + '</pre>' + action('Copier le script', 'copy-embed', 'btn') + '</section>' +
    '<section class="card"><h2>Paramètres du projet</h2><form data-form="settings">' +
    field('Nom du projet', 'site', p.draft.site, 'required maxlength="200"') +
    field('Responsable de traitement', 'controller', p.draft.controller, 'required maxlength="200"') +
    field('Politique de confidentialité', 'policy', p.draft.policy, 'type="url"') +
    field('Adresse publique du DPO', 'dpo', p.draft.dpo, 'type="email" maxlength="254"') +
    area('Origines autorisées (une par ligne)', 'origins', p.draft.origins.join('\n'), 'required rows="2"') +
    errorBox() + '<button type="submit" class="btn primary">Enregistrer</button></form></section></div>';
}
function appearance(p) {
  const style = p.draft.appearance || {};
  return heading('Apparence', 'Personnalisez les boutons de consentement et le bouton permanent de la bannière.',
    action('Rétablir les valeurs par défaut', 'reset-appearance')) +
    '<div class="banner-grid"><section class="card frame-card"><iframe title="Aperçu interactif du style" src="/preview?project=' +
    p.id + '&amp;embedded=1"></iframe></section><section class="card"><h2>Couleurs des boutons</h2><form data-form="appearance">' +
    '<div class="form-grid">' +
    field('Thème clair', 'light', style.light, 'pattern="#[a-fA-F0-9]{6}" maxlength="7" placeholder="#5146a8"') +
    field('Thème sombre', 'dark', style.dark, 'pattern="#[a-fA-F0-9]{6}" maxlength="7" placeholder="#a2efd6"') +
    '</div><p>La même couleur s’applique à « Tout refuser » et « Tout accepter ». Le texte s’adapte au contraste.</p>' +
    '<h3>Bouton de réouverture</h3>' +
    field('Libellé', 'label', style.label, 'maxlength="60" placeholder="Gérer mes cookies"') +
    select('Position de la bannière et du bouton', 'side', [['right', 'En bas à droite'], ['left', 'En bas à gauche']], style.side || 'right') +
    '<div class="form-grid">' +
    field('Arrondi en pixels', 'radius', style.radius, 'type="number" min="0" max="28" placeholder="11"') +
    field('Marge intérieure verticale en pixels', 'padding', style.padding, 'type="number" min="10" max="24" placeholder="10"') +
    '</div>' + errorBox() + '<button class="btn primary" type="submit">Enregistrer et actualiser l’aperçu</button></form></section></div>';
}
function integration(p, latest) {
  const modes = { html: 'HTML', magento: 'Magento', gtm: 'Google Tag Manager' };
  const steps = {
    html: ['Insérez le script dans le document commun à toutes les pages.', 'Le script utilise le jeton du projet et les origines autorisées.'],
    magento: ['Ajoutez le script au thème ou au layout global de Magento.', 'Vérifiez la politique CSP, videz les caches concernés et testez l’accueil, la fiche produit, le compte et le paiement.'],
    gtm: ['Installez Biscuit dans le site en amont du conteneur géré par Biscuit.', 'Utilisez le type « Google Tag Manager » dans Services. Configurez les contrôles des balises et le modèle de consentement dans le conteneur.']
  };
  return heading('Intégration', 'Installez la bannière sur les origines autorisées du projet.') +
    '<div class="row switcher" aria-label="Mode d’intégration">' + Object.entries(modes).map(([key, label]) =>
      '<button class="btn' + (key === integrationMode ? ' primary' : '') + '" type="button" data-mode="' + key +
      '" aria-pressed="' + (key === integrationMode) + '">' + label + '</button>').join('') + '</div>' +
    '<div class="home-grid"><section class="card"><h2>Installer avec ' + modes[integrationMode] + '</h2><ol>' +
    steps[integrationMode].map(step => '<li>' + esc(step) + '</li>').join('') + '</ol><pre>' + esc(embedSnippet(p)) +
    '</pre>' + action('Copier le script', 'copy-embed') + '<h3>Ajouter un bouton dans le pied de page</h3><pre>' +
    esc(preferenceSnippet) + '</pre>' + action('Copier le bouton', 'copy-preferences') + '</section>' +
    '<section class="card"><h2>Configuration du projet</h2><p>' +
    (latest ? 'Dernière publication · Version ' + latest.number : 'Première publication requise pour servir la bannière.') +
    '</p><div class="copyrow"><code>' + esc(p.token) + '</code>' + action('Copier le jeton', 'copy-token', 'btn small') +
    '</div><h3>Origines du brouillon</h3><ul>' + p.draft.origins.map(value => '<li>' + esc(value) + '</li>').join('') +
    '</ul><button class="btn" type="button" data-page="home">Modifier les paramètres</button></section></div>';
}
function updates() {
  const info = updateInfo;
  if (!info) return heading('Mises à jour', 'Vérifiez les publications stables du dépôt configuré.') + '<p role="status">Chargement…</p>';
  const job = info.job;
  const busy = ['pending', 'running'].includes(job?.status);
  const labels = { pending: 'En attente du service de déploiement', running: 'Installation en cours', succeeded: 'Installée', failed: 'Échec de l’installation' };
  const release = info.release;
  return heading('Mises à jour', 'Consultez les versions stables et lancez leur installation depuis le back-office.',
    info.repository ? action('Vérifier GitHub', 'check-updates', 'btn primary') : '') +
    '<div class="home-grid"><section class="card"><h2>Version installée</h2><p><strong>' + esc(info.version) + '</strong></p><h3>Dépôt GitHub</h3><p>' +
    (info.repository ? esc(info.repository) : 'Définissez GITHUB_REPOSITORY dans le fichier .env.') +
    '</p><h3>Dernière vérification</h3><p>' +
    (release ? (info.available ? 'Version disponible · ' : 'Version stable · ') + esc(release.version) :
      info.checked ? 'Aucune publication stable trouvée.' : 'Vérification manuelle disponible.') + '</p>' +
    (release ? link('Voir la publication', release.url) : '') +
    '</section><section class="card"><h2>Installation</h2><p>' +
    (info.enabled ? 'La demande est traitée par le service de déploiement du serveur.' : 'Activez UPDATE_ENABLED et installez le service de déploiement pour lancer une mise à jour.') +
    '</p>' + (job ? '<p><strong>' + esc(job.tag) + ' · ' + esc(labels[job.status]) + '</strong></p><p>Demandée le ' + esc(date(job.requested_at)) + '</p>' : '') +
    (info.available && info.enabled && !busy ? action('Installer la version ' + release.version, 'queue-update', 'btn primary') : '') +
    (job?.status === 'failed' ? '<p>Les journaux du service de déploiement contiennent les détails.</p>' : '') + '</section></div>';
}
async function loadUpdates(check) {
  try {
    const previous = updateInfo;
    const next = await api('/api/admin/updates' + (check ? '?check=1' : ''));
    updateInfo = !check && previous?.checked && next.version === previous.version
      ? { ...next, release: previous.release, available: previous.available, checked: true } : next;
    if (page === 'updates') render();
  } catch (error) { if (page === 'updates') flash(error.message); }
}
function services(p) {
  const label = s => s.purpose === 'necessary' ? 'Strictement nécessaire' : p.draft.purposes.find(x => x.id === s.purpose)?.name || s.purpose;
  return heading('Services', 'Inventoriez les partenaires et associez chaque chargement à une finalité.', action('+ Ajouter un service', 'new-service', 'btn primary')) +
    '<section class="card table-card"><div class="table-toolbar"><label>Rechercher un service<input id="filter" type="search" placeholder="Nom, responsable, finalité…"></label></div>' +
    '<div class="overflow"><table><thead><tr><th>Service</th><th>Finalité</th><th>Type</th><th>Inventaire</th><th>Exécution</th><th></th></tr></thead><tbody>' +
    p.draft.services.map(s => '<tr data-filter="' + esc([s.name, s.code, s.controller, label(s), s.status].join(' ')) + '"><td><strong>' +
      esc(s.name) + '</strong><small>' + esc([s.controller, s.code].filter(Boolean).join(' · ')) + '</small></td><td>' + esc(label(s)) +
      '</td><td>' + esc(kinds[s.kind]) + '</td><td><span class="pill">' + esc(s.status) +
      '</span></td><td><span class="pill ' + (s.enabled ? 'on' : '') + '">' + (s.enabled ? 'Activé' : s.purpose === 'necessary' ? 'Déclaratif' : 'Inactif') +
      '</span></td><td><button class="btn small" data-service="' + esc(s.id) + '" aria-label="Modifier ' + esc(s.name) + '">Modifier</button></td></tr>').join('') +
    (!p.draft.services.length ? '<tr><td colspan="6">Aucun service dans ce projet.</td></tr>' : '') + '</tbody></table></div></section>';
}
function banner(p) {
  const cfg = p.draft.banner || {};
  return heading('Bannière', 'Le visiteur garde la main sur ses préférences à tout moment.',
    link('Ouvrir l’aperçu', '/preview?project=' + p.id)) + '<div class="banner-grid"><section class="card frame-card"><iframe title="Aperçu interactif de la bannière" src="/preview?project=' +
    p.id + '&amp;embedded=1"></iframe></section><section class="card"><h2>Texte et apparence</h2><form data-form="banner">' +
    select('Thème de la bannière', 'theme', [['auto','Selon le système'], ['light','Clair'], ['dark','Sombre']], p.draft.theme) +
    field('Titre', 'title', cfg.title, 'maxlength="160" placeholder="Vos choix de confidentialité"') +
    area('Message complémentaire', 'intro', cfg.intro, 'maxlength="800" rows="3"') +
    '<h3>Services strictement nécessaires</h3>' +
    field('Titre de la section', 'necessaryTitle', cfg.necessaryTitle, 'maxlength="160" placeholder="Fonctionnement du site"') +
    field('Sous-titre', 'necessarySubtitle', cfg.necessarySubtitle, 'maxlength="200"') +
    area('Fonctionnement du site', 'necessary', cfg.necessary, 'maxlength="800" rows="3"') + errorBox() +
    '<button class="btn primary" type="submit">Enregistrer et actualiser l’aperçu</button></form></section></div>' +
    '<section class="card purpose-list"><div class="section-heading"><h2>Finalités facultatives</h2>' + action('+ Ajouter une finalité', 'new-purpose') + '</div>' +
    p.draft.purposes.map(purpose => '<div><div><strong>' + esc(purpose.name) + '</strong><p>' + esc(purpose.description) +
      (purpose.byService ? ' <span class="pill">Choix par partenaire</span>' : '') +
      '</p></div><button class="btn small" data-purpose="' + esc(purpose.id) + '">Modifier</button></div>').join('') + '</section>';
}
function google(p) {
  const targets = [['', 'Toujours refusé'], ...p.draft.purposes.map(purpose => [purpose.id, 'Finalité · ' + purpose.name]),
    ...p.draft.services.filter(s => s.enabled && ['google', 'integration'].includes(s.kind))
      .map(s => ['service:' + serviceKey(s), 'Service · ' + s.name])];
  return heading('Google Consent Mode v2', 'Associez chaque signal à une finalité ou à un service. Pour une balise Google avec choix par partenaire, utilisez le service comme cible.') +
    '<section class="card"><div class="section-heading"><h2>Signaux Google</h2><span class="pill on">Mode basique</span></div><p>Les balises Google gérées par Biscuit sont chargées après autorisation de leur finalité.</p>' +
    '<form data-form="google"><div class="form-grid">' + Object.entries(flags).map(([flag, label]) =>
      select(label + ' · ' + flag, flag, targets, p.draft.google[flag])).join('') +
    '</div>' + errorBox() + '<button class="btn primary" type="submit">Enregistrer les signaux</button></form></section>' +
    '<section class="card spaced"><h2>Conteneur Google Tag Manager</h2><p>Configurez un modèle de consentement GTM et les vérifications de chaque balise. Biscuit produit l’événement <code>biscuit_consent</code> et les états <code>biscuitConsent</code>, <code>biscuitPurposes</code> et <code>biscuitServices</code> dans la couche de données.</p>' +
    link('Documentation Google', 'https://developers.google.com/tag-platform/tag-manager/templates/consent-apis') + '</section>';
}
function history(p) {
  return heading('Historique', 'Chaque publication archive la configuration, le JavaScript et la feuille de style mis à disposition.') +
    '<section class="card">' + (p.revisions.length ? p.revisions.slice().reverse().map(r =>
      '<div class="entry"><div class="section-heading"><h2>Version ' + r.number + '</h2><a class="btn small" href="' +
      endpoint('history/' + r.number) + '">Exporter la version</a></div><p>' + esc(date(r.publishedAt)) + '</p><dl class="hashes"><dt>Configuration SHA-256</dt><dd>' +
      esc(r.configHash) + '</dd><dt>JavaScript SHA-256</dt><dd>' + esc(r.hashes['biscuit.js']) +
      '</dd><dt>CSS SHA-256</dt><dd>' + esc(r.hashes['biscuit.css']) + '</dd></dl></div>').join('') : '<p>Aucune publication pour ce projet.</p>') + '</section>';
}
function analytics(p) {
  const rows = rowsInPeriod(p.analytics || [], period, device);
  const { affichages, acceptations, partiels, refus } = totals(rows);
  const choices = acceptations + partiels + refus;
  const metrics = [
    ['Affichages', number.format(affichages)],
    ['Interaction', pct(choices, affichages)],
    ['Consentement', pct(acceptations + partiels, choices)],
    ['Opt-in', pct(acceptations + partiels, affichages)]
  ];
  const byDay = Map.groupBy(rows, row => row.date);
  const daily = [...byDay].map(([day, entries]) => ({ day, ...totals(entries) })).sort((a, b) => b.day.localeCompare(a.day));
  const byDevice = [...Map.groupBy(rows, row => row.appareil)].map(([key, entries]) => ({ device: key, ...totals(entries) }));
  const filters = '<div class="row switcher" data-analytics-filter>' +
    select('Période', 'period', [[7,'7 derniers jours'], [30,'30 derniers jours'], [90,'90 derniers jours'], [0,'Toutes les dates']], period) +
    select('Appareil', 'device', [['', 'Tous les relevés'], ...Object.entries(deviceLabels)], device) + '</div>';
  return heading('Statistiques', 'Consultez les compteurs agrégés importés pour ce projet.',
    action('Importer un CSV', 'import-analytics', 'btn primary') +
    '<a class="btn" href="' + endpoint('analytics') + '">Exporter tous les relevés</a>') + filters +
    (!rows.length ? '<section class="card"><p>Aucun relevé pour cette période et cet appareil.</p></section>' :
      '<div class="stats metrics">' + metrics.map(([name, value]) =>
        '<div class="card"><span>' + name + '</span><strong>' + value + '</strong></div>').join('') + '</div>' +
      '<div class="home-grid"><section class="card"><h2>Répartition des décisions</h2>' +
      [['Acceptations', acceptations], ['Acceptations partielles', partiels], ['Refus', refus]].map(([name, value]) =>
        '<div class="report-bar"><span>' + name + '</span><strong>' + number.format(value) + '</strong><meter aria-label="' + name +
        '" min="0" max="' + Math.max(1, choices) + '" value="' + value + '"></meter></div>').join('') + '</section>' +
      '<section class="card"><h2>Opt-in par appareil</h2>' + byDevice.map(row =>
        '<div class="report-bar"><span>' + deviceLabels[row.device] + '</span><strong>' + pct(row.acceptations + row.partiels, row.affichages) +
        '</strong><meter aria-label="' + deviceLabels[row.device] + '" min="0" max="' + Math.max(1, row.affichages) +
        '" value="' + (row.acceptations + row.partiels) + '"></meter></div>').join('') + '</section></div>' +
      '<details class="card spaced"><summary>Voir le détail quotidien</summary><div class="overflow"><table><thead><tr><th>Date</th><th>Affichages</th>' +
      '<th>Acceptations</th><th>Partielles</th><th>Refus</th><th>Opt-in</th></tr></thead><tbody>' + daily.map(row =>
        '<tr><td>' + esc(row.day) + '</td>' + [row.affichages, row.acceptations, row.partiels, row.refus].map(value =>
          '<td>' + number.format(value) + '</td>').join('') + '<td>' + pct(row.acceptations + row.partiels, row.affichages) + '</td></tr>').join('') +
      '</tbody></table></div></details><p class="spaced">Interaction = décisions ÷ affichages. Consentement = acceptations totales ou partielles ÷ décisions. Opt-in = acceptations totales ou partielles ÷ affichages.</p>');
}
function audits(p) {
  return heading('Preuves et audits', 'Documentez les contrôles et archivez des captures avec la version correspondante.',
    action('Analyser des fichiers HAR', 'import-har') + action('+ Ajouter une preuve', 'new-audit', 'btn primary') +
    '<a class="btn" href="' + endpoint('audits') + '">Exporter les audits</a>') +
    '<section class="card">' + (p.audits.length ? p.audits.map(a => '<details class="entry"><summary><strong>' +
      esc(a.title) + '</strong><span class="pill">' + esc(a.type) + '</span></summary><p>' + esc(date(a.date)) +
      (a.revision ? ' · Version ' + a.revision : '') + '</p><div class="audit-notes">' + esc(a.notes) + '</div>' +
      (a.attachment ? '<p><a href="' + endpoint('audits/' + a.id) + '">Télécharger la capture PNG</a></p><p class="digest">SHA-256 ' + esc(a.imageHash) + '</p>' : '') +
      '</details>').join('') : '<p>Aucune preuve enregistrée pour ce projet.</p>') + '</section>';
}
function importAnalytics() {
  modal('Importer des statistiques agrégées',
    '<p>Importez un CSV avec une ligne par jour et par appareil. Une ligne importée remplace le relevé de la même date et du même appareil.</p>' +
    '<pre>' + csvHeader + '\n2026-11-30;mobile;100;35;10;25</pre>' +
    '<p>Appareils admis. global, ordinateur, mobile, tablette, autre.</p>' +
    '<label>Fichier CSV<input type="file" name="file" accept=".csv,text/csv" required></label>',
    'Importer', async data => {
      const file = data.get('file');
      if (file.size > 1_000_000) throw new Error('Le fichier CSV doit faire moins de 1 Mo.');
      replaceProject(await api(endpoint('analytics'), 'POST', { rows: parseCsv(await file.text()) }));
      period = 0;
      device = '';
      flash('Statistiques importées.');
    });
}
function importHar() {
  modal('Analyser des captures réseau',
    '<p>Choisissez au moins un HAR exporté du navigateur. Biscuit analyse les fichiers localement et archive les domaines et compteurs par scénario.</p>' +
    field('Titre de l’audit', 'title', '', 'required maxlength="200"') +
    select('Version publiée', 'revision', [['', 'Brouillon ou observation externe'], ...project().revisions.map(r => [String(r.number), 'Version ' + r.number])]) +
    Object.entries(cases).map(([key, label]) =>
      '<label>' + label + '<input type="file" name="' + key + '" accept=".har,application/json"></label>').join(''),
    'Analyser et archiver', async data => {
      const notes = [];
      for (const [key, label] of Object.entries(cases)) {
        const file = data.get(key);
        if (!file.size) continue;
        const report = await summarizeHar(file);
        const lines = report.hosts.slice(0, 20).map(([host, count]) => '• ' + host + ' · ' + count);
        if (report.hosts.length > 20) lines.push('• ' + (report.hosts.length - 20) + ' autres domaines');
        notes.push(label + '\n' + report.count + ' requêtes vers ' + report.hosts.length + ' domaines. ' +
          report.google + ' requêtes vers des domaines Google de mesure, publicité ou balisage. ' +
          report.withCookies + ' réponses comportent un en-tête ou un champ cookie dans le HAR.\n' + lines.join('\n'));
      }
      if (!notes.length) throw new Error('Sélectionnez au moins une capture HAR.');
      notes.push('Les résultats dépendent des champs exportés par le navigateur. La présence d’un domaine ne détermine ni la finalité ni l’état exact des signaux de consentement.');
      replaceProject(await api(endpoint('audits'), 'POST', { title: data.get('title'), type: 'Analyse HAR',
        revision: data.get('revision'), notes: notes.join('\n\n') }));
      flash('Analyse HAR archivée.');
    });
}
function serviceEditor(id) {
  const draft = structuredClone(project().draft);
  const existing = draft.services.find(s => s.id === id);
  const s = existing || { id: crypto.randomUUID(), kind: 'script', status: 'configuré', cleanup: [] };
  modal(existing ? 'Modifier le service' : 'Ajouter un service',
    '<div class="form-grid">' + field('Nom du service', 'name', s.name, 'required maxlength="200"') +
    field('Responsable de traitement', 'controller', s.controller, 'required maxlength="200"') +
    field('Identifiant technique', 'code', s.code, 'maxlength="60" placeholder="' + esc(s.id) + '"') +
    select('Finalité', 'purpose', [...draft.purposes.map(p => [p.id, p.name]), ['necessary', 'Strictement nécessaire (information)']], s.purpose) +
    select('Type', 'kind', Object.entries(kinds), s.kind) +
    select('État de l’inventaire', 'status', ['configuré','observé','déclaré','à vérifier'].map(v => [v,v]), s.status) +
    field('URL ou identifiant Google / GTM', 'url', s.url, 'maxlength="2048"') +
    field('ID du conteneur (iframe)', 'target', s.target, 'maxlength="100"') + '</div>' +
    '<h3>Informations dans la bannière</h3><div class="form-grid">' +
    field('Site du partenaire', 'website', s.website, 'type="url" maxlength="2048"') +
    field('Politique de confidentialité du partenaire', 'policy', s.policy, 'type="url" maxlength="2048"') + '</div>' +
    field('Description courte', 'summary', s.summary, 'maxlength="200"') +
    area('Description publique du service', 'note', s.note, 'maxlength="2000" rows="3"') +
    area('Traceurs déclarés (nom | domaine | durée)', 'trackers', (s.trackers || []).map(t => [t.name, t.domain, t.duration].join(' | ')).join('\n'),
      'rows="3" placeholder="_ga | .exemple.fr | 13 mois"') +
    area('Traceurs propriétaires à effacer au retrait', 'cleanup', s.cleanup.join('\n'), 'rows="2" placeholder="cookie:_ga, localStorage:nom, sessionStorage:nom"') +
    '<label class="check"><input name="enabled" type="checkbox"' + (s.enabled ? ' checked' : '') + '> Activer après autorisation de la finalité</label>' +
    (existing ? '<label class="check remove"><input name="remove" type="checkbox"> Supprimer ce service du brouillon</label>' : ''),
    'Enregistrer', async data => {
      let updated;
      if (data.has('remove')) draft.services = draft.services.filter(item => item.id !== s.id);
      else {
        const trackers = String(data.get('trackers')).split('\n').filter(line => line.trim()).map(line => {
          const [name, domain = '', duration = '', ...extra] = line.split('|').map(value => value.trim());
          if (extra.length) throw new Error('Saisissez au plus trois champs par traceur, séparés par « | ».');
          return { name, domain, duration };
        });
        updated = { ...s, ...Object.fromEntries(data), code: data.get('code').trim(), enabled: data.has('enabled'), cleanup: split(data.get('cleanup')), trackers };
        if (updated.purpose === 'necessary') Object.assign(updated, { enabled: false, kind: 'integration', url: '', target: '' });
        if (existing) draft.services = draft.services.map(item => item.id === s.id ? updated : item);
        else draft.services.push(updated);
      }
      for (const flag of Object.keys(flags)) {
        if (draft.google[flag] === 'service:' + serviceKey(s)) {
          draft.google[flag] = updated?.enabled && ['google', 'integration'].includes(updated.kind) ? 'service:' + serviceKey(updated) : '';
        }
      }
      await save(draft);
    });
  const purpose = editor.querySelector('[name=purpose]');
  const enabled = editor.querySelector('[name=enabled]');
  const kind = editor.querySelector('[name=kind]');
  const sync = () => {
    const informational = purpose.value === 'necessary';
    enabled.disabled = kind.disabled = informational;
  };
  purpose.addEventListener('change', sync);
  sync();
}
function purposeEditor(id) {
  const draft = structuredClone(project().draft);
  const old = draft.purposes.find(p => p.id === id);
  const deletable = old && !draft.services.some(s => s.purpose === old.id) && !Object.values(draft.google).includes(old.id);
  modal(old ? 'Modifier la finalité' : 'Ajouter une finalité',
    field('Nom', 'name', old?.name, 'required maxlength="100"') +
    area('Description pour les visiteurs', 'description', old?.description, 'required maxlength="600" rows="3"') +
    '<label class="check"><input type="checkbox" name="byService"' + (old?.byService ? ' checked' : '') + '> Permettre le choix par partenaire dans cette finalité</label>' +
    (!old ? field('Identifiant pour l’intégration', 'id', '', 'required maxlength="60" pattern="[a-z0-9\\-]+" placeholder="publicite-contextuelle"') : '') +
    (deletable ? '<label class="check remove"><input type="checkbox" name="remove"> Supprimer cette finalité</label>' : ''),
    'Enregistrer', async data => {
      if (data.has('remove')) draft.purposes = draft.purposes.filter(p => p.id !== old.id);
      else {
        const value = { id: old?.id || data.get('id'), name: data.get('name'), description: data.get('description'), byService: data.has('byService') };
        if (old) draft.purposes = draft.purposes.map(p => p.id === old.id ? value : p);
        else draft.purposes.push(value);
      }
      await save(draft);
    });
}
function auditEditor() {
  modal('Ajouter une preuve', field('Titre', 'title', '', 'required maxlength="200"') +
    select('Type', 'type', ['Audit technique','Capture de bannière','Observation navigateur','Recette'].map(x => [x,x])) +
    select('Version publiée', 'revision', [['','Brouillon ou observation externe'], ...project().revisions.map(r => [String(r.number), 'Version ' + r.number])]) +
    area('Scénario, résultats et limites', 'notes', '', 'required maxlength="22000" rows="5"') +
    '<label>Capture PNG (facultatif, 1,8 Mo)<input type="file" name="image" accept="image/png"></label>', 'Archiver', async data => {
    let png;
    const image = data.get('image');
    if (image.size) {
      if (image.size > 1_800_000) throw new Error('La capture PNG dépasse 1,8 Mo.');
      png = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onerror = reject;
        reader.onload = () => resolve(String(reader.result).split(',')[1]);
        reader.readAsDataURL(image);
      });
    }
    replaceProject(await api(endpoint('audits'), 'POST', { ...Object.fromEntries(data), image: undefined, png }));
    flash('Preuve archivée.');
  });
}
app.addEventListener('click', async event => {
  const button = event.target.closest('button');
  if (!button) return;
  const { action: command, project: id, page: target, service, purpose } = button.dataset;
  if (id) { selected = id; page = 'home'; render(); return; }
  if (target) { page = target; render(); if (page === 'updates') await loadUpdates(false); return; }
  if (button.dataset.mode) { integrationMode = button.dataset.mode; render(); return; }
  if (service || command === 'new-service') return serviceEditor(service);
  if (purpose || command === 'new-purpose') return purposeEditor(purpose);
  if (command === 'new-audit') return auditEditor();
  if (command === 'check-updates') {
    button.disabled = true;
    await loadUpdates(true);
    button.disabled = false;
    return;
  }
  if (command === 'queue-update' && updateInfo?.available) {
    const { tag, version } = updateInfo.release;
    return modal('Installer la version ' + version,
      '<p>Le service de déploiement appliquera cette publication GitHub sur cette instance.</p>', 'Lancer la mise à jour', async () => {
        const status = await api('/api/admin/updates', 'POST', { tag });
        updateInfo = { ...updateInfo, ...status, release: updateInfo.release };
        flash('Mise à jour mise en file.');
      });
  }
  if (command === 'import-har') return importHar();
  if (command === 'import-analytics') return importAnalytics();
  if (command === 'reset-appearance') return modal('Rétablir l’apparence par défaut',
    '<p>Les couleurs, dimensions, libellé et position enregistrés dans le brouillon seront réinitialisés.</p>',
    'Rétablir', async () => {
      const draft = structuredClone(project().draft);
      delete draft.appearance;
      await save(draft);
    });
  if (command === 'new-project') return modal('Nouveau projet',
    field('Nom du projet', 'name', '', 'required maxlength="200"') +
    select('Environnement', 'environment', [['Test','Test'], ['Production','Production']], 'Test') +
    field('Origine du site', 'origin', '', 'required type="url" placeholder="https://test.example.com"'), 'Créer', async data => {
    replaceProject(await api('/api/admin/projects', 'POST', Object.fromEntries(data)));
    page = 'home';
    flash('Projet créé.');
  });
  if (command === 'publish') return modal('Publier la configuration', '<p>Le projet <strong>' + esc(project().name) +
    '</strong> servira cette configuration aux origines autorisées. La version précédente restera disponible dans l’historique.</p>',
  'Publier la version', async () => {
    replaceProject(await api(endpoint('publish'), 'POST', { expected: project().draftHash }));
    page = 'history';
    flash('Nouvelle version publiée.');
  });
  if (command === 'theme') {
    const theme = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
    document.documentElement.dataset.theme = theme;
    localStorage.setItem('biscuit.admin.theme', theme);
    render();
  }
  if (command === 'logout') {
    try { await api('/api/admin/logout', 'POST', {}); clearTimeout(updateTimer); updateInfo = null; page = 'home'; login(); }
    catch (error) { flash(error.message); }
  }
  if (command?.startsWith('copy-')) {
    const text = command === 'copy-token' ? project().token : command === 'copy-preferences' ? preferenceSnippet : embedSnippet(project());
    try { await navigator.clipboard.writeText(text); flash('Copié dans le presse-papiers.'); }
    catch { flash('Sélectionnez le texte à copier.'); }
  }
});
start();
