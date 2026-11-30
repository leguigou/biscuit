// Gabarits HTML sûrs. Toute valeur insérée dans html`…` est échappée, sauf un fragment déjà produit par html`…` ou raw().
// Règle : toujours entourer les attributs de guillemets (attr="${valeur}") ; ne jamais construire de HTML par concaténation.
class SafeHtml {
  constructor(value) { this.value = value; }
  toString() { return this.value; }
}
export const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const piece = value => {
  if (value instanceof SafeHtml) return value.value;
  if (Array.isArray(value)) return value.map(piece).join('');
  if (value === null || value === undefined || value === false) return '';
  return esc(value);
};
export const html = (strings, ...values) => new SafeHtml(strings.reduce((out, part, i) => out + part + (i < values.length ? piece(values[i]) : ''), ''));
/** Fragment de confiance (constantes du code uniquement, jamais une donnée saisie). */
export const raw = value => new SafeHtml(String(value));
export const mount = (element, template) => { element.innerHTML = String(template); };
