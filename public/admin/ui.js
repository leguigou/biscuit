// Composants de l’extranet. Chaque composant renvoie un fragment html`…` déjà échappé.
import { html } from './html.js';
import { icon } from './icons.js';
import { rerender } from './store.js';

const editor = document.querySelector('#editor');
const toast = document.querySelector('#toast');
let toastTimer;
let uid = 0;
const hint = text => text ? html`<small class="hint">${text}</small>` : '';
const nextId = () => 'f' + (++uid);

/** Attributs HTML facultatifs : { required: true, maxlength: 200, placeholder: '…' } → required maxlength="200" … */
const attrs = (options = {}) => Object.entries(options).map(([key, value]) =>
  value === true ? html` ${key}` : value === false || value === null || value === undefined ? '' : html` ${key}="${value}"`);

export const field = (label, name, value = '', options = {}, help = '') =>
  html`<label class="field"><span class="field-label">${label}</span><input name="${name}" value="${value ?? ''}"${attrs(options)}>${hint(help)}</label>`;
export const area = (label, name, value = '', options = {}, help = '') =>
  html`<label class="field"><span class="field-label">${label}</span><textarea name="${name}"${attrs(options)}>${value ?? ''}</textarea>${hint(help)}</label>`;
/** Zone de texte avec mise en forme simple : **gras**, *italique*, __souligné__ (interprétés par la bannière, jamais en HTML). */
export const richArea = (label, name, value = '', options = {}, help = '') =>
  html`<div class="field"><span class="field-label">${label}</span><div class="rich"><div class="rich-toolbar" role="toolbar" aria-label="${'Mise en forme · ' + label}">
    <button type="button" data-format="bold" data-target="${name}" title="Gras (**texte**)" aria-label="Gras"><strong>G</strong></button>
    <button type="button" data-format="italic" data-target="${name}" title="Italique (*texte*)" aria-label="Italique"><em>I</em></button>
    <button type="button" data-format="underline" data-target="${name}" title="Souligné (__texte__)" aria-label="Souligné"><u>S</u></button>
    <span class="rich-hint">**gras** · *italique* · __souligné__</span></div>
    <textarea name="${name}" aria-label="${label}"${attrs(options)}>${value ?? ''}</textarea></div>${hint(help)}</div>`;
export const select = (label, name, options, current, help = '') =>
  html`<label class="field"><span class="field-label">${label}</span><span class="select"><select name="${name}">${options.map(([key, text]) =>
    html`<option value="${key}"${String(key) === String(current ?? '') ? html` selected` : ''}>${text}</option>`)}</select>${icon('chevron', 'icon select-caret')}</span>${hint(help)}</label>`;
/** Interrupteur accessible : case à cocher native avec role="switch". */
export const toggle = (name, title, detail = '', checked = false, className = '') =>
  html`<label class="toggle ${className}"><input type="checkbox" role="switch" name="${name}"${checked ? html` checked` : ''}><span class="toggle-track" aria-hidden="true"><span class="toggle-thumb"></span></span><span class="toggle-text"><strong>${title}</strong>${detail ? html`<small>${detail}</small>` : ''}</span></label>`;
/** Case à cocher stylisée. */
export const checkbox = (name, label, checked = false, className = '', value = 'on') =>
  html`<label class="checkbox ${className}"><input type="checkbox" name="${name}" value="${value}"${checked ? html` checked` : ''}><span class="checkbox-box" aria-hidden="true">${icon('check')}</span><span>${label}</span></label>`;
