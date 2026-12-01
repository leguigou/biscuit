const params = new URL(location.href).searchParams;
const id = params.get('project');
const themeKey = 'biscuit.admin.theme';
const setTheme = theme => { document.documentElement.dataset.theme = theme === 'light' ? 'light' : 'dark'; };
try { setTheme(localStorage.getItem(themeKey)); } catch {}
window.addEventListener('storage', event => { if (event.key === themeKey) setTheme(event.newValue); });
if (params.has('embedded')) document.body.classList.add('embedded');
// Langue simulée de la page : la bannière choisit ses textes d’après l’attribut lang, comme sur le site.
if (/^[a-z]{2}$/.test(params.get('lang') || '')) document.documentElement.lang = params.get('lang');
if (/^[a-f\d]{24}$/.test(id || '')) {
  const js = document.createElement('script');
  js.src = '/biscuit-preview.js';
  js.dataset.project = id;
  js.dataset.preview = '/api/admin/projects/' + id + '/draft';
  if (params.has('embedded')) js.dataset.previewScreen = params.get('screen') || 'home';
  document.head.append(js);
  js.addEventListener('load', async () => {
    const state = await window.BiscuitConsent?.ready;
    if (!Object.keys(state || {}).length && !Array.from(document.querySelectorAll('div')).some(el => el.shadowRoot)) {
      document.querySelector('#preview-error').textContent = 'L’aperçu n’est plus disponible. Vérifiez votre connexion au back-office.';
    }
  });
} else document.querySelector('#preview-error').textContent = 'Choisissez un projet dans le back-office.';

// Recommencer comme un nouveau visiteur : l’aperçu ne garde aucun choix, un rechargement suffit.
document.querySelector('#restart')?.addEventListener('click', () => location.reload());
