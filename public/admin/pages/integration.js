import { html } from '../html.js';
import { icon } from '../icons.js';
import { app, embedSnippet, preferenceSnippet, rerender } from '../store.js';
import { action, heading } from '../ui.js';

export const title = 'Intégration';
const modes = { html: 'HTML', magento: 'Magento', gtm: 'Google Tag Manager' };
const steps = {
  html: ['Insérez le script dans le document commun à toutes les pages.', 'Le script utilise le jeton du projet et les origines autorisées.'],
  magento: ['Ajoutez le script au thème ou au layout global de Magento.', 'Vérifiez la politique CSP, videz les caches concernés et testez l’accueil, la fiche produit, le compte et le paiement.'],
  gtm: ['Installez Biscuit dans le site en amont du conteneur géré par Biscuit.', 'Utilisez le type « Google Tag Manager » dans Services. Configurez les contrôles des balises et le modèle de consentement dans le conteneur.']
};
export function view(p, latest) {
  const mode = app.integrationMode;
  return html`${heading('Intégration', 'Installez la bannière sur les origines autorisées du projet.')}
    <div class="tabs" role="group" aria-label="Mode d’intégration">${Object.entries(modes).map(([key, label]) =>
      html`<button class="tab" type="button" data-action="integration-mode" data-mode="${key}" aria-pressed="${String(key === mode)}">${label}</button>`)}</div>
    <div class="home-grid"><section class="card"><h2>${icon('integration')}Installer avec ${modes[mode]}</h2><ol class="steps">${steps[mode].map(step => html`<li>${step}</li>`)}</ol>
      <pre>${embedSnippet(p)}</pre>${action('Copier le script', 'copy-embed', 'btn', 'copy')}
      <h3>Ajouter un lien dans le pied de page</h3><p>Rouvre la fenêtre de consentement, y compris depuis une autre page (ex. /mentions-legales#biscuit-preferences). Un bouton doté de l’attribut data-biscuit-preferences fonctionne aussi.</p>
      <pre>${preferenceSnippet}</pre>${action('Copier le lien', 'copy-preferences', 'btn', 'copy')}
      <h3>Langues</h3><p>Pour un site multilingue, renseignez l’attribut <code>lang</code> de chaque page (ex. <code>&lt;html lang="en"&gt;</code>) : la bannière s’affiche dans cette langue si elle est configurée.</p></section>
    <section class="card"><h2>${icon('layers')}Configuration du projet</h2><p>${latest ? 'Dernière publication · Version ' + latest.number : 'Première publication requise pour servir la bannière.'}</p>
      <div class="copyrow"><code>${p.token}</code>${action('Copier', 'copy-token', 'btn small ghost', 'copy')}</div>
      <h3>Origines du brouillon</h3><ul class="chips">${p.draft.origins.map(value => html`<li>${value}</li>`)}</ul>
      <button class="btn ghost" type="button" data-page="home">${icon('edit')}<span>Modifier les paramètres</span></button></section></div>`;
}
export const actions = { 'integration-mode': button => { app.integrationMode = button.dataset.mode; rerender(); } };
