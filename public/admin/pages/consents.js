import { html, mount } from '../html.js';
import { icon } from '../icons.js';
import { api, formatDate, project, rerender, saveDraft } from '../store.js';
import { action, empty, flash, heading, modal, note, segmented, toggle, withForm, saveBar } from '../ui.js';

export const title = 'Journal de recette';
const labels = { accepted: 'Tout accepté', partial: 'Partiel', refused: 'Refusé' };

export function view(p) {
  if (p.environment !== 'Test') {
    return html`${heading(title, 'Suivre les choix des testeurs sur un projet de recette.')}
      <section class="card">${empty('shield', 'Disponible uniquement pour les projets Test.')}
      ${note('Sur un site en production, conserver les choix de chaque visiteur constitue un registre de consentements : c’est un traitement de données personnelles à valider avec le DPO, hors du périmètre de cet outil de test.', 'warn')}</section>`;
  }
  return html`${heading(title, 'Consultez les choix envoyés depuis le site de test.',
      html`<button type="button" class="btn ghost" data-refresh-log>${icon('updates')}<span>Actualiser</span></button>
      <button type="button" class="btn ghost" data-clear-log disabled>${icon('x')}<span>Vider le journal</span></button>`)}
    <section class="card"><form id="testlog-form">
      ${toggle('testLog', 'Activer le journal de recette', 'Après publication, la bannière envoie chaque choix avec un identifiant masqué (ex. a1b2****y9z8). Aucune adresse IP ni information sur le navigateur.', p.draft.testLog === true)}
      ${saveBar('Enregistrer le brouillon')}</form></section>
    <div class="journal-state" data-log-state role="status">Vérification de la version en ligne…</div>
    <div class="stats metrics consent-stats" data-log-totals hidden></div>
    <div class="filters" id="consent-filter" hidden>${segmented('Statut', 'status', [['', 'Tous'], ...Object.entries(labels)], '')}
      <span class="hint">Actualisation automatique toutes les 10 secondes.</span></div>
    <div data-log-error role="alert" hidden></div>
    <section class="card table-card" aria-label="Choix enregistrés">
      <div class="overflow" data-log-results><p class="table-toolbar loading">Chargement…</p></div>
    </section>`;
}

function logState(state, draftEnabled) {
  const { publishedVersion, publishedEnabled } = state;
  const version = publishedVersion === null ? 'Aucune version en ligne' : 'Version ' + publishedVersion + ' en ligne';
  return html`<p><strong>${version}</strong>${publishedVersion === null ? '' : publishedEnabled ? ' · Journal actif' : ' · Journal désactivé'}</p>
    ${draftEnabled !== publishedEnabled
      ? html`<p>${draftEnabled ? 'Le brouillon active le journal.' : 'Le brouillon désactive le journal.'} Publiez-le pour appliquer le changement.</p>
        ${action('Relire et publier', 'publish', 'btn small ghost', 'rocket')}`
      : html`<p>${publishedEnabled
        ? 'Effectuez un choix sur le site de test. L’identifiant complet affiché dans la bannière permet de retrouver son équivalent masqué ici. Les entrées sont conservées ' + state.days + ' jours.'
        : 'Activez le journal, enregistrez le brouillon puis publiez-le pour commencer la recette.'}</p>`}`;
}

function results(entries, filter, purposes, publishedEnabled) {
  const shown = filter ? entries.filter(e => e.status === filter) : entries;
  if (!shown.length) return empty('audits', entries.length ? 'Aucune entrée pour ce filtre.'
    : publishedEnabled ? 'En attente du premier choix sur le site de test.' : 'Aucun choix enregistré.');
  const purposeName = id => purposes.find(purpose => purpose.id === id)?.name || id;
  return html`<table>
    <thead><tr><th>Date</th><th>Identifiant</th><th>Statut</th><th>Détail</th><th>Version</th><th>Langue</th></tr></thead><tbody>
    ${shown.map(e => html`<tr><td>${formatDate(e.at)}</td><td><code class="visitor">${e.visitor}</code></td>
      <td><span class="pill consent ${e.status}"><i></i>${labels[e.status]}</span></td>
      <td><ul class="choice-list">${Object.entries(e.choices).filter(([key]) => !key.startsWith('#')).map(([key, value]) =>
        html`<li class="${value ? 'yes' : 'no'}">${value ? '✓' : '✗'} ${purposeName(key)}</li>`)}
        ${e.choices['#services'] ? html`<li class="muted">Services : ${e.choices['#servicesAccepted']}/${e.choices['#services']}</li>` : ''}
        ${e.choices['#signals'] ? html`<li class="muted">Signaux Google : ${e.choices['#signalsAccepted']}/${e.choices['#signals']}</li>` : ''}</ul></td>
      <td>${'v' + e.revision}</td><td>${e.lang || '—'}</td></tr>`)}</tbody></table>`;
}

