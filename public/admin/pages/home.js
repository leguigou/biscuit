import { html } from '../html.js';
import { icon } from '../icons.js';
import { embedSnippet, project, saveDraft, split, rerender } from '../store.js';
import { action, area, field, flash, link, saveBar, stat, withForm } from '../ui.js';
import { publishState } from '../actions.js';

export const title = 'Vue d’ensemble';
export function view(p, latest) {
  const prod = p.environment === 'Production';
  return html`<section class="hero"><div><span class="env-pill${prod ? ' prod' : ''}">${p.environment}</span><h1>${p.name}</h1><p>${p.draft.origins.join(' · ')}</p></div>
    <div class="hero-status">${publishState(p, latest)}${action('Copier vers un projet', 'copy-project', 'btn ghost light', 'copy')}${link('Prévisualiser la bannière', '/preview?project=' + p.id, 'btn signal', 'eye')}</div></section>
    <div class="stats">${stat('Services inventoriés', p.draft.services.length, 'services')}${stat('Activés dans le brouillon', p.draft.services.filter(s => s.enabled).length, 'check')}${stat('Audits et observations', p.audits.length, 'audits')}</div>
    <div class="home-grid"><section class="card"><h2>${icon('integration')}Intégration au site</h2><p>Le jeton public identifie le projet. Le script lit uniquement la dernière configuration publiée.</p>
      <div class="copyrow"><code>${p.token}</code>${action('Copier', 'copy-token', 'btn small ghost', 'copy')}</div>
      <pre>${embedSnippet(p)}</pre>${action('Copier le script', 'copy-embed', 'btn', 'copy')}</section>
    <section class="card"><h2>${icon('edit')}Paramètres du projet</h2><form id="settings">
      ${field('Nom du projet', 'site', p.draft.site, { required: true, maxlength: 200 })}
      ${field('Responsable de traitement', 'controller', p.draft.controller, { required: true, maxlength: 200 }, 'Nom affiché dans la bannière.')}
      <div class="form-grid">${field('Politique de confidentialité', 'policy', p.draft.policy, { type: 'url', placeholder: 'https://' })}${field('Adresse publique du DPO', 'dpo', p.draft.dpo, { type: 'email', maxlength: 254 })}</div>
      ${area('Origines autorisées (une par ligne)', 'origins', p.draft.origins.join('\n'), { required: true, rows: 2 }, 'Protocole + domaine (+ port), sans chemin. Ex. https://www.exemple.fr')}
      ${saveBar()}</form></section></div>`;
}
export function bind(root) {
  withForm(root.querySelector('#settings'), async data => {
    const draft = structuredClone(project().draft);
    for (const key of ['site', 'controller', 'policy', 'dpo']) draft[key] = data.get(key);
    draft.origins = split(data.get('origins'));
    await saveDraft(draft);
    flash('Brouillon enregistré.');
    rerender();
  });
}
export const actions = {};
