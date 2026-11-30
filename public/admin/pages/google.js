import { html } from '../html.js';
import { icon } from '../icons.js';
import { project, rerender, saveDraft, serviceKey } from '../store.js';
import { flash, heading, link, note, saveBar, select, toggle, withForm } from '../ui.js';

export const title = 'Consent Mode v2';
const flags = { analytics_storage: 'Mesure d’audience', ad_storage: 'Stockage publicitaire', ad_user_data: 'Données publicitaires', ad_personalization: 'Publicité personnalisée' };
export function view(p) {
  const targets = [['', 'Toujours refusé'], ...p.draft.purposes.map(purpose => [purpose.id, 'Finalité · ' + purpose.name]),
    ...p.draft.services.filter(s => s.enabled && ['google', 'integration'].includes(s.kind)).map(s => ['service:' + serviceKey(s), 'Service · ' + s.name])];
  return html`${heading('Google Consent Mode v2', 'À configurer si votre site utilise des balises Google de mesure ou de publicité.')}
    <section class="card"><div class="section-heading"><h2>${icon('google')}Signaux Google</h2><span class="pill on">Mode basique</span></div>
    <p>Les balises Google gérées par Biscuit sont chargées après autorisation de leur finalité. Les signaux sont initialisés localement à « denied ».</p>
    ${note('Pour une bannière simple, faites choisir les finalités au visiteur et associez les signaux Google à ces choix. Un écran supplémentaire par signal n’est généralement pas nécessaire.')}
    <form id="google-form">${toggle('googleStep', 'Ajouter un écran technique pour les signaux Google', 'Option avancée. Si elle est activée, le visiteur règle les signaux séparément et Biscuit ignore les associations ci-dessous.', p.draft.googleStep === true)}
      ${note('Les quatre interrupteurs sont désactivés au départ ; « Tout accepter » les active, « Tout refuser » les désactive. Changer ce réglage redemande le consentement après publication.')}
      <div class="form-grid">${Object.entries(flags).map(([flag, label]) => select(label, flag, targets, p.draft.google[flag], flag))}</div>${saveBar('Enregistrer les signaux')}</form></section>
    <section class="card spaced"><h2>${icon('integration')}Conteneur Google Tag Manager</h2><p>Configurez un modèle de consentement GTM et les vérifications de chaque balise. Biscuit produit l’événement <code>biscuit_consent</code> et les états <code>biscuitConsent</code>, <code>biscuitPurposes</code> et <code>biscuitServices</code> dans la couche de données.</p>
    ${link('Documentation Google', 'https://developers.google.com/tag-platform/tag-manager/templates/consent-apis', 'btn ghost')}</section>`;
}
export function bind(root) {
  withForm(root.querySelector('#google-form'), async data => {
    const draft = structuredClone(project().draft);
    for (const flag of Object.keys(flags)) draft.google[flag] = data.get(flag);
    draft.googleStep = data.has('googleStep');
    await saveDraft(draft);
    flash('Brouillon enregistré.');
    rerender();
  });
}
export const actions = {};
