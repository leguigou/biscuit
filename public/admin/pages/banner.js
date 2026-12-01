import { html, mount } from '../html.js';
import { icon } from '../icons.js';
import { app, project, rerender, saveDraft } from '../store.js';
import { action, callout, checkbox, field, flash, heading, link, modal, note, previewEditor, radioCards, richArea, saveBar, select, toggle, withForm } from '../ui.js';
import { assignService, toggleService } from './services.js';

export const title = 'Bannière';
const textFields = [
  ['title', 'Titre', 160], ['message', 'Message principal', 1200], ['intro', 'Message complémentaire', 800],
  ['reject', 'Bouton « refuser »', 40], ['accept', 'Bouton « accepter »', 40], ['customize', 'Bouton « personnaliser »', 40], ['save', 'Bouton « enregistrer »', 60],
  ['close', 'Bouton « fermer »', 40], ['policyLabel', 'Lien politique', 80], ['dpoLabel', 'Lien DPO', 80],
  ['checkAll', 'Interrupteur « tout cocher »', 40], ['back', 'Bouton « retour »', 40], ['acceptAll', 'Bouton « j’accepte tout »', 40], ['next', 'Bouton « suivant »', 40],
  ['finish', 'Bouton « terminer »', 40], ['googleTitle', 'Titre de l’étape Google', 160], ['googleIntro', 'Texte de l’étape Google', 800],
  ['necessaryTitle', 'Titre de la section nécessaire', 160], ['necessarySubtitle', 'Sous-titre de la section nécessaire', 200], ['necessary', 'Description de la section nécessaire', 800]
];
const pick = keys => textFields.filter(([key]) => keys.includes(key));
const long = ['message', 'intro', 'necessary', 'googleIntro'];
const languagesOf = p => p.draft.languages?.length ? p.draft.languages : ['fr'];
const names = () => app.data.languages;
let previewConnection;

function previewState(p) {
  if (app.bannerPreview?.projectId !== p.id) app.bannerPreview = { projectId: p.id, screen: 'home', mode: 'settings' };
  const state = app.bannerPreview;
  if (state.purpose !== 'necessary' && !p.draft.purposes.some(purpose => purpose.id === state.purpose)) {
    state.purpose = p.draft.purposes[0]?.id || 'necessary';
  }
  return state;
}

function serviceList(p, purpose) {
  const finality = p.draft.purposes.find(item => item.id === purpose);
  const services = p.draft.services.filter(service => service.purpose === purpose);
  const necessary = purpose === 'necessary';
  const stepped = p.draft.appearance?.flow === 'steps';
  const visible = necessary ? !stepped || services.length > 0
    : !p.draft.onlyUsedPurposes || services.some(service => service.enabled);
  const canAssign = p.draft.services.some(service => service.purpose !== purpose && service.purpose !== 'necessary');
  return html`
    ${finality ? html`<div class="preview-choice-mode">
      <div><strong>Choix du visiteur</strong>
      <p class="hint">${finality.byService ? 'Chaque service actif a son propre interrupteur.' : 'Un seul interrupteur commande tous les services actifs de cette finalité.'}</p></div>
      ${action(finality.byService ? 'Revenir au choix global' : 'Activer le choix par service', 'toggle-purpose-choice',
        finality.byService ? 'btn small ghost' : 'btn small primary', '', { purpose })}
    </div>` : ''}
    ${!visible ? html`<p class="hint">${necessary ? 'Cette fenêtre apparaît quand un service nécessaire est déclaré.'
      : 'Cette finalité est masquée dans la bannière. Ajoutez ou activez un service pour l’afficher.'}</p>` : ''}
    ${services.length ? html`<ul class="preview-service-list">${services.map(service => html`
      <li><div><strong>${service.name}</strong> <span class="pill ${service.enabled ? 'on' : ''}">${necessary ? 'Déclaratif' : service.enabled ? 'Actif' : 'Inactif'}</span></div>
        <div class="row">
          ${necessary ? '' : html`<button class="btn small ghost" type="button" data-action="toggle-preview-service" data-id="${service.id}"
            aria-label="${(service.enabled ? 'Désactiver ' : 'Activer ') + service.name}">${service.enabled ? 'Désactiver' : 'Activer'}</button>`}
          <button class="btn small ghost" type="button" data-action="edit-service" data-id="${service.id}" aria-label="${'Modifier ' + service.name}">${icon('edit')}<span>Modifier</span></button>
        </div></li>`)}</ul>` : html`<p class="hint">Aucun service associé.</p>`}
    <div class="row">
      ${necessary ? '' : action('Ajouter depuis le catalogue', 'catalog-services', 'btn small', 'plus', { purpose })}
      ${!necessary && canAssign ? action('Associer un service existant', 'assign-preview-service', 'btn small ghost', '', { purpose }) : ''}
      ${visible ? html`<button type="button" class="btn small ghost" data-preview-jump>${icon('eye')}Voir dans l’aperçu</button>` : ''}
    </div>`;
}

