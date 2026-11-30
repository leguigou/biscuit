import { html } from '../html.js';
import { icon } from '../icons.js';
import { project, saveDraft, serviceKey, split } from '../store.js';
import { action, area, checkbox, field, flash, heading, modal, note, select, toggle } from '../ui.js';
import { catalog, serviceFromCatalog } from '../catalog.js';

export const title = 'Services';
export const kinds = { script: 'JavaScript / SDK', iframe: 'Iframe', pixel: 'Pixel', google: 'Balise Google', gtm: 'Google Tag Manager', integration: 'Intégration manuelle' };
const flags = ['analytics_storage', 'ad_storage', 'ad_user_data', 'ad_personalization'];

export function view(p) {
  const label = s => s.purpose === 'necessary' ? 'Strictement nécessaire' : p.draft.purposes.find(x => x.id === s.purpose)?.name || s.purpose;
  return html`${heading('Services', 'Inventoriez les partenaires et associez chaque chargement à une finalité.',
    html`${action('Lancer l’inventaire', 'goto-inventory', 'btn ghost', 'inventory')}${action('Ajouter depuis le catalogue', 'catalog-services', 'btn', 'layers')}${action('Ajouter un service', 'new-service', 'btn primary', 'plus')}`)}
    <section class="card table-card"><div class="table-toolbar"><label class="search">${icon('search')}<span class="visually-hidden">Rechercher un service</span><input id="filter" type="search" placeholder="Rechercher : nom, responsable, finalité…"></label></div>
    <div class="overflow"><table><thead><tr><th>Service</th><th>Finalité</th><th>Type</th><th>Inventaire</th><th>Exécution</th><th><span class="visually-hidden">Actions</span></th></tr></thead><tbody>
    ${p.draft.services.map(s => html`<tr data-filter="${[s.name, s.code, s.controller, label(s), s.status].join(' ')}"><td><strong>${s.name}</strong><small>${[s.controller, s.code].filter(Boolean).join(' · ')}</small></td>
      <td>${label(s)}</td><td>${kinds[s.kind]}</td><td><span class="pill">${s.status}</span></td>
      <td><span class="pill ${s.enabled ? 'on' : ''}">${s.enabled ? 'Activé' : s.purpose === 'necessary' ? 'Déclaratif' : 'Inactif'}</span></td>
      <td><button class="btn small ghost" type="button" data-action="edit-service" data-id="${s.id}" aria-label="${'Modifier ' + s.name}">${icon('edit')}<span>Modifier</span></button></td></tr>`)}
    ${p.draft.services.length ? '' : html`<tr><td colspan="6" class="empty-row">Aucun service dans ce projet. Lancez l’inventaire pour repérer ceux du site.</td></tr>`}</tbody></table></div></section>`;
}
export function bind(root) {
  const filter = root.querySelector('#filter');
  filter.oninput = () => {
    const query = filter.value.trim().toLocaleLowerCase('fr');
    for (const row of root.querySelectorAll('[data-filter]')) row.hidden = !row.dataset.filter.toLocaleLowerCase('fr').includes(query);
  };
}
/** Éditeur de service. prefill : fiche pré-remplie (inventaire), enregistrée comme un nouveau service. */
export function serviceEditor(id, prefill = null) {
  const draft = structuredClone(project().draft);
  const existing = draft.services.find(s => s.id === id);
  const s = existing || prefill || { id: crypto.randomUUID(), kind: 'script', status: 'configuré', cleanup: [] };
  modal(existing ? 'Modifier le service' : 'Ajouter un service', html`<div class="form-grid">
      ${field('Nom du service', 'name', s.name, { required: true, maxlength: 200 })}
      ${field('Responsable de traitement', 'controller', s.controller, { required: true, maxlength: 200 })}
      ${field('Identifiant technique', 'code', s.code, { maxlength: 60, placeholder: s.id }, 'Utilisé par isServiceAllowed().')}
      ${select('Finalité', 'purpose', [...draft.purposes.map(p => [p.id, p.name]), ['necessary', 'Strictement nécessaire (information)']], s.purpose)}
      ${select('Type', 'kind', Object.entries(kinds), s.kind)}
      ${select('État de l’inventaire', 'status', ['configuré', 'observé', 'déclaré', 'à vérifier'].map(v => [v, v]), s.status)}
      ${field('URL ou identifiant Google / GTM', 'url', s.url, { maxlength: 2048 })}
      ${field('ID du conteneur (iframe)', 'target', s.target, { maxlength: 100 })}</div>
    ${toggle('enabled', 'Activer après autorisation de la finalité', 'Biscuit charge le service uniquement si le visiteur l’autorise.', s.enabled)}
    <h3>Informations dans la bannière</h3><div class="form-grid">
      ${field('Site du partenaire', 'website', s.website, { type: 'url', maxlength: 2048 })}
      ${field('Politique de confidentialité du partenaire', 'policy', s.policy, { type: 'url', maxlength: 2048 })}</div>
    <div class="form-grid">${field('Description courte', 'summary', s.summary, { maxlength: 200 }, 'Affichée sous le nom du service.')}
      ${field('Icône (URL HTTPS)', 'icon', s.icon, { type: 'url', maxlength: 2048, placeholder: 'https://www.exemple.fr/icones/service.svg' }, 'À héberger sur votre domaine : une icône chargée chez le partenaire lui transmettrait l’adresse IP du visiteur avant tout choix.')}</div>
    ${area('Description publique du service', 'note', s.note, { maxlength: 2000, rows: 3 })}
    ${area('Traceurs déclarés (nom | domaine | durée)', 'trackers', (s.trackers || []).map(t => [t.name, t.domain, t.duration].join(' | ')).join('\n'), { rows: 3, placeholder: '_ga | .exemple.fr | 13 mois' })}
    ${area('Traceurs propriétaires à effacer au retrait', 'cleanup', (s.cleanup || []).join('\n'), { rows: 2, placeholder: 'cookie:_ga, localStorage:nom, sessionStorage:nom' })}
    ${existing ? checkbox('remove', 'Supprimer ce service du brouillon', false, 'danger') : ''}`,
  'Enregistrer', async data => {
    let updated;
    if (data.has('remove')) draft.services = draft.services.filter(item => item.id !== s.id);
    else {
      const trackers = String(data.get('trackers')).split('\n').filter(line => line.trim()).map(line => {
        const [name, domain = '', duration = '', ...extra] = line.split('|').map(value => value.trim());
        if (extra.length) throw new Error('Saisissez au plus trois champs par traceur, séparés par « | ».');
        return { name, domain, duration };
      });
      updated = { ...s, ...Object.fromEntries(data), code: String(data.get('code')).trim(), enabled: data.has('enabled'), cleanup: split(data.get('cleanup')), trackers };
      if (updated.purpose === 'necessary') Object.assign(updated, { enabled: false, kind: 'integration', url: '', target: '' });
      if (existing) draft.services = draft.services.map(item => item.id === s.id ? updated : item);
      else draft.services.push(updated);
    }
    for (const flag of flags) {
      if (existing && draft.google[flag] === 'service:' + serviceKey(s)) {
        draft.google[flag] = updated?.enabled && ['google', 'integration'].includes(updated.kind) ? 'service:' + serviceKey(updated) : '';
      }
    }
    await saveDraft(draft);
    flash(prefill ? 'Service ajouté au brouillon.' : 'Brouillon enregistré.');
  }, { icon: 'services', wide: true, after: dialog => {
    const purpose = dialog.querySelector('[name=purpose]');
    const sync = () => { dialog.querySelector('[name=enabled]').disabled = dialog.querySelector('[name=kind]').disabled = purpose.value === 'necessary'; };
    purpose.addEventListener('change', sync);
    sync();
  } });
}
/** Catalogue : coche des services courants et choix de leur finalité, ajout groupé au brouillon. */
function catalogPicker() {
  const draft = structuredClone(project().draft);
  const purposes = draft.purposes;
  const declared = entry => draft.services.some(s => s.code === entry.id || s.name.toLocaleLowerCase('fr') === entry.name.toLocaleLowerCase('fr'));
  const target = entry => purposes.some(p => p.id === entry.purpose) ? entry.purpose : purposes[0]?.id;
  const rows = [...catalog].sort((a, b) => a.name.localeCompare(b.name, 'fr'));
  modal('Ajouter depuis le catalogue', html`
    <p>Cochez les services utilisés par le site et choisissez leur finalité. Ils sont ajoutés au brouillon, activés en <strong>intégration manuelle</strong> : votre site ou GTM les charge après accord (<code>BiscuitConsent.isServiceAllowed('identifiant')</code>). Vous pourrez ensuite modifier chaque fiche.</p>
    ${purposes.length ? '' : note('Créez d’abord une finalité dans l’écran Bannière.', 'warn')}
    <label class="search">${icon('search')}<span class="visually-hidden">Rechercher</span><input type="search" id="catalog-filter" placeholder="Rechercher : Google, Facebook, avis…"></label>
    <div class="catalog-list">${rows.map(entry => html`<div class="catalog-row" data-filter="${[entry.name, entry.controller, entry.summary, ...entry.aliases].join(' ')}">
      ${declared(entry) ? html`<span class="pill on">Déjà déclaré</span>` : checkbox('pick', '', false, 'catalog-check', entry.id)}
      <div class="catalog-info"><strong>${entry.name}</strong><small>${entry.summary || ''} · ${entry.controller}</small>${entry.note ? html`<small class="tip">${entry.note}</small>` : ''}</div>
      <span class="select catalog-purpose"><select name="${'purpose:' + entry.id}" aria-label="${'Finalité de ' + entry.name}"${declared(entry) ? html` disabled` : ''}>
        ${purposes.map(p => html`<option value="${p.id}"${p.id === target(entry) ? html` selected` : ''}>${p.name}</option>`)}</select>${icon('chevron', 'icon select-caret')}</span></div>`)}</div>
    ${note('Descriptions et durées des cookies indicatives : vérifiez-les auprès de chaque partenaire. Hébergez les icônes sur votre domaine si vous en ajoutez.')}`,
  'Ajouter la sélection', async data => {
    const picked = data.getAll('pick');
    if (!picked.length) throw new Error('Cochez au moins un service.');
    for (const id of picked) {
      const entry = catalog.find(item => item.id === id);
      const service = serviceFromCatalog(entry, [], purposes);
      Object.assign(service, { purpose: data.get('purpose:' + id) || service.purpose, kind: 'integration', url: '', enabled: true, status: 'déclaré' });
      draft.services.push(service);
    }
    await saveDraft(draft);
    flash(picked.length + ' service(s) ajouté(s) au brouillon.');
  }, { icon: 'layers', wide: true, submitIcon: 'plus', after: dialog => {
    const filter = dialog.querySelector('#catalog-filter');
    filter.addEventListener('input', () => {
      const query = filter.value.trim().toLocaleLowerCase('fr');
      for (const row of dialog.querySelectorAll('.catalog-row')) row.hidden = !row.dataset.filter.toLocaleLowerCase('fr').includes(query);
    });
  } });
}
export const actions = {
  'catalog-services': () => catalogPicker(),
  'new-service': () => serviceEditor(),
  'edit-service': button => serviceEditor(button.dataset.id)
};
