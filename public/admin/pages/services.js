import { html } from '../html.js';
import { icon } from '../icons.js';
import { app, project, rerender, saveDraft, serviceKey, split } from '../store.js';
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
    <div class="overflow services-table" role="region" aria-label="Liste des services" tabindex="0"><table><thead><tr><th>Service</th><th>Finalité</th><th>Type</th><th>Inventaire</th><th>Exécution</th><th><span class="visually-hidden">Actions</span></th></tr></thead><tbody>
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
async function saveService(draft, existing, updated) {
  if (existing) {
    draft.services = updated
      ? draft.services.map(service => service.id === existing.id ? updated : service)
      : draft.services.filter(service => service.id !== existing.id);
    for (const flag of flags) {
      if (draft.google[flag] === 'service:' + serviceKey(existing)) {
        draft.google[flag] = updated?.enabled && ['google', 'integration'].includes(updated.kind) ? 'service:' + serviceKey(updated) : '';
      }
    }
  } else draft.services.push(updated);
  await saveDraft(draft);
}

export async function toggleService(button) {
  const p = project();
  const page = app.page;
  const draft = structuredClone(p.draft);
  const existing = draft.services.find(service => service.id === button.dataset.id);
  if (!existing || existing.purpose === 'necessary') return;
  button.disabled = true;
  try {
    await saveService(draft, existing, { ...existing, enabled: !existing.enabled });
    flash(existing.enabled ? 'Service désactivé dans le brouillon.' : 'Service activé dans le brouillon.');
    if (app.page === page && project()?.id === p.id) rerender();
  } catch (error) {
    flash(error.message);
  } finally { button.disabled = false; }
}

export function assignService(purposeId) {
  const draft = structuredClone(project().draft);
  const purpose = draft.purposes.find(item => item.id === purposeId);
  const available = draft.services.filter(service => service.purpose !== 'necessary' && service.purpose !== purposeId);
  if (!purpose || !available.length) return;
  modal('Associer un service à ' + purpose.name, html`
    <p>Choisissez un service pour le déplacer dans cette finalité du brouillon.</p>
    ${select('Service déclaré', 'service', available.map(service => {
      const current = draft.purposes.find(item => item.id === service.purpose);
      return [service.id, [service.name, current?.name].filter(Boolean).join(' · ')];
    }), available[0].id)}`,
  'Associer le service', async data => {
    const existing = available.find(service => service.id === data.get('service'));
    if (!existing) throw new Error('Choisissez un service déclaré.');
    await saveService(draft, existing, { ...existing, purpose: purposeId });
    flash('Service associé dans le brouillon.');
  }, { icon: 'services' });
}