/** Boutons radio présentés en cartes. options : [[valeur, titre, détail]]. */
export const radioCards = (legend, name, options, current, className = '') => {
  const value = options.some(([key]) => key === current) ? current : options[0][0];
  return html`<fieldset class="radio-cards ${className}"><legend class="field-label">${legend}</legend>${options.map(([key, title, detail]) =>
    html`<label class="radio-card"><input type="radio" name="${name}" value="${key}"${key === value ? html` checked` : ''}><span class="radio-dot" aria-hidden="true"></span><span class="radio-text"><strong>${title}</strong>${detail ? html`<small>${detail}</small>` : ''}</span></label>`)}</fieldset>`;
};
/** Contrôle segmenté (radios compacts). */
export const segmented = (legend, name, options, current) =>
  html`<fieldset class="segmented"><legend class="visually-hidden">${legend}</legend>${options.map(([value, label]) =>
    html`<label><input type="radio" name="${name}" value="${value}"${String(value) === String(current) ? html` checked` : ''}><span>${label}</span></label>`)}</fieldset>`;
/** Zone de dépôt : l’input fichier natif recouvre la zone, le glisser-déposer reste natif et accessible. */
export const dropzone = (name, title, detail, accept, required = false) =>
  html`<label class="dropzone"><input type="file" name="${name}" accept="${accept}"${required ? html` required` : ''}><span class="dropzone-icon" aria-hidden="true">${icon('upload')}</span><span class="dropzone-text"><strong>${title}</strong><small>${detail}</small><small class="dropzone-file" aria-live="polite"></small></span></label>`;
export const colorField = (label, name, value, fallback, placeholder = fallback, help = '') =>
  html`<div class="field"><span class="field-label">${label}</span><span class="color-field"><input type="color" value="${value || fallback}" data-color-for="${name}" aria-label="${'Nuancier · ' + label}"><input name="${name}" value="${value ?? ''}" pattern="#[a-fA-F0-9]{6}" maxlength="7" placeholder="${placeholder}" aria-label="${'Code hexadécimal · ' + label}"><button type="button" class="icon-btn pipette" data-eyedropper="${name}" title="Prélever une couleur à l’écran" aria-label="${'Pipette · ' + label}" hidden>${icon('pipette')}</button></span>${hint(help)}</div>`;
export const range = (label, name, value, min, max, fallback, unit = 'px') => {
  const id = nextId();
  return html`<label class="field range-field"><span class="field-label">${label} <output for="${id}">${(value ?? fallback) + ' ' + unit}</output></span><input id="${id}" type="range" name="${name}" min="${min}" max="${max}" value="${value ?? fallback}" data-unit="${unit}"></label>`;
};
export const action = (label, id, className = 'btn', iconName = '', data = {}) =>
  html`<button type="button" class="${className}" data-action="${id}"${Object.entries(data).map(([k, v]) => html` data-${k}="${v}"`)}>${iconName ? icon(iconName) : ''}<span>${label}</span></button>`;
export const link = (label, url, className = 'btn', iconName = 'external') =>
  html`<a class="${className}" href="${url}" target="_blank" rel="noopener">${iconName ? icon(iconName) : ''}<span>${label}</span></a>`;
export const download = (label, url, className = 'btn ghost') => html`<a class="${className}" href="${url}">${icon('download')}<span>${label}</span></a>`;
export const note = (text, tone = '', iconName = 'info') => html`<p class="note ${tone}">${icon(iconName)}<span>${text}</span></p>`;
export const callout = (title, items, footer = '') =>
  html`<section class="callout"><h2>${icon('info')}${title}</h2><ol>${items.map(([strong, text]) => html`<li><strong>${strong}</strong> ${text}</li>`)}</ol>${footer ? html`<p>${footer}</p>` : ''}</section>`;
export const heading = (title, detail, buttons = '') =>
  html`<div class="page-heading"><div><h1>${title}</h1><p>${detail}</p></div><div class="row">${buttons}</div></div>`;
export const errorBox = () => html`<p class="form-error" role="alert" hidden></p>`;
export const saveBar = (label = 'Enregistrer') =>
  html`${errorBox()}<div class="form-actions"><button type="submit" class="btn primary">${icon('check')}<span>${label}</span></button></div>`;
