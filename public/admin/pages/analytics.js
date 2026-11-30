import { html } from '../html.js';
import { icon } from '../icons.js';
import { app, endpoint, number, replaceProject, api, rerender } from '../store.js';
import { action, download, dropzone, empty, flash, heading, modal, note, segmented, select, stat } from '../ui.js';
import { csvHeader, deviceLabels, parseCsv, pct, rowsInPeriod, totals } from '../reports.js';

export const title = 'Statistiques';
const bar = (name, value, max, text) => html`<div class="report-bar"><span>${name}</span><strong>${text}</strong><meter aria-label="${name}" min="0" max="${Math.max(1, max)}" value="${value}"></meter></div>`;
export function view(p) {
  const rows = rowsInPeriod(p.analytics || [], app.period, app.device);
  const { affichages, acceptations, partiels, refus } = totals(rows);
  const choices = acceptations + partiels + refus;
  const daily = [...Map.groupBy(rows, row => row.date)].map(([day, entries]) => ({ day, ...totals(entries) })).sort((a, b) => b.day.localeCompare(a.day));
  const byDevice = [...Map.groupBy(rows, row => row.appareil)].map(([key, entries]) => ({ device: key, ...totals(entries) }));
  return html`${heading('Statistiques', 'Consultez les compteurs agrégés importés pour ce projet.',
    html`${action('Importer un CSV', 'import-analytics', 'btn primary', 'upload')}${download('Exporter', endpoint('analytics'))}`)}
    <div class="filters" id="analytics-filters">${segmented('Période', 'period', [[7, '7 jours'], [30, '30 jours'], [90, '90 jours'], [0, 'Tout']], app.period)}
      ${select('Appareil', 'device', [['', 'Tous les relevés'], ...Object.entries(deviceLabels)], app.device)}</div>
    ${!rows.length ? html`<section class="card">${empty('analytics', 'Aucun relevé pour cette période et cet appareil.')}</section>` : html`
      <div class="stats metrics">${stat('Affichages', number.format(affichages), 'eye')}${stat('Interaction', pct(choices, affichages), 'check')}
        ${stat('Consentement', pct(acceptations + partiels, choices), 'shield')}${stat('Opt-in', pct(acceptations + partiels, affichages), 'analytics')}</div>
      <div class="home-grid"><section class="card"><h2>Répartition des décisions</h2>${[['Acceptations', acceptations], ['Acceptations partielles', partiels], ['Refus', refus]].map(([name, value]) => bar(name, value, choices, number.format(value)))}</section>
      <section class="card"><h2>Opt-in par appareil</h2>${byDevice.map(row => bar(deviceLabels[row.device], row.acceptations + row.partiels, row.affichages, pct(row.acceptations + row.partiels, row.affichages)))}</section></div>
      <details class="card spaced disclosure"><summary>${icon('chevron', 'icon caret')}Voir le détail quotidien</summary><div class="overflow"><table><thead><tr><th>Date</th><th>Affichages</th><th>Acceptations</th><th>Partielles</th><th>Refus</th><th>Opt-in</th></tr></thead><tbody>
      ${daily.map(row => html`<tr><td>${row.day}</td>${[row.affichages, row.acceptations, row.partiels, row.refus].map(value => html`<td>${number.format(value)}</td>`)}<td>${pct(row.acceptations + row.partiels, row.affichages)}</td></tr>`)}</tbody></table></div></details>
      ${note('Interaction = décisions ÷ affichages. Consentement = acceptations totales ou partielles ÷ décisions. Opt-in = acceptations totales ou partielles ÷ affichages.')}`}`;
}
export function bind(root) {
  for (const item of root.querySelectorAll('#analytics-filters select, #analytics-filters input')) item.onchange = () => {
    if (item.name === 'period') app.period = Number(item.value);
    else app.device = item.value;
    rerender();
    document.querySelector('#analytics-filters [name="' + item.name + '"]' + (item.type === 'radio' ? ':checked' : ''))?.focus();
  };
}
export const actions = {
  'import-analytics': () => modal('Importer des statistiques agrégées', html`
    <p>Importez un CSV avec une ligne par jour et par appareil. Une ligne importée remplace le relevé de la même date et du même appareil.</p>
    <pre>${csvHeader + '\n2026-11-30;mobile;100;35;10;25'}</pre>${note('Appareils admis : global, ordinateur, mobile, tablette, autre.')}
    ${dropzone('file', 'Déposez votre fichier CSV ici', 'ou cliquez pour parcourir · 1 Mo maximum', '.csv,text/csv', true)}`,
  'Importer', async data => {
    const file = data.get('file');
    if (file.size > 1_000_000) throw new Error('Le fichier CSV doit faire moins de 1 Mo.');
    replaceProject(await api(endpoint('analytics'), 'POST', { rows: parseCsv(await file.text()) }));
    app.period = 0;
    app.device = '';
    flash('Statistiques importées.');
  }, { icon: 'upload', submitIcon: 'upload' })
};
