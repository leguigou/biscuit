import { html } from '../html.js';
import { icon } from '../icons.js';
import { api, endpoint, formatDate, project, replaceProject } from '../store.js';
import { action, area, download, dropzone, empty, field, flash, heading, modal, readBase64, select } from '../ui.js';
import { cases, summarizeHar } from '../reports.js';

export const title = 'Preuves et audits';
const revisions = () => [['', 'Brouillon ou observation externe'], ...project().revisions.map(r => [String(r.number), 'Version ' + r.number])];
export function view(p) {
  return html`${heading('Preuves et audits', 'Documentez les contrôles et archivez des captures avec la version correspondante.',
    html`${action('Analyser des HAR', 'import-har', 'btn ghost', 'search')}${action('Ajouter une preuve', 'new-audit', 'btn primary', 'plus')}${download('Exporter', endpoint('audits'))}`)}
    <section class="card">${p.audits.length ? p.audits.map(a => html`<details class="entry disclosure"><summary>${icon('chevron', 'icon caret')}<strong>${a.title}</strong><span class="pill">${a.type}</span></summary>
      <p>${formatDate(a.date)}${a.revision ? ' · Version ' + a.revision : ''}</p><div class="audit-notes">${a.notes}</div>
      ${a.attachment ? html`<p>${download('Télécharger la capture PNG', endpoint('audits/' + a.id), 'btn small ghost')}</p><p class="digest">SHA-256 ${a.imageHash}</p>` : ''}</details>`)
      : empty('audits', 'Aucune preuve enregistrée pour ce projet.')}</section>`;
}
export const actions = {
  'new-audit': () => modal('Ajouter une preuve', html`<div class="form-grid">${field('Titre', 'title', '', { required: true, maxlength: 200 })}
      ${select('Type', 'type', ['Audit technique', 'Capture de bannière', 'Observation navigateur', 'Recette', 'Inventaire'].map(x => [x, x]))}</div>
    ${select('Version publiée', 'revision', revisions())}
    ${area('Scénario, résultats et limites', 'notes', '', { required: true, maxlength: 22000, rows: 5 }, 'N’indiquez ni identifiant, ni cookie, ni nom de personne.')}
    ${dropzone('image', 'Déposez une capture PNG', 'Facultatif · 1,8 Mo maximum', 'image/png')}`,
  'Archiver', async data => {
    const image = data.get('image');
    if (image.size > 1_800_000) throw new Error('La capture PNG dépasse 1,8 Mo.');
    const png = image.size ? await readBase64(image) : undefined;
    replaceProject(await api(endpoint('audits'), 'POST', { title: data.get('title'), type: data.get('type'), revision: data.get('revision'), notes: data.get('notes'), png }));
    flash('Preuve archivée.');
  }, { icon: 'audits', wide: true }),
  'import-har': () => modal('Analyser des captures réseau', html`
    <p>Choisissez au moins un HAR exporté du navigateur. Biscuit analyse les fichiers localement et archive uniquement les domaines, les noms de cookies et des compteurs par scénario.</p>
    <div class="form-grid">${field('Titre de l’audit', 'title', '', { required: true, maxlength: 200 })}${select('Version publiée', 'revision', revisions())}</div>
    <div class="drop-grid">${Object.entries(cases).map(([key, label]) => dropzone(key, label, 'Fichier .har · 25 Mo max.', '.har,application/json'))}</div>`,
  'Analyser et archiver', async data => {
    const notes = [];
    for (const [key, label] of Object.entries(cases)) {
      const file = data.get(key);
      if (!file.size) continue;
      const report = await summarizeHar(file);
      const lines = report.hosts.slice(0, 20).map(([host, count]) => '• ' + host + ' · ' + count);
      if (report.hosts.length > 20) lines.push('• ' + (report.hosts.length - 20) + ' autres domaines');
      notes.push(label + '\n' + report.count + ' requêtes vers ' + report.hosts.length + ' domaines. ' + report.google + ' requêtes vers des domaines Google de mesure, publicité ou balisage. ' +
        report.withCookies + ' réponses comportent un en-tête ou un champ cookie dans le HAR.\n' + lines.join('\n') +
        (report.cookies.length ? '\nCookies observés (noms) : ' + report.cookies.map(c => c.name).join(', ') : ''));
    }
    if (!notes.length) throw new Error('Sélectionnez au moins une capture HAR.');
    notes.push('Les résultats dépendent des champs exportés par le navigateur. La présence d’un domaine ne détermine ni la finalité ni l’état exact des signaux de consentement.');
    replaceProject(await api(endpoint('audits'), 'POST', { title: data.get('title'), type: 'Analyse HAR', revision: data.get('revision'), notes: notes.join('\n\n') }));
    flash('Analyse HAR archivée.');
  }, { icon: 'search', wide: true })
};
