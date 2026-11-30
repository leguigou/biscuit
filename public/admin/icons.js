import { raw } from './html.js';

// Icônes en trait, dessinées pour Biscuit (currentColor, aucune dépendance externe).
const paths = {
  home: '<rect x="3" y="3" width="7" height="7" rx="1.6"/><rect x="14" y="3" width="7" height="7" rx="1.6"/><rect x="3" y="14" width="7" height="7" rx="1.6"/><rect x="14" y="14" width="7" height="7" rx="1.6"/>',
  services: '<path d="m12 3 9 5-9 5-9-5 9-5Z"/><path d="m3 13 9 5 9-5"/><path d="m3 17.5 9 5 9-5" opacity=".55"/>',
  banner: '<rect x="3" y="4" width="18" height="16" rx="2.5"/><path d="M3 14h18M7 17h4M14 17h3"/>',
  style: '<path d="M12 3a9 9 0 1 0 0 18c1.1 0 1.7-.9 1.7-1.8 0-.5-.2-.9-.5-1.2-.3-.3-.5-.7-.5-1.2 0-1 .8-1.8 1.8-1.8H16a5 5 0 0 0 5-5C21 6.4 17 3 12 3Z"/><circle cx="7.5" cy="11" r="1.2"/><circle cx="10" cy="7" r="1.2"/><circle cx="15" cy="7.5" r="1.2"/>',
  google: '<path d="M12 3 4.5 6v5.5c0 4.6 3.1 8.3 7.5 9.5 4.4-1.2 7.5-4.9 7.5-9.5V6L12 3Z"/><path d="m8.8 12 2.2 2.2 4.3-4.4"/>',
  integration: '<path d="m8 8-4 4 4 4M16 8l4 4-4 4M13.5 5l-3 14"/>',
  analytics: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
  history: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.2 2"/>',
  audits: '<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4V3h6v1M8.5 13l2.2 2.2 4.6-4.7"/>',
  inventory: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/><circle cx="9" cy="10" r="1"/><circle cx="12.5" cy="12.5" r="1"/>',
  updates: '<path d="M20 12a8 8 0 0 1-14.3 4.9M4 12a8 8 0 0 1 14.3-4.9"/><path d="M18.5 3v4.2h-4.2M5.5 21v-4.2h4.2"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  chevron: '<path d="m6 9 6 6 6-6"/>',
  logout: '<path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3M10 17l-5-5 5-5M5 12h11"/>',
  moon: '<path d="M20 14.5A8.5 8.5 0 1 1 9.5 4a7 7 0 0 0 10.5 10.5Z"/>',
  external: '<path d="M14 4h6v6M20 4l-9 9M18 14v4a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4"/>',
  copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>',
  upload: '<path d="M12 16V4M7 9l5-5 5 5M4 16v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2"/>',
  x: '<path d="M6 6l12 12M18 6 6 18"/>',
  menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
  eye: '<path d="M2.5 12S6 5 12 5s9.5 7 9.5 7-3.5 7-9.5 7-9.5-7-9.5-7Z"/><circle cx="12" cy="12" r="3"/>',
  rocket: '<path d="M5 15c-1.5 1.5-2 5-2 5s3.5-.5 5-2M9 15l-3-3c1-4 4.5-8 12-9-1 7.5-5 11-9 12Z"/><circle cx="14.5" cy="9.5" r="1.6"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 7.5v.5"/>',
  download: '<path d="M12 4v12M7 11l5 5 5-5M4 20h16"/>',
  edit: '<path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16v4Z"/><path d="m13.5 6.5 4 4"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
  check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
  shield: '<path d="M12 3 4.5 6v5.5c0 4.6 3.1 8.3 7.5 9.5 4.4-1.2 7.5-4.9 7.5-9.5V6L12 3Z"/>',
  layers: '<path d="m12 3 9 5-9 5-9-5 9-5Z"/><path d="m3 13 9 5 9-5"/>',
  pipette: '<path d="m14.5 6.5 3 3M4 20l1.5-.5 9.5-9.5-3-3L2.5 16.5 2 18Z"/><path d="m13 5 1.8-1.8a2.5 2.5 0 0 1 3.5 0l1.5 1.5a2.5 2.5 0 0 1 0 3.5L18 10"/>',
  globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.5 2.6 3.7 5.6 3.7 9s-1.2 6.4-3.7 9c-2.5-2.6-3.7-5.6-3.7-9S9.5 5.6 12 3Z"/>',
  undo: '<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>',
  pulse: '<path d="M3 12h4l2.5-6 4 12 2.5-6H21"/>',
  diff: '<path d="M8 3v12M2 9h12M16 21v-6M13 18h6"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M4.6 4.6 6 6M18 18l1.4 1.4M2.5 12h2M19.5 12h2M4.6 19.4 6 18M18 6l1.4-1.4"/>',
  sidebar: '<rect x="3" y="4" width="18" height="16" rx="2.5"/><path d="M9 4v16M15.5 9.5 13 12l2.5 2.5"/>',
  warn: '<path d="M12 3 2 20h20L12 3Z"/><path d="M12 10v4M12 17v.5"/>'
};
export const icon = (name, className = 'icon') => raw('<svg class="' + className + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' + (paths[name] || '') + '</svg>');

/* Logo : biscuit croqué menthe avec pépites marine. */
export const logo = raw('<svg class="mark" viewBox="0 0 40 40" aria-hidden="true" focusable="false"><defs><linearGradient id="biscuit-dough" x1="0" y1="0" x2="1" y2="1">' +
  '<stop offset="0" stop-color="#d4fff0"/><stop offset="1" stop-color="#6fd8c0"/></linearGradient><mask id="biscuit-bite"><rect width="40" height="40" fill="#fff"/>' +
  '<circle cx="34" cy="6.5" r="6.5" fill="#000"/><circle cx="38.5" cy="14.5" r="4.5" fill="#000"/><circle cx="28" cy="3" r="3.2" fill="#000"/></mask></defs>' +
  '<g mask="url(#biscuit-bite)"><circle cx="20" cy="20.5" r="17.5" fill="url(#biscuit-dough)"/><circle cx="20" cy="20.5" r="14.2" fill="none" stroke="#ffffff" stroke-opacity=".35" stroke-width="1" stroke-dasharray="1.5 3"/></g>' +
  '<g fill="#202342"><path d="M11 13.2c1-.9 2.7-.6 3.2.6.5 1.3-.6 2.6-2 2.5-1.5-.1-2.2-2-1.2-3.1Z"/><path d="M21.4 19.8c.9-1.1 2.8-.9 3.3.4.5 1.2-.4 2.5-1.8 2.5-1.6 0-2.4-1.7-1.5-2.9Z"/>' +
  '<path d="M12.3 25.6c.8-.8 2.3-.5 2.6.6.3 1.1-.6 2.1-1.8 1.9-1.2-.2-1.7-1.7-.8-2.5Z"/><circle cx="24.6" cy="30.2" r="1.5"/><circle cx="19.2" cy="11.2" r="1.2"/><circle cx="30.4" cy="23.6" r="1.3"/></g></svg>');
