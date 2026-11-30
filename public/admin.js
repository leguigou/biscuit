import { cases, csvHeader, deviceLabels, parseCsv, pct, rowsInPeriod, summarizeHar, totals } from './reports.js';

const app = document.querySelector('#app');
const editor = document.querySelector('#editor');
const toast = document.querySelector('#toast');
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const date = value => new Intl.DateTimeFormat('fr-FR', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Europe/Paris' }).format(new Date(value));
const kinds = { script: 'JavaScript / SDK', iframe: 'Iframe', pixel: 'Pixel', google: 'Balise Google', gtm: 'Google Tag Manager', integration: 'Intégration manuelle' };
const flags = { analytics_storage: 'Mesure d’audience', ad_storage: 'Stockage publicitaire', ad_user_data: 'Données publicitaires', ad_personalization: 'Publicité personnalisée' };
const serviceKey = service => service.code || service.id;

/* Icônes SVG en trait, dessinées pour Biscuit (currentColor, aucune dépendance externe). */
const paths = {
  home: '<rect x="3" y="3" width="7" height="7" rx="1.6"/><rect x="14" y="3" width="7" height="7" rx="1.6"/><rect x="3" y="14" width="7" height="7" rx="1.6"/><rect x="14" y="14" width="7" height="7" rx="1.6"/>',
  services: '<path d="m12 3 9 5-9 5-9-5 9-5Z"/><path d="m3 13 9 5 9-5"/><path d="m3 17.5 9 5 9-5" opacity=".55"/>',
  banner: '<rect x="3" y="4" width="18" height="16" rx="2.5"/><path d="M3 14h18M7 17h4M14 17h3"/>',
  style: '<path d="M12 3a9 9 0 1 0 0 18c1.1 0 1.7-.9 1.7-1.8 0-.5-.2-.9-.5-1.2-.3-.3-.5-.7-.5-1.2 0-1 .8-1.8 1.8-1.8H16a5 5 0 0 0 5-5C21 6.4 17 3 12 3Z"/><circle cx="7.5" cy="11" r="1.2"/><circle cx="10" cy="7" r="1.2"/><circle cx="15" cy="7.5" r="1.2"/>',
  google: '<path d="M12 3 4.5 6v5.5c0 4.6 3.1 8.3 7.5 9.5 4.4-1.2 7.5-4.9 7.5-9.5V6L12 3Z"/><path d="m8.8 12 2.2 2.2 4.3-4.4"/>',
  integration: '<path d="m8 8-4 4 4 4M16 8l4 4-4 4M13.5 5l-3 14"/>',
  analytics: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
  history: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.2 2"/>',
  audits: '<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4V3h6v1M8.5 13l2.2 2.2 4.6-4.7"/>',
  updates: '<path d="M20 12a8 8 0 0 1-14.3 4.9M4 12a8 8 0 0 1 14.3-4.9"/><path d="M18.5 3v4.2h-4.2M5.5 21v-4.2h4.2"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  chevron: '<path d="m6 9 6 6 6-6"/>',
  logout: '<path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3M10 17l-5-5 5-5M5 12h11"/>',
  moon: '<path d="M20 14.5A8.5 8.5 0 1 1 9.5 4a7 7 0 0 0 10.5 10.5Z"/>',
  external: '<path d="M14 4h6v6M20 4l-9 9M18 14v4a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4"/>',
  copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>',
  upload: '<path d="M12 16V4M7 9l5-5 5 5M4 16v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2"/>',
  file: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8l-5-5Z"/><path d="M14 3v5h5"/>',
  x: '<path d="M6 6l12 12M18 6 6 18"/>',
  menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
  eye: '<path d="M2.5 12S6 5 12 5s9.5 7 9.5 7-3.5 7-9.5 7-9.5-7-9.5-7Z"/><circle cx="12" cy="12" r="3"/>',
  rocket: '<path d="M5 15c-1.5 1.5-2 5-2 5s3.5-.5 5-2M9 15l-3-3c1-4 4.5-8 12-9-1 7.5-5 11-9 12Z"/><circle cx="14.5" cy="9.5" r="1.6"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 7.5v.5"/>',
  download: '<path d="M12 4v12M7 11l5 5 5-5M4 20h16"/>',
  edit: '<path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16v4Z"/><path d="m13.5 6.5 4 4"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
  check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
  shield: '<path d="M12 3 4.5 6v5.5c0 4.6 3.1 8.3 7.5 9.5 4.4-1.2 7.5-4.9 7.5-9.5V6L12 3Z"/>',
  layers: '<path d="m12 3 9 5-9 5-9-5 9-5Z"/><path d="m3 13 9 5 9-5"/>',
  pipette: '<path d="m14.5 6.5 3 3M4 20l1.5-.5 9.5-9.5-3-3L2.5 16.5 2 18Z"/><path d="m13 5 1.8-1.8a2.5 2.5 0 0 1 3.5 0l1.5 1.5a2.5 2.5 0 0 1 0 3.5L18 10"/>'
};
const icon = (name, className = 'icon') => '<svg class="' + className + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' + (paths[name] || '') + '</svg>';

const pages = [
  ['home', 'Vue d’ensemble'], ['services', 'Services'], ['banner', 'Bannière'], ['style', 'Apparence'],
  ['google', 'Consent Mode v2'], ['integration', 'Intégration'], ['history', 'Historique'],
  ['analytics', 'Statistiques'], ['audits', 'Preuves et audits'], ['updates', 'Mises à jour']
];
const groups = [
  ['Pilotage', ['home']], ['Configuration', ['services', 'banner', 'style', 'google']],
  ['Déploiement', ['integration', 'history']], ['Suivi', ['analytics', 'audits']], ['Système', ['updates']]
];
const number = new Intl.NumberFormat('fr-FR');
const preferenceSnippet = '<a href="#biscuit-preferences">Gérer mes cookies</a>';
const embedSnippet = p => '<script defer src="' + state.base + '/biscuit.js" data-project="' + p.token + '"></script>';
const closedGroups = new Set();
let state;
let selected;
let page = 'home';
let integrationMode = 'html';
let period = 30;
let device = '';
let timer;
let updateInfo;
let updateTimer;
let uid = 0;
const project = () => state.projects.find(p => p.id === selected) || state.projects[0];
const endpoint = suffix => '/api/admin/projects/' + project().id + '/' + suffix;
const split = text => String(text).split(/[\n,]+/).map(v => v.trim()).filter(Boolean);
const option = (value, label, current) => '<option value="' + esc(value) + '"' + (String(value) === String(current ?? '') ? ' selected' : '') + '>' + esc(label) + '</option>';
const hint = text => text ? '<small class="hint">' + esc(text) + '</small>' : '';

/* ---------- Composants de formulaire ---------- */
const field = (label, name, value = '', attrs = '', help = '') => '<label class="field"><span class="field-label">' + esc(label) + '</span><input name="' + name + '" value="' + esc(value) + '" ' + attrs + '>' + hint(help) + '</label>';
const area = (label, name, value = '', attrs = '', help = '') => '<label class="field"><span class="field-label">' + esc(label) + '</span><textarea name="' + name + '" ' + attrs + '>' + esc(value) + '</textarea>' + hint(help) + '</label>';
const select = (label, name, options, current, help = '') => '<label class="field"><span class="field-label">' + esc(label) + '</span><span class="select"><select name="' + name + '">' +
  options.map(([key, text]) => option(key, text, current)).join('') + '</select>' + icon('chevron', 'icon select-caret') + '</span>' + hint(help) + '</label>';
/* Interrupteur accessible : case à cocher native avec role="switch". */
const toggle = (name, title, detail = '', checked = false, attrs = '', className = '') => '<label class="toggle ' + className + '"><input type="checkbox" role="switch" name="' + name + '"' +
  (checked ? ' checked' : '') + ' ' + attrs + '><span class="toggle-track" aria-hidden="true"><span class="toggle-thumb"></span></span><span class="toggle-text"><strong>' + esc(title) + '</strong>' +
  (detail ? '<small>' + esc(detail) + '</small>' : '') + '</span></label>';
/* Case à cocher stylisée (confirmation d’une action, choix multiples). */
const checkbox = (name, label, checked = false, className = '') => '<label class="checkbox ' + className + '"><input type="checkbox" name="' + name + '"' + (checked ? ' checked' : '') +
  '><span class="checkbox-box" aria-hidden="true">' + icon('check') + '</span><span>' + esc(label) + '</span></label>';
/* Boutons radio présentés en cartes, comme dans un sélecteur de réglage. */
const radioCards = (legend, name, options, current, className = '') => {
  const value = options.some(([key]) => key === current) ? current : options[0][0];
  return '<fieldset class="radio-cards ' + className + '"><legend class="field-label">' + esc(legend) + '</legend>' +
    options.map(([key, title, detail]) => '<label class="radio-card"><input type="radio" name="' + name + '" value="' + esc(key) + '"' + (key === value ? ' checked' : '') +
      '><span class="radio-dot" aria-hidden="true"></span><span class="radio-text"><strong>' + esc(title) + '</strong>' + (detail ? '<small>' + esc(detail) + '</small>' : '') +
      '</span></label>').join('') + '</fieldset>';
};
/* Contrôle segmenté (radios compacts). */
const segmented = (legend, name, options, current, attrs = '') => '<fieldset class="segmented" ' + attrs + '><legend class="visually-hidden">' + esc(legend) + '</legend>' +
  options.map(([value, label]) => '<label><input type="radio" name="' + name + '" value="' + esc(value) + '"' + (String(value) === String(current) ? ' checked' : '') +
    '><span>' + esc(label) + '</span></label>').join('') + '</fieldset>';
/* Zone de dépôt : l’input fichier natif recouvre la zone, le glisser-déposer reste natif et accessible. */
const dropzone = (name, title, detail, accept, required = false) => '<label class="dropzone"><input type="file" name="' + name + '" accept="' + esc(accept) + '"' + (required ? ' required' : '') +
  '><span class="dropzone-icon" aria-hidden="true">' + icon('upload') + '</span><span class="dropzone-text"><strong>' + esc(title) + '</strong><small>' + esc(detail) +
  '</small><small class="dropzone-file" aria-live="polite"></small></span></label>';
const colorField = (label, name, value, fallback) => '<div class="field"><span class="field-label">' + esc(label) + '</span><span class="color-field"><input type="color" value="' + esc(value || fallback) +
  '" data-color-for="' + name + '" aria-label="Nuancier · ' + esc(label) + '"><input name="' + name + '" value="' + esc(value) + '" pattern="#[a-fA-F0-9]{6}" maxlength="7" placeholder="' + esc(fallback) +
  '" aria-label="Code hexadécimal · ' + esc(label) + '"><button type="button" class="icon-btn pipette" data-eyedropper="' + name + '" title="Prélever une couleur à l’écran" aria-label="Pipette · ' + esc(label) + '" hidden>' +
  icon('pipette') + '</button></span></div>';
const range = (label, name, value, min, max, fallback, unit = 'px') => {
  const id = 'r' + (++uid);
  return '<label class="field range-field"><span class="field-label">' + esc(label) + ' <output for="' + id + '">' + esc(value ?? fallback) + ' ' + unit + '</output></span><input id="' + id + '" type="range" name="' + name +
    '" min="' + min + '" max="' + max + '" value="' + esc(value ?? fallback) + '" data-unit="' + unit + '"></label>';
};
const action = (label, id, className = 'btn', iconName = '') => '<button type="button" class="' + className + '" data-action="' + id + '">' + (iconName ? icon(iconName) : '') + '<span>' + esc(label) + '</span></button>';
const link = (label, url, className = 'btn', iconName = 'external') => '<a class="' + className + '" href="' + esc(url) + '" target="_blank" rel="noopener">' + (iconName ? icon(iconName) : '') + '<span>' + esc(label) + '</span></a>';
const callout = (title, items, footer = '', tone = '') => '<section class="callout ' + tone + '"><h2>' + icon('info') + esc(title) + '</h2><ol>' + items.map(([strong, text]) =>
  '<li><strong>' + esc(strong) + '</strong> ' + esc(text) + '</li>').join('') + '</ol>' + (footer ? '<p>' + esc(footer) + '</p>' : '') + '</section>';
/* Logo : biscuit croqué menthe avec pépites marine, en SVG (aucune ressource externe). */
const logo = '<svg class="mark" viewBox="0 0 40 40" aria-hidden="true" focusable="false"><defs><linearGradient id="biscuit-dough" x1="0" y1="0" x2="1" y2="1">' +
  '<stop offset="0" stop-color="#d4fff0"/><stop offset="1" stop-color="#6fd8c0"/></linearGradient><mask id="biscuit-bite"><rect width="40" height="40" fill="#fff"/>' +
  '<circle cx="34" cy="6.5" r="6.5" fill="#000"/><circle cx="38.5" cy="14.5" r="4.5" fill="#000"/><circle cx="28" cy="3" r="3.2" fill="#000"/></mask></defs>' +
  '<g mask="url(#biscuit-bite)"><circle cx="20" cy="20.5" r="17.5" fill="url(#biscuit-dough)"/><circle cx="20" cy="20.5" r="14.2" fill="none" stroke="#ffffff" stroke-opacity=".35" stroke-width="1" stroke-dasharray="1.5 3"/></g>' +
  '<g fill="#202342"><path d="M11 13.2c1-.9 2.7-.6 3.2.6.5 1.3-.6 2.6-2 2.5-1.5-.1-2.2-2-1.2-3.1Z"/><path d="M21.4 19.8c.9-1.1 2.8-.9 3.3.4.5 1.2-.4 2.5-1.8 2.5-1.6 0-2.4-1.7-1.5-2.9Z"/>' +
  '<path d="M12.3 25.6c.8-.8 2.3-.5 2.6.6.3 1.1-.6 2.1-1.8 1.9-1.2-.2-1.7-1.7-.8-2.5Z"/><circle cx="24.6" cy="30.2" r="1.5"/><circle cx="19.2" cy="11.2" r="1.2"/><circle cx="30.4" cy="23.6" r="1.3"/></g></svg>';
const brand = () => '<div class="brand">' + logo + '<div><strong>Biscuit</strong><small>Gestion du consentement</small></div></div>';
const errorBox = () => '<p class="form-error" role="alert" hidden></p>';
document.documentElement.dataset.theme = readTheme();

function readTheme() {
  try { return localStorage.getItem('biscuit.admin.theme') === 'light' ? 'light' : 'dark'; } catch { return 'dark'; }
}
async function api(path, method = 'GET', payload) {
  const response = await fetch(path, { method, headers: payload ? { 'Content-Type': 'application/json' } : {}, body: payload ? JSON.stringify(payload) : undefined });
  let data;
  try { data = await response.json(); } catch { throw new Error('Réponse inattendue du serveur (' + response.status + ').'); }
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
/* Branche les comportements des composants (dropzones, couleurs, curseurs) après chaque rendu. */
function enhance(root) {
  for (const zone of root.querySelectorAll('.dropzone')) {
    const input = zone.querySelector('input');
    const label = zone.querySelector('.dropzone-file');
    const show = () => {
      const file = input.files[0];
      zone.classList.toggle('has-file', Boolean(file));
      label.textContent = file ? file.name + ' · ' + (file.size < 1e6 ? Math.ceil(file.size / 1024) + ' Ko' : (file.size / 1e6).toFixed(1).replace('.', ',') + ' Mo') : '';
    };
    input.addEventListener('change', show);
    input.addEventListener('dragenter', () => zone.classList.add('dragging'));
    for (const type of ['dragleave', 'drop']) input.addEventListener(type, () => zone.classList.remove('dragging'));
  }
  for (const picker of root.querySelectorAll('[data-color-for]')) {
    const text = picker.parentElement.querySelector('[name="' + picker.dataset.colorFor + '"]');
    picker.addEventListener('input', () => { text.value = picker.value; text.dispatchEvent(new Event('input', { bubbles: true })); });
    text.addEventListener('input', () => { if (/^#[a-f\d]{6}$/i.test(text.value)) picker.value = text.value; });
  }
  // Pipette : API EyeDropper (Chrome, Edge). Sinon, le nuancier natif reste disponible.
  for (const button of root.querySelectorAll('[data-eyedropper]')) {
    if (!('EyeDropper' in window)) continue;
    button.hidden = false;
    button.addEventListener('click', async () => {
      try {
        const { sRGBHex } = await new window.EyeDropper().open();
        const text = button.parentElement.querySelector('[name="' + button.dataset.eyedropper + '"]');
        text.value = sRGBHex.toLowerCase();
        text.dispatchEvent(new Event('input', { bubbles: true }));
      } catch {}
    });
  }
  for (const slider of root.querySelectorAll('input[type=range]')) {
    const output = root.querySelector('output[for="' + slider.id + '"]');
    slider.addEventListener('input', () => { output.textContent = slider.value + ' ' + slider.dataset.unit; });
  }
}
function login() {
  app.innerHTML = '<main class="login"><section class="login-card">' + brand() +
    '<h1>Connexion</h1><p>Accédez au back-office de gestion du consentement.</p><form id="login">' +
    field('Mot de passe', 'password', '', 'type="password" required autocomplete="current-password"') + errorBox() +
    '<button type="submit" class="btn primary block">' + icon('shield') + '<span>Se connecter</span></button></form></section></main>';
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
function modal(title, inner, label, submit, options = {}) {
  editor.className = options.wide ? 'wide' : '';
  editor.innerHTML = '<form><header class="dialog-heading"><span class="dialog-icon">' + icon(options.icon || 'edit') + '</span><h2>' + esc(title) +
    '</h2><button type="button" class="icon-btn" data-close aria-label="Fermer">' + icon('x') + '</button></header><div class="dialog-body">' + inner + errorBox() +
    '</div><footer><button type="button" class="btn ghost" data-close>Annuler</button><button class="btn ' + (options.danger ? 'danger' : 'primary') + '" type="submit">' + icon(options.submitIcon || 'check') +
    '<span>' + esc(label) + '</span></button></footer></form>';
  for (const button of editor.querySelectorAll('[data-close]')) button.onclick = () => editor.close();
  withForm(editor.querySelector('form'), async data => { await submit(data); editor.close(); render(); });
  enhance(editor);
  editor.showModal();
}
function publishState(p, latest) {
  if (!latest) return '<span class="status warn"><i></i>Jamais publié</span>';
  return latest.configHash === p.draftHash ? '<span class="status ok"><i></i>Version ' + latest.number + ' en ligne</span>'
    : '<span class="status warn"><i></i>Modifications non publiées</span>';
}
function sidebar(p) {
  const available = key => p || ['home', 'updates'].includes(key);
  const label = key => pages.find(([k]) => k === key)[1];
  const nav = groups.map(([name, keys]) => {
    const items = keys.filter(available);
    if (!items.length) return '';
    const active = items.includes(page);
    return '<details class="nav-group" data-group="' + esc(name) + '"' + (!closedGroups.has(name) || active ? ' open' : '') + '><summary><span>' + esc(name) + '</span>' + icon('chevron', 'icon caret') + '</summary>' +
      items.map(key => '<button type="button" data-page="' + key + '"' + (key === page ? ' aria-current="page"' : '') + '><span class="nav-icon">' + icon(key) + '</span>' + esc(label(key)) + '</button>').join('') + '</details>';
  }).join('');
  const switcher = '<details class="project-switch"><summary><span class="project-badge' + (p?.environment === 'Production' ? ' prod' : '') + '">' + icon('layers') + '</span><span class="project-current"><small>Projet</small><strong>' +
    esc(p?.name || 'Aucun projet') + '</strong></span>' + icon('chevron', 'icon caret') + '</summary><div class="project-menu">' +
    state.projects.map(item => '<button type="button" class="project" data-project="' + item.id + '"' + (item.id === p?.id ? ' aria-current="true"' : '') +
      '><span class="project-dot' + (item.environment === 'Production' ? ' prod' : '') + '"></span><span><strong>' + esc(item.name) + '</strong><small>' + esc(item.environment) + '</small></span></button>').join('') +
    action('Nouveau projet', 'new-project', 'add-project', 'plus') + '</div></details>';
  return '<aside class="sidebar" id="sidebar">' + brand() + switcher + '<nav aria-label="Navigation du projet">' + nav + '</nav><div class="sidebar-footer">' +
    '<label class="toggle compact theme-toggle"><input type="checkbox" role="switch" data-theme-toggle' + (document.documentElement.dataset.theme === 'dark' ? ' checked' : '') +
    '><span class="toggle-track" aria-hidden="true"><span class="toggle-thumb"></span></span><span class="toggle-text">' + icon('moon') + '<strong>Thème sombre</strong></span></label>' +
    (state.demoEnabled ? link('Démo publique', '/demo', 'side-link') : '') + action('Se déconnecter', 'logout', 'side-link', 'logout') + '</div></aside>';
}
function render() {
  clearTimeout(updateTimer);
  const scroll = app.querySelector('.sidebar')?.scrollTop || 0;
  const p = project();
  const latest = p?.revisions.at(-1);
  const name = pages.find(([key]) => key === page)[1];
  const content = { home, services, banner, style: appearance, integration, google, analytics, history, audits, updates };
  const canPublish = p && page !== 'updates';
  app.innerHTML = '<div class="shell">' + sidebar(p) + '<div class="workspace"><header class="topbar"><button type="button" class="icon-btn menu-btn" data-action="menu" aria-controls="sidebar" aria-label="Menu">' + icon('menu') +
    '</button><div class="breadcrumb">' + (p && page !== 'updates' ? '<span>' + esc(p.name) + '</span>' + icon('chevron', 'icon sep') : '') + '<strong>' + esc(name) + '</strong></div><div class="row">' +
    (canPublish ? publishState(p, latest) + '<span class="env-pill' + (p.environment === 'Production' ? ' prod' : '') + '">' + esc(p.environment) + '</span>' + action('Publier', 'publish', 'btn primary', 'rocket') : '') +
    '</div></header><main class="content">' +
    (p || page === 'updates' ? content[page](p, latest) : heading('Créez votre premier projet', 'Ajoutez le site qui accueillera votre bannière de consentement.') +
      '<section class="card empty">' + icon('layers', 'icon big') + '<p>Aucun projet pour le moment.</p>' + action('Nouveau projet', 'new-project', 'btn primary', 'plus') + '</section>') + '</main></div></div>';
  app.querySelector('.sidebar').scrollTop = scroll;
  enhance(app);
  const live = app.querySelector('[data-form=appearance]');
  const frame = app.querySelector('#live-preview');
  if (live && frame) {
    // Envoie les réglages non enregistrés à l’aperçu (même origine) pour un rendu immédiat.
    const push = () => frame.contentWindow?.postMessage({ type: 'biscuit-appearance', appearance: readAppearance(live) }, location.origin);
    live.addEventListener('input', push);
    live.addEventListener('change', push);
  }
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
      draft.banner = Object.fromEntries(['title', 'message', 'intro', 'reject', 'accept', 'customize', 'save', 'close', 'policyLabel', 'dpoLabel',
        'necessaryTitle', 'necessarySubtitle', 'necessary'].map(key => [key, data.get(key)]));
    } else if (form.dataset.form === 'appearance') {
      draft.appearance = readAppearance(form);
    } else for (const flag of Object.keys(flags)) draft.google[flag] = data.get(flag);
    await save(draft);
    render();
  });
  const filter = app.querySelector('#filter');
  if (filter) filter.oninput = () => {
    const query = filter.value.trim().toLocaleLowerCase('fr');
    for (const row of app.querySelectorAll('[data-filter]')) row.hidden = !row.dataset.filter.toLocaleLowerCase('fr').includes(query);
  };
  for (const item of app.querySelectorAll('[data-analytics-filter] select, [data-analytics-filter] input')) item.onchange = () => {
    if (item.name === 'period') period = Number(item.value);
    else device = item.value;
    render();
    app.querySelector('[data-analytics-filter] [name="' + item.name + '"]' + (item.type === 'radio' ? ':checked' : '')).focus();
  };
}
function heading(title, detail, buttons = '') {
  return '<div class="page-heading"><div><h1>' + esc(title) + '</h1><p>' + esc(detail) + '</p></div><div class="row">' + buttons + '</div></div>';
}
function saveBar(label = 'Enregistrer') {
  return errorBox() + '<div class="form-actions"><button type="submit" class="btn primary">' + icon('check') + '<span>' + esc(label) + '</span></button></div>';
}
function stat(label, value, iconName) {
  return '<div class="card stat"><span class="stat-icon">' + icon(iconName) + '</span><span>' + esc(label) + '</span><strong>' + value + '</strong></div>';
}
function home(p, latest) {
  const embed = embedSnippet(p);
  return '<section class="hero"><div><span class="env-pill' + (p.environment === 'Production' ? ' prod' : '') + '">' + esc(p.environment) + '</span><h1>' + esc(p.name) + '</h1><p>' +
    esc(p.draft.origins.join(' · ')) + '</p></div><div class="hero-status">' + publishState(p, latest) +
    link('Prévisualiser la bannière', '/preview?project=' + p.id, 'btn signal', 'eye') + '</div></section>' +
    '<div class="stats">' + stat('Services inventoriés', p.draft.services.length, 'services') +
    stat('Activés dans le brouillon', p.draft.services.filter(s => s.enabled).length, 'check') +
    stat('Audits et observations', p.audits.length, 'audits') + '</div>' +
    '<div class="home-grid"><section class="card"><h2>' + icon('integration') + 'Intégration au site</h2><p>Le jeton public identifie le projet. Le script lit uniquement la dernière configuration publiée.</p>' +
    '<div class="copyrow"><code>' + esc(p.token) + '</code>' + action('Copier', 'copy-token', 'btn small ghost', 'copy') + '</div>' +
    '<pre>' + esc(embed) + '</pre>' + action('Copier le script', 'copy-embed', 'btn', 'copy') + '</section>' +
    '<section class="card"><h2>' + icon('edit') + 'Paramètres du projet</h2><form data-form="settings">' +
    field('Nom du projet', 'site', p.draft.site, 'required maxlength="200"') +
    field('Responsable de traitement', 'controller', p.draft.controller, 'required maxlength="200"', 'Nom affiché dans la bannière.') +
    '<div class="form-grid">' + field('Politique de confidentialité', 'policy', p.draft.policy, 'type="url" placeholder="https://"') +
    field('Adresse publique du DPO', 'dpo', p.draft.dpo, 'type="email" maxlength="254"') + '</div>' +
    area('Origines autorisées (une par ligne)', 'origins', p.draft.origins.join('\n'), 'required rows="2"', 'Protocole + domaine (+ port), sans chemin. Ex. https://www.exemple.fr') +
    saveBar() + '</form></section></div>';
}
const appearanceKeys = ['light', 'dark', 'bgLight', 'textLight', 'accentLight', 'bgDark', 'textDark', 'accentDark', 'side', 'label', 'layout', 'font',
  'reopenMode', 'reopenStyle', 'logo'];
const appearanceNumbers = ['radius', 'padding', 'panelRadius', 'width'];
function readAppearance(form) {
  const data = new FormData(form);
  const result = Object.fromEntries(appearanceKeys.map(key => [key, String(data.get(key) ?? '').trim()]));
  for (const key of appearanceNumbers) if (data.get(key) !== null && data.get(key) !== '') result[key] = Number(data.get(key));
  return result;
}
function appearance(p) {
  const style = p.draft.appearance || {};
  const palette = (theme, suffix, defaults) => '<div class="palette"><h4>' + esc(theme) + '</h4><div class="form-grid">' +
    colorField('Fond de la fenêtre', 'bg' + suffix, style['bg' + suffix], defaults[0]) + colorField('Texte', 'text' + suffix, style['text' + suffix], defaults[1]) +
    colorField('Liens et interrupteurs', 'accent' + suffix, style['accent' + suffix], defaults[2]) +
    colorField('Boutons de choix', suffix === 'Light' ? 'light' : 'dark', style[suffix === 'Light' ? 'light' : 'dark'], defaults[3]) + '</div></div>';
  return heading('Apparence', 'Couleurs, mise en page et bouton de réouverture de la fenêtre de consentement.',
    action('Rétablir les valeurs par défaut', 'reset-appearance', 'btn ghost', 'updates')) +
    '<div class="banner-grid sticky-preview"><section class="card frame-card"><iframe id="live-preview" title="Aperçu interactif du style" src="/preview?project=' +
    p.id + '&amp;embedded=1"></iframe></section><section class="card"><form data-form="appearance">' +
    '<h2>' + icon('style') + 'Couleurs</h2><p class="note">' + icon('info') + 'Cliquez sur une pastille puis sur la pipette pour prélever une couleur à l’écran (logo, site). L’aperçu se met à jour en direct.</p>' +
    palette('Thème clair', 'Light', ['#fbfaff', '#221e43', '#5146a8', '#5146a8']) + palette('Thème sombre', 'Dark', ['#1e2139', '#f5f2ff', '#a2efd6', '#a2efd6']) +
    '<p class="note">' + icon('shield') + 'Une seule couleur pour « Tout refuser » et « Tout accepter » : la CNIL exige un effort et une visibilité équivalents. Le texte des boutons s’adapte au contraste.</p>' +
    '<h3>Mise en page</h3>' +
    radioCards('Disposition des boutons', 'layout', [['stacked', 'Empilée', 'Refuser et accepter côte à côte, personnaliser dessous.'],
      ['bar', 'Barre de trois boutons', 'Refuser · Personnaliser · Accepter en pied de fenêtre.']], style.layout || 'stacked', 'two') +
    radioCards('Police', 'font', [['system', 'Système', 'Police de l’appareil.'], ['site', 'Celle du site', 'Reprend la police de la page.'], ['serif', 'Avec empattements', '']], style.font || 'system', 'three') +
    field('Logo (URL HTTPS)', 'logo', style.logo, 'type="url" maxlength="2048" placeholder="https://www.exemple.fr/logo.svg"', 'Hébergez-le de préférence sur votre propre domaine. Laissez vide pour ne pas afficher de logo.') +
    '<div class="form-grid">' + range('Largeur de la fenêtre', 'width', style.width, 320, 640, 544) + range('Arrondi de la fenêtre', 'panelRadius', style.panelRadius, 0, 28, 19) + '</div>' +
    radioCards('Position', 'side', [['right', 'En bas à droite', ''], ['left', 'En bas à gauche', '']], style.side || 'right', 'two') +
    '<h3>Bouton de réouverture</h3>' +
    radioCards('Affichage du bouton', 'reopenMode', [['always', 'Toujours visible', 'Après la fermeture de la fenêtre.'],
      ['until-choice', 'Tant qu’aucun choix', 'Masqué dès que le choix est enregistré.'], ['never', 'Jamais', 'Uniquement via votre lien de pied de page.']], style.reopenMode || 'always', 'three') +
    '<p class="note warn">' + icon('info') + 'Si le bouton est masqué, un lien « Gérer mes cookies » pointant vers <code>#biscuit-preferences</code> doit rester présent sur toutes les pages : le retrait du consentement doit être aussi simple que son recueil.</p>' +
    radioCards('Forme du bouton', 'reopenStyle', [['label', 'Texte', 'Affiche le libellé.'], ['icon', 'Pastille ronde', 'Icône cookie, libellé lu par les lecteurs d’écran.']], style.reopenStyle || 'label', 'two') +
    field('Libellé', 'label', style.label, 'maxlength="60" placeholder="Gérer mes cookies"') +
    '<div class="form-grid">' + range('Arrondi du bouton', 'radius', style.radius, 0, 28, 11) + range('Marge intérieure verticale', 'padding', style.padding, 10, 24, 10) + '</div>' +
    saveBar('Enregistrer l’apparence') + '</form></section></div>';
}
function integration(p, latest) {
  const modes = { html: 'HTML', magento: 'Magento', gtm: 'Google Tag Manager' };
  const steps = {
    html: ['Insérez le script dans le document commun à toutes les pages.', 'Le script utilise le jeton du projet et les origines autorisées.'],
    magento: ['Ajoutez le script au thème ou au layout global de Magento.', 'Vérifiez la politique CSP, videz les caches concernés et testez l’accueil, la fiche produit, le compte et le paiement.'],
    gtm: ['Installez Biscuit dans le site en amont du conteneur géré par Biscuit.', 'Utilisez le type « Google Tag Manager » dans Services. Configurez les contrôles des balises et le modèle de consentement dans le conteneur.']
  };
  return heading('Intégration', 'Installez la bannière sur les origines autorisées du projet.') +
    '<div class="tabs" role="group" aria-label="Mode d’intégration">' + Object.entries(modes).map(([key, label]) =>
      '<button class="tab" type="button" data-mode="' + key + '" aria-pressed="' + (key === integrationMode) + '">' + label + '</button>').join('') + '</div>' +
    '<div class="home-grid"><section class="card"><h2>' + icon('integration') + 'Installer avec ' + modes[integrationMode] + '</h2><ol class="steps">' +
    steps[integrationMode].map(step => '<li>' + esc(step) + '</li>').join('') + '</ol><pre>' + esc(embedSnippet(p)) +
    '</pre>' + action('Copier le script', 'copy-embed', 'btn', 'copy') + '<h3>Ajouter un lien dans le pied de page</h3><p>Rouvre la fenêtre de consentement, y compris depuis une autre page (ex. /mentions-legales#biscuit-preferences). Un bouton doté de l’attribut data-biscuit-preferences fonctionne aussi.</p><pre>' +
    esc(preferenceSnippet) + '</pre>' + action('Copier le lien', 'copy-preferences', 'btn', 'copy') + '</section>' +
    '<section class="card"><h2>' + icon('layers') + 'Configuration du projet</h2><p>' +
    (latest ? 'Dernière publication · Version ' + latest.number : 'Première publication requise pour servir la bannière.') +
    '</p><div class="copyrow"><code>' + esc(p.token) + '</code>' + action('Copier', 'copy-token', 'btn small ghost', 'copy') +
    '</div><h3>Origines du brouillon</h3><ul class="chips">' + p.draft.origins.map(value => '<li>' + esc(value) + '</li>').join('') +
    '</ul><button class="btn ghost" type="button" data-page="home">' + icon('edit') + '<span>Modifier les paramètres</span></button></section></div>';
}
function updates() {
  const info = updateInfo;
  if (!info) return heading('Mises à jour', 'Vérifiez les publications stables du dépôt configuré.') + '<p role="status" class="loading">Chargement…</p>';
  const job = info.job;
  const busy = ['pending', 'running'].includes(job?.status);
  const labels = { pending: 'En attente du service de déploiement', running: 'Installation en cours', succeeded: 'Installée', failed: 'Échec de l’installation' };
  const release = info.release;
  return heading('Mises à jour', 'Consultez les versions stables et lancez leur installation depuis le back-office.',
    info.repository ? action('Vérifier GitHub', 'check-updates', 'btn primary', 'updates') : '') +
    '<div class="home-grid"><section class="card"><h2>' + icon('layers') + 'Version installée</h2><p class="big-number">' + esc(info.version) + '</p><h3>Dépôt GitHub</h3><p>' +
    (info.repository ? esc(info.repository) : 'Définissez GITHUB_REPOSITORY dans le fichier .env.') +
    '</p><h3>Dernière vérification</h3><p>' +
    (release ? (info.available ? 'Version disponible · ' : 'Version stable · ') + esc(release.version) :
      info.checked ? 'Aucune publication stable trouvée.' : 'Vérification manuelle disponible.') + '</p>' +
    (release ? link('Voir la publication', release.url) : '') +
    '</section><section class="card"><h2>' + icon('download') + 'Installation</h2><p>' +
    (info.enabled ? 'La demande est traitée par le service de déploiement du serveur.' : 'Activez UPDATE_ENABLED et installez le service de déploiement pour lancer une mise à jour.') +
    '</p>' + (job ? '<p><strong>' + esc(job.tag) + ' · ' + esc(labels[job.status]) + '</strong></p><p>Demandée le ' + esc(date(job.requested_at)) + '</p>' : '') +
    (info.available && info.enabled && !busy ? action('Installer la version ' + release.version, 'queue-update', 'btn primary', 'download') : '') +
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
  return heading('Services', 'Inventoriez les partenaires et associez chaque chargement à une finalité.', action('Ajouter un service', 'new-service', 'btn primary', 'plus')) +
    '<section class="card table-card"><div class="table-toolbar"><label class="search">' + icon('search') + '<span class="visually-hidden">Rechercher un service</span><input id="filter" type="search" placeholder="Rechercher : nom, responsable, finalité…"></label></div>' +
    '<div class="overflow"><table><thead><tr><th>Service</th><th>Finalité</th><th>Type</th><th>Inventaire</th><th>Exécution</th><th><span class="visually-hidden">Actions</span></th></tr></thead><tbody>' +
    p.draft.services.map(s => '<tr data-filter="' + esc([s.name, s.code, s.controller, label(s), s.status].join(' ')) + '"><td><strong>' +
      esc(s.name) + '</strong><small>' + esc([s.controller, s.code].filter(Boolean).join(' · ')) + '</small></td><td>' + esc(label(s)) +
      '</td><td>' + esc(kinds[s.kind]) + '</td><td><span class="pill">' + esc(s.status) +
      '</span></td><td><span class="pill ' + (s.enabled ? 'on' : '') + '">' + (s.enabled ? 'Activé' : s.purpose === 'necessary' ? 'Déclaratif' : 'Inactif') +
      '</span></td><td><button class="btn small ghost" data-service="' + esc(s.id) + '" aria-label="Modifier ' + esc(s.name) + '">' + icon('edit') + '<span>Modifier</span></button></td></tr>').join('') +
    (!p.draft.services.length ? '<tr><td colspan="6" class="empty-row">Aucun service dans ce projet.</td></tr>' : '') + '</tbody></table></div></section>';
}
function banner(p) {
  const cfg = p.draft.banner || {};
  return heading('Bannière', 'Le visiteur garde la main sur ses préférences à tout moment.',
    link('Ouvrir l’aperçu', '/preview?project=' + p.id, 'btn ghost', 'eye')) +
    callout('Ce que garantit la bannière', [
      ['Refus aussi simple que l’acceptation :', '« Tout refuser » et « Tout accepter » au premier niveau, même apparence.'],
      ['Rien n’est coché par défaut :', 'les finalités facultatives restent désactivées tant que le visiteur ne les active pas.'],
      ['Aucun dépôt avant le choix :', 'les services facultatifs ne sont chargés qu’après autorisation (silence = refus).'],
      ['Retrait permanent :', 'le bouton de réouverture permet de modifier ou retirer son choix à tout moment.'],
      ['Durée :', 'le choix (accord ou refus) est conservé six mois puis redemandé.']
    ], 'Ces garanties techniques ne remplacent pas l’analyse juridique : la qualification des traceurs et les textes restent sous la responsabilité de l’exploitant.') +
    '<div class="banner-grid"><section class="card frame-card"><iframe title="Aperçu interactif de la bannière" src="/preview?project=' +
    p.id + '&amp;embedded=1"></iframe></section><section class="card"><h2>' + icon('banner') + 'Texte et apparence</h2><form data-form="banner">' +
    radioCards('Thème de la bannière', 'theme', [['auto', 'Selon le système', 'Suit le réglage clair/sombre du visiteur.'], ['light', 'Clair', ''], ['dark', 'Sombre', '']], p.draft.theme, 'three') +
    field('Titre', 'title', cfg.title, 'maxlength="160" placeholder="Vos choix de confidentialité"') +
    area('Message principal', 'message', cfg.message, 'maxlength="1200" rows="6" placeholder="' + esc(p.draft.controller + ' et ses partenaires utilisent des cookies pour…') + '"',
      'Laissez vide pour le texte automatique (responsable + finalités). Séparez les paragraphes par une ligne vide. Citez les finalités et le droit de refuser.') +
    area('Message complémentaire', 'intro', cfg.intro, 'maxlength="800" rows="3" placeholder="Vos choix sont conservés pendant six mois. Vous pouvez les modifier à tout moment."') +
    '<h3>Libellés des boutons et liens</h3><div class="form-grid">' +
    field('Refuser', 'reject', cfg.reject, 'maxlength="40" placeholder="Tout refuser"') + field('Accepter', 'accept', cfg.accept, 'maxlength="40" placeholder="Tout accepter"') +
    field('Personnaliser', 'customize', cfg.customize, 'maxlength="40" placeholder="Personnaliser"') + field('Enregistrer', 'save', cfg.save, 'maxlength="60" placeholder="Enregistrer mes choix"') +
    field('Fermer', 'close', cfg.close, 'maxlength="40" placeholder="Fermer"') + field('Lien politique', 'policyLabel', cfg.policyLabel, 'maxlength="80" placeholder="Politique de confidentialité"') +
    field('Lien DPO', 'dpoLabel', cfg.dpoLabel, 'maxlength="80" placeholder="Contacter le DPO"') + '</div>' +
    '<p class="note">' + icon('info') + 'Le refus doit rester explicite (« Non merci », « Tout refuser », « Continuer sans accepter »). Modifier un texte redemandera le consentement après publication.</p>' +
    '<h3>Services strictement nécessaires</h3>' +
    field('Titre de la section', 'necessaryTitle', cfg.necessaryTitle, 'maxlength="160" placeholder="Fonctionnement du site"') +
    field('Sous-titre', 'necessarySubtitle', cfg.necessarySubtitle, 'maxlength="200"') +
    area('Description', 'necessary', cfg.necessary, 'maxlength="800" rows="3" placeholder="Mémorise votre choix et permet les fonctions indispensables du site."') +
    saveBar('Enregistrer et actualiser l’aperçu') + '</form></section></div>' +
    '<section class="card purpose-list"><div class="section-heading"><h2>' + icon('layers') + 'Finalités facultatives</h2>' + action('Ajouter une finalité', 'new-purpose', 'btn', 'plus') + '</div>' +
    p.draft.purposes.map(purpose => '<div class="purpose-row"><div><strong>' + esc(purpose.name) + (purpose.byService ? ' <span class="pill">Choix par partenaire</span>' : '') + '</strong><p>' + esc(purpose.description) +
      '</p></div><button class="btn small ghost" data-purpose="' + esc(purpose.id) + '">' + icon('edit') + '<span>Modifier</span></button></div>').join('') + '</section>';
}
function google(p) {
  const targets = [['', 'Toujours refusé'], ...p.draft.purposes.map(purpose => [purpose.id, 'Finalité · ' + purpose.name]),
    ...p.draft.services.filter(s => s.enabled && ['google', 'integration'].includes(s.kind))
      .map(s => ['service:' + serviceKey(s), 'Service · ' + s.name])];
  return heading('Google Consent Mode v2', 'Associez chaque signal à une finalité ou à un service. Pour une balise Google avec choix par partenaire, utilisez le service comme cible.') +
    '<section class="card"><div class="section-heading"><h2>' + icon('google') + 'Signaux Google</h2><span class="pill on">Mode basique</span></div><p>Les balises Google gérées par Biscuit sont chargées après autorisation de leur finalité. Les signaux sont envoyés à « denied » par défaut dès le chargement de la bannière.</p>' +
    '<form data-form="google"><div class="form-grid">' + Object.entries(flags).map(([flag, label]) =>
      select(label, flag, targets, p.draft.google[flag], flag)).join('') +
    '</div>' + saveBar('Enregistrer les signaux') + '</form></section>' +
    '<section class="card spaced"><h2>' + icon('integration') + 'Conteneur Google Tag Manager</h2><p>Configurez un modèle de consentement GTM et les vérifications de chaque balise. Biscuit produit l’événement <code>biscuit_consent</code> et les états <code>biscuitConsent</code>, <code>biscuitPurposes</code> et <code>biscuitServices</code> dans la couche de données.</p>' +
    link('Documentation Google', 'https://developers.google.com/tag-platform/tag-manager/templates/consent-apis', 'btn ghost') + '</section>';
}
function history(p) {
  return heading('Historique', 'Chaque publication archive la configuration, le JavaScript et la feuille de style mis à disposition.') +
    '<section class="card timeline">' + (p.revisions.length ? p.revisions.slice().reverse().map((r, i) =>
      '<div class="entry' + (i === 0 ? ' current' : '') + '"><div class="section-heading"><h2>Version ' + r.number + (i === 0 ? ' <span class="pill on">En ligne</span>' : '') + '</h2><a class="btn small ghost" href="' +
      endpoint('history/' + r.number) + '">' + icon('download') + '<span>Exporter</span></a></div><p>' + esc(date(r.publishedAt)) + '</p><dl class="hashes"><dt>Configuration SHA-256</dt><dd>' +
      esc(r.configHash) + '</dd><dt>JavaScript SHA-256</dt><dd>' + esc(r.hashes['biscuit.js']) +
      '</dd><dt>CSS SHA-256</dt><dd>' + esc(r.hashes['biscuit.css']) + '</dd></dl></div>').join('') : '<p>Aucune publication pour ce projet.</p>') + '</section>';
}
function analytics(p) {
  const rows = rowsInPeriod(p.analytics || [], period, device);
  const { affichages, acceptations, partiels, refus } = totals(rows);
  const choices = acceptations + partiels + refus;
  const metrics = [
    ['Affichages', number.format(affichages), 'eye'], ['Interaction', pct(choices, affichages), 'check'],
    ['Consentement', pct(acceptations + partiels, choices), 'shield'], ['Opt-in', pct(acceptations + partiels, affichages), 'analytics']
  ];
  const byDay = Map.groupBy(rows, row => row.date);
  const daily = [...byDay].map(([day, entries]) => ({ day, ...totals(entries) })).sort((a, b) => b.day.localeCompare(a.day));
  const byDevice = [...Map.groupBy(rows, row => row.appareil)].map(([key, entries]) => ({ device: key, ...totals(entries) }));
  const bar = (name, value, max, text) => '<div class="report-bar"><span>' + esc(name) + '</span><strong>' + text + '</strong><meter aria-label="' + esc(name) +
    '" min="0" max="' + Math.max(1, max) + '" value="' + value + '"></meter></div>';
  const filters = '<div class="filters" data-analytics-filter>' +
    segmented('Période', 'period', [[7, '7 jours'], [30, '30 jours'], [90, '90 jours'], [0, 'Tout']], period) +
    select('Appareil', 'device', [['', 'Tous les relevés'], ...Object.entries(deviceLabels)], device) + '</div>';
  return heading('Statistiques', 'Consultez les compteurs agrégés importés pour ce projet.',
    action('Importer un CSV', 'import-analytics', 'btn primary', 'upload') +
    '<a class="btn ghost" href="' + endpoint('analytics') + '">' + icon('download') + '<span>Exporter</span></a>') + filters +
    (!rows.length ? '<section class="card empty">' + icon('analytics', 'icon big') + '<p>Aucun relevé pour cette période et cet appareil.</p></section>' :
      '<div class="stats metrics">' + metrics.map(([name, value, ic]) => stat(name, value, ic)).join('') + '</div>' +
      '<div class="home-grid"><section class="card"><h2>Répartition des décisions</h2>' +
      [['Acceptations', acceptations], ['Acceptations partielles', partiels], ['Refus', refus]].map(([name, value]) => bar(name, value, choices, number.format(value))).join('') + '</section>' +
      '<section class="card"><h2>Opt-in par appareil</h2>' + byDevice.map(row =>
        bar(deviceLabels[row.device], row.acceptations + row.partiels, row.affichages, pct(row.acceptations + row.partiels, row.affichages))).join('') + '</section></div>' +
      '<details class="card spaced disclosure"><summary>' + icon('chevron', 'icon caret') + 'Voir le détail quotidien</summary><div class="overflow"><table><thead><tr><th>Date</th><th>Affichages</th>' +
      '<th>Acceptations</th><th>Partielles</th><th>Refus</th><th>Opt-in</th></tr></thead><tbody>' + daily.map(row =>
        '<tr><td>' + esc(row.day) + '</td>' + [row.affichages, row.acceptations, row.partiels, row.refus].map(value =>
          '<td>' + number.format(value) + '</td>').join('') + '<td>' + pct(row.acceptations + row.partiels, row.affichages) + '</td></tr>').join('') +
      '</tbody></table></div></details><p class="note spaced">' + icon('info') + 'Interaction = décisions ÷ affichages. Consentement = acceptations totales ou partielles ÷ décisions. Opt-in = acceptations totales ou partielles ÷ affichages.</p>');
}
function audits(p) {
  return heading('Preuves et audits', 'Documentez les contrôles et archivez des captures avec la version correspondante.',
    action('Analyser des HAR', 'import-har', 'btn ghost', 'search') + action('Ajouter une preuve', 'new-audit', 'btn primary', 'plus') +
    '<a class="btn ghost" href="' + endpoint('audits') + '">' + icon('download') + '<span>Exporter</span></a>') +
    '<section class="card">' + (p.audits.length ? p.audits.map(a => '<details class="entry disclosure"><summary>' + icon('chevron', 'icon caret') + '<strong>' +
      esc(a.title) + '</strong><span class="pill">' + esc(a.type) + '</span></summary><p>' + esc(date(a.date)) +
      (a.revision ? ' · Version ' + a.revision : '') + '</p><div class="audit-notes">' + esc(a.notes) + '</div>' +
      (a.attachment ? '<p><a class="btn small ghost" href="' + endpoint('audits/' + a.id) + '">' + icon('download') + '<span>Télécharger la capture PNG</span></a></p><p class="digest">SHA-256 ' + esc(a.imageHash) + '</p>' : '') +
      '</details>').join('') : '<div class="empty">' + icon('audits', 'icon big') + '<p>Aucune preuve enregistrée pour ce projet.</p></div>') + '</section>';
}
function importAnalytics() {
  modal('Importer des statistiques agrégées',
    '<p>Importez un CSV avec une ligne par jour et par appareil. Une ligne importée remplace le relevé de la même date et du même appareil.</p>' +
    '<pre>' + csvHeader + '\n2026-11-30;mobile;100;35;10;25</pre>' +
    '<p class="note">' + icon('info') + 'Appareils admis : global, ordinateur, mobile, tablette, autre.</p>' +
    dropzone('file', 'Déposez votre fichier CSV ici', 'ou cliquez pour parcourir · 1 Mo maximum', '.csv,text/csv', true),
    'Importer', async data => {
      const file = data.get('file');
      if (file.size > 1_000_000) throw new Error('Le fichier CSV doit faire moins de 1 Mo.');
      replaceProject(await api(endpoint('analytics'), 'POST', { rows: parseCsv(await file.text()) }));
      period = 0;
      device = '';
      flash('Statistiques importées.');
    }, { icon: 'upload', submitIcon: 'upload' });
}
function importHar() {
  modal('Analyser des captures réseau',
    '<p>Choisissez au moins un HAR exporté du navigateur. Biscuit analyse les fichiers localement et archive uniquement les domaines et compteurs par scénario.</p>' +
    '<div class="form-grid">' + field('Titre de l’audit', 'title', '', 'required maxlength="200"') +
    select('Version publiée', 'revision', [['', 'Brouillon ou observation externe'], ...project().revisions.map(r => [String(r.number), 'Version ' + r.number])]) + '</div>' +
    '<div class="drop-grid">' + Object.entries(cases).map(([key, label]) => dropzone(key, label, 'Fichier .har · 25 Mo max.', '.har,application/json')).join('') + '</div>',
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
    }, { icon: 'search', wide: true });
}
function serviceEditor(id) {
  const draft = structuredClone(project().draft);
  const existing = draft.services.find(s => s.id === id);
  const s = existing || { id: crypto.randomUUID(), kind: 'script', status: 'configuré', cleanup: [] };
  modal(existing ? 'Modifier le service' : 'Ajouter un service',
    '<div class="form-grid">' + field('Nom du service', 'name', s.name, 'required maxlength="200"') +
    field('Responsable de traitement', 'controller', s.controller, 'required maxlength="200"') +
    field('Identifiant technique', 'code', s.code, 'maxlength="60" placeholder="' + esc(s.id) + '"', 'Utilisé par isServiceAllowed().') +
    select('Finalité', 'purpose', [...draft.purposes.map(p => [p.id, p.name]), ['necessary', 'Strictement nécessaire (information)']], s.purpose) +
    select('Type', 'kind', Object.entries(kinds), s.kind) +
    select('État de l’inventaire', 'status', ['configuré', 'observé', 'déclaré', 'à vérifier'].map(v => [v, v]), s.status) +
    field('URL ou identifiant Google / GTM', 'url', s.url, 'maxlength="2048"') +
    field('ID du conteneur (iframe)', 'target', s.target, 'maxlength="100"') + '</div>' +
    toggle('enabled', 'Activer après autorisation de la finalité', 'Biscuit charge le service uniquement si le visiteur l’autorise.', s.enabled) +
    '<h3>Informations dans la bannière</h3><div class="form-grid">' +
    field('Site du partenaire', 'website', s.website, 'type="url" maxlength="2048"') +
    field('Politique de confidentialité du partenaire', 'policy', s.policy, 'type="url" maxlength="2048"') + '</div>' +
    field('Description courte', 'summary', s.summary, 'maxlength="200"') +
    area('Description publique du service', 'note', s.note, 'maxlength="2000" rows="3"') +
    area('Traceurs déclarés (nom | domaine | durée)', 'trackers', (s.trackers || []).map(t => [t.name, t.domain, t.duration].join(' | ')).join('\n'),
      'rows="3" placeholder="_ga | .exemple.fr | 13 mois"') +
    area('Traceurs propriétaires à effacer au retrait', 'cleanup', s.cleanup.join('\n'), 'rows="2" placeholder="cookie:_ga, localStorage:nom, sessionStorage:nom"') +
    (existing ? checkbox('remove', 'Supprimer ce service du brouillon', false, 'danger') : ''),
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
    }, { icon: 'services', wide: true });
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
    toggle('byService', 'Choix par partenaire', 'Le visiteur peut autoriser chaque partenaire de cette finalité séparément.', old?.byService) +
    (!old ? field('Identifiant pour l’intégration', 'id', '', 'required maxlength="60" pattern="[a-z0-9\\-]+" placeholder="publicite-contextuelle"', 'Minuscules, chiffres et tirets.') : '') +
    (deletable ? checkbox('remove', 'Supprimer cette finalité', false, 'danger') : ''),
    'Enregistrer', async data => {
      if (data.has('remove')) draft.purposes = draft.purposes.filter(p => p.id !== old.id);
      else {
        const value = { id: old?.id || data.get('id'), name: data.get('name'), description: data.get('description'), byService: data.has('byService') };
        if (old) draft.purposes = draft.purposes.map(p => p.id === old.id ? value : p);
        else draft.purposes.push(value);
      }
      await save(draft);
    }, { icon: 'layers' });
}
function auditEditor() {
  modal('Ajouter une preuve', '<div class="form-grid">' + field('Titre', 'title', '', 'required maxlength="200"') +
    select('Type', 'type', ['Audit technique', 'Capture de bannière', 'Observation navigateur', 'Recette'].map(x => [x, x])) + '</div>' +
    select('Version publiée', 'revision', [['', 'Brouillon ou observation externe'], ...project().revisions.map(r => [String(r.number), 'Version ' + r.number])]) +
    area('Scénario, résultats et limites', 'notes', '', 'required maxlength="22000" rows="5"', 'N’indiquez ni identifiant, ni cookie, ni nom de personne.') +
    dropzone('image', 'Déposez une capture PNG', 'Facultatif · 1,8 Mo maximum', 'image/png'), 'Archiver', async data => {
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
  }, { icon: 'audits', wide: true });
}
app.addEventListener('toggle', event => {
  const group = event.target.closest?.('.nav-group');
  if (!group) return;
  if (group.open) closedGroups.delete(group.dataset.group);
  else closedGroups.add(group.dataset.group);
}, true);
app.addEventListener('change', event => {
  if (!event.target.matches('[data-theme-toggle]')) return;
  const theme = event.target.checked ? 'dark' : 'light';
  document.documentElement.dataset.theme = theme;
  try { localStorage.setItem('biscuit.admin.theme', theme); } catch {}
  for (const frame of app.querySelectorAll('iframe')) frame.contentWindow?.location.reload();
});
app.addEventListener('click', async event => {
  const button = event.target.closest('button');
  if (!button) return;
  const { action: command, project: id, page: target, service, purpose } = button.dataset;
  if (command === 'menu') { app.querySelector('.shell').classList.toggle('menu-open'); return; }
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
      '<p>Le service de déploiement appliquera cette publication GitHub sur cette instance. Pensez à sauvegarder la base avant.</p>', 'Lancer la mise à jour', async () => {
        const status = await api('/api/admin/updates', 'POST', { tag });
        updateInfo = { ...updateInfo, ...status, release: updateInfo.release };
        flash('Mise à jour mise en file.');
      }, { icon: 'download', submitIcon: 'download' });
  }
  if (command === 'import-har') return importHar();
  if (command === 'import-analytics') return importAnalytics();
  if (command === 'reset-appearance') return modal('Rétablir l’apparence par défaut',
    '<p>Les couleurs, dimensions, libellé et position enregistrés dans le brouillon seront réinitialisés.</p>',
    'Rétablir', async () => {
      const draft = structuredClone(project().draft);
      delete draft.appearance;
      await save(draft);
    }, { icon: 'updates', danger: true, submitIcon: 'updates' });
  if (command === 'new-project') return modal('Nouveau projet',
    field('Nom du projet', 'name', '', 'required maxlength="200"') +
    radioCards('Environnement', 'environment', [['Test', 'Test', 'Recette, préproduction.'], ['Production', 'Production', 'Site public visité par les clients.']], 'Test', 'two') +
    field('Origine du site', 'origin', '', 'required type="url" placeholder="https://test.example.com"', 'Protocole et domaine, sans chemin.'), 'Créer', async data => {
    replaceProject(await api('/api/admin/projects', 'POST', Object.fromEntries(data)));
    page = 'home';
    flash('Projet créé.');
  }, { icon: 'plus', submitIcon: 'plus' });
  if (command === 'publish') return modal('Publier la configuration', '<p>Le projet <strong>' + esc(project().name) +
    '</strong> servira cette configuration aux origines autorisées. La version précédente restera disponible dans l’historique.</p>' +
    '<p class="note">' + icon('info') + 'Un changement de finalités, de services ou de textes redemandera le consentement aux visiteurs. Un changement de couleurs seul le conserve.</p>',
  'Publier la version', async () => {
    replaceProject(await api(endpoint('publish'), 'POST', { expected: project().draftHash }));
    page = 'history';
    flash('Nouvelle version publiée.');
  }, { icon: 'rocket', submitIcon: 'rocket' });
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
