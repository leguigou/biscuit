// Tests navigateur : parcours de consentement, lien #biscuit-preferences, langues, protection contre l’injection, écrans de l’extranet.
// Usage : node tests/e2e.mjs http://127.0.0.1:4780 <mot-de-passe>   (instance de recette avec DEMO_ENABLED=true)
import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const [base = 'http://127.0.0.1:4780', password = process.env.ADMIN_PASSWORD] = process.argv.slice(2);
const step = name => console.log('✔ ' + name);
const browser = await chromium.launch();
const admin = await browser.newContext();
const H = { Origin: base, 'Content-Type': 'application/json' };
assert.equal((await admin.request.post(base + '/api/login', { headers: H, data: { password } })).status(), 200);
let state = await (await admin.request.get(base + '/api/admin/state')).json();
const demo = state.projects.find(p => p.token === (state.projects.find(x => x.name.includes('Démo')) || {}).token);
assert.ok(demo, 'Projet de démonstration introuvable : lancez l’instance avec DEMO_ENABLED=true.');
// Publie la démonstration avec le runtime courant et deux langues.
const draft = structuredClone(demo.draft);
draft.languages = ['fr', 'en'];
draft.translations = { en: { banner: { title: 'Your privacy choices' } } };
let r = await admin.request.put(base + `/api/admin/projects/${demo.id}/draft`, { headers: H, data: { config: draft, expected: demo.draftHash } });
assert.equal(r.status(), 200);
r = await admin.request.post(base + `/api/admin/projects/${demo.id}/publish`, { headers: H, data: { expected: (await r.json()).draftHash } });
// 409 : cette configuration est déjà publiée (test relancé sur la même base).
assert.ok([200, 409].includes(r.status()), 'publication : ' + r.status());
step('publication de la démonstration');

const visitor = await browser.newContext();
const page = await visitor.newPage();
const requests = [];
page.on('request', request => requests.push(new URL(request.url()).pathname));
const shadow = (selector, fn = 'exists') => page.evaluate(([sel, what]) => {
  const node = document.querySelector('#biscuit-consent')?.shadowRoot?.querySelector(sel);
  if (what === 'click') return node.click();
  if (what === 'visible') return Boolean(node) && !node.hidden;
  return node ? node.textContent : null;
}, [selector, fn]);
await page.goto(base + '/demo');
await page.waitForFunction(() => document.querySelector('#biscuit-consent')?.shadowRoot?.querySelector('.panel'));
assert.equal(await shadow('.panel', 'visible'), true);
assert.ok(!requests.includes('/demo-service.js'), 'aucun service avant le choix');
assert.deepEqual(await page.evaluate(() => Object.keys(localStorage)), []);
step('silence : bannière affichée, rien chargé, rien stocké');
await shadow('.reject', 'click');
await page.waitForTimeout(300);
assert.ok(!requests.includes('/demo-service.js'));
assert.equal(await shadow('.panel', 'visible'), false);
step('refus : aucun service chargé');
await page.evaluate(() => { const a = document.createElement('a'); a.href = '#biscuit-preferences'; a.id = 'prefs'; a.textContent = 'Gérer mes cookies'; document.body.append(a); });
await page.click('#prefs');
assert.equal(await shadow('.panel', 'visible'), true);
step('lien #biscuit-preferences : réouverture');
await shadow('.accept', 'click');
await page.waitForFunction(() => document.querySelector('#demo-run').textContent.includes('exécuté'));
assert.equal(await page.locator('#demo-frame iframe').count(), 1);
step('acceptation : services chargés');
await page.evaluate(() => window.BiscuitConsent.open());
await shadow('.reject', 'click');
await page.waitForLoadState('load');
await page.waitForTimeout(800);
assert.equal(await page.locator('#demo-frame iframe').count(), 0);
assert.ok(!(await page.evaluate(() => Object.keys(localStorage))).includes('biscuit_demo_hits'));
step('retrait : services retirés et traceurs nettoyés');
const english = await (await browser.newContext({ locale: 'en-GB' })).newPage();
await english.goto(base + '/demo');
await english.goto(base + '/demo#biscuit-preferences');
await english.waitForFunction(() => document.querySelector('#biscuit-consent')?.shadowRoot?.querySelector('h2'));
assert.equal(await english.evaluate(() => document.querySelector('#biscuit-consent').shadowRoot.querySelector('.bc').lang), 'fr', 'la page déclare lang="fr"');
step('langue : la langue de la page prime sur celle du navigateur');

// Protection contre l’injection : un nom de service piégé doit s’afficher comme du texte.
r = await admin.request.post(base + '/api/admin/projects', { headers: H, data: { name: 'Injection <b>test</b>', environment: 'Test', origin: 'https://xss.example.org' } });
const target = await r.json();
const trap = structuredClone(target.draft);
trap.services = [{ id: 'x1', name: '<img src=x onerror="window.__xss=1">', controller: '"><svg onload="window.__xss=2">', purpose: 'analytics', kind: 'script', status: 'observé', enabled: false, cleanup: [] }];
assert.equal((await admin.request.put(base + `/api/admin/projects/${target.id}/draft`, { headers: H, data: { config: trap, expected: target.draftHash } })).status(), 200);
const ui = await admin.newPage();
const errors = [];
ui.on('pageerror', error => errors.push(error.message));
await ui.goto(base + '/');
await ui.waitForSelector('.sidebar');
await ui.click('.project-switch summary');
await ui.click(`[data-project="${target.id}"]`);
for (const key of ['home', 'services', 'inventory', 'banner', 'style', 'google', 'integration', 'history', 'analytics', 'audits', 'system']) {
  await ui.click(`[data-page="${key}"]`);
  await ui.waitForTimeout(150);
}
await ui.click('[data-page="services"]');
assert.equal(await ui.evaluate(() => window.__xss), undefined);
assert.equal(await ui.locator('img[src="x"], svg[onload]').count(), 0);
assert.ok((await ui.textContent('tbody')).includes('<img src=x'));
step('injection : les données saisies restent du texte');
assert.deepEqual(errors, []);
step('extranet : tous les écrans s’affichent sans erreur');
await browser.close();
console.log('Tous les tests navigateur sont passés.');
