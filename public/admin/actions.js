// Actions communes à plusieurs écrans : publication avec revue des changements, copie de projet, création de projet.
import { html } from './html.js';
import { icon } from './icons.js';
import { api, app, endpoint, project, replaceProject } from './store.js';
import { checkbox, field, flash, modal, note, radioCards, select } from './ui.js';

export function publishState(latest) {
  if (!latest) return html`<span class="status warn"><i></i>Jamais publié</span>`;
  return html`<span class="status ok"><i></i>Version ${latest.number} en ligne</span>`;
}

const badge = { ajouté: 'on', supprimé: 'warn', modifié: '' };
async function publish(isReady) {
  const p = project();
  const page = app.page;
  const path = '/api/admin/projects/' + p.id;
  let review;
  try { review = await api(path + '/changes'); } catch (error) { flash(error.message); return; }
  if (project() !== p || app.page !== page || document.querySelector('#editor').open || !isReady()) return;
  if (review.draftHash !== p.draftHash) {
    flash('Le brouillon a changé. Rechargez la page pour relire la version enregistrée.');
    return;
  }
  const sections = Map.groupBy(review.changes, change => change.section);
  const nothing = review.identical;
  modal('Publier la configuration', html`
    <p><strong>${p.name}</strong> <span class="env-pill${p.environment === 'Production' ? ' prod' : ''}">${p.environment}</span></p>
    <p>${review.first ? 'Aucune version en ligne.' : 'Version ' + review.number + ' actuellement en ligne.'} La publication met à jour la configuration servie aux origines autorisées.</p>
    ${nothing ? note('Le brouillon est identique à la version en ligne : il n’y a rien à publier.')
      : review.first ? note('Première publication : la bannière sera servie aux visiteurs dès que le script est installé.')
      : review.scopeChanged ? note('Ces changements modifient ce que le visiteur accepte : tous les visiteurs devront refaire leur choix.', 'warn', 'warn')
      : note('Changements de présentation uniquement : les choix déjà enregistrés par les visiteurs sont conservés.', '', 'check')}
    ${review.changes.length ? html`<h3>${icon('diff')}${review.first ? 'Contenu de la première version' : 'Changements depuis la version ' + review.number}</h3><div class="changes">${[...sections].map(([section, items]) => html`
      <div class="change-group"><h4>${section}</h4><ul>${items.map(change => html`<li><span class="pill ${badge[change.change] ?? ''}">${change.change}</span><strong>${change.item}</strong>${change.detail ? html`<small>${change.detail}</small>` : ''}</li>`)}</ul></div>`)}</div>`
      : review.first || nothing ? '' : html`<p>La publication inclut des modifications techniques qui ne figurent pas dans le détail.</p>`}`,
  nothing ? '' : 'Publier la version ' + (review.number + 1), async () => {
    replaceProject(await api(path + '/publish', 'POST', { expected: review.draftHash }));
    app.page = 'history';
    flash('Nouvelle version publiée.');
  }, { icon: 'rocket', submitIcon: 'rocket', wide: true });
}

const parts = [['catalog', 'Finalités, services et Consent Mode', 'Inventaire des partenaires et signaux Google.'],
  ['texts', 'Textes, thème et langues', 'Tous les textes de la bannière et leurs traductions.'],
  ['appearance', 'Apparence', 'Couleurs, mise en page, logo et bouton de réouverture.'],
  ['settings', 'Responsable, politique et DPO', 'Informations légales affichées dans la bannière.']];
function copyProject() {
  const source = project();
  const others = app.data.projects.filter(p => p.id !== source.id);
  modal('Copier vers un autre projet', html`
    <p>Recopie la configuration du brouillon de <strong>${source.name}</strong> vers un autre projet, par exemple de Test vers Production.</p>
    ${select('Projet de destination', 'target', [...others.map(p => [p.id, p.name + ' · ' + p.environment]), ['new', '+ Nouveau projet']], others[0]?.id || 'new')}
    <div class="new-target form-grid">${field('Nom du nouveau projet', 'name', source.name.replace(/\s*·?\s*Test$/i, ''), { maxlength: 200 })}
      ${field('Origine du site', 'origin', '', { type: 'url', placeholder: 'https://www.exemple.fr' })}</div>
    <div class="new-target">${radioCards('Environnement', 'environment', [['Production', 'Production', ''], ['Test', 'Test', '']], source.environment === 'Test' ? 'Production' : 'Test', 'two')}</div>
    <fieldset class="radio-cards"><legend class="field-label">Éléments à copier</legend><div class="check-grid wide">${parts.map(([key, label, detail]) =>
      html`<div>${checkbox('parts', label, key !== 'settings' || source.environment !== 'Production', '', key)}<small class="hint">${detail}</small></div>`)}</div></fieldset>
    ${note('Seul le brouillon de destination change : ses origines, son jeton et ses versions publiées sont conservés. Relisez-le puis publiez-le.')}`,
  'Copier', async data => {
    const target = data.get('target');
    const chosen = data.getAll('parts');
    if (!chosen.length) throw new Error('Cochez au moins un élément à copier.');
    const payload = { target, parts: chosen };
    if (target === 'new') Object.assign(payload, { name: data.get('name'), origin: data.get('origin'), environment: data.get('environment') });
    replaceProject(await api(endpoint('copy'), 'POST', payload));
    app.page = 'home';
    flash('Configuration copiée dans le brouillon de « ' + project().name + ' ».');
  }, { icon: 'copy', submitIcon: 'copy', after: dialog => {
    const target = dialog.querySelector('[name=target]');
    const sync = () => {
      const isNew = target.value === 'new';
      for (const block of dialog.querySelectorAll('.new-target')) block.hidden = !isNew;
      for (const input of dialog.querySelectorAll('[name=name], [name=origin]')) input.required = isNew;
    };
    target.addEventListener('change', sync);
    sync();
  } });
}
function newProject() {
  modal('Nouveau projet', html`${field('Nom du projet', 'name', '', { required: true, maxlength: 200 })}
    ${radioCards('Environnement', 'environment', [['Test', 'Test', 'Recette, préproduction.'], ['Production', 'Production', 'Site public visité par les clients.']], 'Test', 'two')}
    ${field('Origine du site', 'origin', '', { required: true, type: 'url', placeholder: 'https://test.example.com' }, 'Protocole et domaine, sans chemin.')}`,
  'Créer', async data => {
    replaceProject(await api('/api/admin/projects', 'POST', Object.fromEntries(data)));
    app.page = 'home';
    flash('Projet créé.');
  }, { icon: 'plus', submitIcon: 'plus' });
}
export const actions = { publish, 'copy-project': copyProject, 'new-project': newProject };