export const previewEditor = (url, title, settings, { services = '', mode = 'settings' } = {}) => {
  const frame = html`<section class="card frame-card"><div class="frame-toolbar">
    ${services ? html`<a href="#banner-preview-services" class="btn small ghost">${icon('services')}Services de l’aperçu</a>` : ''}
    ${action('Recommencer le test', 'restart-preview', 'btn small ghost frame-restart', 'updates')}
    </div><iframe title="${title}" src="${url}"></iframe></section>`;
  return html`<div class="preview-editor">
    <div class="preview-switch">${segmented('Vue de l’éditeur', 'editor-view', [['settings', 'Réglages'], ['preview', 'Aperçu']], mode)}</div>
    <div class="banner-grid sticky-preview">
      ${services ? html`<div class="preview-pane">${frame}${services}</div>` : frame}
      <section class="card editor-settings">${settings}</section>
    </div>
  </div>`;
};
export const stat = (label, value, iconName) =>
  html`<div class="card stat"><span class="stat-icon">${icon(iconName)}</span><span>${label}</span><strong>${value}</strong></div>`;
export const empty = (iconName, text, extra = '') => html`<div class="empty">${icon(iconName, 'icon big')}<p>${text}</p>${extra}</div>`;

export function flash(message) {
  clearTimeout(toastTimer);
  toast.textContent = message;
  toast.hidden = false;
  toastTimer = setTimeout(() => { toast.hidden = true; }, 3800);
}
const draftForms = new WeakMap();
const formValues = form => JSON.stringify([...new FormData(form)]);

export function draftForm(root) {
  const form = root.querySelector('main form:has(.form-actions)');
  const state = draftForms.get(form);
  return state && { form, dirty: state.initial !== formValues(form), saving: state.saving, save: state.save };
}

/** Soumission du formulaire et suivi des saisies dans les éditeurs de brouillon. */
export function withForm(form, submit) {
  const draft = form.querySelector('.form-actions') ? { initial: formValues(form), saving: false } : null;
  const notify = () => form.dispatchEvent(new Event('draft-status', { bubbles: true }));
  async function save() {
    const button = form.querySelector('[type=submit]');
    const box = form.querySelector('.form-error');
    if (button.disabled || !form.reportValidity()) return false;
    const data = new FormData(form);
    button.disabled = true;
    box.hidden = true;
    if (draft) { draft.saving = true; form.inert = true; notify(); }
    try {
      await submit(data);
      if (draft) draft.initial = formValues(form);
      return true;
    } catch (error) {
      box.textContent = error.message;
      box.hidden = false;
      return false;
    } finally {
      button.disabled = false;
      if (draft) {
        draft.saving = false;
        form.inert = false;
        notify();
        if (document.activeElement === document.body) {
          const current = document.getElementById(form.id);
          (current?.querySelector(box.hidden ? '[type=submit]' : '.form-error'))?.focus({ preventScroll: box.hidden });
        }
      }
    }
  }
  if (draft) {
    draft.save = save;
    draftForms.set(form, draft);
    form.querySelector('.form-error').tabIndex = -1;
  }
  form.addEventListener('submit', event => {
    event.preventDefault();
    void save();
  });
}
/**
 * Fenêtre modale. inner : fragment html. submit(data) : action ; la modale se ferme et la page se redessine ensuite.
 * options : icon, wide, danger, submitIcon, after(editor) pour brancher des comportements.
 */
