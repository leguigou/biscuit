import { html } from '../html.js';
import { icon } from '../icons.js';
import { api, app, formatDate, rerender } from '../store.js';
import { action, flash, heading, link, modal, note } from '../ui.js';

export const title = 'Système';
let timer;
const labels = { pending: 'En attente du service de déploiement', running: 'Installation en cours', succeeded: 'Terminée', failed: 'Échec' };

export async function load(check) {
  try {
    const previous = app.updateInfo;
    const next = await api('/api/admin/updates' + (check ? '?check=1' : ''));
    app.updateInfo = !check && previous?.checked && next.version === previous.version
      ? { ...next, release: previous.release, previous: previous.previous, available: previous.available, checked: true } : next;
  } catch (error) { flash(error.message); }
  if (app.page === 'system') rerender();
}
export function view() {
  const info = app.updateInfo;
  if (!info) return html`${heading('Système', 'Version installée, mises à jour, retour arrière et surveillance.')}<p role="status" class="loading">Chargement…</p>`;
  const job = info.job;
  const busy = ['pending', 'running'].includes(job?.status);
  const { release, previous, health } = info;
  return html`${heading('Système', 'Version installée, mises à jour, retour arrière et surveillance.', info.repository ? action('Vérifier GitHub', 'check-updates', 'btn primary', 'updates') : '')}
    <div class="stats">
      <div class="card stat"><span class="stat-icon">${icon('layers')}</span><span>Version installée</span><strong>${info.version}</strong></div>
      <div class="card stat"><span class="stat-icon">${icon('download')}</span><span>Dernière publication</span><strong>${release ? release.version : info.checked ? 'Aucune' : 'À vérifier'}</strong></div>
      <div class="card stat ${health ? (health.ok ? 'ok' : 'ko') : ''}"><span class="stat-icon">${icon('pulse')}</span><span>Surveillance</span><strong>${health ? (health.ok ? 'Disponible' : 'En panne') : 'Inactive'}</strong></div>
    </div>
    <div class="home-grid">
      <section class="card"><h2>${icon('download')}Mises à jour</h2>
        <p>Dépôt : <strong>${info.repository || 'non configuré (GITHUB_REPOSITORY)'}</strong>. Seules les GitHub Releases stables au format vX.Y.Z sont proposées.</p>
        <p>${release ? (info.available ? 'Nouvelle version disponible : ' + release.version : 'Vous utilisez la dernière version publiée.') : info.checked ? 'Aucune publication stable trouvée.' : 'Cliquez sur « Vérifier GitHub ».'}</p>
        ${release ? link('Notes de version ' + release.version, release.url, 'btn ghost') : ''}
        ${info.available && info.enabled && !busy ? action('Installer la version ' + release.version, 'queue-update', 'btn primary', 'download', { tag: release.tag }) : ''}
        ${!info.enabled ? note('Activez UPDATE_ENABLED et installez le service de déploiement pour lancer une installation depuis cet écran.', 'warn') : ''}
        <h3>Retour arrière</h3>
        ${previous ? html`<p>Revenir à la version <strong>${previous.version}</strong> publiée le ${formatDate(previous.date)} si la version actuelle pose problème. Les données sont conservées.</p>
          ${info.enabled && !busy ? action('Revenir à la version ' + previous.version, 'queue-rollback', 'btn danger', 'undo', { tag: previous.tag }) : ''}`
          : html`<p>${info.checked ? 'Aucune version précédente compatible (' + info.rollbackFloor + ' ou ultérieure).' : 'Vérifiez GitHub pour connaître la version précédente.'}</p>`}
        ${job ? html`<h3>Dernière opération</h3><p><span class="pill ${job.status === 'succeeded' ? 'on' : job.status === 'failed' ? 'warn' : ''}">${labels[job.status]}</span> ${job.tag} · demandée le ${formatDate(job.requested_at)}</p>
          ${job.status === 'failed' ? note('Consultez journalctl -u biscuit-update.service sur le serveur pour le détail.', 'warn') : ''}` : ''}
      </section>
      <section class="card"><h2>${icon('pulse')}Surveillance</h2>
        ${health ? html`<p><span class="status ${health.ok ? 'ok' : 'warn'}"><i></i>${health.message}</span></p>
          <p>Dernier contrôle : ${formatDate(health.checkedAt)} · état inchangé depuis le ${formatDate(health.since)}.</p>`
          : html`<p>Aucun contrôle automatique n’a encore été enregistré.</p>`}
        <p>Le service <code>biscuit-health.timer</code> interroge <code>/health</code> toutes les cinq minutes et prévient le webhook <code>HEALTH_WEBHOOK_URL</code> (Teams, Slack, Google Chat) en cas de panne puis de retour à la normale.</p>
        ${note('Un outil de supervision externe peut aussi surveiller /health : réponse 200 si tout va bien, 503 si la base est inaccessible.')}
      </section></div>`;
}
export function bind() {
  clearTimeout(timer);
  if (!app.updateInfo) load(false);
  else if (['pending', 'running'].includes(app.updateInfo.job?.status)) timer = setTimeout(() => load(false), 3500);
}
const queue = (button, rollback) => modal(rollback ? 'Revenir à la version précédente' : 'Installer la nouvelle version', html`
  <p>Le service de déploiement ${rollback ? 'replacera l’application sur la version ' : 'installera la version '}<strong>${button.dataset.tag}</strong> sur cette instance, en général en moins d’une minute.</p>
  ${note('Sauvegardez la base avant l’opération. Les projets, publications et preuves sont conservés.', 'warn')}`,
rollback ? 'Revenir en arrière' : 'Lancer la mise à jour', async () => {
  const status = await api('/api/admin/updates', 'POST', { tag: button.dataset.tag });
  app.updateInfo = { ...app.updateInfo, ...status, release: app.updateInfo.release, previous: app.updateInfo.previous, available: app.updateInfo.available, checked: true };
  flash('Opération mise en file.');
}, { icon: rollback ? 'undo' : 'download', danger: rollback, submitIcon: rollback ? 'undo' : 'download' });
export const actions = {
  'check-updates': async button => { button.disabled = true; await load(true); },
  'queue-update': button => queue(button, false),
  'queue-rollback': button => queue(button, true)
};