function previewServices(p, state) {
  const stepped = p.draft.appearance?.flow === 'steps';
  const options = p.draft.purposes.map(purpose => [purpose.id, purpose.name]);
  return html`<section class="card preview-services" id="banner-preview-services" aria-labelledby="banner-preview-services-title">
    <h2 id="banner-preview-services-title">${icon('services')}Services de l’aperçu</h2>
    ${select(stepped ? 'Fenêtre de la bannière' : 'Finalité de la bannière', 'preview-purpose',
      [...options, ['necessary', 'Strictement nécessaires']], state.purpose,
      stepped ? 'La sélection suit la finalité affichée dans l’aperçu.' : 'Les services sont regroupés par finalité dans l’écran de personnalisation.')}
    <p class="hint preview-context" data-preview-context role="status" hidden></p>
    <div data-preview-services>${serviceList(p, state.purpose)}</div>
  </section>`;
}

function textInputs(values, placeholders = {}) {
  const input = ([key, label, max]) => long.includes(key)
    ? richArea(label, key, values[key], { maxlength: max, rows: key === 'message' ? 6 : 3, placeholder: placeholders[key] }, key === 'message' ? 'Laissez vide pour le texte automatique (responsable et finalités). Séparez les paragraphes par une ligne vide.'
      : key === 'intro' ? 'Facultatif : rien n’est affiché si le champ est vide. Exemple : « Votre choix est conservé pendant 6 mois… »' : '')
    : field(label, key, values[key], { maxlength: max, placeholder: placeholders[key] });
  return html`${pick(['title', 'message', 'intro']).map(input)}
    <details class="service-fields"><summary>Libellés des boutons et liens</summary><div class="form-grid">${pick(['reject', 'accept', 'customize', 'save', 'close', 'policyLabel', 'dpoLabel']).map(input)}</div>
    ${note('Gardez un refus explicite et aussi accessible que l’acceptation.')}</details>
    <details class="service-fields"><summary>Libellés du parcours par étapes et de Google</summary><p class="hint">À configurer si vous utilisez le parcours par étapes ou l’écran Google facultatif.</p>
    <div class="form-grid">${pick(['checkAll', 'back', 'acceptAll', 'next', 'finish', 'googleTitle']).map(input)}</div>${pick(['googleIntro']).map(input)}
    </details><details class="service-fields"><summary>Texte des services strictement nécessaires</summary>${pick(['necessaryTitle', 'necessarySubtitle', 'necessary']).map(input)}</details>`;
}

