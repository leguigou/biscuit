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
    fr: { testId: 'Identifiant de test : ', checkAll: "Tout cocher", back: "Retour", acceptAll: "J’accepte tout", next: "Suivant", finish: "Terminer", step: (n, t) => 'Étape ' + n + ' sur ' + t + '',
      googleTitle: "Décidez comment Google utilise vos données", googleIntro: "Choisissez comment Google peut collecter et utiliser vos données sur ce site. Vous pouvez modifier ce choix à tout moment.",
      signals: { ad_personalization: ["Personnalisation des publicités", "Autoriser Google à personnaliser les publicités que je vois."], ad_user_data: ["Données utilisateur pour la publicité", "Autoriser l’envoi à Google de mes données d’activité à des fins publicitaires."], ad_storage: ["Stockage publicitaire", "Autoriser Google à enregistrer des informations publicitaires sur mon appareil."], analytics_storage: ["Stockage d’analyse", "Autoriser Google Analytics à mesurer comment j’utilise le site."] },
      title: 'Vos choix de confidentialité', intro: 'Vos choix sont conservés pendant six mois. Vous pouvez les modifier à tout moment.',
      necessaryTitle: 'Fonctionnement du site', necessary: 'Mémorise votre choix et permet les fonctions indispensables du site.', always: 'Toujours actif',
      reject: 'Tout refuser', accept: 'Tout accepter', customize: 'Personnaliser', save: 'Enregistrer mes choix', close: 'Fermer',
      policyLabel: 'Politique de confidentialité', dpoLabel: 'Contacter le DPO', label: 'Gérer mes cookies', details: 'Détails de ',
      website: 'Site du partenaire', partnerPolicy: 'Politique de confidentialité', allServices: 'Tous les services de la finalité ',
      message: (c, p) => c + ' utilise des traceurs pour faire fonctionner le site.' + (p ? ' Avec votre accord, ils servent aussi aux finalités suivantes : ' + p + '.' : '') +
        ' Vous pouvez accepter, refuser ou personnaliser vos choix ; refuser n’empêche pas d’utiliser le site.' },
    en: { testId: 'Test identifier: ', checkAll: "Select all", back: "Back", acceptAll: "Accept all", next: "Next", finish: "Finish", step: (n, t) => 'Step ' + n + ' of ' + t + '',
      googleTitle: "Decide how Google uses your data", googleIntro: "Choose how Google may collect and use your data on this site. You can change this choice at any time.",
      signals: { ad_personalization: ["Ad personalisation", "Allow Google to personalise the ads I see."], ad_user_data: ["User data for advertising", "Allow my activity data to be sent to Google for advertising."], ad_storage: ["Advertising storage", "Allow Google to store advertising information on my device."], analytics_storage: ["Analytics storage", "Allow Google Analytics to measure how I use the site."] },
      title: 'Your privacy choices', intro: 'Your choices are kept for six months. You can change them at any time.',
      necessaryTitle: 'Essential site operation', necessary: 'Remembers your choice and enables the features the site needs to work.', always: 'Always active',
      reject: 'Reject all', accept: 'Accept all', customize: 'Customise', save: 'Save my choices', close: 'Close',
      policyLabel: 'Privacy policy', dpoLabel: 'Contact the DPO', label: 'Manage cookies', details: 'Details about ',
      website: 'Partner website', partnerPolicy: 'Privacy policy', allServices: 'All services for ',
      message: (c, p) => c + ' uses trackers to make the site work.' + (p ? ' With your consent, they are also used for: ' + p + '.' : '') +
        ' You can accept, reject or customise your choices; rejecting does not prevent you from using the site.' },
    de: { testId: 'Test-Kennung: ', checkAll: "Alle auswählen", back: "Zurück", acceptAll: "Alle akzeptieren", next: "Weiter", finish: "Fertig", step: (n, t) => 'Schritt ' + n + ' von ' + t + '',
      googleTitle: "Entscheiden Sie, wie Google Ihre Daten nutzt", googleIntro: "Wählen Sie, wie Google Ihre Daten auf dieser Website erheben und nutzen darf. Sie können diese Auswahl jederzeit ändern.",
      signals: { ad_personalization: ["Personalisierte Werbung", "Google erlauben, die mir angezeigte Werbung zu personalisieren."], ad_user_data: ["Nutzerdaten für Werbung", "Erlauben, dass meine Aktivitätsdaten zu Werbezwecken an Google gesendet werden."], ad_storage: ["Werbespeicherung", "Google erlauben, Werbeinformationen auf meinem Gerät zu speichern."], analytics_storage: ["Analysespeicherung", "Google Analytics erlauben zu messen, wie ich die Website nutze."] },
      title: 'Ihre Datenschutzeinstellungen', intro: 'Ihre Auswahl wird sechs Monate lang gespeichert. Sie können sie jederzeit ändern.',
      necessaryTitle: 'Betrieb der Website', necessary: 'Speichert Ihre Auswahl und ermöglicht die für die Website unverzichtbaren Funktionen.', always: 'Immer aktiv',
      reject: 'Alle ablehnen', accept: 'Alle akzeptieren', customize: 'Anpassen', save: 'Auswahl speichern', close: 'Schließen',
      policyLabel: 'Datenschutzerklärung', dpoLabel: 'Datenschutzbeauftragten kontaktieren', label: 'Cookie-Einstellungen', details: 'Details zu ',
      website: 'Website des Partners', partnerPolicy: 'Datenschutzerklärung', allServices: 'Alle Dienste der Kategorie ',
      message: (c, p) => c + ' verwendet Tracker, damit die Website funktioniert.' + (p ? ' Mit Ihrer Einwilligung dienen sie außerdem folgenden Zwecken: ' + p + '.' : '') +
        ' Sie können zustimmen, ablehnen oder Ihre Auswahl anpassen; eine Ablehnung schränkt die Nutzung der Website nicht ein.' },
    es: { testId: 'Identificador de prueba: ', checkAll: "Marcar todo", back: "Volver", acceptAll: "Aceptar todo", next: "Siguiente", finish: "Terminar", step: (n, t) => 'Paso ' + n + ' de ' + t + '',
      googleTitle: "Decida cómo usa Google sus datos", googleIntro: "Elija cómo puede Google recopilar y utilizar sus datos en este sitio. Puede cambiar esta elección en cualquier momento.",
      signals: { ad_personalization: ["Personalización de anuncios", "Permitir que Google personalice los anuncios que veo."], ad_user_data: ["Datos de usuario para publicidad", "Permitir el envío a Google de mis datos de actividad con fines publicitarios."], ad_storage: ["Almacenamiento publicitario", "Permitir que Google guarde información publicitaria en mi dispositivo."], analytics_storage: ["Almacenamiento de análisis", "Permitir que Google Analytics mida cómo uso el sitio."] },
      title: 'Sus opciones de privacidad', intro: 'Sus opciones se conservan durante seis meses. Puede modificarlas en cualquier momento.',
      necessaryTitle: 'Funcionamiento del sitio', necessary: 'Recuerda su elección y permite las funciones imprescindibles del sitio.', always: 'Siempre activo',
      reject: 'Rechazar todo', accept: 'Aceptar todo', customize: 'Personalizar', save: 'Guardar mis opciones', close: 'Cerrar',
      policyLabel: 'Política de privacidad', dpoLabel: 'Contactar con el DPD', label: 'Gestionar cookies', details: 'Detalles de ',
      website: 'Sitio web del socio', partnerPolicy: 'Política de privacidad', allServices: 'Todos los servicios de la finalidad ',
      message: (c, p) => c + ' utiliza rastreadores para que el sitio funcione.' + (p ? ' Con su consentimiento, también se utilizan para: ' + p + '.' : '') +
        ' Puede aceptar, rechazar o personalizar sus opciones; rechazar no le impide utilizar el sitio.' },
    it: { testId: 'Identificativo di test: ', checkAll: "Seleziona tutto", back: "Indietro", acceptAll: "Accetto tutto", next: "Avanti", finish: "Fine", step: (n, t) => 'Passo ' + n + ' di ' + t + '',
      googleTitle: "Decidi come Google utilizza i tuoi dati", googleIntro: "Scegli come Google può raccogliere e utilizzare i tuoi dati su questo sito. Puoi modificare questa scelta in qualsiasi momento.",
      signals: { ad_personalization: ["Personalizzazione degli annunci", "Consentire a Google di personalizzare gli annunci che vedo."], ad_user_data: ["Dati utente per la pubblicità", "Consentire l’invio a Google dei miei dati di attività a fini pubblicitari."], ad_storage: ["Archiviazione pubblicitaria", "Consentire a Google di salvare informazioni pubblicitarie sul mio dispositivo."], analytics_storage: ["Archiviazione di analisi", "Consentire a Google Analytics di misurare come uso il sito."] },
      title: 'Le tue scelte sulla privacy', intro: 'Le tue scelte vengono conservate per sei mesi. Puoi modificarle in qualsiasi momento.',
      necessaryTitle: 'Funzionamento del sito', necessary: 'Memorizza la tua scelta e consente le funzioni indispensabili del sito.', always: 'Sempre attivo',
      reject: 'Rifiuta tutto', accept: 'Accetta tutto', customize: 'Personalizza', save: 'Salva le mie scelte', close: 'Chiudi',
      policyLabel: 'Informativa sulla privacy', dpoLabel: 'Contatta il DPO', label: 'Gestisci i cookie', details: 'Dettagli su ',
      website: 'Sito del partner', partnerPolicy: 'Informativa sulla privacy', allServices: 'Tutti i servizi della finalità ',
      message: (c, p) => c + ' utilizza tracker per far funzionare il sito.' + (p ? ' Con il tuo consenso, servono anche per: ' + p + '.' : '') +
        ' Puoi accettare, rifiutare o personalizzare le tue scelte; il rifiuto non ti impedisce di usare il sito.' },
    nl: { testId: 'Test-ID: ', checkAll: "Alles selecteren", back: "Terug", acceptAll: "Alles accepteren", next: "Volgende", finish: "Afronden", step: (n, t) => 'Stap ' + n + ' van ' + t + '',
      googleTitle: "Bepaal hoe Google uw gegevens gebruikt", googleIntro: "Kies hoe Google uw gegevens op deze website mag verzamelen en gebruiken. U kunt deze keuze op elk moment wijzigen.",
      signals: { ad_personalization: ["Gepersonaliseerde advertenties", "Google toestaan de advertenties die ik zie te personaliseren."], ad_user_data: ["Gebruikersgegevens voor advertenties", "Toestaan dat mijn activiteitsgegevens voor advertenties naar Google worden verzonden."], ad_storage: ["Advertentieopslag", "Google toestaan advertentie-informatie op mijn apparaat op te slaan."], analytics_storage: ["Analyseopslag", "Google Analytics toestaan te meten hoe ik de website gebruik."] },
      title: 'Uw privacykeuzes', intro: 'Uw keuzes worden zes maanden bewaard. U kunt ze op elk moment wijzigen.',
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
      if (config.googleStep === true) return [flag, choice?.signals?.[flag] === true ? 'granted' : 'denied'];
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
    return config.googleStep === true || signals.some(flag => config.google?.[flag]) || config.services.some(s => s.kind === 'google' || s.kind === 'gtm');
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
      if (config.onlyUsedPurposes === true) {
        const activePurposes = new Set(config.services.map(service => service.purpose));
        config.purposes = config.purposes.filter(purpose => activePurposes.has(purpose.id));
      }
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
  // Informations d’un service : responsable, description, traceurs et liens.
  function serviceInfo(service, element) {
    element.append(node('p', service.controller));
    if (service.note) element.append(node('p', service.note));
    if (service.trackers?.length) {
      const list = node('ul');
      for (const tracker of service.trackers) {
        list.append(node('li', [tracker.name, tracker.domain, tracker.duration].filter(Boolean).join(' · ')));
      }
      element.append(list);
    }
    for (const [label, url] of [[dict.website, service.website], [dict.partnerPolicy, service.policy]]) {
      if (!url) continue;
      const link = node('a', label);
      link.href = url;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      element.append(link);
    }
    return element;
  }
  function serviceDetails(item, service) {
    if (service.summary) item.append(node('small', service.summary));
    if (!(service.note || service.website || service.policy || service.trackers?.length)) return;
    const details = node('details');
    details.append(node('summary', dict.details + service.name));
    item.append(serviceInfo(service, details));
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
      // Texte des boutons : couleur choisie, sinon noir ou blanc selon le contraste.
      if (hex(appearance['buttonText' + suffix])) ui.style.setProperty('--text-' + theme, appearance['buttonText' + suffix]);
      for (const [key, variable] of [['bg', 'bg'], ['text', 'fg'], ['accent', 'accent']]) {
        if (hex(appearance[key + suffix])) ui.style.setProperty('--' + variable + '-' + theme, appearance[key + suffix]);
      }
    }
    // Option : couleur du texte de « Tout accepter » au survol seulement (au repos, les boutons restent identiques).
    if (hex(appearance.acceptHover)) ui.style.setProperty('--accept-hover', appearance.acceptHover);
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
    const steps = config.appearance?.flow === 'steps';
    const container = node('div');
    container.id = 'biscuit-consent';
    const shadow = container.attachShadow({ mode: 'open' });
    const style = node('link');
    style.rel = 'stylesheet';
    style.href = preview ? base + '/biscuit.css' : base + '/embed/' + token + '/style.css';
    const ui = node('div', '', 'bc');
    ui.lang = lang;
    ui.dataset.theme = config.theme;
    ui.dataset.flow = steps ? 'steps' : 'single';
    ui.hidden = true;
    style.addEventListener('load', () => { ui.hidden = false; }, { once: true });
    shadow.append(style, ui);
    const panel = node('section', '', 'panel');
    panel.setAttribute('aria-labelledby', 'biscuit-title');
    panel.id = 'biscuit-panel';
    const header = node('div', '', 'head');
    const title = node('h2', texts.title);
    title.id = 'biscuit-title';
    title.tabIndex = -1;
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
    // Message complémentaire : affiché seulement s’il est renseigné (aucun texte par défaut).
    if (custom.intro) body.append(...paragraphs(custom.intro));

    // Interrupteur accessible : case native avec role="switch", toujours décochée au départ.
    const switchControl = (text, className, detail) => {
      const label = node('label', '', className);
      const input = node('input');
      input.type = 'checkbox';
      input.setAttribute('role', 'switch');
      const track = node('span', '', 'switch');
      track.setAttribute('aria-hidden', 'true');
      const words = node('span', '', 'label-text');
      words.append(node(className.includes('purpose-head') ? 'strong' : 'span', text));
      if (detail) words.append(rich('small', detail));
      label.append(words, input, track);
      return { label, input };
    };
    const serviceRow = (s, toggle) => {
      const li = node('li', '', 'service-row');
      if (s.icon) {
        const icon = node('img', '', 'service-icon');
        icon.src = s.icon;
        icon.alt = '';
        icon.referrerPolicy = 'no-referrer';
        icon.addEventListener('error', () => icon.remove());
        li.append(icon);
      }
      const name = steps ? s.name : s.name + ' · ' + s.controller;
      let input = null;
      if (toggle) {
        const control = switchControl(name, 'service', steps ? s.summary : '');
        input = control.input;
        li.append(control.label);
      } else {
        const words = node('span', '', 'label-text');
        words.append(node('span', name));
        if (steps && s.summary) words.append(node('small', s.summary));
        li.append(words);
      }
      if (!steps) {
        serviceDetails(li, s);
        return { li, input };
      }
      const side = node('span', '', 'service-side');
      const icon = li.querySelector('.service-icon');
      if (icon) side.append(icon);
      const info = serviceInfo(s, node('div', '', 'service-info'));
      info.hidden = true;
      info.id = 'biscuit-info-' + (++infoCount);
      const help = button('?', () => {
        info.hidden = !info.hidden;
        help.setAttribute('aria-expanded', String(!info.hidden));
      }, 'help');
      help.setAttribute('aria-label', dict.details + s.name);
      help.setAttribute('aria-expanded', 'false');
      help.setAttribute('aria-controls', info.id);
      side.append(help);
      li.prepend(side);
      li.append(info);
      return { li, input };
    };
    let infoCount = 0;
    const testLog = config.testLog === true;
    const testId = choice?.id && /^[a-f\d]{16}$/.test(choice.id) ? choice.id
      : [...crypto.getRandomValues(new Uint8Array(8))].map(byte => byte.toString(16).padStart(2, '0')).join('');
    const maskedId = testId.slice(0, 4) + '****' + testId.slice(-4);
    const inputs = new Map();
    const signalInputs = new Map();
    const blocks = [];
    for (const purpose of config.purposes) {
      const item = node('div', '', 'purpose');
      const services = servicesByPurpose.get(purpose.id);
      // Parcours par étapes : « Tout cocher » pilote la finalité ; sinon l’interrupteur porte le nom de la finalité.
      const { label, input } = switchControl(steps ? texts.checkAll : purposeText(purpose, 'name'), steps ? 'purpose-head check-all' : 'purpose-head');
      const serviceInputs = [];
      inputs.set(purpose.id, { input, serviceInputs });
      item.append(label);
      if (!steps) item.append(rich('p', purposeText(purpose, 'description')));
      if (services.length) {
        const list = node('ul', '', 'services');
        for (const s of services) {
          const row = serviceRow(s, purpose.byService);
          if (row.input) {
            serviceInputs.push({ key: serviceKey(s), input: row.input });
            row.input.addEventListener('change', () => syncMaster(input, serviceInputs));
          }
          list.append(row.li);
        }
        item.append(list);
      }
      if (serviceInputs.length) {
        input.setAttribute('aria-label', dict.allServices + purposeText(purpose, 'name'));
        input.addEventListener('change', () => {
          for (const control of serviceInputs) control.input.checked = input.checked;
        });
      }
      blocks.push({ purpose, item });
    }
    // Étape facultative des signaux Google (Consent Mode v2) : chaque signal se choisit séparément.
    let googleBlock = null;
    if (config.googleStep === true) {
      googleBlock = node('div', '', 'purpose');
      const all = switchControl(texts.checkAll, 'purpose-head check-all');
      const list = node('ul', '', 'services');
      for (const flag of ['ad_personalization', 'ad_user_data', 'ad_storage', 'analytics_storage']) {
        const [name, detail] = dict.signals[flag];
        const control = switchControl(name, 'service', detail);
        signalInputs.set(flag, control.input);
        const li = node('li', '', 'service-row');
        li.append(control.label);
        list.append(li);
        control.input.addEventListener('change', () => syncMaster(all.input, [...signalInputs.values()].map(input => ({ input }))));
      }
      all.input.addEventListener('change', () => { for (const input of signalInputs.values()) input.checked = all.input.checked; });
      googleBlock.append(all.label, list);
      googleBlock.master = all.input;
    }
    const necessary = node('div', '', 'purpose');
    const necessaryHead = node('div', '', 'purpose-head');
    necessaryHead.append(node('strong', texts.necessaryTitle), node('span', dict.always, 'always'));
    if (!steps) necessary.append(necessaryHead);
    if (texts.necessarySubtitle) necessary.append(rich('p', texts.necessarySubtitle));
    necessary.append(rich('p', texts.necessary));
    const essential = config.services.filter(s => s.purpose === 'necessary');
    if (essential.length) {
      const list = node('ul', '', 'services');
      for (const service of essential) list.append(serviceRow(service, false).li);
      necessary.append(list);
    }

    const mode = config.appearance?.reopenMode || 'always';
    const hide = () => {
      panel.hidden = true;
      syncReopen();
    };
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
    const close = button(texts.close, () => { hide(); if (!reopen.hidden) reopen.focus(); }, 'text');
    // Bouton permanent : toujours (après fermeture), seulement tant qu’aucun choix n’existe, ou jamais (lien du site).
    function syncReopen() {
      reopen.hidden = mode === 'never' || (mode === 'until-choice' ? Boolean(choice) : !panel.hidden);
      reopen.setAttribute('aria-expanded', String(!panel.hidden));
      ui.dataset.stacked = String(!reopen.hidden && !panel.hidden);
      backdrop.hidden = panel.hidden;
    }
    function record(all) {
      const selections = [...inputs];
      const services = selections.flatMap(([, { serviceInputs }]) => serviceInputs.map(({ key, input }) => [key, all ?? input.checked]));
      choice = { scope: config.scope, at: Date.now(), choices: Object.fromEntries(
        selections.map(([id, { input }]) => [id, all ?? input.checked])) };
      if (services.length) choice.services = Object.fromEntries(services);
      if (signalInputs.size) choice.signals = Object.fromEntries([...signalInputs].map(([flag, input]) => [flag, all ?? input.checked]));
      if (testLog) choice.id = testId;
      if (!preview) {
        try { localStorage.setItem(storageKey, JSON.stringify(choice)); } catch {}
        if (testLog) sendTestLog();
      }
      hide();
      if (!reopen.hidden) reopen.focus();
      apply();
    }
    // Journal de recette (projets Test) : identifiant aléatoire gardé dans le navigateur, seul son début et sa fin sont envoyés.
    function sendTestLog() {
      const services = Object.values(choice.services || {});
      const signalValues = Object.values(choice.signals || {});
      const values = [...Object.values(choice.choices), ...services, ...signalValues];
      const status = values.length && values.every(Boolean) ? 'accepted' : values.some(Boolean) ? 'partial' : 'refused';
      const body = JSON.stringify({ visitor: maskedId, status, choices: choice.choices, lang,
        services: services.length, servicesAccepted: services.filter(Boolean).length, signals: signalValues.length, signalsAccepted: signalValues.filter(Boolean).length });
      fetch(base + '/embed/' + token + '/log', { method: 'POST', body, headers: { 'Content-Type': 'text/plain' }, credentials: 'omit', keepalive: true, referrerPolicy: 'no-referrer' }).catch(() => {});
    }
    function load() {
      for (const [id, { input, serviceInputs }] of inputs) {
        input.checked = choice?.choices[id] === true;
        for (const control of serviceInputs) control.input.checked = choice?.services?.[control.key] === true;
        if (serviceInputs.length) syncMaster(input, serviceInputs);
      }
      for (const [flag, input] of signalInputs) input.checked = choice?.signals?.[flag] === true;
      if (googleBlock) syncMaster(googleBlock.master, [...signalInputs.values()].map(input => ({ input })));
    }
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
    if (testLog) links.append(node('small', dict.testId + maskedId, 'test-id'));
    const embeddedPreview = preview && script.hasAttribute('data-preview-screen') && window.parent !== window;
    let previewScreen = 'home';
    let restoringScreen = embeddedPreview;
    const sendScreen = initial => window.parent.postMessage({ type: 'biscuit-preview-screen', screen: previewScreen, initial }, location.origin);
    const reportScreen = screen => {
      if (!embeddedPreview) return;
      previewScreen = screen;
      if (!restoringScreen) sendScreen(false);
    };
    let showPreviewScreen = () => {};
    let openPanel;
    const informational = config.onlyUsedPurposes === true && !blocks.length && !googleBlock;
    if (informational) {
      if (steps) necessary.prepend(necessaryHead);
      panel.append(header, necessary, links);
      openPanel = focus => {
        panel.hidden = false;
        syncReopen();
        reportScreen('home');
        if (focus) title.focus();
      };
      showPreviewScreen = (screen, focus) => { if (screen === 'necessary') openPanel(focus); };
    } else if (!steps) {
      // Parcours sur un écran : finalités dépliées par « Personnaliser ».
      const choices = node('div', '', 'choices');
      choices.append(necessary, ...blocks.map(b => b.item));
      if (googleBlock) {
        const heading = node('div', '', 'purpose google');
        heading.append(node('strong', texts.googleTitle), rich('p', texts.googleIntro), googleBlock);
        choices.append(heading);
      }
      const actions = node('div', '', 'actions');
      const save = button(texts.save, () => record(), 'equal save');
      const reject = button(texts.reject, () => record(false), 'equal reject');
      // Après « Personnaliser », « Retour » remplace « Tout refuser » (toujours proposé sur l’accueil).
      const showHome = focus => {
        choices.hidden = true;
        save.hidden = true;
        back.hidden = true;
        options.hidden = false;
        reject.hidden = false;
        reportScreen('home');
        if (focus) title.focus();
      };
      const back = button(texts.back, () => showHome(true), 'equal back');
      const showChoices = (focus, screen = 'choices') => {
        choices.hidden = false;
        options.hidden = true;
        reject.hidden = true;
        back.hidden = false;
        save.hidden = false;
        reportScreen(screen);
        if (focus) {
          const item = blocks.find(block => 'purpose:' + block.purpose.id === screen)?.item;
          if (item) item.querySelector('.purpose-head input').focus();
          else if (screen === 'necessary') {
            necessaryHead.tabIndex = -1;
            necessaryHead.focus();
          } else inputs.values().next().value?.input.focus();
        }
      };
      const options = button(texts.customize, () => showChoices(true), 'equal customize');
      actions.append(back, reject, options, save, button(texts.accept, () => record(true), 'equal accept'));
      panel.append(header, body, choices, links, actions);
      openPanel = focus => {
        panel.hidden = false;
        close.hidden = !choice;
        showHome(false);
        load();
        syncReopen();
        if (focus) title.focus();
      };
      showPreviewScreen = (screen, focus) => {
        if (screen !== 'choices' && screen !== 'necessary' && !blocks.some(block => 'purpose:' + block.purpose.id === screen)) return;
        if (panel.hidden) openPanel(false);
        showChoices(focus, screen);
      };
    } else {
      // Parcours par étapes : accueil, puis un écran par sujet, avec Retour / J’accepte tout / Suivant.
      const home = node('div', '', 'home');
      const homeActions = node('div', '', 'actions');
      const pages = [];
      const addStep = (screen, heading, description, content) => {
        const section = node('section', '', 'step');
        const h = node('h2', heading, 'step-title');
        h.tabIndex = -1;
        section.append(h, ...description, content);
        section.hidden = true;
        pages.push({ screen, section, h });
      };
      if (googleBlock) addStep('google', texts.googleTitle, paragraphs(texts.googleIntro), googleBlock);
      for (const { purpose, item } of blocks) addStep('purpose:' + purpose.id, purposeText(purpose, 'name'), paragraphs(purposeText(purpose, 'description')), item);
      if (essential.length) addStep('necessary', texts.necessaryTitle, [], necessary);
      const stepView = node('div', '', 'steps');
      const progress = node('p', '', 'progress');
      progress.setAttribute('aria-live', 'polite');
      const stepActions = node('div', '', 'actions step-actions');
      let current = -1;
      const show = (index, focus = true) => {
        current = index;
        home.hidden = index >= 0;
        stepView.hidden = index < 0;
        pages.forEach((page, i) => { page.section.hidden = i !== index; });
        panel.scrollTop = 0;
        reportScreen(pages[index]?.screen || 'home');
        if (index < 0) { if (focus) title.focus(); return; }
        progress.textContent = dict.step(index + 1, pages.length);
        next.textContent = index === pages.length - 1 ? texts.finish : texts.next;
        if (focus) pages[index].h.focus();
      };
      const back = button(texts.back, () => show(current - 1), 'equal back');
      const acceptAll = button(texts.acceptAll, () => record(true), 'equal accept-all');
      const next = button(texts.next, () => current < pages.length - 1 ? show(current + 1) : record(), 'equal next');
      stepActions.append(back, acceptAll, next);
      stepView.append(progress, ...pages.map(page => page.section), stepActions);
      const customize = button(texts.customize, () => show(0), 'equal customize');
      customize.hidden = !pages.length;
      homeActions.append(button(texts.reject, () => record(false), 'equal reject'), customize, button(texts.accept, () => record(true), 'equal accept'));
      home.append(header, body, links, homeActions);
      panel.append(home, stepView);
      openPanel = focus => {
        panel.hidden = false;
        close.hidden = !choice;
        load();
        show(-1, focus);
        syncReopen();
      };
      showPreviewScreen = (screen, focus) => {
        const index = pages.findIndex(page => page.screen === screen);
        if (index < 0) return;
        if (panel.hidden) openPanel(false);
        show(index, focus);
      };
    }
    panel.addEventListener('keydown', event => {
      if (event.key === 'Escape' && (choice || informational)) close.click();
    });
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
      // Les couleurs et positions s’appliquent sur place ; un changement de parcours ou de bouton redessine la bannière.
      const structural = ['flow', 'reopenMode', 'reopenStyle', 'label'];
      const listener = event => {
        if (event.origin !== location.origin || event.source !== window.parent) return;
        if (event.data?.type === 'biscuit-preview-jump') {
          showPreviewScreen(event.data.screen, true);
          return;
        }
        if (event.data?.type !== 'biscuit-appearance') return;
        const before = config.appearance || {};
        config.appearance = event.data.appearance;
        if (structural.some(key => (before[key] || '') !== (config.appearance[key] || ''))) {
          window.removeEventListener('message', listener);
          const wasOpen = !panel.hidden;
          container.remove();
          render();
          if (wasOpen) open();
        } else applyAppearance(ui, logo);
      };
      window.addEventListener('message', listener);
    }
    if (choice || (informational && !preview)) hide();
    else openPanel(false);
    if (embeddedPreview) {
      showPreviewScreen(script.dataset.previewScreen, false);
      restoringScreen = false;
      sendScreen(true);
    }
    if (!preview) fromHash();
  }
})();
