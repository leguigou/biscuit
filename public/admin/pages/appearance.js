import { html } from '../html.js';
import { icon } from '../icons.js';
import { project, rerender, saveDraft } from '../store.js';
import { action, colorField, field, flash, heading, modal, note, radioCards, range, saveBar, toggle, withForm } from '../ui.js';

export const title = 'Apparence';
const keys = ['light', 'dark', 'bgLight', 'textLight', 'accentLight', 'bgDark', 'textDark', 'accentDark', 'buttonTextLight', 'buttonTextDark', 'side', 'label', 'layout', 'font', 'reopenMode', 'reopenStyle', 'logo',
  'position', 'logoPosition', 'backdrop', 'flow', 'acceptHover'];
const numbers = ['radius', 'padding', 'panelRadius', 'width', 'logoHeight'];
function read(form) {
  const data = new FormData(form);
  const result = Object.fromEntries(keys.map(key => [key, String(data.get(key) ?? '').trim()]));
  for (const key of numbers) if (data.get(key) !== null && data.get(key) !== '') result[key] = Number(data.get(key));
  result.backdrop = data.has('backdrop');
  return result;
}
export function view(p) {
  const style = p.draft.appearance || {};
  const palette = (themeLabel, suffix, defaults) => html`<div class="palette"><h4>${themeLabel}</h4><div class="form-grid">
    ${colorField('Fond de la fenêtre', 'bg' + suffix, style['bg' + suffix], defaults[0])}${colorField('Texte', 'text' + suffix, style['text' + suffix], defaults[1])}
    ${colorField('Liens et interrupteurs', 'accent' + suffix, style['accent' + suffix], defaults[2])}${colorField('Boutons de choix', suffix === 'Light' ? 'light' : 'dark', style[suffix === 'Light' ? 'light' : 'dark'], defaults[3])}
    ${colorField('Texte des boutons', 'buttonText' + suffix, style['buttonText' + suffix], defaults[4], 'Automatique', 'Laissez vide : noir ou blanc selon le bouton.')}
    <div class="field contrast-field"><span class="field-label">Lisibilité des boutons</span><span class="contrast" data-contrast="${suffix}" aria-live="polite"></span></div></div></div>`;
  return html`${heading('Apparence', 'Couleurs, mise en page et bouton de réouverture de la fenêtre de consentement.', action('Rétablir les valeurs par défaut', 'reset-appearance', 'btn ghost', 'updates'))}
    <div class="banner-grid sticky-preview"><section class="card frame-card"><button type="button" class="btn small ghost frame-restart" data-action="restart-preview">${icon('updates')}<span>Recommencer le test</span></button><iframe id="live-preview" title="Aperçu interactif du style" src="${'/preview?project=' + p.id + '&embedded=1'}"></iframe></section>
    <section class="card"><form id="appearance-form"><h2>${icon('style')}Couleurs</h2>
      ${note('Cliquez sur une pastille ou sur la pipette pour prélever une couleur à l’écran (logo, site). L’aperçu se met à jour en direct.')}
      ${palette('Thème clair', 'Light', ['#fbfaff', '#221e43', '#5146a8', '#5146a8', '#ffffff'])}${palette('Thème sombre', 'Dark', ['#1e2139', '#f5f2ff', '#a2efd6', '#a2efd6', '#132b32'])}
      ${note('Une seule couleur pour « Tout refuser » et « Tout accepter » : la CNIL exige un effort et une visibilité équivalents. Le texte des boutons s’adapte au contraste.', '', 'shield')}
      <div class="palette"><h4>Survol de « Tout accepter »</h4>
        ${colorField('Couleur du texte au survol', 'acceptHover', style.acceptHover, '#00a86b', 'Aucune', 'Facultatif. S’applique au survol et au focus clavier de « Tout accepter » et « J’accepte tout » uniquement.')}
        ${note('Mettre en avant l’acceptation par rapport au refus peut être jugé contraire à la recommandation de la CNIL (refus aussi simple et visible que l’acceptation). Au repos, les boutons restent identiques ; faites valider ce choix par votre DPO.', 'warn', 'warn')}</div>
      <h3>Mise en page</h3>
      ${radioCards('Parcours de choix', 'flow', [['single', 'Un seul écran', '« Personnaliser » déplie toutes les finalités sous le texte.'],
        ['steps', 'Par étapes', 'Accueil, puis un écran par finalité avec Retour, J’accepte tout et Suivant.']], style.flow || 'single', 'two')}
      ${radioCards('Disposition des boutons', 'layout', [['stacked', 'Empilée', 'Refuser et accepter côte à côte, personnaliser dessous.'], ['bar', 'Barre de trois boutons', 'Refuser · Personnaliser · Accepter en pied de fenêtre.']], style.layout || 'stacked', 'two')}
      ${radioCards('Police', 'font', [['system', 'Système', 'Police de l’appareil.'], ['site', 'Celle du site', 'Reprend la police de la page.'], ['serif', 'Avec empattements', '']], style.font || 'system', 'three')}
      ${radioCards('Position de la fenêtre', 'position', [['bottom-left', 'En bas à gauche', ''], ['bottom-center', 'En bas au centre', ''], ['bottom-right', 'En bas à droite', ''],
        ['top-center', 'En haut au centre', ''], ['center', 'Au centre de la page', 'Fenêtre mise en avant.']], style.position || (style.side === 'left' ? 'bottom-left' : 'bottom-right'), 'three positions')}
      ${toggle('backdrop', 'Assombrir la page derrière la fenêtre centrée', 'La page reste visible ; refuser reste aussi simple qu’accepter.', style.backdrop === true)}
      <div class="form-grid">${range('Largeur de la fenêtre', 'width', style.width, 320, 640, 544)}${range('Arrondi de la fenêtre', 'panelRadius', style.panelRadius, 0, 28, 19)}</div>
      <h3>Logo</h3>
      ${field('Logo (URL HTTPS)', 'logo', style.logo, { type: 'url', maxlength: 2048, placeholder: 'https://www.exemple.fr/logo.svg' }, 'Hébergez-le de préférence sur votre propre domaine. Laissez vide pour ne pas afficher de logo.')}
      ${radioCards('Position du logo', 'logoPosition', [['right', 'À droite du titre', ''], ['left', 'À gauche du titre', ''], ['top', 'Au-dessus du titre', ''],
        ['top-center', 'Au-dessus, centré', ''], ['bottom', 'Sous le titre', '']], style.logoPosition || 'right', 'three positions')}
      ${range('Hauteur du logo', 'logoHeight', style.logoHeight, 20, 96, 48)}
      <h3>Bouton de réouverture</h3>
      ${radioCards('Affichage du bouton', 'reopenMode', [['always', 'Toujours visible', 'Après la fermeture de la fenêtre.'], ['until-choice', 'Tant qu’aucun choix', 'Masqué dès que le choix est enregistré.'], ['never', 'Jamais', 'Uniquement via votre lien de pied de page.']], style.reopenMode || 'always', 'three')}
      ${note(html`Si le bouton est masqué, un lien « Gérer mes cookies » pointant vers <code>#biscuit-preferences</code> doit rester présent sur toutes les pages : le retrait du consentement doit être aussi simple que son recueil.`, 'warn')}
      ${radioCards('Côté du bouton', 'side', [['right', 'À droite', ''], ['left', 'À gauche', '']], style.side || 'right', 'two')}
      ${radioCards('Forme du bouton', 'reopenStyle', [['label', 'Texte', 'Affiche le libellé.'], ['icon', 'Pastille ronde', 'Icône cookie, libellé lu par les lecteurs d’écran.']], style.reopenStyle || 'label', 'two')}
      ${field('Libellé', 'label', style.label, { maxlength: 60, placeholder: 'Gérer mes cookies' })}
      <div class="form-grid">${range('Arrondi du bouton', 'radius', style.radius, 0, 28, 11)}${range('Marge intérieure verticale', 'padding', style.padding, 10, 24, 10)}</div>
      ${saveBar('Enregistrer l’apparence')}</form></section></div>`;
}
export function bind(root) {
  const form = root.querySelector('#appearance-form');
  const frame = root.querySelector('#live-preview');
  // Envoie les réglages non enregistrés à l’aperçu (même origine) pour un rendu immédiat.
  const push = () => frame.contentWindow?.postMessage({ type: 'biscuit-appearance', appearance: read(form) }, location.origin);
  form.addEventListener('input', push);
  form.addEventListener('change', push);
  // Contraste texte / bouton (WCAG) : 4,5:1 minimum recommandé pour un texte de cette taille.
  const luminance = hex => hex.slice(1).match(/../g).map(c => parseInt(c, 16) / 255)
    .map(v => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4).reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0);
  const valid = value => /^#[a-f\d]{6}$/i.test(value || '');
  const contrast = () => {
    for (const [suffix, button, fallback] of [['Light', 'light', '#5146a8'], ['Dark', 'dark', '#a2efd6']]) {
      const fill = valid(form.elements[button].value) ? form.elements[button].value : fallback;
      const chosen = form.elements['buttonText' + suffix].value;
      const text = valid(chosen) ? chosen : luminance(fill) > 0.179 ? '#000000' : '#ffffff';
      const [a, b] = [luminance(fill), luminance(text)].sort((x, y) => y - x);
      const ratio = (a + 0.05) / (b + 0.05);
      const box = form.querySelector('[data-contrast="' + suffix + '"]');
      box.textContent = 'Contraste ' + ratio.toFixed(1).replace('.', ',') + ':1 · ' + (ratio >= 4.5 ? 'bien lisible' : ratio >= 3 ? 'juste lisible' : 'difficile à lire');
      box.className = 'contrast ' + (ratio >= 4.5 ? 'ok' : ratio >= 3 ? 'warn' : 'ko');
    }
  };
  form.addEventListener('input', contrast);
  contrast();
  withForm(form, async () => {
    const draft = structuredClone(project().draft);
    draft.appearance = read(form);
    await saveDraft(draft);
    flash('Brouillon enregistré.');
    rerender();
  });
}
export const actions = {
  'reset-appearance': () => modal('Rétablir l’apparence par défaut', html`<p>Les couleurs, dimensions, libellé et position enregistrés dans le brouillon seront réinitialisés.</p>`,
    'Rétablir', async () => {
      const draft = structuredClone(project().draft);
      delete draft.appearance;
      await saveDraft(draft);
      flash('Apparence réinitialisée.');
    }, { icon: 'updates', danger: true, submitIcon: 'updates' })
};
