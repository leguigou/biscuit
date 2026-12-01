// Tests de l’API d’administration et des routes publiques. Usage : node tests/api.mjs http://127.0.0.1:4780 <mot-de-passe>
import assert from 'node:assert/strict';

const [base = 'http://127.0.0.1:4780', password = process.env.ADMIN_PASSWORD] = process.argv.slice(2);
let cookie = '';
async function call(path, method = 'GET', body, headers = {}) {
  const response = await fetch(base + path, {
    method, redirect: 'manual',
    headers: { Origin: base, ...(cookie ? { Cookie: cookie } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}), ...headers },
    body: body ? JSON.stringify(body) : undefined
  });
  const setCookie = response.headers.get('set-cookie');
  if (setCookie) cookie = setCookie.split(';')[0];
  const type = response.headers.get('content-type') || '';
  return { status: response.status, headers: response.headers, data: type.includes('json') ? await response.json() : await response.text() };
}
const step = (name, ok) => console.log((ok ? '✔ ' : '✘ ') + name);

let r = await call('/health');
assert.equal(r.status, 200); assert.equal(r.data.ok, true); step('santé /health', true);
assert.equal((await call('/api/admin/state')).status, 401); step('extranet protégé sans session', true);
assert.equal((await call('/api/login', 'POST', { password: 'faux' })).status, 401); step('mauvais mot de passe refusé', true);
assert.equal((await call('/api/login', 'POST', { password }, { Origin: 'https://evil.example' })).status, 403); step('connexion depuis une origine étrangère refusée', true);
r = await call('/api/login', 'POST', { password });
assert.equal(r.status, 200); step('connexion', true);
{
  const header = r.headers.get('set-cookie') || '';
  const expires = Date.parse(/expires=([^;]+)/i.exec(header)?.[1] || '');
  const days = (expires - Date.now()) / 86400000;
  assert.ok(days > 29.9 && days < 30.1, 'cookie de 30 jours (' + days.toFixed(2) + ' j)');
  assert.match(header, /HttpOnly/i); assert.match(header, /SameSite=Strict/i);
  assert.match(cookie, /^(__Host-)?biscuit-admin=[a-f0-9]{64}$/);
  step('cookie de connexion : 30 jours, HttpOnly, SameSite=Strict', true);
  const saved = cookie;
  cookie = saved.replace(/=.*/, '=' + 'a'.repeat(64));
  assert.equal((await call('/api/admin/state')).status, 401); step('jeton inventé refusé', true);
  cookie = saved;
}

r = await call('/api/admin/projects', 'POST', { name: 'Essai A', environment: 'Test', origin: 'https://a.example.org' });
assert.equal(r.status, 201); const a = r.data;
r = await call('/api/admin/projects', 'POST', { name: 'Essai B', environment: 'Production', origin: 'https://b.example.org' });
assert.equal(r.status, 201); let b = r.data; step('création de deux projets', true);

const draft = structuredClone(a.draft);
draft.banner.title = 'Titre A';
draft.languages = ['fr', 'en'];
draft.translations = { en: { banner: { title: 'Title A', reject: 'Reject all' }, purposes: { analytics: { name: 'Audience measurement' } }, label: 'Cookie settings' } };
draft.appearance = { layout: 'bar', bgLight: '#ffffff' };
draft.services = [{ id: 'svc-1', name: 'Mesure test', controller: 'Exemple', purpose: 'analytics', kind: 'script', status: 'configuré',
  url: 'https://cdn.example.net/m.js', enabled: true, cleanup: ['cookie:_mt'], trackers: [{ name: '_mt', domain: '.example.org', duration: '13 mois' }] }];
r = await call(`/api/admin/projects/${a.id}/draft`, 'PUT', { config: draft, expected: a.draftHash });
assert.equal(r.status, 200, JSON.stringify(r.data)); let a2 = r.data;
assert.deepEqual(a2.draft.languages, ['fr', 'en']); assert.equal(a2.draft.translations.en.purposes.analytics.name, 'Audience measurement');
step('brouillon avec traductions et service', true);
assert.equal((await call(`/api/admin/projects/${a.id}/draft`, 'PUT', { config: draft, expected: a.draftHash })).status, 409); step('conflit de brouillon détecté', true);

