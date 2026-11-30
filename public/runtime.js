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
  let gtagLoader;
  let open = () => {};
  let currentState = {};
  let currentServices = {};
  let servicesByPurpose;
  const serviceKey = s => s.code || s.id;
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
  function startGoogle() {
    if (googleStarted) return;
    googleStarted = true;
    gtag('consent', 'default', Object.fromEntries(signals.map(flag => [flag, 'denied'])));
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
    if (googleStarted) gtag('consent', 'update', flagState());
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
    details.append(node('summary', 'Détails de ' + service.name));
    if (service.note) details.append(node('p', service.note));
    if (service.trackers?.length) {
      const list = node('ul');
      for (const tracker of service.trackers) {
        list.append(node('li', [tracker.name, tracker.domain, tracker.duration].filter(Boolean).join(' · ')));
      }
      details.append(list);
    }
    for (const [label, url] of [['Site du partenaire', service.website], ['Politique de confidentialité', service.policy]]) {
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
  function applyAppearance(ui) {
    const appearance = config.appearance || {};
    ui.dataset.side = appearance.side || 'right';
    for (const theme of ['light', 'dark']) {
      const color = appearance[theme];
      if (!/^#[a-f\d]{6}$/i.test(color || '')) continue;
      const [r, g, b] = color.slice(1).match(/../g).map(channel => {
        const value = parseInt(channel, 16) / 255;
        return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
      });
      const light = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      ui.style.setProperty('--button-' + theme, color);
      ui.style.setProperty('--text-' + theme, light > 0.179 ? '#000' : '#fff');
    }
    for (const key of ['radius', 'padding']) {
      if (Number.isInteger(appearance[key])) ui.style.setProperty('--reopen-' + key, appearance[key] + 'px');
    }
  }
  function render() {
    const container = node('div');
    const shadow = container.attachShadow({ mode: 'open' });
    const style = node('link');
    style.rel = 'stylesheet';
    style.href = preview ? base + '/biscuit.css' : base + '/embed/' + token + '/style.css';
    const ui = node('div', '', 'bc');
    ui.dataset.theme = config.theme;
    applyAppearance(ui);
    ui.hidden = true;
    style.addEventListener('load', () => { ui.hidden = false; }, { once: true });
    shadow.append(style, ui);
    const panel = node('section', '', 'panel');
    panel.setAttribute('aria-labelledby', 'biscuit-title');
    panel.id = 'biscuit-panel';
    const title = node('h2', config.banner?.title || 'Vos choix de confidentialité');
    title.id = 'biscuit-title';
    const purposes = config.purposes.map(p => p.name.toLocaleLowerCase('fr')).join(', ');
    const intro = node('p', config.controller + ' utilise des traceurs pour faire fonctionner le site.' +
      (purposes ? ' Finalités facultatives : ' + purposes + '.' : ''));
    const details = node('p', config.banner?.intro || 'Vos choix sont conservés pendant six mois. Vous pouvez les modifier à tout moment.');
    const choices = node('div', '', 'choices');
    const necessary = node('div', '', 'purpose');
    necessary.append(node('strong', config.banner?.necessaryTitle || 'Fonctionnement du site'));
    if (config.banner?.necessarySubtitle) necessary.append(node('p', config.banner.necessarySubtitle));
    necessary.append(node('p', config.banner?.necessary ||
      'Toujours actif. Mémorise votre choix et permet les fonctions indispensables du site.'));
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
    for (const purpose of config.purposes) {
      const item = node('div', '', 'purpose');
      const label = node('label');
      const input = node('input');
      input.type = 'checkbox';
      const serviceInputs = [];
      inputs.set(purpose.id, { input, serviceInputs });
      label.append(node('strong', purpose.name), input);
      item.append(label, node('p', purpose.description));
      const services = servicesByPurpose.get(purpose.id);
      if (services.length) {
        const list = node('ul');
        for (const s of services) {
          const name = s.name + ' · ' + s.controller;
          const li = node('li');
          if (purpose.byService) {
            const label = node('label', name);
            const toggle = node('input');
            toggle.type = 'checkbox';
            serviceInputs.push({ key: serviceKey(s), input: toggle });
            toggle.addEventListener('change', () => syncMaster(input, serviceInputs));
            label.append(toggle);
            li.append(label);
          } else li.append(name);
          serviceDetails(li, s);
          list.append(li);
        }
        item.append(list);
      }
      if (serviceInputs.length) {
        input.setAttribute('aria-label', 'Tous les services de la finalité ' + purpose.name);
        input.addEventListener('change', () => {
          for (const control of serviceInputs) control.input.checked = input.checked;
        });
      }
      choices.append(item);
    }
    const actions = node('div', '', 'actions');
    const save = button('Enregistrer mes choix', () => record(), 'equal save');
    const close = button('Fermer', () => {
      panel.hidden = true;
      reopen.hidden = false;
      reopen.setAttribute('aria-expanded', 'false');
      reopen.focus();
    }, 'text');
    const options = button('Personnaliser', () => {
      choices.hidden = false;
      options.hidden = true;
      save.hidden = false;
      inputs.values().next().value?.input.focus();
    }, 'text');
    const reopen = button(config.appearance?.label || 'Gérer mes cookies', () => openPanel(true), 'reopen');
    reopen.setAttribute('aria-controls', panel.id);
    function openPanel(focus) {
      panel.hidden = false;
      reopen.hidden = true;
      reopen.setAttribute('aria-expanded', 'true');
      close.hidden = !choice;
      choices.hidden = !choice;
      save.hidden = !choice;
      options.hidden = Boolean(choice);
      for (const [id, { input, serviceInputs }] of inputs) {
        input.checked = choice?.choices[id] === true;
        for (const control of serviceInputs) control.input.checked = choice?.services?.[control.key] === true;
        if (serviceInputs.length) syncMaster(input, serviceInputs);
      }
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
      close.click();
      apply();
    }
    actions.append(button('Tout refuser', () => record(false), 'equal'),
      button('Tout accepter', () => record(true), 'equal'), options, save);
    const links = node('div', '', 'links');
    if (config.policy) {
      const policy = node('a', 'Politique de confidentialité');
      policy.href = config.policy;
      policy.target = '_blank';
      policy.rel = 'noopener noreferrer';
      links.append(policy);
    }
    if (config.dpo) {
      const contact = node('a', 'Contacter le DPO');
      contact.href = 'mailto:' + config.dpo;
      links.append(contact);
    }
    links.append(close);
    panel.addEventListener('keydown', event => {
      if (event.key === 'Escape' && choice) close.click();
    });
    panel.append(title, intro, details, choices, actions, links);
    window.addEventListener('biscuit:close', () => {
      panel.hidden = true;
      reopen.hidden = false;
      reopen.setAttribute('aria-expanded', 'false');
    });
    ui.append(panel, reopen);
    document.body.append(container);
    open = () => openPanel(true);
    document.addEventListener('click', event => {
      if (!event.defaultPrevented && event.target.closest?.('[data-biscuit-preferences]')) {
        event.preventDefault();
        open();
      }
    });
    if (choice) window.dispatchEvent(new Event('biscuit:close'));
    else openPanel(false);
  }
})();
