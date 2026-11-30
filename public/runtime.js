(() => {
  'use strict';
  const script = document.currentScript;
  const token = script.dataset.project;
  const preview = script.hasAttribute('data-preview');
  if ((!/^bc_[a-f\d]{36}$/.test(token || '') && !preview) || window.BiscuitConsent) return;
  const base = new URL(script.src).origin;
  const storageKey = 'biscuit.consent.' + token;
  const signals = ['ad_storage', 'analytics_storage', 'ad_user_data', 'ad_personalization'];
  const managed = new Map();
  const loadedScripts = new Set();
  const subscribers = new Set();
  let config;
  let choice;
  let googleStarted = false;
  let consentStarted = false;
  let gtagLoader;
  let open = () => {};
  let currentState = {};
  let currentServices = {};
  let servicesByPurpose;
  const serviceKey = s => s.code || s.id;
  // Textes par défaut par langue. La langue suit l’attribut lang de la page, parmi celles configurées pour le projet.
  const DICT = {
    fr: { title: 'Vos choix de confidentialité', intro: 'Vos choix sont conservés pendant six mois. Vous pouvez les modifier à tout moment.',
      necessaryTitle: 'Fonctionnement du site', necessary: 'Mémorise votre choix et permet les fonctions indispensables du site.', always: 'Toujours actif',
      reject: 'Tout refuser', accept: 'Tout accepter', customize: 'Personnaliser', save: 'Enregistrer mes choix', close: 'Fermer',
      policyLabel: 'Politique de confidentialité', dpoLabel: 'Contacter le DPO', label: 'Gérer mes cookies', details: 'Détails de ',
      website: 'Site du partenaire', partnerPolicy: 'Politique de confidentialité', allServices: 'Tous les services de la finalité ',
      message: (c, p) => c + ' utilise des traceurs pour faire fonctionner le site.' + (p ? ' Avec votre accord, ils servent aussi aux finalités suivantes : ' + p + '.' : '') +
        ' Vous pouvez accepter, refuser ou personnaliser vos choix ; refuser n’empêche pas d’utiliser le site.' },
    en: { title: 'Your privacy choices', intro: 'Your choices are kept for six months. You can change them at any time.',
      necessaryTitle: 'Essential site operation', necessary: 'Remembers your choice and enables the features the site needs to work.', always: 'Always active',
      reject: 'Reject all', accept: 'Accept all', customize: 'Customise', save: 'Save my choices', close: 'Close',
      policyLabel: 'Privacy policy', dpoLabel: 'Contact the DPO', label: 'Manage cookies', details: 'Details about ',
      website: 'Partner website', partnerPolicy: 'Privacy policy', allServices: 'All services for ',
      message: (c, p) => c + ' uses trackers to make the site work.' + (p ? ' With your consent, they are also used for: ' + p + '.' : '') +
        ' You can accept, reject or customise your choices; rejecting does not prevent you from using the site.' },
    de: { title: 'Ihre Datenschutzeinstellungen', intro: 'Ihre Auswahl wird sechs Monate lang gespeichert. Sie können sie jederzeit ändern.',
      necessaryTitle: 'Betrieb der Website', necessary: 'Speichert Ihre Auswahl und ermöglicht die für die Website unverzichtbaren Funktionen.', always: 'Immer aktiv',
      reject: 'Alle ablehnen', accept: 'Alle akzeptieren', customize: 'Anpassen', save: 'Auswahl speichern', close: 'Schließen',
      policyLabel: 'Datenschutzerklärung', dpoLabel: 'Datenschutzbeauftragten kontaktieren', label: 'Cookie-Einstellungen', details: 'Details zu ',
      website: 'Website des Partners', partnerPolicy: 'Datenschutzerklärung', allServices: 'Alle Dienste der Kategorie ',
      message: (c, p) => c + ' verwendet Tracker, damit die Website funktioniert.' + (p ? ' Mit Ihrer Einwilligung dienen sie außerdem folgenden Zwecken: ' + p + '.' : '') +
        ' Sie können zustimmen, ablehnen oder Ihre Auswahl anpassen; eine Ablehnung schränkt die Nutzung der Website nicht ein.' },
    es: { title: 'Sus opciones de privacidad', intro: 'Sus opciones se conservan durante seis meses. Puede modificarlas en cualquier momento.',
      necessaryTitle: 'Funcionamiento del sitio', necessary: 'Recuerda su elección y permite las funciones imprescindibles del sitio.', always: 'Siempre activo',
      reject: 'Rechazar todo', accept: 'Aceptar todo', customize: 'Personalizar', save: 'Guardar mis opciones', close: 'Cerrar',
      policyLabel: 'Política de privacidad', dpoLabel: 'Contactar con el DPD', label: 'Gestionar cookies', details: 'Detalles de ',
      website: 'Sitio web del socio', partnerPolicy: 'Política de privacidad', allServices: 'Todos los servicios de la finalidad ',
      message: (c, p) => c + ' utiliza rastreadores para que el sitio funcione.' + (p ? ' Con su consentimiento, también se utilizan para: ' + p + '.' : '') +
        ' Puede aceptar, rechazar o personalizar sus opciones; rechazar no le impide utilizar el sitio.' },
    it: { title: 'Le tue scelte sulla privacy', intro: 'Le tue scelte vengono conservate per sei mesi. Puoi modificarle in qualsiasi momento.',
      necessaryTitle: 'Funzionamento del sito', necessary: 'Memorizza la tua scelta e consente le funzioni indispensabili del sito.', always: 'Sempre attivo',
      reject: 'Rifiuta tutto', accept: 'Accetta tutto', customize: 'Personalizza', save: 'Salva le mie scelte', close: 'Chiudi',
      policyLabel: 'Informativa sulla privacy', dpoLabel: 'Contatta il DPO', label: 'Gestisci i cookie', details: 'Dettagli su ',
      website: 'Sito del partner', partnerPolicy: 'Informativa sulla privacy', allServices: 'Tutti i servizi della finalità ',
      message: (c, p) => c + ' utilizza tracker per far funzionare il sito.' + (p ? ' Con il tuo consenso, servono anche per: ' + p + '.' : '') +
        ' Puoi accettare, rifiutare o personalizzare le tue scelte; il rifiuto non ti impedisce di usare il sito.' },
    nl: { title: 'Uw privacykeuzes', intro: 'Uw keuzes worden zes maanden bewaard. U kunt ze op elk moment wijzigen.',
      necessaryTitle: 'Werking van de website', necessary: 'Onthoudt uw keuze en maakt de functies mogelijk die de website nodig heeft.', always: 'Altijd actief',
      reject: 'Alles weigeren', accept: 'Alles accepteren', customize: 'Aanpassen', save: 'Mijn keuzes opslaan', close: 'Sluiten',
      policyLabel: 'Privacybeleid', dpoLabel: 'Contact met de FG', label: 'Cookies beheren', details: 'Details over ',
      website: 'Website van de partner', partnerPolicy: 'Privacybeleid', allServices: 'Alle diensten voor ',
      message: (c, p) => c + ' gebruikt trackers om de website te laten werken.' + (p ? ' Met uw toestemming worden ze ook gebruikt voor: ' + p + '.' : '') +
        ' U kunt accepteren, weigeren of uw keuzes aanpassen; weigeren belet u niet de website te gebruiken.' }
  };
  let lang = 'fr';
  let dict = DICT.fr;
  const allowed = purpose => currentState[purpose] === true;
  const serviceAllowed = key => currentServices[key] === true;
  const readState = () => ({ ...currentState });
  const readServices = () => ({ ...currentServices });
  const announce = () => {
    for (const callback of subscribers) {
      try { callback(readState(), readServices()); } catch (err) { console.error(err); }
    }
    window.dispatchEvent(new CustomEvent('biscuit:consent', { detail: readState() }));
  };
  const ready = initialize();
  window.BiscuitConsent = Object.freeze({
    ready, open: () => open(), isAllowed: allowed, getState: readState,
    isServiceAllowed: serviceAllowed, getServiceState: readServices,
    subscribe(callback) {
      subscribers.add(callback);
      callback(readState(), readServices());
      return () => subscribers.delete(callback);
    }
  });
  function expiration(date) {
    const expires = new Date(date);
    const day = expires.getUTCDate();
    expires.setUTCDate(1);
    expires.setUTCMonth(expires.getUTCMonth() + 6);
    const end = new Date(expires);
    end.setUTCMonth(end.getUTCMonth() + 1, 0);
    expires.setUTCDate(Math.min(day, end.getUTCDate()));
    return expires.getTime();
  }
  function readChoice() {
    if (preview) return null;
    try {
      const stored = localStorage.getItem(storageKey);
      if (!stored) return null;
      const data = JSON.parse(stored);
      if (data && data.scope === config.scope && data.choices && Number.isFinite(data.at)
          && data.at <= Date.now() && Date.now() < expiration(data.at)) return data;
      localStorage.removeItem(storageKey);
    } catch {}
    return null;
  }
  function flagState() {
    return Object.fromEntries(signals.map(flag => {
      const target = config.google[flag];
      const granted = target?.startsWith('service:') ? serviceAllowed(target.slice(8)) : allowed(target);
      return [flag, granted ? 'granted' : 'denied'];
    }));
  }
  function layer() {
    return window.dataLayer = window.dataLayer || [];
  }
  function gtag() {
    layer().push(arguments);
  }
  function googleManaged() {
    return signals.some(flag => config.google?.[flag]) || config.services.some(s => s.kind === 'google' || s.kind === 'gtm');
  }
  function consentDefaults() {
    // Signaux Google à « denied » avant toute balise, même si la balise est chargée par le site ou par GTM.
    if (consentStarted) return;
    consentStarted = true;
    gtag('consent', 'default', Object.fromEntries(signals.map(flag => [flag, 'denied'])));
  }
  function startGoogle() {
    if (googleStarted) return;
    googleStarted = true;
    consentDefaults();
    gtag('consent', 'update', flagState());
    gtag('js', new Date());
  }
  function loadScript(url, owner) {
    const node = document.createElement('script');
    node.src = url;
    node.async = true;
    if (script.nonce) node.nonce = script.nonce;
    document.head.append(node);
    managed.set(owner, node);
    return node;
  }
  function mount(s) {
    if (managed.has(s.id) || loadedScripts.has(s.id) || s.kind === 'integration') return;
    if (s.kind === 'google') {
      startGoogle();
      gtag('config', s.url);
      if (!gtagLoader) gtagLoader = loadScript('https://www.googletagmanager.com/gtag/js?id=' + encodeURIComponent(s.url), '$google');
      loadedScripts.add(s.id);
    } else if (s.kind === 'gtm') {
      layer().push({ 'gtm.start': Date.now(), event: 'gtm.js' });
      loadScript('https://www.googletagmanager.com/gtm.js?id=' + encodeURIComponent(s.url), s.id);
      loadedScripts.add(s.id);
    } else if (s.kind === 'script') {
      loadScript(s.url, s.id);
      loadedScripts.add(s.id);
    } else if (s.kind === 'iframe') {
      const parent = document.getElementById(s.target);
      if (!parent) return;
      const frame = node('iframe');
      frame.title = s.name;
      frame.referrerPolicy = 'no-referrer';
      frame.loading = 'lazy';
      frame.src = s.url;
      parent.append(frame);
      managed.set(s.id, frame);
    } else if (s.kind === 'pixel') {
      const pixel = new Image(1, 1);
      pixel.hidden = true;
      pixel.alt = '';
      pixel.referrerPolicy = 'no-referrer';
      pixel.src = s.url;
      document.body.append(pixel);
      managed.set(s.id, pixel);
    }
  }
  function cleanup(items) {
    for (const item of items) {
      const [type, key] = item.split(':');
      try {
        if (type === 'localStorage') localStorage.removeItem(key);
        if (type === 'sessionStorage') sessionStorage.removeItem(key);
        if (type !== 'cookie') continue;
        const paths = new Set(['/']);
        const segments = location.pathname.split('/').filter(Boolean);
        let path = '';
        for (const part of segments) {
          path += '/' + part;
          paths.add(path);
          paths.add(path + '/');
        }
        const hostParts = location.hostname.split('.');
        const domains = [''];
        for (let i = 0; i < hostParts.length - 1; i++) domains.push('; Domain=' + hostParts.slice(i).join('.'));
        for (const p of paths) for (const d of domains) document.cookie = key + '=; Max-Age=0; Path=' + p + d;
      } catch {}
    }
  }
  function apply() {
    const previous = currentServices;
    const nextServices = [];
    const nextPurposes = config.purposes.map(p => {
      const services = servicesByPurpose.get(p.id);
      const granular = p.byService && services.length > 0;
      const selected = services.map(s => {
        const key = serviceKey(s);
        return [key, granular ? choice?.services?.[key] === true : choice?.choices[p.id] === true];
      });
      nextServices.push(...selected);
      return [p.id, granular ? selected.every(([, value]) => value) : choice?.choices[p.id] === true];
    });
    currentServices = Object.fromEntries(nextServices);
    currentState = Object.fromEntries(nextPurposes);
    if (preview) { announce(); return; }
    const withdrawn = config.services.filter(s => previous[serviceKey(s)] === true && !serviceAllowed(serviceKey(s)));
    if (googleManaged()) {
      consentDefaults();
      gtag('consent', 'update', flagState());
    }
    if (config.services.some(s => s.kind === 'gtm' && (serviceAllowed(serviceKey(s)) || loadedScripts.has(s.id)))) {
      layer().push({ biscuitConsent: flagState(), biscuitPurposes: readState(), biscuitServices: readServices(), event: 'biscuit_consent' });
    }
    for (const s of withdrawn) {
      managed.get(s.id)?.remove();
      managed.delete(s.id);
      cleanup(s.cleanup);
    }
    announce();
    if (withdrawn.some(s => loadedScripts.has(s.id))) {
      window.location.reload();
      return;
    }
    for (const s of config.services) if (serviceAllowed(serviceKey(s))) mount(s);
  }
  function node(tag, text, className) {
    const element = document.createElement(tag);
    if (text) element.textContent = text;
    if (className) element.className = className;
    return element;
  }
  function button(label, handler, className) {
    const el = node('button', label, className);
    el.type = 'button';
    el.addEventListener('click', handler);
    return el;
  }
  async function initialize() {
    try {
      const url = preview ? script.dataset.preview : base + '/embed/' + token + '/config';
      const response = await fetch(url, { credentials: preview ? 'same-origin' : 'omit', referrerPolicy: 'no-referrer' });
      if (!response.ok) throw Error('configuration indisponible');
      config = await response.json();
      // Langue : celle de la page si elle est proposée, sinon celle du navigateur, sinon la langue principale du projet.
      const available = config.languages?.length ? config.languages : ['fr'];
      const pageLang = (document.documentElement.lang || '').slice(0, 2).toLowerCase();
      const wanted = pageLang ? [pageLang] : (navigator.languages || [navigator.language || '']).map(code => code.slice(0, 2).toLowerCase());
      lang = wanted.find(code => available.includes(code)) || available[0];
      dict = DICT[lang] || DICT.fr;
      servicesByPurpose = new Map(config.purposes.map(p => [p.id, config.services.filter(s => s.purpose === p.id)]));
      if (document.readyState === 'loading') await new Promise(resolve => document.addEventListener('DOMContentLoaded', resolve, { once: true }));
      choice = readChoice();
      render();
      apply();
      if (!preview) {
        const refresh = () => {
          const next = readChoice();
          if (JSON.stringify(next) === JSON.stringify(choice)) return;
          choice = next;
          if (!choice) open();
          else window.dispatchEvent(new Event('biscuit:close'));
          apply();
        };
        window.addEventListener('storage', event => { if (event.key === storageKey || event.key === null) refresh(); });
        window.addEventListener('pageshow', refresh);
        document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });
      }
      return readState();
    } catch (err) {
      console.warn('Biscuit : ' + err.message);
      return {};
    }
  }
  function serviceDetails(item, service) {
    if (service.summary) item.append(node('small', service.summary));
    if (!(service.note || service.website || service.policy || service.trackers?.length)) return;
    const details = node('details');
    details.append(node('summary', dict.details + service.name));
    if (service.note) details.append(node('p', service.note));
    if (service.trackers?.length) {
      const list = node('ul');
      for (const tracker of service.trackers) {
        list.append(node('li', [tracker.name, tracker.domain, tracker.duration].filter(Boolean).join(' · ')));
      }
      details.append(list);
    }
    for (const [label, url] of [[dict.website, service.website], [dict.partnerPolicy, service.policy]]) {
      if (!url) continue;
      const link = node('a', label);
      link.href = url;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      details.append(link);
    }
    item.append(details);
  }
  function syncMaster(master, serviceInputs) {
    const checked = serviceInputs.filter(({ input }) => input.checked).length;
    master.checked = checked === serviceInputs.length;
    master.indeterminate = checked > 0 && !master.checked;
  }
  function textColor(color) {
    const [r, g, b] = color.slice(1).match(/../g).map(channel => {
      const value = parseInt(channel, 16) / 255;
      return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.179 ? '#000' : '#fff';
  }
  function applyAppearance(ui, logo) {
    const appearance = config.appearance || {};
    const hex = value => /^#[a-f\d]{6}$/i.test(value || '');
    ui.dataset.side = appearance.side || 'right';
    ui.dataset.position = appearance.position || (appearance.side === 'left' ? 'bottom-left' : 'bottom-right');
    ui.dataset.logo = appearance.logoPosition || 'right';
    ui.dataset.backdrop = String(appearance.backdrop === true && ui.dataset.position === 'center');
    ui.dataset.layout = appearance.layout || 'stacked';
    ui.dataset.icon = appearance.reopenStyle === 'icon' ? 'true' : 'false';
    ui.removeAttribute('style');
    for (const theme of ['light', 'dark']) {
      const suffix = theme === 'light' ? 'Light' : 'Dark';
      const color = appearance[theme];
      if (hex(color)) {
        ui.style.setProperty('--button-' + theme, color);
        ui.style.setProperty('--text-' + theme, textColor(color));
      }
      for (const [key, variable] of [['bg', 'bg'], ['text', 'fg'], ['accent', 'accent']]) {
        if (hex(appearance[key + suffix])) ui.style.setProperty('--' + variable + '-' + theme, appearance[key + suffix]);
      }
    }
    for (const key of ['radius', 'padding', 'panelRadius', 'width', 'logoHeight']) {
      if (Number.isInteger(appearance[key])) ui.style.setProperty('--' + key, appearance[key] + 'px');
    }
    if (appearance.font === 'site') ui.style.setProperty('--font', getComputedStyle(document.body).fontFamily);
    if (appearance.font === 'serif') ui.style.setProperty('--font', 'Georgia,Cambria,"Times New Roman",serif');
    if (logo) {
      logo.hidden = !appearance.logo;
      if (appearance.logo) logo.src = appearance.logo;
    }
  }
  function cookieIcon() {
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('class', 'cookie');
    for (const [tag, attrs] of [['path', { d: 'M12 3a9 9 0 1 0 9 9 3 3 0 0 1-3.5-3A3 3 0 0 1 14 5.5 2.5 2.5 0 0 1 12 3Z' }],
      ['circle', { cx: '8.5', cy: '10', r: '1.1' }], ['circle', { cx: '10', cy: '15.5', r: '1.1' }], ['circle', { cx: '15.5', cy: '14.5', r: '1.1' }]]) {
      const shape = document.createElementNS(ns, tag);
      for (const [name, value] of Object.entries(attrs)) shape.setAttribute(name, value);
      svg.append(shape);
    }
    return svg;
  }
  // Mise en forme simple et sûre : **gras**, *italique*, __souligné__. Le texte est inséré en textContent, jamais en HTML.
  function rich(tag, text) {
    const element = node(tag);
    for (const part of String(text).split(/(\*\*[^*\n]+\*\*|__[^_\n]+__|\*[^*\n]+\*)/)) {
      if (!part) continue;
      const kind = part.startsWith('**') ? 'strong' : part.startsWith('__') ? 'u' : part.length > 2 && part.startsWith('*') ? 'em' : null;
      element.append(kind ? node(kind, part.slice(kind === 'em' ? 1 : 2, kind === 'em' ? -1 : -2)) : document.createTextNode(part));
    }
    return element;
  }
  function paragraphs(text) {
    return String(text).split(/\n\s*\n/).map(part => part.trim()).filter(Boolean).map(part => rich('p', part));
  }
  function render() {
    // Textes personnalisés de la langue affichée, complétés par les textes par défaut de cette même langue.
    const primary = lang === (config.languages?.[0] || 'fr');
    const translation = primary ? null : config.translations?.[lang] || {};
    const custom = primary ? config.banner || {} : translation.banner || {};
    const texts = new Proxy({}, { get: (_, key) => custom[key] || dict[key] || '' });
    const purposeText = (purpose, key) => (primary ? null : translation.purposes?.[purpose.id]?.[key]) || purpose[key];
    const container = node('div');
    container.id = 'biscuit-consent';
    const shadow = container.attachShadow({ mode: 'open' });
    const style = node('link');
    style.rel = 'stylesheet';
    style.href = preview ? base + '/biscuit.css' : base + '/embed/' + token + '/style.css';
    const ui = node('div', '', 'bc');
    ui.lang = lang;
    ui.dataset.theme = config.theme;
    ui.hidden = true;
    style.addEventListener('load', () => { ui.hidden = false; }, { once: true });
    shadow.append(style, ui);
    const panel = node('section', '', 'panel');
    panel.setAttribute('aria-labelledby', 'biscuit-title');
    panel.id = 'biscuit-panel';
    const header = node('div', '', 'head');
    const title = node('h2', texts.title);
    title.id = 'biscuit-title';
    const backdrop = node('div', '', 'backdrop');
    backdrop.hidden = true;
    const logo = node('img', '', 'logo');
    logo.alt = '';
    logo.referrerPolicy = 'no-referrer';
    logo.decoding = 'async';
    logo.addEventListener('error', () => { logo.hidden = true; });
    header.append(title, logo);
    applyAppearance(ui, logo);
    const purposes = config.purposes.map(p => lang === 'de' ? purposeText(p, 'name') : purposeText(p, 'name').toLocaleLowerCase(lang)).join(', ');
    const body = node('div', '', 'body');
    if (custom.message) body.append(...paragraphs(custom.message));
    else body.append(node('p', dict.message(config.controller, purposes)));
    body.append(...paragraphs(texts.intro));
    const choices = node('div', '', 'choices');
    const necessary = node('div', '', 'purpose');
    const necessaryHead = node('div', '', 'purpose-head');
    necessaryHead.append(node('strong', texts.necessaryTitle), node('span', dict.always, 'always'));
    necessary.append(necessaryHead);
    if (texts.necessarySubtitle) necessary.append(rich('p', texts.necessarySubtitle));
    necessary.append(rich('p', texts.necessary));
    const essential = config.services.filter(s => s.purpose === 'necessary');
    if (essential.length) {
      const list = node('ul');
      for (const service of essential) {
        const item = node('li', service.name + ' · ' + service.controller);
        serviceDetails(item, service);
        list.append(item);
      }
      necessary.append(list);
    }
    choices.append(necessary);
    const inputs = new Map();
    // Interrupteur accessible : case native avec role="switch", décochée par défaut.
    const switchControl = (text, className) => {
      const label = node('label', '', className);
      const input = node('input');
      input.type = 'checkbox';
      input.setAttribute('role', 'switch');
      const track = node('span', '', 'switch');
      track.setAttribute('aria-hidden', 'true');
      label.append(node(className === 'purpose-head' ? 'strong' : 'span', text), input, track);
      return { label, input };
    };
    for (const purpose of config.purposes) {
      const item = node('div', '', 'purpose');
      const { label, input } = switchControl(purposeText(purpose, 'name'), 'purpose-head');
      const serviceInputs = [];
      inputs.set(purpose.id, { input, serviceInputs });
      item.append(label, rich('p', purposeText(purpose, 'description')));
      const services = servicesByPurpose.get(purpose.id);
      if (services.length) {
        const list = node('ul');
        for (const s of services) {
          const name = s.name + ' · ' + s.controller;
          const li = node('li');
          if (purpose.byService) {
            const control = switchControl(name, 'service');
            serviceInputs.push({ key: serviceKey(s), input: control.input });
            control.input.addEventListener('change', () => syncMaster(input, serviceInputs));
            li.append(control.label);
          } else li.append(name);
          serviceDetails(li, s);
          list.append(li);
        }
        item.append(list);
      }
      if (serviceInputs.length) {
        input.setAttribute('aria-label', dict.allServices + purposeText(purpose, 'name'));
        input.addEventListener('change', () => {
          for (const control of serviceInputs) control.input.checked = input.checked;
        });
      }
      choices.append(item);
    }
    const mode = config.appearance?.reopenMode || 'always';
    const actions = node('div', '', 'actions');
    const save = button(texts.save, () => record(), 'equal save');
    const hide = () => {
      panel.hidden = true;
      syncReopen();
    };
    const close = button(texts.close, () => { hide(); if (!reopen.hidden) reopen.focus(); }, 'text');
    const options = button(texts.customize, () => {
      choices.hidden = false;
      options.hidden = true;
      save.hidden = false;
      inputs.values().next().value?.input.focus();
    }, 'equal customize');
    const reopenLabel = (primary ? config.appearance?.label : translation.label) || dict.label;
    const reopen = button(config.appearance?.reopenStyle === 'icon' ? '' : reopenLabel, () => {
      if (!panel.hidden && !choice) hide();
      else openPanel(true);
    }, 'reopen');
    if (config.appearance?.reopenStyle === 'icon') {
      reopen.append(cookieIcon());
      reopen.setAttribute('aria-label', reopenLabel);
      reopen.title = reopenLabel;
    }
    reopen.setAttribute('aria-controls', panel.id);
    // Bouton permanent : toujours (après fermeture), seulement tant qu’aucun choix n’existe, ou jamais (lien du site).
    function syncReopen() {
      const pending = !choice;
      reopen.hidden = mode === 'never' || (mode === 'until-choice' ? !pending : !panel.hidden);
      reopen.setAttribute('aria-expanded', String(!panel.hidden));
      ui.dataset.stacked = String(!reopen.hidden && !panel.hidden);
      backdrop.hidden = panel.hidden;
    }
    function openPanel(focus) {
      panel.hidden = false;
      close.hidden = !choice;
      choices.hidden = !choice;
      save.hidden = !choice;
      options.hidden = Boolean(choice);
      for (const [id, { input, serviceInputs }] of inputs) {
        input.checked = choice?.choices[id] === true;
        for (const control of serviceInputs) control.input.checked = choice?.services?.[control.key] === true;
        if (serviceInputs.length) syncMaster(input, serviceInputs);
      }
      syncReopen();
      if (focus) { title.tabIndex = -1; title.focus(); }
    }
    function record(all) {
      const selections = [...inputs];
      const services = selections.flatMap(([, { serviceInputs }]) => serviceInputs.map(({ key, input }) => [key, all ?? input.checked]));
      choice = { scope: config.scope, at: Date.now(), choices: Object.fromEntries(
        selections.map(([id, { input }]) => [id, all ?? input.checked])) };
      if (services.length) choice.services = Object.fromEntries(services);
      if (!preview) {
        try { localStorage.setItem(storageKey, JSON.stringify(choice)); } catch {}
      }
      hide();
      if (!reopen.hidden) reopen.focus();
      apply();
    }
    actions.append(button(texts.reject, () => record(false), 'equal reject'), options, save,
      button(texts.accept, () => record(true), 'equal accept'));
    const links = node('div', '', 'links');
    if (config.policy) {
      const policy = node('a', texts.policyLabel);
      policy.href = config.policy;
      policy.target = '_blank';
      policy.rel = 'noopener noreferrer';
      links.append(policy);
    }
    if (config.dpo) {
      const contact = node('a', texts.dpoLabel);
      contact.href = 'mailto:' + config.dpo;
      links.append(contact);
    }
    links.append(close);
    panel.addEventListener('keydown', event => {
      if (event.key === 'Escape' && choice) close.click();
    });
    panel.append(header, body, choices, links, actions);
    window.addEventListener('biscuit:close', hide);
    ui.append(backdrop, panel, reopen);
    document.body.append(container);
    open = () => openPanel(true);
    document.addEventListener('click', event => {
      if (!event.defaultPrevented && event.target.closest?.('[data-biscuit-preferences], a[href="#biscuit-preferences"]')) {
        event.preventDefault();
        open();
      }
    });
    // Lien <a href="#biscuit-preferences"> : fonctionne aussi s’il a été cliqué avant la fin du chargement,
    // ou depuis une autre page (ex. /mentions-legales#biscuit-preferences).
    const fromHash = () => {
      if (location.hash !== '#biscuit-preferences') return;
      try { history.replaceState(history.state, '', location.pathname + location.search); } catch {}
      open();
    };
    window.addEventListener('hashchange', fromHash);
    if (preview) {
      // Aperçu du back-office : application en direct des réglages d’apparence non enregistrés.
      window.addEventListener('message', event => {
        if (event.origin !== location.origin || event.data?.type !== 'biscuit-appearance') return;
        config.appearance = event.data.appearance;
        applyAppearance(ui, logo);
      });
    }
    if (choice) hide();
    else openPanel(false);
    if (!preview) fromHash();
  }
})();