r = await call(`/api/admin/projects/${a.id}/changes`);
assert.equal(r.data.first, true); assert.equal(r.data.scopeChanged, true); assert.ok(r.data.changes.some(c => c.section === 'Services' && c.change === 'ajouté'));
step('changements avant première publication', true);
r = await call(`/api/admin/projects/${a.id}/publish`, 'POST', { expected: a2.draftHash });
assert.equal(r.status, 200); a2 = r.data; assert.equal(a2.revisions.at(-1).number, 1); step('publication v1', true);
r = await call(`/api/admin/projects/${a.id}/changes`);
assert.equal(r.data.identical, true); assert.equal(r.data.changes.length, 0); step('aucun changement après publication', true);
assert.equal((await call(`/api/admin/projects/${a.id}/publish`, 'POST', { expected: a2.draftHash })).status, 409); step('publication identique refusée', true);

const d2 = structuredClone(a2.draft); d2.appearance.bgLight = '#000000';
a2 = (await call(`/api/admin/projects/${a.id}/draft`, 'PUT', { config: d2, expected: a2.draftHash })).data;
r = await call(`/api/admin/projects/${a.id}/changes`);
assert.equal(r.data.scopeChanged, false); assert.equal(r.data.changes[0].section, 'Apparence'); step('apparence seule : portée inchangée', true);
const d3 = structuredClone(a2.draft); d3.banner.title = 'Autre titre';
a2 = (await call(`/api/admin/projects/${a.id}/draft`, 'PUT', { config: d3, expected: a2.draftHash })).data;
r = await call(`/api/admin/projects/${a.id}/changes`);
assert.equal(r.data.scopeChanged, true); assert.ok(r.data.changes.some(c => c.item === 'Titre')); step('texte modifié : nouveau consentement signalé', true);

r = await call(`/api/admin/projects/${a.id}/copy`, 'POST', { target: b.id, parts: ['catalog', 'texts', 'appearance'] });
assert.equal(r.status, 200, JSON.stringify(r.data)); b = r.data;
assert.equal(b.draft.services.length, 1); assert.deepEqual(b.draft.origins, ['https://b.example.org']); assert.equal(b.draft.banner.title, 'Autre titre');
assert.equal(b.environment, 'Production'); assert.equal(b.revisions.length, 0); step('copie A → B (origines et publications de B conservées)', true);
r = await call(`/api/admin/projects/${a.id}/copy`, 'POST', { target: 'new', name: 'Essai C', environment: 'Test', origin: 'https://c.example.org', parts: ['appearance'] });
assert.equal(r.status, 200); assert.equal(r.data.draft.services.length, 0); assert.equal(r.data.draft.appearance.layout, 'bar'); step('copie vers un nouveau projet', true);
assert.equal((await call(`/api/admin/projects/${a.id}/copy`, 'POST', { target: a.id, parts: ['texts'] })).status, 400); step('copie vers soi-même refusée', true);

const token = a2.token;
assert.equal((await call(`/embed/${token}/config`, 'GET', null, { Origin: 'https://evil.example' })).status, 403); step('origine étrangère refusée', true);
r = await call(`/embed/${token}/config`, 'GET', null, { Origin: 'https://a.example.org' });
assert.equal(r.status, 200); assert.equal(r.data.version, 1); assert.equal(r.data.origins, undefined); assert.equal(r.data.banner.title, 'Titre A');
step('configuration publiée (le brouillon n’est pas servi)', true);
assert.equal((await call(`/embed/${b.token}/config`, 'GET', null, { Origin: 'https://b.example.org' })).status, 404); step('projet non publié indisponible', true);
r = await call(`/embed/${token}/runtime.js`); assert.equal(r.status, 200); assert.match(r.headers.get('cache-control'), /max-age=300/); step('runtime publié avec cache court', true);

