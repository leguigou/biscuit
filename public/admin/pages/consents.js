import { html } from '../html.js';
import { icon } from '../icons.js';
import { api, app, endpoint, formatDate, project, rerender, saveDraft } from '../store.js';
import { action, empty, flash, heading, modal, note, segmented, toggle, withForm, saveBar } from '../ui.js';

// Journal de recette : suivi des choix faits sur un projet Test, avec identifiant masqué et sans adresse IP.
export const title = 'Journal de recette';
const labels = { accepted: 'Tout accepté', partial: 'Partiel', refused: 'Refusé' };
let timer;
let filter = '';

async function load() {
  const id = project().id;
  try {
    const data = await api(endpoint('consents'));
    app.consents = { projectId: id, data, fresh: true };
  } catch (error) { flash(error.message); }
  if (app.page === 'consents' && project().id === id) rerender();
  // Les données sont « fraîches » le temps d’un rendu : quitter puis revenir sur la page déclenche un nouveau chargement.
  if (app.consents) app.consents.fresh = false;
}
export function view(p, latest) {
  if (p.environment !== 'Test') {
    return html`${heading(title, 'Suivre les choix des testeurs sur un projet de recette.')}
      <section class="card">${empty('shield', 'Disponible uniquement pour les projets Test.')}
      ${note('Sur un site en production, conserver les choix de chaque visiteur constitue un registre de consentements : c’est un traitement de données personnelles à valider avec le DPO, hors du périmètre de cet outil de test.', 'warn')}</section>`;
  }
  const state = app.consents?.projectId === p.id ? app.consents.data : null;
  const entries = state?.entries || [];
  const shown = filter ? entries.filter(e => e.status === filter) : entries;
  const count = status => entries.filter(e => e.status === status).length;
  const purposeName = id => p.draft.purposes.find(x => x.id === id)?.name || id;
  return html`${heading(title, 'Choix enregistrés par la bannière de ce projet de test, les plus récents en premier.',
      html`${action('Actualiser', 'consents-refresh', 'btn ghost', 'updates')}${action('Vider le journal', 'consents-clear', 'btn ghost', 'x')}`)}
    <section class="card"><form id="testlog-form">
      ${toggle('testLog', 'Activer le journal de recette', 'La bannière publiée de ce projet Test envoie chaque choix avec un identifiant masqué (ex. a1b2****y9z8). Aucune adresse IP ni information sur le navigateur.', p.draft.testLog === true)}
      ${note(html`L’identifiant complet reste dans le navigateur du testeur ; il s’affiche en bas de la bannière pour retrouver sa ligne. Entrées conservées ${state?.days ?? 7} jours. ${p.draft.testLog && !latest ? 'Publiez le projet pour activer le journal.' : 'Après modification, publiez le projet pour l’appliquer à la bannière.'}`)}
      ${saveBar('Enregistrer')}</form></section>
    <div class="stats metrics consent-stats">
      <div class="card stat ok"><span class="stat-icon">${icon('check')}</span><span>Tout accepté</span><strong>${count('accepted')}</strong></div>
      <div class="card stat info"><span class="stat-icon">${icon('layers')}</span><span>Partiel</span><strong>${count('partial')}</strong></div>
      <div class="card stat ko"><span class="stat-icon">${icon('x')}</span><span>Refusé</span><strong>${count('refused')}</strong></div></div>
    <div class="filters" id="consent-filter">${segmented('Statut', 'status', [['', 'Tous'], ['accepted', 'Tout accepté'], ['partial', 'Partiel'], ['refused', 'Refusé']], filter)}
      <span class="hint">Actualisation automatique toutes les 10 secondes.</span></div>
    <section class="card table-card">${!state ? html`<p class="table-toolbar loading">Chargement…</p>` : shown.length ? html`<div class="overflow"><table>
      <thead><tr><th>Date</th><th>Identifiant</th><th>Statut</th><th>Détail</th><th>Version</th><th>Langue</th></tr></thead><tbody>
      ${shown.map(e => html`<tr><td>${formatDate(e.at)}</td><td><code class="visitor">${e.visitor}</code></td>
        <td><span class="pill consent ${e.status}"><i></i>${labels[e.status]}</span></td>
        <td><ul class="choice-list">${Object.entries(e.choices).filter(([key]) => !key.startsWith('#')).map(([key, value]) =>
          html`<li class="${value ? 'yes' : 'no'}">${value ? '✓' : '✗'} ${purposeName(key)}</li>`)}
          ${e.choices['#services'] ? html`<li class="muted">Services : ${e.choices['#servicesAccepted']}/${e.choices['#services']}</li>` : ''}
          ${e.choices['#signals'] ? html`<li class="muted">Signaux Google : ${e.choices['#signalsAccepted']}/${e.choices['#signals']}</li>` : ''}</ul></td>
        <td>${'v' + e.revision}</td><td>${e.lang || '—'}</td></tr>`)}</tbody></table></div>`
      : empty('audits', entries.length ? 'Aucune entrée pour ce filtre.' : 'Aucun choix enregistré pour le moment.')}</section>`;
}
export function bind(root, p) {
  clearTimeout(timer);
  if (p.environment !== 'Test') return;
  // Rechargement à chaque affichage (les données en cache s’affichent en attendant), puis toutes les 10 secondes.
  if (!root.dataset.loaded) {
    root.dataset.loaded = '1';
    if (!app.consents?.fresh || app.consents.projectId !== p.id) load();
  }
  timer = setTimeout(() => { if (app.page === 'consents' && document.body.contains(root)) load(); }, 10000);
  withForm(root.querySelector('#testlog-form'), async data => {
    const draft = structuredClone(project().draft);
    draft.testLog = data.has('testLog');
    await saveDraft(draft);
    flash('Brouillon enregistré. Publiez pour appliquer.');
    rerender();
  });
  for (const input of root.querySelectorAll('#consent-filter input')) input.onchange = () => { filter = input.value; rerender(); };
}
export const actions = {
  'consents-refresh': () => load(),
  'consents-clear': () => modal('Vider le journal de recette', html`<p>Toutes les entrées de ce projet seront supprimées.</p>`, 'Vider', async () => {
    await api(endpoint('consents'), 'POST', {});
    app.consents = null;
    flash('Journal vidé.');
    load();
  }, { icon: 'x', danger: true, submitIcon: 'x' })
};