export function view(p) {
  const state = previewState(p);
  const languages = languagesOf(p);
  const current = languages.includes(app.bannerLang) ? app.bannerLang : languages[0];
  const primary = current === languages[0];
  const cfg = p.draft.banner || {};
  const translation = p.draft.translations?.[current] || {};
  const tabs = html`<div class="tabs" role="group" aria-label="Langue des textes">${languages.map((code, i) =>
    html`<button class="tab" type="button" data-action="banner-lang" data-lang="${code}" aria-pressed="${String(code === current)}">${names()[code] || code}${i === 0 ? ' · principale' : ''}</button>`)}
    <button class="tab add" type="button" data-action="manage-languages">${icon('globe')}<span>Langues</span></button></div>`;
  const form = primary
    ? html`${radioCards('Thème de la bannière', 'theme', [['auto', 'Selon le système', 'Suit le réglage clair/sombre du visiteur.'], ['light', 'Clair', ''], ['dark', 'Sombre', '']], p.draft.theme, 'three')}
      ${toggle('onlyUsedPurposes', 'Afficher uniquement les finalités utilisées', 'Une finalité sans service actif reste hors de la bannière. Ajoutez une intégration manuelle pour un usage piloté par votre site.', p.draft.onlyUsedPurposes)}
      ${textInputs(cfg, { title: 'Vos choix de confidentialité', message: p.draft.controller + ' et ses partenaires utilisent des cookies pour…', intro: 'Facultatif · laissez vide pour ne rien afficher',
        reject: 'Tout refuser', accept: 'Tout accepter', customize: 'Personnaliser', save: 'Enregistrer mes choix', close: 'Fermer', policyLabel: 'Politique de confidentialité',
        dpoLabel: 'Contacter le DPO', checkAll: 'Tout cocher', back: 'Retour', acceptAll: 'J’accepte tout', next: 'Suivant', finish: 'Terminer',
        googleTitle: 'Décidez comment Google utilise vos données', googleIntro: 'Choisissez comment Google peut collecter et utiliser vos données sur ce site.', necessaryTitle: 'Fonctionnement du site', necessary: 'Mémorise votre choix et permet les fonctions indispensables du site.' })}`
    : html`${note('Laissez un champ vide pour utiliser le texte standard de Biscuit dans cette langue. Le texte principal est rappelé en gris.')}
      ${textInputs(translation.banner || {}, cfg)}
      <h3>Finalités</h3>${p.draft.purposes.map(purpose => html`<div class="form-grid">
        ${field('Nom · ' + purpose.name, 'purpose-name:' + purpose.id, translation.purposes?.[purpose.id]?.name, { maxlength: 100, placeholder: purpose.name })}
        ${field('Description', 'purpose-description:' + purpose.id, translation.purposes?.[purpose.id]?.description, { maxlength: 600, placeholder: purpose.description })}</div>`)}
      ${field('Libellé du bouton de réouverture', 'label', translation.label, { maxlength: 60, placeholder: p.draft.appearance?.label || 'Gérer mes cookies' })}`;
  return html`${heading('Bannière', 'Le visiteur garde la main sur ses préférences à tout moment.', link('Ouvrir l’aperçu', '/preview?project=' + p.id + '&lang=' + current, 'btn ghost', 'eye'))}
    <details class="service-fields banner-guidance"><summary>Vérifier les règles de consentement</summary>${callout('Ce que garantit la bannière', [
      ['Refus aussi simple que l’acceptation :', '« Tout refuser » et « Tout accepter » au premier niveau, même apparence.'],
      ['Rien n’est coché par défaut :', 'les finalités facultatives restent désactivées tant que le visiteur ne les active pas.'],
      ['Services pilotés par Biscuit :', 'ils restent bloqués tant que le visiteur n’a pas donné son accord. Vérifiez aussi les scripts déjà installés sur le site.'],
      ['Retrait permanent :', 'le bouton ou le lien #biscuit-preferences permet de modifier ou retirer son choix à tout moment.'],
      ['Durée :', 'le choix (accord ou refus) est conservé six mois puis redemandé.']
    ], 'Ces garanties techniques ne remplacent pas l’analyse juridique : la qualification des traceurs et les textes restent sous la responsabilité de l’exploitant.')}</details>
    ${tabs}
    ${previewEditor('/preview?project=' + p.id + '&embedded=1&lang=' + current + (state.screen === 'home' ? '' : '&screen=' + encodeURIComponent(state.screen)), 'Aperçu interactif de la bannière',
      html`<h2>${icon('banner')}${primary ? 'Textes et thème' : 'Traduction · ' + (names()[current] || current)}</h2><form id="banner-form" data-lang="${current}">${form}${saveBar('Enregistrer et actualiser l’aperçu')}</form>`,
      { services: previewServices(p, state), mode: state.mode })}
    <section class="card purpose-list"><div class="section-heading"><h2>${icon('layers')}Finalités facultatives</h2>${action('Ajouter une finalité', 'new-purpose', 'btn', 'plus')}</div>
    <p class="hint">${p.draft.appearance?.flow === 'steps' ? 'Une fenêtre par finalité dans le parcours visiteur.' : 'Les finalités regroupent les services dans l’écran de personnalisation.'}</p>
    ${p.draft.purposes.map(purpose => {
      const count = p.draft.services.filter(service => service.purpose === purpose.id).length;
      return html`<div class="purpose-row"><div><strong>${purpose.name}${purpose.byService ? html` <span class="pill">Choix par service</span>` : ''}
        <span class="pill">${count ? count + (count > 1 ? ' services' : ' service') : 'Aucun service'}</span></strong><p>${purpose.description}</p></div>
        <div class="row"><button class="btn small" type="button" data-purpose-services="${purpose.id}">Gérer les services</button>
        ${action('Modifier la finalité', 'edit-purpose', 'btn small ghost', 'edit', { id: purpose.id })}</div></div>`;
    })}</section>`;
}
export function bind(root, p) {
  const state = previewState(p);
  const frame = root.querySelector('.frame-card iframe');
  const rail = root.querySelector('#banner-preview-services');
  const selection = rail.querySelector('[name=preview-purpose]');
  const list = rail.querySelector('[data-preview-services]');
  const context = rail.querySelector('[data-preview-context]');
  function selectPurpose(id) {
    if (![...selection.options].some(option => option.value === id) || state.purpose === id) return;
    state.purpose = selection.value = id;
    mount(list, serviceList(p, id));
  }
  function showContext() {
    const message = state.screen === 'google' ? 'L’étape Google affiche les signaux de Consent Mode. Choisissez une finalité pour gérer ses services.' : '';
    context.hidden = !message;
    if (context.textContent !== message) context.textContent = message;
  }
  previewConnection?.abort();
  const controller = new AbortController();
  previewConnection = controller;
  window.addEventListener('message', event => {
    if (!frame.isConnected) { controller.abort(); return; }
    if (event.origin !== location.origin || event.source !== frame.contentWindow || event.data?.type !== 'biscuit-preview-screen') return;
    const screen = event.data.screen;
    if (typeof screen !== 'string') return;
    state.screen = screen;
    showContext();
    if (event.data.initial) return;
    if (screen.startsWith('purpose:')) selectPurpose(screen.slice(8));
    else if (screen === 'necessary') selectPurpose('necessary');
  }, { signal: controller.signal });
  showContext();
  selection.addEventListener('change', () => selectPurpose(selection.value));
  root.querySelector('.preview-switch').addEventListener('change', event => { state.mode = event.target.value; });
  root.addEventListener('click', event => {
    const manage = event.target.closest('[data-purpose-services]');
    if (manage) {
      selectPurpose(manage.dataset.purposeServices);
      state.mode = 'preview';
      root.querySelector('[name=editor-view][value=preview]').checked = true;
      rail.scrollIntoView({ block: 'start' });
      selection.focus({ preventScroll: true });
    } else if (event.target.closest('[data-preview-jump]')) {
      const screen = state.purpose === 'necessary' ? 'necessary' : 'purpose:' + state.purpose;
      frame.contentWindow.postMessage({ type: 'biscuit-preview-jump', screen }, location.origin);
      frame.closest('.frame-card').scrollIntoView({ block: 'nearest' });
    }
  });
  const form = root.querySelector('#banner-form');
  withForm(form, async data => {
    const p = project();
    const draft = structuredClone(p.draft);
    const lang = form.dataset.lang;
    const texts = Object.fromEntries(textFields.map(([key]) => [key, String(data.get(key) ?? '')]));
    if (lang === languagesOf(p)[0]) {
      draft.theme = data.get('theme');
      draft.banner = texts;
      draft.onlyUsedPurposes = data.has('onlyUsedPurposes');
    } else {
      const purposes = Object.fromEntries(p.draft.purposes.map(purpose => [purpose.id,
        { name: String(data.get('purpose-name:' + purpose.id) ?? ''), description: String(data.get('purpose-description:' + purpose.id) ?? '') }]));
      draft.translations = { ...draft.translations, [lang]: { banner: texts, purposes, label: String(data.get('label') ?? '') } };
    }
    await saveDraft(draft);
    flash('Brouillon enregistré.');
    rerender();
  });
}
async function togglePurposeChoice(button) {
  const draft = structuredClone(project().draft);
  const purpose = draft.purposes.find(item => item.id === button.dataset.purpose);
  if (!purpose) return;
  const main = button.closest('main');
  const focused = document.activeElement === button;
  purpose.byService = !purpose.byService;
  main.inert = true;
  try {
    await saveDraft(draft);
    flash(purpose.byService ? 'Choix par service activé dans le brouillon.' : 'Choix global rétabli dans le brouillon.');
    if (main.isConnected) rerender();
  } catch (error) {
    flash(error.message);
  } finally {
    main.inert = false;
    if (focused && document.activeElement === document.body && app.page === 'banner') {
      document.querySelector('[data-action="toggle-purpose-choice"]')?.focus({ preventScroll: true });
    }
  }
}