export function modal(title, inner, label, submit, options = {}) {
  editor.className = options.wide ? 'wide' : '';
  editor.innerHTML = String(html`<form><header class="dialog-heading"><span class="dialog-icon">${icon(options.icon || 'edit')}</span><h2 id="editor-title">${title}</h2><button type="button" class="icon-btn" data-close aria-label="Fermer">${icon('x')}</button></header><div class="dialog-body">${inner}${errorBox()}</div><footer><button type="button" class="btn ghost" data-close>${label ? 'Annuler' : 'Fermer'}</button>${label ? html`<button class="btn ${options.danger ? 'danger' : 'primary'}" type="submit">${icon(options.submitIcon || 'check')}<span>${label}</span></button>` : ''}</footer></form>`);
  for (const button of editor.querySelectorAll('[data-close]')) button.onclick = () => editor.close();
  if (label) withForm(editor.querySelector('form'), async data => {
    await submit(data);
    editor.close();
    if (options.refresh !== false) rerender();
  });
  enhance(editor);
  options.after?.(editor);
  editor.showModal();
  return editor;
}
/** Branche les comportements des composants (dropzones, couleurs, pipette, curseurs) après chaque rendu. */
export function enhance(root) {
  for (const switcher of root.querySelectorAll('.preview-switch')) {
    switcher.addEventListener('change', () => switcher.parentElement.scrollIntoView({ block: 'start' }));
  }
  for (const zone of root.querySelectorAll('.dropzone')) {
    const input = zone.querySelector('input');
    const label = zone.querySelector('.dropzone-file');
    input.addEventListener('change', () => {
      const file = input.files[0];
      zone.classList.toggle('has-file', Boolean(file));
      label.textContent = file ? file.name + ' · ' + (file.size < 1e6 ? Math.ceil(file.size / 1024) + ' Ko' : (file.size / 1e6).toFixed(1).replace('.', ',') + ' Mo') : '';
    });
    input.addEventListener('dragenter', () => zone.classList.add('dragging'));
    for (const type of ['dragleave', 'drop']) input.addEventListener(type, () => zone.classList.remove('dragging'));
  }
  for (const picker of root.querySelectorAll('[data-color-for]')) {
    const text = picker.parentElement.querySelector('[name="' + picker.dataset.colorFor + '"]');
    picker.addEventListener('input', () => { text.value = picker.value; text.dispatchEvent(new Event('input', { bubbles: true })); });
    text.addEventListener('input', () => { if (/^#[a-f\d]{6}$/i.test(text.value)) picker.value = text.value; });
  }
  // Pipette : API EyeDropper (Chrome, Edge). Sinon, le nuancier natif reste disponible.
  for (const button of root.querySelectorAll('[data-eyedropper]')) {
    if (!('EyeDropper' in window)) continue;
    button.hidden = false;
    button.addEventListener('click', async () => {
      try {
        const { sRGBHex } = await new window.EyeDropper().open();
        const text = button.parentElement.querySelector('[name="' + button.dataset.eyedropper + '"]');
        text.value = sRGBHex.toLowerCase();
        text.dispatchEvent(new Event('input', { bubbles: true }));
      } catch {}
    });
  }
  // Mise en forme : entoure la sélection des marqueurs, ou insère un exemple si rien n’est sélectionné.
  const markers = { bold: '**', italic: '*', underline: '__' };
  for (const button of root.querySelectorAll('[data-format]')) {
    button.addEventListener('click', () => {
      const area = button.closest('.rich').querySelector('textarea');
      const mark = markers[button.dataset.format];
      const { selectionStart: start, selectionEnd: end, value } = area;
      const inner = value.slice(start, end) || 'texte';
      area.value = value.slice(0, start) + mark + inner + mark + value.slice(end);
      area.focus();
      area.setSelectionRange(start + mark.length, start + mark.length + inner.length);
      area.dispatchEvent(new Event('input', { bubbles: true }));
    });
  }
  for (const slider of root.querySelectorAll('input[type=range]')) {
    const output = root.querySelector('output[for="' + slider.id + '"]');
    slider.addEventListener('input', () => { output.textContent = slider.value + ' ' + slider.dataset.unit; });
  }
}
/** Lit un fichier image et renvoie son contenu en base64 (sans préfixe data:). */
export const readBase64 = file => new Promise((resolve, reject) => {
  const reader = new FileReader();
  reader.onerror = reject;
  reader.onload = () => resolve(String(reader.result).split(',')[1]);
  reader.readAsDataURL(file);
});