const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64').toString('base64');
r = await call(`/api/admin/projects/${a.id}/audits`, 'POST', { title: 'Capture', type: 'Recette', revision: '1', notes: 'Scénario de test', png });
assert.equal(r.status, 200); const audit = r.data.audits[0]; assert.equal(audit.attachment, true); step('preuve avec capture PNG', true);
r = await call(`/api/admin/projects/${a.id}/audits/${audit.id}`); assert.equal(r.status, 200); assert.equal(r.headers.get('content-type'), 'image/png'); step('capture téléchargeable', true);
r = await call(`/api/admin/projects/${a.id}/analytics`, 'POST', { rows: [{ date: '2026-11-30', appareil: 'mobile', affichages: 10, acceptations: 4, partiels: 1, refus: 3 }] });
assert.equal(r.status, 200); assert.equal(r.data.analytics.length, 1); step('import de statistiques', true);
r = await call(`/api/admin/projects/${a.id}/history/1`); assert.equal(r.status, 200); assert.equal(r.data.number, 1); step('export de version', true);
// Journal de recette : projets Test seulement, identifiant masqué, origine autorisée.
const logEntry = JSON.stringify({ visitor: 'a1b2****c9d8', status: 'partial', choices: { analytics: true }, lang: 'fr' });
const postLog = (tok, origin, body = logEntry) => fetch(base + `/embed/${tok}/log`, { method: 'POST', headers: { Origin: origin, 'Content-Type': 'text/plain' }, body });
assert.equal((await postLog(token, 'https://a.example.org')).status, 403); step('journal refusé tant qu’il n’est pas activé et publié', true);
let withLog = (await call('/api/admin/state')).data.projects.find(p => p.id === a.id);
const logDraft = structuredClone(withLog.draft); logDraft.testLog = true;
withLog = (await call(`/api/admin/projects/${a.id}/draft`, 'PUT', { config: logDraft, expected: withLog.draftHash })).data;
const logPath = `/api/admin/projects/${a.id}/consents`;
assert.equal((await call(logPath)).data.publishedEnabled, false);
const logReview = (await call(`/api/admin/projects/${a.id}/changes`)).data;
assert.equal(logReview.draftHash, withLog.draftHash);
const logPublication = await call(`/api/admin/projects/${a.id}/publish`, 'POST', { expected: withLog.draftHash });
assert.equal(logPublication.status, 200);
assert.equal((await postLog(token, 'https://a.example.org')).status, 204);
assert.equal((await postLog(token, 'https://evil.example')).status, 403);
assert.equal((await postLog(token, 'https://a.example.org', JSON.stringify({ visitor: '0123456789abcdef', status: 'accepted' }))).status, 400);
r = await call(logPath);
assert.equal(r.data.publishedVersion, logPublication.data.revisions.at(-1).number);
assert.equal(r.data.publishedEnabled, true);
assert.equal(r.data.entries.length, 1); assert.equal(r.data.entries[0].visitor, 'a1b2****c9d8'); assert.equal(r.data.entries[0].status, 'partial');
step('journal de recette : entrée masquée enregistrée, origine étrangère et identifiant complet refusés', true);
const prodLog = (await call('/api/admin/state')).data.projects.find(p => p.id === b.id);
const prodDraft = structuredClone(prodLog.draft); prodDraft.testLog = true;
const prodSaved = (await call(`/api/admin/projects/${b.id}/draft`, 'PUT', { config: prodDraft, expected: prodLog.draftHash })).data;
await call(`/api/admin/projects/${b.id}/publish`, 'POST', { expected: prodSaved.draftHash });
assert.equal((await call(`/embed/${b.token}/config`, 'GET', null, { Origin: 'https://b.example.org' })).data.testLog, undefined);
assert.equal((await postLog(b.token, 'https://b.example.org')).status, 403); step('journal impossible sur un projet Production', true);
assert.equal((await call(`/api/admin/projects/${a.id}/consents`, 'POST', {})).status, 200);
assert.equal((await call(`/api/admin/projects/${a.id}/consents`)).data.entries.length, 0); step('journal vidé', true);
r = await call('/api/admin/state'); assert.ok(r.data.projects.length >= 3); assert.ok(r.data.languages.en); step('état administrateur', true);
const before = cookie;
assert.equal((await call('/api/admin/logout', 'POST', {})).status, 200);
cookie = before;
assert.equal((await call('/api/admin/state')).status, 401); step('déconnexion : le jeton est révoqué côté serveur', true);
console.log('Tous les tests API sont passés.');
