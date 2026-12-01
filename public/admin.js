// Point d’entrée de l’extranet : structure de page, navigation et distribution des actions.
// Chaque écran est un module de public/admin/pages exportant title, view(projet, dernière version), bind(racine) et actions.
import { html, mount } from './admin/html.js';
import { icon, logo } from './admin/icons.js';
import { api, app, embedSnippet, preferenceSnippet, project } from './admin/store.js';
import { action, enhance, field, flash, heading, link, withForm, errorBox } from './admin/ui.js';
import { actions as shared, publishState } from './admin/actions.js';
import * as home from './admin/pages/home.js';
import * as services from './admin/pages/services.js';
import * as banner from './admin/pages/banner.js';
import * as appearance from './admin/pages/appearance.js';
import * as google from './admin/pages/google.js';
import * as integration from './admin/pages/integration.js';
import * as history from './admin/pages/history.js';
import * as analytics from './admin/pages/analytics.js';
import * as audits from './admin/pages/audits.js';
import * as inventory from './admin/pages/inventory.js';
import * as system from './admin/pages/system.js';
import * as consents from './admin/pages/consents.js';

const root = document.querySelector('#app');
const pages = { home, services, inventory, banner, style: appearance, google, integration, history, analytics, audits, system, consents };
const icons = { home: 'home', services: 'services', inventory: 'inventory', banner: 'banner', style: 'style', google: 'google', integration: 'integration',
  history: 'history', analytics: 'analytics', audits: 'audits', system: 'updates', consents: 'pulse' };
const groups = [['Pilotage', ['home']], ['Configuration', ['services', 'inventory', 'banner', 'style', 'google']],
  ['Déploiement', ['integration', 'history']], ['Suivi', ['analytics', 'consents', 'audits']], ['Système', ['system']]];
const actions = Object.assign({}, shared, ...Object.values(pages).map(page => page.actions || {}));
const brand = () => html`<div class="brand">${logo}<div><strong>Biscuit</strong><small>Gestion du consentement</small></div></div>`;

// Préférences d’affichage mémorisées dans ce navigateur : thème et menu replié.
const remember = (key, value) => { try { localStorage.setItem('biscuit.admin.' + key, value); } catch {} };
const recall = key => { try { return localStorage.getItem('biscuit.admin.' + key); } catch { return null; } };
document.documentElement.dataset.theme = recall('theme') === 'light' ? 'light' : 'dark';
document.documentElement.dataset.sidebar = recall('sidebar') === 'collapsed' ? 'collapsed' : 'expanded';

