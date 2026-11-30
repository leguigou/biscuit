import { html } from '../html.js';
import { endpoint, formatDate } from '../store.js';
import { download, empty, heading } from '../ui.js';

export const title = 'Historique';
export function view(p) {
  return html`${heading('Historique', 'Chaque publication archive la configuration, le JavaScript et la feuille de style mis à disposition.')}
    <section class="card timeline">${p.revisions.length ? p.revisions.slice().reverse().map((r, i) => html`<div class="entry${i === 0 ? ' current' : ''}">
      <div class="section-heading"><h2>Version ${r.number}${i === 0 ? html` <span class="pill on">En ligne</span>` : ''}</h2>${download('Exporter', endpoint('history/' + r.number), 'btn small ghost')}</div>
      <p>${formatDate(r.publishedAt)}</p><dl class="hashes"><dt>Configuration SHA-256</dt><dd>${r.configHash}</dd><dt>Portée du consentement</dt><dd>${r.scope}</dd>
      <dt>JavaScript SHA-256</dt><dd>${r.hashes['biscuit.js']}</dd><dt>CSS SHA-256</dt><dd>${r.hashes['biscuit.css']}</dd></dl></div>`)
      : empty('history', 'Aucune publication pour ce projet.')}</section>`;
}
export const actions = {};
