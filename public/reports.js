const columns = ['date', 'appareil', 'affichages', 'acceptations', 'partiels', 'refus'];
export const csvHeader = columns.join(';');
export const deviceLabels = { global: 'Global', ordinateur: 'Ordinateur', mobile: 'Mobile', tablette: 'Tablette', autre: 'Autre' };
export const cases = { before: 'Avant décision', refused: 'Après refus', accepted: 'Après acceptation' };

export function parseCsv(text) {
  const [header, ...lines] = text.replace(/^\uFEFF/, '').trim().split(/\r?\n/).filter(line => line.trim());
  if (header !== csvHeader) throw new Error('Le CSV doit commencer par « ' + csvHeader + ' ».');
  if (!lines.length || lines.length > 1000) throw new Error('Importez entre 1 et 1 000 lignes.');
  return lines.map((line, index) => {
    const values = line.split(';').map(value => value.trim());
    if (values.length !== columns.length || !values.slice(2).every(value => /^\d+$/.test(value))) {
      throw new Error('Compteurs ou colonnes invalides à la ligne ' + (index + 2) + '.');
    }
    return Object.fromEntries(columns.map((column, i) => [column, i < 2 ? values[i] : Number(values[i])]));
  });
}

const countFields = columns.slice(2);
export const totals = rows => Object.fromEntries(countFields.map(field => [field, rows.reduce((sum, row) => sum + row[field], 0)]));
export const pct = (count, total) => total ? Math.round(count * 100 / total) + ' %' : '—';
export function rowsInPeriod(rows, days, device, now = new Date()) {
  const local = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit' });
  const today = local.format(now);
  const start = new Date(today + 'T00:00:00Z');
  start.setUTCDate(start.getUTCDate() - days + 1);
  const cutoff = start.toISOString().slice(0, 10);
  return rows.filter(row => (!days || (row.date >= cutoff && row.date <= today)) && (!device || row.appareil === device));
}

const googleDomains = ['googletagmanager.com', 'google-analytics.com', 'googleadservices.com', 'doubleclick.net', 'googlesyndication.com'];
const isGoogle = host => googleDomains.some(domain => host === domain || host.endsWith('.' + domain));

export async function summarizeHar(file) {
  if (file.size > 25_000_000) throw new Error('Chaque fichier HAR est limité à 25 Mo.');
  let entries;
  try { entries = JSON.parse(await file.text())?.log?.entries; }
  catch { throw new Error('Impossible de lire le fichier HAR.'); }
  if (!Array.isArray(entries) || !entries.length) throw new Error('Le HAR ne contient aucune entrée.');
  const hosts = new Map();
  let count = 0;
  let google = 0;
  let withCookies = 0;
  for (const entry of entries) {
    let url;
    try { url = new URL(entry?.request?.url); } catch { continue; }
    if (!['http:', 'https:'].includes(url.protocol)) continue;
    const host = url.hostname;
    hosts.set(host, (hosts.get(host) || 0) + 1);
    count++;
    if (isGoogle(host)) google++;
    const headers = Array.isArray(entry?.response?.headers) ? entry.response.headers : [];
    if (headers.some(header => String(header?.name).toLowerCase() === 'set-cookie') ||
        (Array.isArray(entry?.response?.cookies) && entry.response.cookies.length > 0)) withCookies++;
  }
  if (!count) throw new Error('Le HAR ne contient aucune requête HTTP ou HTTPS analysable.');
  return { count, google, withCookies, hosts: [...hosts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])) };
}