function login() {
  mount(root, html`<main class="login"><section class="login-card">${brand()}<h1>Connexion</h1><p>Accédez au back-office de gestion du consentement.</p>
    <form id="login">${field('Mot de passe', 'password', '', { type: 'password', required: true, autocomplete: 'current-password' })}${errorBox()}
    <button type="submit" class="btn primary block">${icon('shield')}<span>Se connecter</span></button></form></section></main>`);
  withForm(root.querySelector('#login'), async data => { await api('/api/login', 'POST', { password: data.get('password') }); await start(); });
}
async function start() {
  try {
    app.data = await api('/api/admin/state');
    app.selected = project()?.id;
    render();
  } catch { login(); }
}
function sidebar(p) {
  const available = key => p || ['home', 'system'].includes(key);
  const nav = groups.map(([name, keys]) => {
    const items = keys.filter(available);
    if (!items.length) return '';
    const open = !app.closedGroups.has(name) || items.includes(app.page);
    return html`<details class="nav-group" data-group="${name}"${open ? html` open` : ''}><summary><span>${name}</span>${icon('chevron', 'icon caret')}</summary>
      ${items.map(key => html`<button type="button" data-page="${key}" title="${pages[key].title}"${key === app.page ? html` aria-current="page"` : ''}><span class="nav-icon">${icon(icons[key])}</span><span class="nav-label">${pages[key].title}</span></button>`)}</details>`;
  });
  const prod = p?.environment === 'Production';
  const collapsed = document.documentElement.dataset.sidebar === 'collapsed';
  const dark = document.documentElement.dataset.theme === 'dark';
  return html`<aside class="sidebar" id="sidebar"><div class="brand">${logo}<div><strong>Biscuit</strong><small>Gestion du consentement</small></div>
      <button type="button" class="collapse-btn" data-action="collapse" aria-expanded="${String(!collapsed)}" aria-controls="sidebar" title="${collapsed ? 'Déplier le menu' : 'Replier le menu'}" aria-label="${collapsed ? 'Déplier le menu' : 'Replier le menu'}">${icon('sidebar')}</button></div>
    <details class="project-switch"><summary title="${'Projet : ' + (p?.name || 'aucun')}"><span class="project-badge${prod ? ' prod' : ''}">${icon('layers')}</span><span class="project-current"><small>Projet</small><strong>${p?.name || 'Aucun projet'}</strong></span>${icon('chevron', 'icon caret')}</summary>
      <div class="project-menu">${app.data.projects.map(item => html`<button type="button" class="project" data-project="${item.id}"${item.id === p?.id ? html` aria-current="true"` : ''}>
        <span class="project-dot${item.environment === 'Production' ? ' prod' : ''}"></span><span><strong>${item.name}</strong><small>${item.environment}</small></span></button>`)}
      ${action('Nouveau projet', 'new-project', 'add-project', 'plus')}</div></details>
    <nav aria-label="Navigation du projet">${nav}</nav>
    <div class="sidebar-footer">
      <button type="button" class="side-link theme-btn" data-action="theme" title="${dark ? 'Passer au thème clair' : 'Passer au thème sombre'}"><span class="theme-swatch">${icon(dark ? 'sun' : 'moon')}</span><span class="side-label">${dark ? 'Thème clair' : 'Thème sombre'}</span></button>
      ${app.data.demoEnabled ? html`<a class="side-link" href="/demo" target="_blank" rel="noopener" title="Démo publique">${icon('external')}<span class="side-label">Démo publique</span></a>` : ''}
      <button type="button" class="side-link" data-action="logout" title="Se déconnecter">${icon('logout')}<span class="side-label">Se déconnecter</span></button></div></aside>`;
}
function render() {
  const scroll = root.querySelector('.sidebar')?.scrollTop || 0;
  const p = project();
  if (!pages[app.page]) app.page = 'home';
  const page = pages[app.page];
  const latest = p?.revisions.at(-1);
  const scoped = p && app.page !== 'system';
  const content = p || app.page === 'system' ? page.view(p, latest)
    : html`${heading('Créez votre premier projet', 'Ajoutez le site qui accueillera votre bannière de consentement.')}<section class="card"><div class="empty">${icon('layers', 'icon big')}<p>Aucun projet pour le moment.</p>${action('Nouveau projet', 'new-project', 'btn primary', 'plus')}</div></section>`;
  mount(root, html`<div class="shell">${sidebar(p)}<div class="workspace"><header class="topbar">
    <button type="button" class="icon-btn menu-btn" data-action="menu" aria-controls="sidebar" aria-label="Menu">${icon('menu')}</button>
    <div class="breadcrumb">${scoped ? html`<span>${p.name}</span>${icon('chevron', 'icon sep')}` : ''}<strong>${page.title}</strong></div>
    <div class="row">${scoped ? html`${publishState(p, latest)}<span class="env-pill${p.environment === 'Production' ? ' prod' : ''}">${p.environment}</span>${action('Publier', 'publish', 'btn primary', 'rocket')}` : ''}</div>
    </header><main class="content">${content}</main></div></div>`);
  root.querySelector('.sidebar').scrollTop = scroll;
  enhance(root);
  if (p || app.page === 'system') page.bind?.(root.querySelector('.content'), p);
}
app.render = render;

root.addEventListener('toggle', event => {
  const group = event.target.closest?.('.nav-group');
  if (!group) return;
  if (group.open) app.closedGroups.delete(group.dataset.group);
  else app.closedGroups.add(group.dataset.group);
}, true);

root.addEventListener('click', async event => {
  const button = event.target.closest('button');
  if (!button || !root.contains(button)) return;
  const { action: command, project: id, page: target } = button.dataset;
  if (command === 'restart-preview') {
    // L’aperçu ne mémorise aucun choix : le recharger revient à la première visite.
    button.closest('.frame-card').querySelector('iframe').contentWindow.location.reload();
    return;
  }
  if (command === 'menu') { root.querySelector('.shell').classList.toggle('menu-open'); return; }
  if (command === 'theme') {
    const theme = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
    document.documentElement.dataset.theme = theme;
    remember('theme', theme);
    render();
    return;
  }
  if (command === 'collapse') {
    const collapsed = document.documentElement.dataset.sidebar !== 'collapsed';
    document.documentElement.dataset.sidebar = collapsed ? 'collapsed' : 'expanded';
    remember('sidebar', collapsed ? 'collapsed' : 'expanded');
    render();
    return;
  }
  if (id) { app.selected = id; app.page = 'home'; render(); return; }
  if (target) { app.page = target; render(); return; }
  if (command === 'logout') {
    try { await api('/api/admin/logout', 'POST', {}); app.updateInfo = null; app.page = 'home'; login(); }
    catch (error) { flash(error.message); }
    return;
  }
  if (command?.startsWith('copy-') && command !== 'copy-project') {
    const text = command === 'copy-token' ? project().token : command === 'copy-preferences' ? preferenceSnippet : embedSnippet(project());
    try { await navigator.clipboard.writeText(text); flash('Copié dans le presse-papiers.'); }
    catch { flash('Sélectionnez le texte à copier.'); }
    return;
  }
  if (command && actions[command]) await actions[command](button);
});
start();
