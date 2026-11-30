import { html } from '../html.js';
import { icon } from '../icons.js';
import { api, app, endpoint, formatDate, project, replaceProject, rerender } from '../store.js';
import { action, callout, dropzone, empty, flash, heading, note, stat } from '../ui.js';
import { summarizeHar } from '../reports.js';
import { analyse, catalog, serviceFromCatalog } from '../catalog.js';
import { serviceEditor } from './services.js';

export const title = 'Inventaire';
const purposeLabel = (p, id) => id === 'necessary' ? 'Strictement nécessaire' : p.draft.purposes.find(x => x.id === id)?.name || id;
const current = () => app.inventory?.projectId === project().id ? app.inventory : null;
const siteHosts = p => p.draft.origins.map(origin => new URL(origin).hostname);

export function view(p) {
  const state = current();
  const result = state?.findings ? analyse(state.findings, p.draft.services, siteHosts(p)) : null;
  const missing = result ? result.detected.filter(d => !d.declared).length + result.unknownHosts.filter(h => !h.declared).length : 0;
  return html`${heading('Inventaire des cookies', 'Repérez les services et cookies présents sur le site qui ne sont pas encore déclarés dans Biscuit.',
    html`${action(state?.loading ? 'Exploration en cours…' : 'Explorer le site', 'scan-site', 'btn primary', 'inventory')}`)}
    ${callout('Deux sources complémentaires', [
      ['Exploration automatique :', 'Biscuit visite jusqu’à 12 pages des origines autorisées et relève les domaines tiers, les identifiants de balises et les cookies posés par le serveur. Le JavaScript n’est pas exécuté.'],
      ['Capture HAR (recommandée) :', 'dans une fenêtre de navigation privée, ouvrez les outils de développement (F12), onglet Réseau, parcourez le site sans accepter, puis « Exporter au format HAR ». Elle montre aussi les cookies posés par JavaScript.'],
      ['Confidentialité :', 'seuls les noms de domaines, les noms de cookies et les identifiants de balises sont relevés : aucune valeur de cookie, aucun paramètre d’URL.']
    ])}
    <section class="card"><h2>${icon('globe')}Sites explorés</h2><p>Les origines autorisées du projet (Vue d’ensemble → Paramètres du projet), jusqu’à 3 sites et 12 pages :</p>
      <ul class="chips">${p.draft.origins.slice(0, 3).map(origin => html`<li>${origin}</li>`)}</ul>
      <p class="hint">Le serveur Biscuit doit pouvoir joindre ces sites : un site protégé par mot de passe ou réservé à certaines adresses IP ne peut pas être exploré, utilisez alors une capture HAR.</p></section>
    <section class="card spaced"><form id="har-form">${dropzone('har', 'Déposez une capture HAR', 'Analyse locale dans votre navigateur · 25 Mo maximum', '.har,application/json')}</form></section>
    ${state?.loading ? html`<section class="card spaced"><p class="loading" role="status">${icon('inventory')} Exploration des origines du projet, jusqu’à 40 secondes…</p></section>` : ''}
    ${result ? html`
      <div class="stats metrics">${stat(state.source, state.detail, state.source.startsWith('Capture') ? 'upload' : 'globe')}
        ${stat('Services reconnus', result.detected.length, 'services')}${stat('À déclarer', missing, 'warn')}
        ${stat('Cookies relevés', state.findings.cookies.length, 'inventory')}</div>
      <section class="card table-card"><div class="table-toolbar section-heading"><h2>${icon('services')}Services reconnus</h2>
        ${action('Archiver dans les preuves', 'archive-inventory', 'btn small ghost', 'audits')}</div>
      ${result.detected.length ? html`<div class="overflow"><table><thead><tr><th>Service</th><th>Indices</th><th>Finalité suggérée</th><th>État</th><th><span class="visually-hidden">Action</span></th></tr></thead><tbody>
        ${result.detected.map(d => html`<tr><td><strong>${d.entry.name}</strong><small>${d.entry.controller}</small>${d.entry.note ? html`<small class="tip">${d.entry.note}</small>` : ''}</td>
          <td><ul class="chips small">${[...d.ids, ...d.hosts, ...d.cookies].map(value => html`<li>${value}</li>`)}</ul></td>
          <td>${purposeLabel(p, d.entry.purpose)}</td>
          <td>${d.declared ? html`<span class="pill on">Déclaré · ${d.declared.name}</span>` : html`<span class="pill warn">Non déclaré</span>`}</td>
          <td>${d.declared ? '' : html`<button class="btn small" type="button" data-action="add-detected" data-id="${d.entry.id}">${icon('plus')}<span>Ajouter au brouillon</span></button>`}</td></tr>`)}
        </tbody></table></div>` : html`<p class="table-toolbar">Aucun service du catalogue reconnu.</p>`}</section>
      ${result.unknownHosts.length ? html`<section class="card table-card spaced"><div class="table-toolbar"><h2>${icon('globe')}Autres domaines tiers</h2><p>Ressources chargées depuis des domaines absents du catalogue. Vérifiez s’ils déposent des traceurs.</p></div>
        <div class="overflow"><table><thead><tr><th>Domaine</th><th>Ressources</th><th>État</th><th><span class="visually-hidden">Action</span></th></tr></thead><tbody>
        ${result.unknownHosts.map(h => html`<tr><td><strong>${h.host}</strong>${h.example ? html`<small>${h.example}</small>` : ''}</td><td>${(h.types || []).join(', ') || '—'}</td>
          <td>${h.declared ? html`<span class="pill on">Déclaré</span>` : html`<span class="pill">À vérifier</span>`}</td>
          <td>${h.declared ? '' : html`<button class="btn small ghost" type="button" data-action="add-host" data-host="${h.host}">${icon('plus')}<span>Ajouter</span></button>`}</td></tr>`)}
        </tbody></table></div></section>` : ''}
      <div class="home-grid spaced">
        <section class="card"><h2>${icon('shield')}Cookies techniques du site</h2><p>Cookies courants des CMS, plateformes e-commerce et CDN. Souvent strictement nécessaires : à qualifier et documenter.</p>
          ${result.technicalCookies.length ? html`<ul class="chips">${result.technicalCookies.map(c => html`<li>${c.name}</li>`)}</ul>` : html`<p>Aucun.</p>`}</section>
        <section class="card"><h2>${icon('warn')}Cookies non identifiés</h2><p>À rattacher à un service ou à qualifier avec le DPO.</p>
          ${result.unknownCookies.length ? html`<ul class="chips">${result.unknownCookies.map(c => html`<li class="${c.declared ? 'ok' : ''}">${c.name}</li>`)}</ul>` : html`<p>Aucun.</p>`}</section></div>
      ${state.errors?.length ? note('Pages non analysées : ' + state.errors.join(' · '), 'warn') : ''}
      ${note('L’inventaire aide à repérer des oublis ; il ne remplace pas une recette sur le site réel (avant décision, après refus, après acceptation).')}`
    : state?.loading ? '' : html`<section class="card spaced">${empty('inventory', 'Lancez une exploration ou déposez une capture HAR pour commencer.')}</section>`}`;
}
export function bind(root) {
  const input = root.querySelector('#har-form input[type=file]');
  input.addEventListener('change', async () => {
    const file = input.files[0];
    if (!file) return;
    try {
      const report = await summarizeHar(file);
      const hosts = report.hosts.flatMap(([host]) => (report.paths[host] || ['/']).map(path => ({ host, example: host + path })));
      app.inventory = { projectId: project().id, source: 'Capture HAR', detail: report.count + ' requêtes', at: new Date().toISOString(),
        findings: { hosts, cookies: report.cookies, signatures: [] } };
      rerender();
    } catch (error) { flash(error.message); }
  });
}
function summary() {
  const p = project();
  const state = current();
  const result = analyse(state.findings, p.draft.services, siteHosts(p));
  return [state.source + ' · ' + state.detail + ' · ' + formatDate(state.at),
    'Services reconnus : ' + (result.detected.map(d => d.entry.name + (d.declared ? ' (déclaré)' : ' (NON DÉCLARÉ)')).join(', ') || 'aucun'),
    'Autres domaines tiers : ' + (result.unknownHosts.map(h => h.host).join(', ') || 'aucun'),
    'Cookies techniques : ' + (result.technicalCookies.map(c => c.name).join(', ') || 'aucun'),
    'Cookies non identifiés : ' + (result.unknownCookies.map(c => c.name).join(', ') || 'aucun'),
    'Limites : exploration sans exécution du JavaScript ou capture HAR fournie ; seuls les noms sont relevés, aucune valeur.'].join('\n\n');
}
export const actions = {
  'goto-inventory': () => { app.page = 'inventory'; rerender(); },
  'scan-site': async button => {
    const id = project().id;
    button.disabled = true;
    app.inventory = { projectId: id, loading: true };
    rerender();
    try {
      const data = await api(endpoint('scan'), 'POST', {});
      app.inventory = { projectId: id, source: 'Exploration du site', detail: data.pages.length + ' page(s)', at: data.scannedAt, errors: data.errors, findings: data };
      if (!data.pages.length) flash('Aucune page n’a pu être explorée. Utilisez plutôt une capture HAR.');
    } catch (error) {
      app.inventory = null;
      flash(error.message);
    }
    rerender();
  },
  'add-detected': button => {
    const entry = catalog.find(item => item.id === button.dataset.id);
    const result = analyse(current().findings, project().draft.services, siteHosts(project())).detected.find(d => d.entry.id === entry.id);
    serviceEditor(null, serviceFromCatalog(entry, result?.ids || [], project().draft.purposes));
  },
  'add-host': button => serviceEditor(null, { id: crypto.randomUUID(), name: button.dataset.host, controller: '', purpose: project().draft.purposes[0]?.id,
    kind: 'script', status: 'à vérifier', enabled: false, url: '', target: '', cleanup: [], trackers: [], note: '' }),
  'archive-inventory': async button => {
    button.disabled = true;
    try {
      replaceProject(await api(endpoint('audits'), 'POST', { title: 'Inventaire des cookies', type: 'Inventaire', revision: '', notes: summary() }));
      flash('Inventaire archivé dans les preuves.');
    } catch (error) { flash(error.message); }
    button.disabled = false;
  }
};
