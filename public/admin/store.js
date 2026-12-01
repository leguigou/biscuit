// État partagé de l’extranet et accès à l’API.
export const app = {
  data: null, selected: null, page: 'home', integrationMode: 'html', period: 30, device: '', bannerLang: null,
  updateInfo: null, inventory: null, closedGroups: new Set(), render: () => {}
};
export const project = () => app.data.projects.find(p => p.id === app.selected) || app.data.projects[0];
export const endpoint = suffix => '/api/admin/projects/' + project().id + '/' + suffix;
export const serviceKey = service => service.code || service.id;
export const split = text => String(text ?? '').split(/[\n,]+/).map(v => v.trim()).filter(Boolean);
export const formatDate = value => new Intl.DateTimeFormat('fr-FR', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Europe/Paris' }).format(new Date(value));
export const number = new Intl.NumberFormat('fr-FR');
export const embedSnippet = p => '<script defer src="' + app.data.base + '/biscuit.js" data-project="' + p.token + '"></script>';
export const preferenceSnippet = '<a href="#biscuit-preferences">Gérer mes cookies</a>';

export async function api(path, method = 'GET', payload) {
  const response = await fetch(path, { method, headers: payload ? { 'Content-Type': 'application/json' } : {}, body: payload ? JSON.stringify(payload) : undefined });
  let data;
  try { data = await response.json(); } catch { throw new Error('Réponse inattendue du serveur (' + response.status + ').'); }
  if (!response.ok) throw new Error(data.error);
  return data;
}
export function replaceProject(updated, select = true) {
  const index = app.data.projects.findIndex(p => p.id === updated.id);
  if (index < 0) app.data.projects.push(updated);
  else app.data.projects[index] = updated;
  if (select) app.selected = updated.id;
}
/** Enregistre un brouillon complet ; le serveur refuse si le brouillon a changé entre-temps. */
export async function saveDraft(config) {
  replaceProject(await api(endpoint('draft'), 'PUT', { config, expected: project().draftHash }), false);
}
export const rerender = () => app.render();