export function bind(root, p) {
  if (p.environment !== 'Test') return;
  const path = '/api/admin/projects/' + p.id + '/consents';
  const status = root.querySelector('[data-log-state]');
  const totals = root.querySelector('[data-log-totals]');
  const table = root.querySelector('[data-log-results]');
  const filters = root.querySelector('#consent-filter');
  const error = root.querySelector('[data-log-error]');
  const clear = root.querySelector('[data-clear-log]');
  let timer, pending, state, stateMarkup, resultMarkup;
  let filter = '';

  function draw() {
    const summary = logState(state, p.draft.testLog === true);
    if (String(summary) !== stateMarkup) {
      stateMarkup = String(summary);
      mount(status, summary);
    }
    const entries = state.entries;
    const output = results(entries, filter, p.draft.purposes, state.publishedEnabled);
    if (String(output) !== resultMarkup) {
      resultMarkup = String(output);
      mount(table, output);
    }
    const counts = Object.keys(labels).map(key => entries.filter(entry => entry.status === key).length);
    for (const [index, total] of totals.querySelectorAll('strong').entries()) total.textContent = counts[index];
    totals.hidden = filters.hidden = !entries.length;
    clear.disabled = !entries.length;
  }

  function refresh() {
    if (!root.isConnected || pending) return pending;
    clearTimeout(timer);
    pending = api(path).then(data => {
      if (!root.isConnected) return;
      state = data;
      error.hidden = true;
      error.textContent = '';
      draw();
    }).catch(err => {
      if (!root.isConnected) return;
      const message = 'Impossible d’actualiser le journal. ' + err.message;
      if (error.textContent !== message) {
        mount(error, note(message, 'warn', 'warn'));
      }
      error.hidden = false;
      if (!state) {
        status.textContent = 'État de publication indisponible.';
        mount(table, empty('audits', 'Utilisez « Actualiser » pour réessayer.'));
      }
    }).finally(() => {
      pending = null;
      if (root.isConnected) timer = setTimeout(refresh, 10000);
    });
    return pending;
  }

  mount(totals, [['accepted', 'ok', 'check'], ['partial', 'info', 'layers'], ['refused', 'ko', 'x']].map(([key, tone, name]) =>
    html`<div class="card stat ${tone}"><span class="stat-icon">${icon(name)}</span><span>${labels[key]}</span><strong>0</strong></div>`));
  const refreshButton = root.querySelector('[data-refresh-log]');
  refreshButton.addEventListener('click', refresh);
  filters.addEventListener('change', event => { filter = event.target.value; draw(); });
  clear.addEventListener('click', () => {
    const dialog = modal('Vider le journal de recette', html`<p>Toutes les entrées de ce projet seront supprimées.</p>`, 'Vider', async () => {
      await pending;
      clearTimeout(timer);
      try {
        await api(path, 'POST', {});
        filter = '';
        filters.querySelector('input').checked = true;
        flash('Journal vidé.');
      } finally { await refresh(); }
    }, { icon: 'x', danger: true, submitIcon: 'x', refresh: false });
    dialog.addEventListener('close', () => {
      if (clear.disabled) refreshButton.focus();
    }, { once: true });
  });
  withForm(root.querySelector('#testlog-form'), async data => {
    const draft = structuredClone(project().draft);
    draft.testLog = data.has('testLog');
    await saveDraft(draft);
    flash('Brouillon enregistré. Publiez pour appliquer.');
    rerender();
  });
  void refresh();
}