function purposeEditor(id) {
  const draft = structuredClone(project().draft);
  const old = draft.purposes.find(p => p.id === id);
  const deletable = old && !draft.services.some(s => s.purpose === old.id) && !Object.values(draft.google).includes(old.id);
  modal(old ? 'Modifier la finalité' : 'Ajouter une finalité', html`
    ${field('Nom', 'name', old?.name, { required: true, maxlength: 100 })}
    ${richArea('Description pour les visiteurs', 'description', old?.description, { required: true, maxlength: 600, rows: 3 })}
    ${toggle('byService', 'Choix par service', 'Le visiteur peut autoriser chaque service de cette finalité séparément.', old?.byService)}
    ${old ? '' : field('Identifiant pour l’intégration', 'id', '', { required: true, maxlength: 60, pattern: '[a-z0-9\\-]+', placeholder: 'publicite-contextuelle' }, 'Minuscules, chiffres et tirets.')}
    ${deletable ? checkbox('remove', 'Supprimer cette finalité', false, 'danger') : ''}`,
  'Enregistrer', async data => {
    if (data.has('remove')) draft.purposes = draft.purposes.filter(p => p.id !== old.id);
    else {
      const value = { id: old?.id || data.get('id'), name: data.get('name'), description: data.get('description'), byService: data.has('byService') };
      draft.purposes = old ? draft.purposes.map(p => p.id === old.id ? value : p) : [...draft.purposes, value];
    }
    await saveDraft(draft);
    flash('Brouillon enregistré.');
  }, { icon: 'layers' });
}
function languagesEditor() {
  const p = project();
  const current = languagesOf(p);
  modal('Langues de la bannière', html`
    <p>La bannière s’affiche dans la langue de la page du site (attribut <code>lang</code>) si elle est proposée, sinon dans la langue principale.</p>
    ${radioCards('Langue principale (textes de l’onglet principal)', 'primary', Object.entries(names()).map(([code, name]) => [code, name, '']), current[0], 'three')}
    <fieldset class="radio-cards"><legend class="field-label">Langues proposées en plus</legend><div class="check-grid">${Object.entries(names()).map(([code, name]) =>
      checkbox('lang', name, current.includes(code), '', code))}</div></fieldset>
    ${note('Les textes standard de Biscuit sont traduits en six langues ; faites relire vos textes personnalisés par une personne qui maîtrise la langue.', 'warn')}`,
  'Enregistrer', async data => {
    const primary = data.get('primary');
    const languages = [primary, ...data.getAll('lang').filter(code => code !== primary)];
    const draft = structuredClone(p.draft);
    draft.languages = languages;
    draft.translations = Object.fromEntries(Object.entries(draft.translations || {}).filter(([code]) => languages.slice(1).includes(code)));
    await saveDraft(draft);
    app.bannerLang = languages.includes(app.bannerLang) ? app.bannerLang : primary;
    flash('Langues enregistrées.');
  }, { icon: 'globe' });
}
export const actions = {
  'banner-lang': button => { app.bannerLang = button.dataset.lang; rerender(); },
  'manage-languages': () => languagesEditor(),
  'new-purpose': () => purposeEditor(),
  'edit-purpose': button => purposeEditor(button.dataset.id),
  'toggle-purpose-choice': togglePurposeChoice,
  'assign-preview-service': button => assignService(button.dataset.purpose),
  'toggle-preview-service': toggleService
};