/** Éditeur de service, avec une fiche préremplie en cas d’ajout depuis l’inventaire. */
export function serviceEditor(id, prefill = null) {
  const draft = structuredClone(project().draft);
  const existing = draft.services.find(s => s.id === id);
  const s = existing || prefill || { id: crypto.randomUUID(), kind: 'integration', status: 'configuré', cleanup: [] };
  modal(existing ? 'Modifier le service' : 'Ajouter un service', html`<div class="form-grid">
      ${field('Nom du service', 'name', s.name, { required: true, maxlength: 200 })}
      ${field('Responsable de traitement', 'controller', s.controller, { required: true, maxlength: 200 }, 'Organisation responsable des données pour cet usage.')}
      ${select('Finalité dans la bannière', 'purpose', [['', 'Choisir selon l’usage'], ...draft.purposes.map(p => [p.id, p.name]), ['necessary', 'Strictement nécessaire (information)']], s.purpose,
        'Le service s’affiche dans cette finalité. Dans le parcours par étapes, chaque finalité a sa propre fenêtre.')}
      ${select('Qui charge le service ?', 'kind', Object.entries(kinds).map(([key, text]) => [key, key === 'integration' ? 'Mon site ou GTM (intégration manuelle)' : 'Biscuit · ' + text]), s.kind)}</div>
    <div data-service-manual>${note('Pour une intégration manuelle, votre site ou GTM doit vérifier le choix avant de lancer le service. Cette fiche seule ne bloque pas une balise déjà installée.')}</div>
    <div data-service-necessary>${note('Ce service est présenté pour information sans bouton de consentement. Justifiez son caractère indispensable dans votre documentation.')}</div>
    <div data-service-optional>${toggle('enabled', 'Proposer ce service dans la bannière', 'Le service pourra être autorisé par le visiteur. Laissez désactivé si vous faites uniquement l’inventaire.', s.enabled)}</div>
    <div data-service-url>${field('URL ou identifiant Google / GTM', 'url', s.url, { maxlength: 2048 })}</div>
    <div data-service-target>${field('ID du conteneur (iframe)', 'target', s.target, { maxlength: 100 })}</div>
    ${field('Description courte', 'summary', s.summary, { maxlength: 200 }, 'Expliquez à quoi sert ce service pour le visiteur.')}
    <details class="service-fields"><summary>Informations complémentaires dans la bannière</summary><div class="form-grid">
      ${field('Site du partenaire', 'website', s.website, { type: 'url', maxlength: 2048 })}
      ${field('Politique de confidentialité du partenaire', 'policy', s.policy, { type: 'url', maxlength: 2048 })}</div>
    ${field('Icône (URL HTTPS)', 'icon', s.icon, { type: 'url', maxlength: 2048, placeholder: 'https://www.exemple.fr/icones/service.svg' }, 'Hébergez-la sur votre domaine pour éviter une requête au partenaire avant le choix.')}
    ${area('Description publique du service', 'note', s.note, { maxlength: 2000, rows: 3 })}
    ${area('Traceurs déclarés (nom | domaine | durée)', 'trackers', (s.trackers || []).map(t => [t.name, t.domain, t.duration].join(' | ')).join('\n'), { rows: 3, placeholder: '_ga | .exemple.fr | 13 mois' })}</details>
    <details class="service-fields"><summary>Réglages techniques et inventaire</summary>
    ${field('Identifiant technique', 'code', s.code, { maxlength: 60, placeholder: s.id }, 'Utilisé par isServiceAllowed().')}
    ${select('État de l’inventaire', 'status', ['configuré', 'observé', 'déclaré', 'à vérifier'].map(v => [v, v]), s.status)}
    ${area('Traceurs propriétaires à effacer au retrait', 'cleanup', (s.cleanup || []).join('\n'), { rows: 2, placeholder: 'cookie:_ga, localStorage:nom, sessionStorage:nom' })}
    ${existing ? checkbox('remove', 'Supprimer ce service du brouillon', false, 'danger') : ''}</details>`,
  'Enregistrer', async data => {
    let updated;
    if (!data.has('remove')) {
      const trackers = String(data.get('trackers')).split('\n').filter(line => line.trim()).map(line => {
        const [name, domain = '', duration = '', ...extra] = line.split('|').map(value => value.trim());
        if (extra.length) throw new Error('Saisissez au plus trois champs par traceur, séparés par « | ».');
        return { name, domain, duration };
      });
      updated = { ...s, ...Object.fromEntries(data), code: String(data.get('code')).trim(), enabled: data.has('enabled'), cleanup: split(data.get('cleanup')), trackers };
      if (updated.purpose === 'necessary') Object.assign(updated, { enabled: false, kind: 'integration', url: '', target: '' });
      if (updated.kind !== 'iframe') updated.target = '';
      if (updated.kind === 'integration' && s.kind !== 'integration') updated.url = '';
    }
    await saveService(draft, existing, updated);
    flash(prefill ? 'Service ajouté au brouillon.' : 'Brouillon enregistré.');
  }, { icon: 'services', wide: true, after: dialog => {
    const purpose = dialog.querySelector('[name=purpose]');
    purpose.required = true;
    const kind = dialog.querySelector('[name=kind]');
    const enabled = dialog.querySelector('[name=enabled]');
    const url = dialog.querySelector('[name=url]');
    const target = dialog.querySelector('[name=target]');
    const urlField = dialog.querySelector('[data-service-url]');
    const urlLabels = { script: 'Adresse du script JavaScript', iframe: 'Adresse du contenu à intégrer', pixel: 'Adresse du pixel',
      google: 'Identifiant de la balise Google', gtm: 'Identifiant du conteneur GTM' };
    const sync = () => {
      const necessary = purpose.value === 'necessary';
      const manual = kind.value === 'integration';
      const iframe = kind.value === 'iframe' && !necessary;
      kind.disabled = enabled.disabled = necessary;
      dialog.querySelector('[data-service-necessary]').hidden = !necessary;
      dialog.querySelector('[data-service-optional]').hidden = necessary;
      dialog.querySelector('[data-service-manual]').hidden = necessary || !manual;
      urlField.hidden = url.disabled = necessary || manual;
      urlField.querySelector('.field-label').textContent = urlLabels[kind.value] || 'Adresse du service';
      url.placeholder = { google: 'G-XXXXXXXXXX', gtm: 'GTM-XXXXXXX' }[kind.value] || 'https://…';
      dialog.querySelector('[data-service-target]').hidden = target.disabled = !iframe;
      url.required = !url.disabled && enabled.checked;
      target.required = iframe && enabled.checked;
    };
    purpose.addEventListener('change', sync);
    kind.addEventListener('change', sync);
    enabled.addEventListener('change', sync);
    sync();
  } });
}
/** Catalogue : coche des services courants et choix de leur finalité, ajout groupé au brouillon. */
export function catalogPicker(purposeId) {
  const draft = structuredClone(project().draft);
  const purposes = draft.purposes;
  const destination = purposes.find(purpose => purpose.id === purposeId);
  const declared = entry => draft.services.some(s => s.code === entry.id || s.name.toLocaleLowerCase('fr') === entry.name.toLocaleLowerCase('fr'));
  const target = entry => purposes.some(p => p.id === entry.purpose) ? entry.purpose : purposes[0]?.id;
  const rows = [...catalog].sort((a, b) => a.name.localeCompare(b.name, 'fr'));
  modal('Ajouter depuis le catalogue', html`
    ${destination ? html`<p>Les services sélectionnés seront ajoutés à <strong>${destination.name}</strong>.</p>` : ''}
    <p>Cochez les services utilisés par le site. Ils seront activés dans le brouillon en <strong>intégration manuelle</strong>. Votre site ou GTM doit vérifier l’accord avant de les charger.</p>
    ${purposes.length ? '' : note('Créez d’abord une finalité dans l’écran Bannière.', 'warn')}
    <label class="search">${icon('search')}<span class="visually-hidden">Rechercher</span><input type="search" id="catalog-filter" placeholder="Rechercher : Google, Facebook, avis…"></label>
    <div class="catalog-list">${rows.map(entry => {
      const alreadyAdded = declared(entry);
      const info = html`<span class="catalog-info"><strong>${entry.name}</strong><small>${entry.summary || ''} · ${entry.controller}</small>${entry.note ? html`<small class="tip">${entry.note}</small>` : ''}</span>`;
      return html`<div class="catalog-row${destination ? ' fixed-purpose' : ''}" data-filter="${[entry.name, entry.controller, entry.summary, ...entry.aliases].join(' ')}">
      ${alreadyAdded ? html`<div class="catalog-declared">${info}<span class="pill on">Déjà déclaré</span></div>` : checkbox('pick', info, false, 'catalog-check', entry.id)}
      ${destination || alreadyAdded ? '' : html`<span class="select catalog-purpose"><select name="${'purpose:' + entry.id}" aria-label="${'Finalité de ' + entry.name}">
        ${purposes.map(p => html`<option value="${p.id}"${p.id === target(entry) ? html` selected` : ''}>${p.name}</option>`)}</select>${icon('chevron', 'icon select-caret')}</span>`}</div>`;
    })}</div>
    <p class="hint" data-catalog-empty hidden>Aucun service ne correspond à la recherche.</p>
    ${note('Descriptions et durées des cookies indicatives : vérifiez-les auprès de chaque partenaire. Hébergez les icônes sur votre domaine si vous en ajoutez.')}`,
  'Ajouter la sélection', async data => {
    const picked = data.getAll('pick');
    if (!picked.length) throw new Error('Cochez au moins un service.');
    if (!purposes.length) throw new Error('Créez une finalité avant d’ajouter des services.');
    for (const id of picked) {
      const entry = catalog.find(item => item.id === id);
      const service = serviceFromCatalog(entry, [], purposes);
      Object.assign(service, { purpose: destination?.id || data.get('purpose:' + id) || service.purpose, kind: 'integration', url: '', enabled: true, status: 'déclaré' });
      draft.services.push(service);
    }
    await saveDraft(draft);
    flash(picked.length + ' service(s) ajouté(s) au brouillon.');
  }, { icon: 'layers', wide: true, submitIcon: 'plus', after: dialog => {
    const filter = dialog.querySelector('#catalog-filter');
    filter.addEventListener('input', () => {
      const query = filter.value.trim().toLocaleLowerCase('fr');
      let found = false;
      for (const row of dialog.querySelectorAll('.catalog-row')) {
        row.hidden = !row.dataset.filter.toLocaleLowerCase('fr').includes(query);
        if (!row.hidden) found = true;
      }
      dialog.querySelector('[data-catalog-empty]').hidden = found;
      dialog.querySelector('.catalog-list').hidden = !found;
    });
  } });
}
export const actions = {
  'catalog-services': button => catalogPicker(button.dataset.purpose),
  'new-service': () => serviceEditor(),
  'edit-service': button => serviceEditor(button.dataset.id)
};
