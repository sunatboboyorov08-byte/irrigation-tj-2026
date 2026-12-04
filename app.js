import { setOptions, importLibrary } from '@googlemaps/js-api-loader';
import {
  initWorkspaceAuth,
  signInWithGoogle,
  signOutGoogle,
  getAccessToken,
  createFarmerGoogleSheet
} from './workspaceSheets.js';

const MAPS_ATTRIBUTION_ID = 'gmp_mcp_codeassist_v1_aistudio';
const GRID_SURCHARGE_PER_KWH = 0.45;
const OM_VOL_FACTOR = 2500;
const DEFAULT_ELECTRICITY_TARIFF_DIRAM = 14.36;
const DEFAULT_WATER_TARIFF_DIRAM = 5;

// Tier-1 Demo Key Quota Defense: capture script-level auth/quota errors before Maps loads
function notifyQuotaExceeded() {
  window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
}

function showQuotaBanner() {
  const banner = document.getElementById('gmp-quota-banner');
  if (banner) {
    banner.classList.remove('is-hidden');
  }
}

function isQuotaError(err) {
  const text = String(err?.message || err?.code || err?.status || err || '');
  return /OverQuotaMapError|QuotaExceededError|OVER_QUERY_LIMIT|RESOURCE_EXHAUSTED|429|quota/i.test(text);
}

/** @type {any} */ (window).gm_authFailure = () => {
  notifyQuotaExceeded();
};

const _origConsoleError = console.error.bind(console);
console.error = (...args) => {
  if (args.some((a) => typeof a === 'string' && /OverQuotaMapError|QuotaExceededError/i.test(a))) {
    notifyQuotaExceeded();
  }
  _origConsoleError(...args);
};

window.addEventListener('gmp-quota-exceeded', showQuotaBanner);

const UI_ICONS = {
  map: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/></svg>',
  lift: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m8 3 4 8 5-5 5 15H2L8 3z"/></svg>',
  zap: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>',
  drop: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2.69l5.66 5.66a8 8 0 1 1-11.31 0z"/></svg>',
  dropSm: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2.69l5.66 5.66a8 8 0 1 1-11.31 0z"/></svg>',
  area: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="21" x2="14" y1="4" y2="4"/><line x1="10" x2="3" y1="4" y2="4"/><line x1="21" x2="12" y1="12" y2="12"/><line x1="8" x2="3" y1="12" y2="12"/><line x1="21" x2="16" y1="20" y2="20"/><line x1="12" x2="3" y1="20" y2="20"/><line x1="14" x2="14" y1="2" y2="6"/><line x1="8" x2="8" y1="10" y2="14"/><line x1="16" x2="16" y1="18" y2="22"/></svg>',
  price: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2H2v10l9.29 9.29c.94.94 2.48.94 3.42 0l6.58-6.58c.94-.94.94-2.48 0-3.42L12 2Z"/><path d="M7 7h.01"/></svg>'
};

function getCropSvg(id) {
  switch (id) {
    case 'onion':
      return '<svg viewBox="0 0 32 32" fill="none" aria-hidden="true"><path d="M16 5C16 5 14 9 14 11M16 5C16 5 18 9 18 11M16 4V11" stroke="#15803D" stroke-width="1.8" stroke-linecap="round"/><path d="M16 10.5C11.2 12.2 8 15.8 8 20C8 24.4 11.6 27.5 16 27.5C20.4 27.5 24 24.4 24 20C24 15.8 20.8 12.2 16 10.5Z" fill="#FEF3C7" stroke="#B45309" stroke-width="1.8"/><path d="M16 11C13.5 14 12.5 17 12.5 20.5C12.5 23.5 14 26 16 27.3M16 11C18.5 14 19.5 17 19.5 20.5C19.5 23.5 18 26 16 27.3" stroke="#D97706" stroke-width="1.2"/><path d="M14.5 28.5L16 27.5L17.5 28.5" stroke="#92400E" stroke-width="1.5" stroke-linecap="round"/></svg>';
    case 'tomato':
      return '<svg viewBox="0 0 32 32" fill="none" aria-hidden="true"><circle cx="16" cy="18.5" r="9.2" fill="#FEE2E2" stroke="#DC2626" stroke-width="1.8"/><path d="M16 6V10M16 10L12 8.5M16 10L20 8.5M16 10L13.5 12.2M16 10L18.5 12.2" stroke="#15803D" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/><path d="M11.5 16.5C12 14.5 13.5 13.5 15 13.3" stroke="#EF4444" stroke-width="1.5" stroke-linecap="round"/></svg>';
    case 'potato':
      return '<svg viewBox="0 0 32 32" fill="none" aria-hidden="true"><path d="M7.5 18.5C6.8 14.2 10.5 10 15.8 9.8C21.5 9.6 25.5 13 24.8 17.8C24.2 22.3 19.5 25.2 14.2 24.8C9.8 24.5 8 21.8 7.5 18.5Z" fill="#FEF3C7" stroke="#92400E" stroke-width="1.8"/><circle cx="12.5" cy="15.5" r="1" fill="#92400E"/><circle cx="19" cy="14.8" r="1" fill="#92400E"/><circle cx="16.2" cy="20" r="1" fill="#92400E"/><circle cx="20.8" cy="18.8" r="0.9" fill="#92400E"/></svg>';
    case 'watermelon':
      return '<svg viewBox="0 0 32 32" fill="none" aria-hidden="true"><path d="M5 17C5 23.075 9.925 28 16 28C22.075 28 27 23.075 27 17H5Z" fill="#DCFCE7" stroke="#15803D" stroke-width="1.8" stroke-linejoin="round"/><path d="M7.5 17C7.5 21.694 11.306 25.5 16 25.5C20.694 25.5 24.5 21.694 24.5 17H7.5Z" fill="#FECACA" stroke="#DC2626" stroke-width="1.5"/><circle cx="13" cy="20" r="1" fill="#1E293B"/><circle cx="16" cy="22" r="1" fill="#1E293B"/><circle cx="19" cy="20" r="1" fill="#1E293B"/></svg>';
    case 'cotton':
      return '<svg viewBox="0 0 32 32" fill="none" aria-hidden="true"><circle cx="16" cy="12" r="4.8" fill="#F8FAFC" stroke="#475569" stroke-width="1.7"/><circle cx="11.5" cy="16.5" r="4.5" fill="#F8FAFC" stroke="#475569" stroke-width="1.7"/><circle cx="20.5" cy="16.5" r="4.5" fill="#F8FAFC" stroke="#475569" stroke-width="1.7"/><path d="M10.5 21.5C12.5 23 14.5 23.5 16 23.5C17.5 23.5 19.5 23 21.5 21.5" stroke="#15803D" stroke-width="1.8" stroke-linecap="round"/><path d="M16 23.5V28M16 25.5L13 23.5M16 25.5L19 23.5" stroke="#15803D" stroke-width="1.8" stroke-linecap="round"/></svg>';
    case 'wheat':
      return '<svg viewBox="0 0 32 32" fill="none" aria-hidden="true"><path d="M16 27V7" stroke="#A16207" stroke-width="1.8" stroke-linecap="round"/><path d="M16 10C13.5 9.5 12 7.8 12.2 6C14.2 6.2 15.8 7.8 16 10Z" fill="#FEF08A" stroke="#A16207" stroke-width="1.5"/><path d="M16 10C18.5 9.5 20 7.8 19.8 6C17.8 6.2 16.2 7.8 16 10Z" fill="#FEF08A" stroke="#A16207" stroke-width="1.5"/><path d="M16 15.5C13 15 11.2 13 11.5 11C13.8 11.2 15.8 13.2 16 15.5Z" fill="#FEF08A" stroke="#A16207" stroke-width="1.5"/><path d="M16 15.5C19 15 20.8 13 20.5 11C18.2 11.2 16.2 13.2 16 15.5Z" fill="#FEF08A" stroke="#A16207" stroke-width="1.5"/><path d="M16 21C13 20.5 11.2 18.5 11.5 16.5C13.8 16.7 15.8 18.7 16 21Z" fill="#FEF08A" stroke="#A16207" stroke-width="1.5"/><path d="M16 21C19 20.5 20.8 18.5 20.5 16.5C18.2 16.7 16.2 18.7 16 21Z" fill="#FEF08A" stroke="#A16207" stroke-width="1.5"/></svg>';
    case 'corn':
      return '<svg viewBox="0 0 32 32" fill="none" aria-hidden="true"><path d="M16 6C19.2 6 21 10.5 20.5 17.5C20.2 21 18.5 23.5 16 23.5C13.5 23.5 11.8 21 11.5 17.5C11 10.5 12.8 6 16 6Z" fill="#FEF08A" stroke="#D97706" stroke-width="1.7"/><path d="M13 11.5H19M12.5 15.5H19.5M16 7V22" stroke="#D97706" stroke-width="1.2"/><path d="M9 17C9.5 22.5 12.5 26 16 27C19.5 26 22.5 22.5 23 17C20.5 19.5 18.5 22 16 24.5C13.5 22 11.5 19.5 9 17Z" fill="#DCFCE7" stroke="#15803D" stroke-width="1.6" stroke-linejoin="round"/></svg>';
    case 'clover':
      return '<svg viewBox="0 0 32 32" fill="none" aria-hidden="true"><circle cx="16" cy="11" r="4.5" fill="#D1FAE5" stroke="#059669" stroke-width="1.7"/><circle cx="11.2" cy="17.2" r="4.5" fill="#D1FAE5" stroke="#059669" stroke-width="1.7"/><circle cx="20.8" cy="17.2" r="4.5" fill="#D1FAE5" stroke="#059669" stroke-width="1.7"/><path d="M16 17.5V27.5" stroke="#047857" stroke-width="1.9" stroke-linecap="round"/></svg>';
    case 'apricot':
      return '<svg viewBox="0 0 32 32" fill="none" aria-hidden="true"><path d="M16 9.5C11.3 9.5 8 13.3 8 18.2C8 23.2 11.5 27 16 27C20.5 27 24 23.2 24 18.2C24 13.3 20.7 9.5 16 9.5Z" fill="#FFEDD5" stroke="#EA580C" stroke-width="1.8"/><path d="M16 10.2C14.5 14 14.5 21.5 16 26.5" stroke="#F97316" stroke-width="1.3" stroke-linecap="round"/><path d="M16 9.5V5.5" stroke="#78350F" stroke-width="1.8" stroke-linecap="round"/><path d="M16.5 7.5C19 6 22 6.5 23 8.5C20.5 9.8 18 9.2 16.5 7.5Z" fill="#BBF7D0" stroke="#15803D" stroke-width="1.5" stroke-linejoin="round"/></svg>';
    default:
      return '<svg viewBox="0 0 32 32" fill="none" aria-hidden="true"><path d="M16 5.5V9.5M16 7.5C18.5 6 21 6.2 22 8" stroke="#15803D" stroke-width="1.8" stroke-linecap="round"/><circle cx="12.5" cy="13" r="3.1" fill="#F3E8FF" stroke="#7E22CE" stroke-width="1.6"/><circle cx="19.5" cy="13" r="3.1" fill="#F3E8FF" stroke="#7E22CE" stroke-width="1.6"/><circle cx="16" cy="17" r="3.1" fill="#F3E8FF" stroke="#7E22CE" stroke-width="1.6"/><circle cx="11.5" cy="19" r="3" fill="#F3E8FF" stroke="#7E22CE" stroke-width="1.6"/><circle cx="20.5" cy="19" r="3" fill="#F3E8FF" stroke="#7E22CE" stroke-width="1.6"/><circle cx="16" cy="23.5" r="3" fill="#F3E8FF" stroke="#7E22CE" stroke-width="1.6"/></svg>';
  }
}

function getLiftGlyphSvg(level, active) {
  let rects = '';
  for (let bar = 1; bar <= 5; bar++) {
    const h = 4 + bar * 3.2;
    const y = 21 - h;
    const x = (bar - 1) * 5.5 + 1;
    const fill = bar <= level
      ? (active ? '#FFFFFF' : '#0F6E6E')
      : (active ? 'rgba(255,255,255,0.28)' : '#D5DDD8');
    rects += `<rect x="${x}" y="${y}" width="3.8" height="${h}" rx="1" fill="${fill}"/>`;
  }
  return `<svg viewBox="0 0 28 22" width="26" height="20" aria-hidden="true">${rects}</svg>`;
}

const DISTRICTS = [
  {
    id: 'asht',
    nameRu: 'Аштский район',
    nameTj: 'Ноҳияи Ашт',
    shortRu: 'Ашт',
    shortTj: 'Ашт',
    regionRu: 'Согдийская обл.',
    regionTj: 'вилояти Суғд',
    cascadeRu: 'Каскад «Ашт» (Базовый полигон)',
    cascadeTj: 'Каскади «Ашт» (Пойгоҳи асосӣ)',
    searchQuery: 'Asht District, Sughd, Tajikistan',
    matchTerms: ['asht', 'ашт', 'shaydon', 'шайдон'],
    base: true,
    lifts: [
      { level: 1, codeRu: 'НС-1', codeTj: 'ПН-1', h: 42, cumH: 42, etaP: 0.68, etaN: 0.68, om: 684000, area: 2400 },
      { level: 2, codeRu: 'НС-2', codeTj: 'ПН-2', h: 38, cumH: 80, etaP: 0.71, etaN: 0.66, om: 612000, area: 1900 },
      { level: 3, codeRu: 'НС-3', codeTj: 'ПН-3', h: 45, cumH: 125, etaP: 0.66, etaN: 0.64, om: 588000, area: 1600 },
      { level: 4, codeRu: 'НС-4', codeTj: 'ПН-4', h: 36, cumH: 161, etaP: 0.63, etaN: 0.62, om: 521000, area: 1100 },
      { level: 5, codeRu: 'НС-5', codeTj: 'ПН-5', h: 40, cumH: 201, etaP: 0.70, etaN: 0.60, om: 476000, area: 800 }
    ]
  },
  {
    id: 'zafarabad',
    nameRu: 'Зафарабадский район',
    nameTj: 'Ноҳияи Зафаробод',
    shortRu: 'Зафарабад',
    shortTj: 'Зафаробод',
    regionRu: 'Согдийская обл.',
    regionTj: 'вилояти Суғд',
    cascadeRu: 'Каскад «Мирзочуль»',
    cascadeTj: 'Каскади «Мирзочӯл»',
    searchQuery: 'Zafarobod District, Sughd, Tajikistan',
    matchTerms: ['zafarobod', 'zafarabad', 'зафаробод', 'зафарабад'],
    base: false,
    lifts: [
      { level: 1, codeRu: 'НС-1', codeTj: 'ПН-1', h: 48, cumH: 48, etaP: 0.69, etaN: 0.67, om: 740000, area: 2800 },
      { level: 2, codeRu: 'НС-2', codeTj: 'ПН-2', h: 44, cumH: 92, etaP: 0.68, etaN: 0.65, om: 695000, area: 2300 },
      { level: 3, codeRu: 'НС-3', codeTj: 'ПН-3', h: 46, cumH: 138, etaP: 0.65, etaN: 0.63, om: 640000, area: 1850 },
      { level: 4, codeRu: 'НС-4', codeTj: 'ПН-4', h: 42, cumH: 180, etaP: 0.64, etaN: 0.61, om: 560000, area: 1300 },
      { level: 5, codeRu: 'НС-5', codeTj: 'ПН-5', h: 45, cumH: 225, etaP: 0.66, etaN: 0.59, om: 510000, area: 900 }
    ]
  },
  {
    id: 'matcha',
    nameRu: 'Матчинский район',
    nameTj: 'Ноҳияи Мастчоҳ',
    shortRu: 'Матча',
    shortTj: 'Мастчоҳ',
    regionRu: 'Согдийская обл.',
    regionTj: 'вилояти Суғд',
    cascadeRu: 'Каскад «Дилварзин»',
    cascadeTj: 'Каскади «Дилварзин»',
    searchQuery: 'Mastchoh District, Sughd, Tajikistan',
    matchTerms: ['mastchoh', 'matcha', 'мастчоҳ', 'мастчох', 'матч', 'бустон'],
    base: false,
    lifts: [
      { level: 1, codeRu: 'НС-1', codeTj: 'ПН-1', h: 38, cumH: 38, etaP: 0.70, etaN: 0.69, om: 650000, area: 2600 },
      { level: 2, codeRu: 'НС-2', codeTj: 'ПН-2', h: 40, cumH: 78, etaP: 0.69, etaN: 0.67, om: 600000, area: 2100 },
      { level: 3, codeRu: 'НС-3', codeTj: 'ПН-3', h: 42, cumH: 120, etaP: 0.67, etaN: 0.65, om: 565000, area: 1700 },
      { level: 4, codeRu: 'НС-4', codeTj: 'ПН-4', h: 39, cumH: 159, etaP: 0.65, etaN: 0.63, om: 495000, area: 1200 },
      { level: 5, codeRu: 'НС-5', codeTj: 'ПН-5', h: 38, cumH: 197, etaP: 0.68, etaN: 0.61, om: 455000, area: 850 }
    ]
  },
  {
    id: 'bgafurov',
    nameRu: 'Б. Гафуровский район',
    nameTj: 'Ноҳияи Б. Ғафуров',
    shortRu: 'Б. Гафуров',
    shortTj: 'Б. Ғафуров',
    regionRu: 'Согдийская обл.',
    regionTj: 'вилояти Суғд',
    cascadeRu: 'Каскад «Сомгор»',
    cascadeTj: 'Каскади «Сомғор»',
    searchQuery: 'Bobojon Ghafurov District, Sughd, Tajikistan',
    matchTerms: ['ghafurov', 'gafurov', 'ғафуров', 'гафуров'],
    base: false,
    lifts: [
      { level: 1, codeRu: 'НС-1', codeTj: 'ПН-1', h: 34, cumH: 34, etaP: 0.71, etaN: 0.70, om: 620000, area: 2500 },
      { level: 2, codeRu: 'НС-2', codeTj: 'ПН-2', h: 36, cumH: 70, etaP: 0.70, etaN: 0.68, om: 575000, area: 2000 },
      { level: 3, codeRu: 'НС-3', codeTj: 'ПН-3', h: 38, cumH: 108, etaP: 0.68, etaN: 0.66, om: 540000, area: 1650 },
      { level: 4, codeRu: 'НС-4', codeTj: 'ПН-4', h: 35, cumH: 143, etaP: 0.65, etaN: 0.64, om: 480000, area: 1150 },
      { level: 5, codeRu: 'НС-5', codeTj: 'ПН-5', h: 37, cumH: 180, etaP: 0.67, etaN: 0.62, om: 440000, area: 820 }
    ]
  },
  {
    id: 'dangara',
    nameRu: 'Дангаринский район',
    nameTj: 'Ноҳияи Данғара',
    shortRu: 'Дангара',
    shortTj: 'Данғара',
    regionRu: 'Хатлонская обл.',
    regionTj: 'вилояти Хатлон',
    cascadeRu: 'Каскад «Дангара»',
    cascadeTj: 'Каскади «Данғара»',
    searchQuery: 'Danghara District, Khatlon, Tajikistan',
    matchTerms: ['danghara', 'dangara', 'данғара', 'дангара'],
    base: false,
    lifts: [
      { level: 1, codeRu: 'НС-1', codeTj: 'ПН-1', h: 36, cumH: 36, etaP: 0.70, etaN: 0.69, om: 640000, area: 2700 },
      { level: 2, codeRu: 'НС-2', codeTj: 'ПН-2', h: 35, cumH: 71, etaP: 0.69, etaN: 0.67, om: 590000, area: 2150 },
      { level: 3, codeRu: 'НС-3', codeTj: 'ПН-3', h: 40, cumH: 111, etaP: 0.66, etaN: 0.65, om: 550000, area: 1600 },
      { level: 4, codeRu: 'НС-4', codeTj: 'ПН-4', h: 38, cumH: 149, etaP: 0.64, etaN: 0.63, om: 490000, area: 1150 },
      { level: 5, codeRu: 'НС-5', codeTj: 'ПН-5', h: 36, cumH: 185, etaP: 0.66, etaN: 0.61, om: 445000, area: 800 }
    ]
  },
  {
    id: 'yavan',
    nameRu: 'Яванский район',
    nameTj: 'Ноҳияи Ёвон',
    shortRu: 'Яван',
    shortTj: 'Ёвон',
    regionRu: 'Хатлонская обл.',
    regionTj: 'вилояти Хатлон',
    cascadeRu: 'Каскад «Яван»',
    cascadeTj: 'Каскади «Ёвон»',
    searchQuery: 'Yovon District, Khatlon, Tajikistan',
    matchTerms: ['yovon', 'yavan', 'ёвон', 'яван'],
    base: false,
    lifts: [
      { level: 1, codeRu: 'НС-1', codeTj: 'ПН-1', h: 30, cumH: 30, etaP: 0.72, etaN: 0.70, om: 580000, area: 2500 },
      { level: 2, codeRu: 'НС-2', codeTj: 'ПН-2', h: 32, cumH: 62, etaP: 0.70, etaN: 0.68, om: 540000, area: 2000 },
      { level: 3, codeRu: 'НС-3', codeTj: 'ПН-3', h: 34, cumH: 96, etaP: 0.68, etaN: 0.66, om: 510000, area: 1550 },
      { level: 4, codeRu: 'НС-4', codeTj: 'ПН-4', h: 32, cumH: 128, etaP: 0.66, etaN: 0.64, om: 460000, area: 1100 },
      { level: 5, codeRu: 'НС-5', codeTj: 'ПН-5', h: 34, cumH: 162, etaP: 0.67, etaN: 0.62, om: 420000, area: 780 }
    ]
  },
  {
    id: 'khuroson',
    nameRu: 'Хуросонский район',
    nameTj: 'Ноҳияи Хуросон',
    shortRu: 'Хуросон',
    shortTj: 'Хуросон',
    regionRu: 'Хатлонская обл.',
    regionTj: 'вилояти Хатлон',
    cascadeRu: 'Каскад «Хуросон»',
    cascadeTj: 'Каскади «Хуросон»',
    searchQuery: 'Khuroson District, Khatlon, Tajikistan',
    matchTerms: ['khuroson', 'хуросон', 'обикиик', 'obikiik'],
    base: false,
    lifts: [
      { level: 1, codeRu: 'НС-1', codeTj: 'ПН-1', h: 35, cumH: 35, etaP: 0.69, etaN: 0.67, om: 610000, area: 2200 },
      { level: 2, codeRu: 'НС-2', codeTj: 'ПН-2', h: 38, cumH: 73, etaP: 0.68, etaN: 0.65, om: 570000, area: 1800 },
      { level: 3, codeRu: 'НС-3', codeTj: 'ПН-3', h: 42, cumH: 115, etaP: 0.65, etaN: 0.63, om: 535000, area: 1450 },
      { level: 4, codeRu: 'НС-4', codeTj: 'ПН-4', h: 36, cumH: 151, etaP: 0.63, etaN: 0.61, om: 480000, area: 1050 },
      { level: 5, codeRu: 'НС-5', codeTj: 'ПН-5', h: 38, cumH: 189, etaP: 0.65, etaN: 0.59, om: 435000, area: 750 }
    ]
  },
  {
    id: 'rudaki',
    nameRu: 'Район Рудаки',
    nameTj: 'Ноҳияи Рӯдакӣ',
    shortRu: 'Рудаки',
    shortTj: 'Рӯдакӣ',
    regionRu: 'РРП',
    regionTj: 'НТҶ',
    cascadeRu: 'Каскад «Рудаки»',
    cascadeTj: 'Каскади «Рӯдакӣ»',
    searchQuery: 'Rudaki District, Tajikistan',
    matchTerms: ['rudaki', 'рудаки', 'рӯдакӣ', 'сомониён', 'somoniyon'],
    base: false,
    lifts: [
      { level: 1, codeRu: 'НС-1', codeTj: 'ПН-1', h: 28, cumH: 28, etaP: 0.72, etaN: 0.71, om: 560000, area: 2300 },
      { level: 2, codeRu: 'НС-2', codeTj: 'ПН-2', h: 30, cumH: 58, etaP: 0.71, etaN: 0.69, om: 520000, area: 1900 },
      { level: 3, codeRu: 'НС-3', codeTj: 'ПН-3', h: 33, cumH: 91, etaP: 0.68, etaN: 0.67, om: 490000, area: 1500 },
      { level: 4, codeRu: 'НС-4', codeTj: 'ПН-4', h: 31, cumH: 122, etaP: 0.66, etaN: 0.65, om: 445000, area: 1050 },
      { level: 5, codeRu: 'НС-5', codeTj: 'ПН-5', h: 33, cumH: 155, etaP: 0.68, etaN: 0.63, om: 410000, area: 760 }
    ]
  }
];

const CROPS = [
  { id: 'clover', nameRu: 'Люцерна / Клевер', nameTj: 'Юнучқа', shortRu: 'Люцерна', shortTj: 'Юнучқа', normAvg: 9600, range: '6 000 – 12 000', noteRu: 'Зависит от количества укосов и уровня грунтовых вод', noteTj: 'Вобаста ба теъдоди даравҳо ва сатҳи обҳои зеризаминӣ', yield: 11, agro: 4200, prices: { low: 910, base: 1500, high: 1500 } },
  { id: 'cotton', nameRu: 'Хлопчатник', nameTj: 'Пахта', shortRu: 'Хлопчатник', shortTj: 'Пахта', normAvg: 6800, range: '6 500 – 8 000', noteRu: 'Водоёмкая культура на землях машинного орошения', noteTj: 'Зироати обталаб дар заминҳои обёрии мошинӣ', yield: 2.9, agro: 11500, prices: { low: 4190, base: 7600, high: 7600 }, byp: { nameRu: 'гузапая', nameTj: 'ғӯзапоя', y: 3, p: 150 } },
  { id: 'tomato', nameRu: 'Томаты', nameTj: 'Помидор', shortRu: 'Томаты', shortTj: 'Помидор', normAvg: 6200, range: '4 500 – 7 000', noteRu: 'Зависит от продолжительности сезона и способа полива', noteTj: 'Вобаста ба давомнокии мавсим ва усули обёрӣ', yield: 28, agro: 21000, prices: { low: 1240, base: 2500, high: 2500 } },
  { id: 'potato', nameRu: 'Картофель', nameTj: 'Картошка', shortRu: 'Картофель', shortTj: 'Картошка', normAvg: 5600, range: '4 500 – 6 500', noteRu: 'Половина воды расходуется в период цветения и клубнеобразования', noteTj: 'Нисфи об дар давраи гулкунӣ ва лундабандӣ сарф мешавад', yield: 24, agro: 23000, prices: { low: 1660, base: 3200, high: 3430 } },
  { id: 'corn', nameRu: 'Кукуруза на зерно', nameTj: 'Ҷуворимакка', shortRu: 'Кукуруза', shortTj: 'Ҷуворимакка', normAvg: 5200, range: '3 800 – 5 500', noteRu: 'При повторном посеве в Таджикистане ~4 050 м³/га', noteTj: 'Дар кишти такрории Тоҷикистон ~4 050 м³/га', yield: 5.5, agro: 7800, prices: { low: 1900, base: 3200, high: 3200 }, byp: { nameRu: 'стебли', nameTj: 'поя', y: 6, p: 250 } },
  { id: 'apricot', nameRu: 'Абрикос / Сад', nameTj: 'Зардолу / Боғ', shortRu: 'Абрикос', shortTj: 'Зардолу', normAvg: 4800, range: '3 500 – 6 000', noteRu: 'Плодоносящий сад (при капельном поливе снижается до 2 500–3 500 м³/га)', noteTj: 'Боғи мевадиҳанда (бо қатрагӣ то 2 500–3 500 м³/га кам мешавад)', yield: 7.5, agro: 9000, prices: { low: 2660, base: 4500, high: 4500 } },
  { id: 'onion', nameRu: 'Лук репчатый', nameTj: 'Пиёз', shortRu: 'Лук репчатый', shortTj: 'Пиёз', normAvg: 4500, range: '3 500 – 5 000', noteRu: 'Поверхностная корневая система — требует частых поливов малыми нормами', noteTj: 'Решаи сатҳӣ дорад, обмонии зуд-зуд ва каммеъёр мехоҳад', yield: 32, agro: 19500, prices: { low: 600, base: 1800, high: 2300 } },
  { id: 'grape', nameRu: 'Виноград', nameTj: 'Ангур', shortRu: 'Виноград', shortTj: 'Ангур', normAvg: 4000, range: '4 000', noteRu: 'Рекомендуемая опытная норма для Гиссарской долины', noteTj: 'Меъёри тавсияшудаи таҷрибавӣ барои водии Ҳисор', yield: 13, agro: 12500, prices: { low: 2410, base: 4000, high: 4000 } },
  { id: 'watermelon', nameRu: 'Бахчевые / Арбуз', nameTj: 'Полезӣ / Тарбуз', shortRu: 'Арбуз', shortTj: 'Тарбуз', normAvg: 3600, range: '3 000 – 4 800', noteRu: 'Капельное орошение снижает расход воды на 30–40%', noteTj: 'Обмонии қатрагӣ сарфи обро то 30–40% кам мекунад', yield: 26, agro: 9500, prices: { low: 820, base: 1300, high: 1300 } },
  { id: 'wheat', nameRu: 'Пшеница озимая', nameTj: 'Гандуми тирамоҳӣ', shortRu: 'Пшеница', shortTj: 'Гандум', normAvg: 2200, range: '1 400 – 2 500', noteRu: 'Основную часть влаги получает из зимне-весенних осадков', noteTj: 'Қисми асосии намиро аз боришоти зимистону баҳор мегирад', yield: 3.6, agro: 6200, prices: { low: 2050, base: 3400, high: 3400 }, byp: { nameRu: 'солома', nameTj: 'коҳ', y: 3, p: 500 } }
];

const I18N = {
  ru: {
    brand: 'Калькулятор фермера',
    sub: 'Машинное орошение',
    navInputs: 'Параметры',
    navVerdict: 'Вердикт',
    navComp: 'Сравнение культур',
    navStruct: 'Структура затрат',
    disclaimer: 'Учебная расчётная модель · синтетические данные каскада «Ашт»',
    reset: 'Сбросить',
    cur: 'сомони',
    curHa: 'сомони/га',
    curT: 'сомони/т',
    curM3: 'сомони/м³',
    ha: 'га',
    mUnit: 'м',
    kwh: 'кВт·ч',
    elUnit: 'дирам/кВт·ч',
    elReset: '14,36 (2026)',
    waterUnit: 'дирам/м³',
    waterReset: '5,00',
    s1Title: '1. Район Таджикистана',
    s1Hint: 'Выберите район расположения вашего участка на машинном орошении.',
    baseNote: 'Базовый полигон · откалиброванные данные 5-ступенчатого каскада',
    regNote: 'Региональный пресет каскада по единой гидравлической модели',
    customRegNote: (baseName, coords) =>
      coords
        ? `Точка на карте (${coords}) · гидравлический профиль «${baseName}»`
        : `Выбрано на карте Таджикистана · расчёт по гидравлическому профилю «${baseName}»`,
    mapTitle: 'Интерактивная карта Таджикистана',
    mapHint: 'Нажмите в любую точку на карте Таджикистана или найдите город/район в поиске — зафиксируется именно ваша точка.',
    mapAllBtn: 'Все 8 полигонов',
    mapCountryBtn: 'Весь Таджикистан',
    mapSearchPlaceholder: 'Поиск города или района Таджикистана...',
    mapLoading: 'Загрузка карты Таджикистана...',
    mapLoadingAll: 'Загрузка всех 8 полигонов на карту...',
    mapNoKey: 'Ключ Google Maps не настроен в среде. Выберите район из списка выше.',
    mapError: 'Не удалось загрузить карту. Вы можете выбрать район из списка выше.',
    mapSelectedPrefix: 'Выбрано на карте:',
    mapIwActive: 'Выбран для расчёта',
    mapPointDefault: 'Точка на карте',
    mapResolvingPoint: 'Определение ближайшего населённого пункта...',
    mapCoordsLabel: 'Координаты',
    s2Title: '2. Уровень подъёма насоса',
    s2Hint: 'Чем выше ступень подъёма (напор воды), тем дороже каждый кубометр полива.',
    lift: (n) => `${n}-й подъём`,
    etaLabel: 'КПД',
    elTariffLbl: 'Текущий тариф электроэнергии (2026 г.)',
    elTariffHint: 'Действующий тариф для насосных станций в Таджикистане. Можно изменить вручную.',
    waterTariffLbl: 'Тариф подачи 1 м³ воды',
    waterTariffHint: 'Плата за подачу одного кубометра поливной воды. Можно указать свой тариф.',
    s3Title: '3. Выбор культуры',
    s3Hint: 'Сразу видно, какие культуры дают доход, а какие — убыток на выбранном подъёме.',
    cardProfit: 'Доход',
    cardLoss: 'Убыток',
    normLabel: 'Полевая норма орошения (нетто)',
    inCalc: 'в расчёте',
    s4Title: '4. Площадь земли',
    s4Hint: 'Укажите площадь поля в гектарах от 1 до 200 га.',
    s5Title: '5. Цена продажи урожая',
    s5Hint: 'Выберите рыночный сценарий (2018–2025 гг.) или введите свою цену на базаре.',
    modeStd: 'Стандартная цена (2018–2025)',
    modeCustom: 'Своя цена продажи',
    pLow: 'Низкая',
    pLowSub: 'Плохой год',
    pBase: 'Базовая',
    pBaseSub: '2025 год',
    pHigh: 'Высокая',
    pHighSub: 'Пик рынка',
    customLbl: 'Ваша ожидаемая цена продажи (сомони/т)',
    breakEven: 'Цена безубыточности',
    profitBadge: 'ВЫГОДНО СЕЯТЬ',
    profitLine: 'Выгодно сеять! Ожидаемый чистый доход:',
    lossBadge: 'ВНИМАНИЕ — УБЫТОК',
    lossLine: 'Внимание — убыток! Ожидаемые потери:',
    perHa: 'На 1 гектар',
    forArea: (a) => `На всё поле (${a} га)`,
    lossExplain: (name, gross, lift) =>
      `Предупреждение: «${name}» требует ${gross} м³/га воды. На ${lift}-м подъёме высокая цена воды перекрывает выручку — выгодно сеять на нижних ступенях.`,
    liftStripTitle: (name) => `Доходность «${name}» по ступеням насоса (1–5 подъём):`,
    liftShort: (l) => `${l}-й`,
    adviceTitle: 'Топ-3 выгодных культуры для этого подъёма насоса (нажмите для выбора):',
    allLoss: 'При текущих условиях все культуры убыточны. Попробуйте выбрать более низкий подъём или иную цену продажи.',
    warnTitle: (l) => `Предупреждение по культурам на ${l}-м подъёме`,
    warnSub: 'От каких овощей и культур будет доход, а от каких — ущерб:',
    warnLossHead: (n) => `ВНИМАНИЕ — ПРИНОСЯТ УЩЕРБ (${n})`,
    warnProfitHead: (n) => `Приносят ДОХОД (${n})`,
    warnNoLoss: (l) => `На ${l}-м подъёме убыточных культур нет — все 10 культур приносят доход.`,
    kpiRev: 'Выручка от урожая',
    kpiWater: 'Затраты на поливную воду',
    kpiAgro: 'Агрозатраты',
    kpiUnit: 'Себестоимость 1 м³ воды',
    kpiUnitSub: (el, om, wt) => `Энергия ${el} + НС ${om} + тариф ${wt}`,
    hydTitle: 'Гидравлика и объём полива',
    specE: 'Удельная энергия',
    totW: 'Подача воды за сезон',
    totE: 'Расход энергии',
    fullW: 'Полная цена 1 м³ воды',
    compTitle: 'Доход и ущерб по всем 10 культурам',
    compSub: (a, l) => `Чистый итог на ${a} га · ${l}-й подъём насоса`,
    clickHint: 'Нажмите на любой столбец графика, чтобы переключиться на эту культуру.',
    legP: 'Чистый доход (+)',
    legL: 'Убыток (−)',
    structTitle: 'Структура выручки и затрат',
    structSub: 'Доля поливной воды и агрозатрат в экономике поля',
    slWater: 'Поливная вода',
    slAgro: 'Агрозатраты',
    slProf: 'Чистый доход',
    slDef: 'Убыток',
    memoTitle: 'Памятка фермера',
    memoDesc: 'Сохраните расчёт в Google Sheets (Google Drive), Excel (CSV) или распечатайте лист.',
    btnSheets: 'Сохранить в Google Sheets',
    btnCsv: 'Скачать CSV',
    btnPrint: 'Печать памятки',
    gsSignIn: 'Войти через Google',
    gsSignOut: 'Выйти',
    gsAuthHint: 'Войдите через Google, чтобы сохранить расчёт как новый файл Google Sheets в Google Drive.',
    gsSignedInAs: (label) => `Google подключён: ${label}`,
    gsModalTitle: 'Сохранить в Google Drive (Google Sheets)',
    gsModalDesc: 'Будет создан новый файл Google Sheets в вашем Google Drive с параметрами расчёта, выбранной точкой на карте и сравнением всех 10 культур.',
    gsFileLabel: 'Название нового файла',
    gsCancel: 'Отмена',
    gsConfirm: 'Создать и сохранить',
    gsSaving: 'Создание файла Google Sheets в Google Drive...',
    gsSigningIn: 'Выполняется вход в Google...',
    gsSuccess: (title) => `Файл «${title}» успешно создан в Google Drive.`,
    gsOpenLink: 'Открыть в Google Sheets',
    gsErrPopupClosed: 'Окно входа Google было закрыто. Нажмите «Войти через Google», чтобы повторить.',
    gsErrAuth: 'Не удалось выполнить вход в Google. Проверьте разрешение на всплывающие окна и повторите.',
    gsErrExpired: 'Сессия Google истекла. Войдите снова и повторите сохранение.',
    gsErrGeneric: 'Не удалось сохранить файл в Google Drive. Попробуйте ещё раз.',
    gsTabSummary: 'Сводка расчёта',
    gsTabCrops: 'Все 10 культур',
    footerR: 'Таджикистан · Машинное орошение · 1–5 подъём'
  },
  tj: {
    brand: 'Ҳисобкунаки деҳқон',
    sub: 'Обёрии мошинӣ',
    navInputs: 'Нишондиҳандаҳо',
    navVerdict: 'Хулоса',
    navComp: 'Муқоисаи зироатҳо',
    navStruct: 'Сохтори хароҷот',
    disclaimer: 'Модели таълимии ҳисобкунӣ · маълумоти синтетикии каскади «Ашт»',
    reset: 'Барқарор',
    cur: 'сомонӣ',
    curHa: 'сомонӣ/га',
    curT: 'сомонӣ/т',
    curM3: 'сомонӣ/м³',
    ha: 'га',
    mUnit: 'м',
    kwh: 'кВт·соат',
    elUnit: 'дирам/кВт·соат',
    elReset: '14,36 (2026)',
    waterUnit: 'дирам/м³',
    waterReset: '5,00',
    s1Title: '1. Интихоби ноҳияи Тоҷикистон',
    s1Hint: 'Ноҳияи ҷойгиршавии замини обёрии мошиниро интихоб кунед.',
    baseNote: 'Пойгоҳи асосӣ · маълумоти дақиқи каскади 5-зинагӣ',
    regNote: 'Танзими минтақавӣ дар асоси модели ягонаи гидравликӣ',
    customRegNote: (baseName, coords) =>
      coords
        ? `Нуқта дар харита (${coords}) · модели гидравликии «${baseName}»`
        : `Аз харитаи Тоҷикистон интихоб шуд · ҳисоб аз рӯи модели гидравликии «${baseName}»`,
    mapTitle: 'Харитаи интерактивии Тоҷикистон',
    mapHint: 'Ба ҳар нуқтаи харитаи Тоҷикистон пахш кунед ё шаҳру ноҳияро ҷустуҷӯ намоед — айнан нуқтаи пахшшудаи шумо гирифта мешавад.',
    mapAllBtn: 'Ҳамаи 8 пойгоҳ',
    mapCountryBtn: 'Тамоми Тоҷикистон',
    mapSearchPlaceholder: 'Ҷустуҷӯи шаҳр ё ноҳияи Тоҷикистон...',
    mapLoading: 'Боркунии харитаи Тоҷикистон...',
    mapLoadingAll: 'Боркунии ҳамаи 8 ноҳия дар харита...',
    mapNoKey: 'Калиди Google Maps танзим нашудааст. Ноҳияро аз рӯйхати боло интихоб кунед.',
    mapError: 'Боркунии харита муяссар нашуд. Ноҳияро аз рӯйхати боло интихоб кунед.',
    mapSelectedPrefix: 'Дар харита интихоб шуд:',
    mapIwActive: 'Барои ҳисоб интихоб шудааст',
    mapPointDefault: 'Нуқта дар харита',
    mapResolvingPoint: 'Муайян кардани маҳалли наздиктарин...',
    mapCoordsLabel: 'Координатаҳо',
    s2Title: '2. Зинаи бардошти насос',
    s2Hint: 'Чӣ қадаре ки зинаи насос баланд бошад, арзиши 1 м³ об гаронтар мешавад.',
    lift: (n) => `Бардошти ${n}-ум`,
    etaLabel: 'ЗКФ',
    elTariffLbl: 'Тарифи кунунии барқ (соли 2026)',
    elTariffHint: 'Тарифи амалкунандаи барқ барои пойгоҳҳои насосӣ дар Тоҷикистон. Метавонед дастӣ тағйир диҳед.',
    waterTariffLbl: 'Тарифи 1 м³ об',
    waterTariffHint: 'Пардохт барои интиқоли як метри мукааби оби обёрӣ. Метавонед тарифи худро ворид кунед.',
    s3Title: '3. Интихоби зироат',
    s3Hint: 'Дар ҳар корт фавран маълум аст, ки кадом зироат фоида ва кадомаш зарар меорад.',
    cardProfit: 'Фоида',
    cardLoss: 'Зарар',
    normLabel: 'Меъёри обёрӣ дар саҳро (нетто)',
    inCalc: 'дар ҳисоб',
    s4Title: '4. Масоҳати замин',
    s4Hint: 'Масоҳати заминро аз 1 то 200 гектар ворид кунед.',
    s5Title: '5. Нархи фурӯши маҳсулот',
    s5Hint: 'Нархи стандартии бозор (2018–2025) ё нархи худро ворид кунед.',
    modeStd: 'Нархи стандартӣ (2018–2025)',
    modeCustom: 'Нархи ихтиёрии фурӯш',
    pLow: 'Паст',
    pLowSub: 'Соли номусоид',
    pBase: 'Асосӣ',
    pBaseSub: 'Соли 2025',
    pHigh: 'Баланд',
    pHighSub: 'Авҷи бозор',
    customLbl: 'Нархи фурӯши шумо (сомонӣ/т)',
    breakEven: 'Нархи безарар',
    profitBadge: 'КИШТ ФОИДАОВАР АСТ',
    profitLine: 'Кишт фоидаовар аст! Фоидаи софи интизорӣ:',
    lossBadge: 'ДИҚҚАТ — ЗАРАР',
    lossLine: 'Диққат — зарар! Талафоти интизорӣ:',
    perHa: 'Барои 1 гектар',
    forArea: (a) => `Барои тамоми замин (${a} га)`,
    lossExplain: (name, gross, lift) =>
      `Огоҳӣ: «${name}» дар як гектар ${gross} м³ об талаб мекунад. Дар бардошти ${lift}-ум арзиши баланди об аз даромад мегузарад — дар зинаҳои поёнӣ фоидаовар аст.`,
    liftStripTitle: (name) => `Фоиданокии «${name}» дар зинаҳои 1–5:`,
    liftShort: (l) => `${l}-ум`,
    adviceTitle: '3 зироати аз ҳама фоидаовар барои ин зинаи насос (пахш кунед):',
    allLoss: 'Дар ин шароит ҳамаи зироатҳо зарароваранд. Зинаи пасттари насос ё нархи дигарро санҷед.',
    warnTitle: (l) => `Огоҳӣ аз рӯи зироатҳо дар бардошти ${l}-ум`,
    warnSub: 'Аз кадом зироат фоида ва аз кадомаш зарар меояд:',
    warnLossHead: (n) => `ДИҚҚАТ — ЗАРАР МЕОРАНД (${n})`,
    warnProfitHead: (n) => `ФОИДА меоранд (${n})`,
    warnNoLoss: (l) => `Дар бардошти ${l}-ум зироати зараровар нест — ҳамаи 10 зироат фоида меоранд.`,
    kpiRev: 'Даромад аз ҳосил',
    kpiWater: 'Хароҷоти оби обёрӣ',
    kpiAgro: 'Агрохароҷот',
    kpiUnit: 'Арзиши аслии 1 м³ об',
    kpiUnitSub: (el, om, wt) => `Барқ ${el} + ПН ${om} + тариф ${wt}`,
    hydTitle: 'Гидравлика ва ҳаҷми обёрӣ',
    specE: 'Сарфи хоси барқ',
    totW: 'Ҳаҷми об дар мавсим',
    totE: 'Сарфи барқ',
    fullW: 'Арзиши пурраи 1 м³ об',
    compTitle: 'Фоида ва зарар аз рӯи ҳамаи 10 зироат',
    compSub: (a, l) => `Натиҷаи соф барои ${a} га · Бардошти ${l}-ум`,
    clickHint: 'Барои интихоби зироати дигар, ба сутуни он дар диаграмма пахш кунед.',
    legP: 'Фоидаи соф (+)',
    legL: 'Зарар (−)',
    structTitle: 'Сохтори даромад ва хароҷот',
    structSub: 'Ҳиссаи оби обёрӣ ва агрохароҷот дар иқтисоди хоҷагӣ',
    slWater: 'Оби обёрӣ',
    slAgro: 'Агрохароҷот',
    slProf: 'Фоидаи соф',
    slDef: 'Зарар',
    memoTitle: 'Ёддошти деҳқон',
    memoDesc: 'Ҳисобкуниро ҳамчун файли нави Google Sheets дар Google Drive захира кунед, CSV боргирӣ намоед ё чоп кунед.',
    btnSheets: 'Дар Google Sheets захира кардан',
    btnCsv: 'Боргирии CSV',
    btnPrint: 'Чопи ёддошт',
    gsSignIn: 'Ворид шудан бо Google',
    gsSignOut: 'Баромадан',
    gsAuthHint: 'Барои захира кардани ҳисобкунӣ ҳамчун файли нави Google Sheets дар Google Drive, бо Google ворид шавед.',
    gsSignedInAs: (label) => `Google пайваст аст: ${label}`,
    gsModalTitle: 'Захира кардан дар Google Drive (Google Sheets)',
    gsModalDesc: 'Дар Google Drive-и шумо файли нави Google Sheets бо нишондиҳандаҳои ҳисоб, нуқтаи интихобшудаи харита ва муқоисаи ҳамаи 10 зироат сохта мешавад.',
    gsFileLabel: 'Номи файли нав',
    gsCancel: 'Бекор кардан',
    gsConfirm: 'Эҷод ва захира кардан',
    gsSaving: 'Эҷод кардани файли Google Sheets дар Google Drive...',
    gsSigningIn: 'Воридшавӣ ба Google...',
    gsSuccess: (title) => `Файли «${title}» дар Google Drive бомуваффақият сохта шуд.`,
    gsOpenLink: 'Кушодан дар Google Sheets',
    gsErrPopupClosed: 'Равзанаи воридшавии Google пӯшида шуд. Барои такрор дубора пахш кунед.',
    gsErrAuth: 'Воридшавӣ ба Google муяссар нашуд. Иҷозати равзанаҳои кушодашавандаро санҷед.',
    gsErrExpired: 'Муҳлати пайвасти Google ба охир расид. Дубора ворид шавед ва захира кунед.',
    gsErrGeneric: 'Захира кардани файл дар Google Drive муяссар нашуд. Бори дигар кӯшиш кунед.',
    gsTabSummary: 'Хулосаи ҳисоб',
    gsTabCrops: 'Ҳамаи 10 зироат',
    footerR: 'Тоҷикистон · Обёрии мошинӣ · Бардошти 1–5'
  }
};

let state = {
  lang: 'ru',
  districtId: 'asht',
  /** @type {any} */
  customDistrict: null,
  lift: 5,
  electricityTariffDiram: DEFAULT_ELECTRICITY_TARIFF_DIRAM,
  waterTariffDiram: DEFAULT_WATER_TARIFF_DIRAM,
  cropId: 'clover',
  areaHa: 10,
  priceMode: 'standard',
  priceTier: 'base',
  customPrice: 1500
};

let compChart = null;
let structChart = null;

const workspaceState = {
  /** @type {any} */
  user: null,
  hasToken: false,
  signingIn: false,
  saving: false,
  /** @type {{ type: 'info' | 'success' | 'error', text: string, url?: string } | null} */
  status: null
};

// Google Maps runtime state (session-only cache — never persisted)
const mapState = {
  ready: false,
  loading: false,
  /** @type {any} */
  map: null,
  /** @type {any} */
  infoWindow: null,
  /** @type {any} */
  PlaceCtor: null,
  /** @type {any} */
  SearchNearbyRankPreference: null,
  /** @type {any} */
  AdvancedMarkerCtor: null,
  /** @type {any} */
  LatLngBoundsCtor: null,
  /** @type {any} */
  autocompleteEl: null,
  /** @type {Map<string, any>} */
  placeCache: new Map(),
  /** @type {Map<string, { marker: any, pinEl: HTMLElement }>} */
  markers: new Map(),
  /** @type {any} */
  customMarker: null,
  /** @type {HTMLElement | null} */
  customPinEl: null,
  selectedAddress: '',
  selectedCoords: '',
  clickReqId: 0
};

function fmtMoney(v, sign = false) {
  const r = Math.round(v);
  const s = Math.abs(r).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  if (r < 0) return '−' + s;
  if (sign && r > 0) return '+' + s;
  return s;
}

function fmtDec(v, d = 2) {
  return v.toFixed(d).replace('.', ',');
}

function fmtInt(v) {
  return Math.round(v).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
}

function getDistrict() {
  if (state.districtId === 'custom-map' && state.customDistrict) {
    return state.customDistrict;
  }
  return DISTRICTS.find((d) => d.id === state.districtId) || DISTRICTS[0];
}

function getCrop() {
  return CROPS.find((c) => c.id === state.cropId) || CROPS[0];
}

function computeLiftMetrics(overrideLift) {
  const dist = getDistrict();
  const lvl = overrideLift || state.lift;
  const stages = dist.lifts.filter((s) => s.level <= lvl);
  const current = stages[stages.length - 1];
  let eTotal = 0;
  let cOm = 0;
  for (const st of stages) {
    eTotal += (0.002725 * st.h) / st.etaP;
    cOm += st.om / (st.area * (OM_VOL_FACTOR / st.etaN));
  }
  const safeEl = Math.max(0, state.electricityTariffDiram);
  const safeWater = Math.max(0, state.waterTariffDiram);
  const cEl = eTotal * (safeEl / 100);
  const cGrid = eTotal * GRID_SURCHARGE_PER_KWH;
  const cWaterTariff = safeWater / 100;
  const fullCost = cEl + cGrid + cOm + cWaterTariff;
  return { stage: current, eTotal, cEl, cGrid, cOm, cWaterTariff, fullCost };
}

function calcCrop(crop, lm, useCustom) {
  const netM3 = crop.normAvg;
  const grossHa = netM3 / lm.stage.etaN;
  const grossTot = grossHa * state.areaHa;
  const energyTot = grossTot * lm.eTotal;
  const effYield = crop.yield;
  const price = useCustom && state.priceMode === 'custom'
    ? Math.max(0, state.customPrice)
    : crop.prices[state.priceTier];
  const revMain = effYield * price;
  const revByp = crop.byp ? crop.byp.y * crop.byp.p : 0;
  const revHa = revMain + revByp;
  const waterHa = grossHa * lm.fullCost;
  const agroHa = crop.agro;
  const totCostHa = agroHa + waterHa;
  const netHa = revHa - totCostHa;
  const area = Math.max(0.1, state.areaHa);
  const breakEven = effYield > 0 ? Math.max(0, (totCostHa - revByp) / effYield) : 0;

  return {
    crop,
    price,
    effYield,
    netM3,
    grossHa,
    grossTot,
    energyTot,
    revHa,
    waterHa,
    agroHa,
    totCostHa,
    netHa,
    revTot: revHa * area,
    waterTot: waterHa * area,
    agroTot: agroHa * area,
    totCostTot: totCostHa * area,
    netTot: netHa * area,
    waterSharePct: totCostHa > 0 ? (waterHa / totCostHa) * 100 : 0,
    breakEven
  };
}

function setLang(l) {
  state.lang = l;
  render();
  refreshMapLabels();
}

function formatCoords(latLng) {
  if (!latLng) return '';
  const lat = typeof latLng.lat === 'function' ? latLng.lat() : Number(latLng.lat);
  const lng = typeof latLng.lng === 'function' ? latLng.lng() : Number(latLng.lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return '';
  return `${lat.toFixed(5)}, ${lng.toFixed(5)}`;
}

function setDistrict(id, syncMap = true) {
  state.districtId = id;
  if (id !== 'custom-map') {
    const cached = mapState.placeCache.get(id);
    mapState.selectedAddress = cached?.formattedAddress || '';
    mapState.selectedCoords = cached?.location ? formatCoords(cached.location) : '';
  } else if (state.customDistrict) {
    mapState.selectedAddress = state.customDistrict.address || '';
    mapState.selectedCoords = state.customDistrict.coordsText || '';
  }
  render();
  if (syncMap && mapState.ready) {
    void focusActiveDistrictOnMap();
  } else {
    updateMapMarkerHighlights();
  }
}

function setLift(lvl) {
  state.lift = lvl;
  render();
}

function setCrop(id) {
  state.cropId = id;
  const c = getCrop();
  state.customPrice = c.prices.base;
  render();
}

function setArea(val) {
  const n = Math.min(200, Math.max(1, Math.round(Number(val) || 1)));
  state.areaHa = n;
  render();
}

function setPriceMode(m) {
  state.priceMode = m;
  render();
}

function setPriceTier(tier) {
  state.priceTier = tier;
  render();
}

function resetDefaults() {
  state = {
    lang: state.lang,
    districtId: 'asht',
    customDistrict: null,
    lift: 5,
    electricityTariffDiram: DEFAULT_ELECTRICITY_TARIFF_DIRAM,
    waterTariffDiram: DEFAULT_WATER_TARIFF_DIRAM,
    cropId: 'clover',
    areaHa: 10,
    priceMode: 'standard',
    priceTier: 'base',
    customPrice: 1500
  };
  if (mapState.customMarker) {
    mapState.customMarker.map = null;
    mapState.customMarker = null;
    mapState.customPinEl = null;
  }
  const cachedAsht = mapState.placeCache.get('asht');
  mapState.selectedAddress = cachedAsht?.formattedAddress || '';
  mapState.selectedCoords = cachedAsht?.location ? formatCoords(cachedAsht.location) : '';

  const elInput = /** @type {HTMLInputElement | null} */ (document.getElementById('electricity-tariff-input'));
  const waterInput = /** @type {HTMLInputElement | null} */ (document.getElementById('water-tariff-input'));
  if (elInput) elInput.value = String(DEFAULT_ELECTRICITY_TARIFF_DIRAM);
  if (waterInput) waterInput.value = String(DEFAULT_WATER_TARIFF_DIRAM);
  render();
  if (mapState.ready) {
    void focusActiveDistrictOnMap();
  }
}

function setText(id, text) {
  const el = document.getElementById(id);
  if (el) el.textContent = text;
}

function setMapOverlay(message) {
  const overlay = document.getElementById('map-status-overlay');
  if (!overlay) return;
  if (message) {
    overlay.textContent = message;
    overlay.classList.remove('is-hidden');
  } else {
    overlay.textContent = '';
    overlay.classList.add('is-hidden');
  }
}

function updateSelectedInfoBar() {
  const infoEl = document.getElementById('map-selected-info');
  if (!infoEl) return;
  const t = I18N[state.lang];
  const isRu = state.lang === 'ru';
  const dist = getDistrict();
  const title = isRu ? dist.nameRu : dist.nameTj;
  const addr = mapState.selectedAddress || (isRu ? `${dist.regionRu} · ${dist.cascadeRu}` : `${dist.regionTj} · ${dist.cascadeTj}`);
  const coords = dist.isCustom ? (dist.coordsText || mapState.selectedCoords) : mapState.selectedCoords;

  if (!mapState.ready && !state.customDistrict) {
    infoEl.classList.add('is-hidden');
    return;
  }

  infoEl.classList.remove('is-hidden');
  infoEl.innerHTML = '';
  const left = document.createElement('span');
  left.className = 'map-selected-title';
  left.textContent = `${t.mapSelectedPrefix} ${title}`;
  infoEl.appendChild(left);

  if (coords) {
    const coordsEl = document.createElement('span');
    coordsEl.className = 'map-selected-coords';
    coordsEl.textContent = coords;
    infoEl.appendChild(coordsEl);
  }

  const right = document.createElement('span');
  right.className = 'map-selected-address';
  right.textContent = addr;
  infoEl.appendChild(right);
}

function createPinElement(label, active) {
  const pin = document.createElement('div');
  pin.className = `map-pin${active ? ' is-active' : ''}`;
  const dot = document.createElement('span');
  dot.className = 'map-pin-dot';
  const text = document.createElement('span');
  text.textContent = label;
  pin.appendChild(dot);
  pin.appendChild(text);
  return pin;
}

function buildInfoWindowContent(title, subtitle, active, coordsText = '') {
  const t = I18N[state.lang];
  const wrap = document.createElement('div');
  wrap.className = 'map-iw';
  const h = document.createElement('div');
  h.className = 'map-iw-title';
  h.textContent = title;
  const sub = document.createElement('div');
  sub.className = 'map-iw-sub';
  sub.textContent = subtitle;
  wrap.appendChild(h);
  wrap.appendChild(sub);
  if (coordsText) {
    const coords = document.createElement('div');
    coords.className = 'map-iw-coords';
    coords.textContent = `${t.mapCoordsLabel}: ${coordsText}`;
    wrap.appendChild(coords);
  }
  if (active) {
    const badge = document.createElement('div');
    badge.className = 'map-iw-badge';
    badge.textContent = t.mapIwActive;
    wrap.appendChild(badge);
  }
  return wrap;
}

function updateMapMarkerHighlights() {
  const isRu = state.lang === 'ru';
  for (const [id, entry] of mapState.markers.entries()) {
    const active = state.districtId === id;
    entry.pinEl.classList.toggle('is-active', active);
    const dist = DISTRICTS.find((d) => d.id === id);
    if (dist) {
      const labelSpan = entry.pinEl.lastElementChild;
      if (labelSpan) labelSpan.textContent = isRu ? dist.shortRu : dist.shortTj;
      entry.marker.title = isRu ? dist.nameRu : dist.nameTj;
    }
  }
  if (mapState.customPinEl && state.customDistrict) {
    const active = state.districtId === 'custom-map';
    mapState.customPinEl.classList.toggle('is-active', active);
    const labelSpan = mapState.customPinEl.lastElementChild;
    if (labelSpan) labelSpan.textContent = isRu ? state.customDistrict.shortRu : state.customDistrict.shortTj;
  }
}

function refreshMapLabels() {
  const t = I18N[state.lang];
  setText('map-title', t.mapTitle);
  setText('map-hint', t.mapHint);
  setText('btn-map-all-districts', t.mapAllBtn);
  setText('btn-map-country', t.mapCountryBtn);
  if (mapState.autocompleteEl) {
    mapState.autocompleteEl.placeholder = t.mapSearchPlaceholder;
  }
  updateMapMarkerHighlights();
  updateSelectedInfoBar();
}

async function resolvePlaceByText(cacheKey, textQuery) {
  if (mapState.placeCache.has(cacheKey)) {
    return mapState.placeCache.get(cacheKey);
  }
  if (!mapState.PlaceCtor) return null;
  try {
    const { places } = await mapState.PlaceCtor.searchByText({
      textQuery,
      fields: ['displayName', 'formattedAddress', 'location', 'viewport'],
      region: 'tj',
      maxResultCount: 1,
      internalUsageAttributionIds: [MAPS_ATTRIBUTION_ID]
    });
    const place = places && places[0] ? places[0] : null;
    if (place && place.location) {
      mapState.placeCache.set(cacheKey, place);
      return place;
    }
    return null;
  } catch (err) {
    if (isQuotaError(err)) {
      notifyQuotaExceeded();
    }
    console.warn('Place.searchByText error:', err);
    return null;
  }
}

function ensureDistrictMarker(dist, place) {
  if (!mapState.map || !mapState.AdvancedMarkerCtor || !place?.location) return null;
  const existing = mapState.markers.get(dist.id);
  if (existing) {
    existing.marker.position = place.location;
    existing.marker.map = mapState.map;
    return existing.marker;
  }

  const isRu = state.lang === 'ru';
  const pinEl = createPinElement(isRu ? dist.shortRu : dist.shortTj, state.districtId === dist.id);
  const marker = new mapState.AdvancedMarkerCtor({
    map: mapState.map,
    position: place.location,
    title: isRu ? dist.nameRu : dist.nameTj,
    gmpClickable: true
  });
  marker.append(pinEl);

  marker.addListener('click', () => {
    mapState.selectedAddress = place.formattedAddress || '';
    mapState.selectedCoords = formatCoords(place.location);
    setDistrict(dist.id, false);
    openDistrictInfoWindow(dist, marker, place.formattedAddress || '', mapState.selectedCoords);
    mapState.map.panTo(place.location);
  });

  mapState.markers.set(dist.id, { marker, pinEl });
  return marker;
}

function openDistrictInfoWindow(dist, anchor, address, coordsText = '') {
  if (!mapState.infoWindow || !mapState.map || !anchor) return;
  const isRu = state.lang === 'ru';
  const title = isRu ? dist.nameRu : dist.nameTj;
  const subtitle = address || (isRu ? `${dist.regionRu} · ${dist.cascadeRu}` : `${dist.regionTj} · ${dist.cascadeTj}`);
  const finalCoords = coordsText || dist.coordsText || '';
  mapState.infoWindow.setContent(buildInfoWindowContent(title, subtitle, state.districtId === dist.id, finalCoords));
  mapState.infoWindow.open({
    map: mapState.map,
    anchor,
    shouldFocus: false
  });
}

async function focusActiveDistrictOnMap() {
  if (!mapState.ready || !mapState.map) return;

  if (state.districtId === 'custom-map' && state.customDistrict) {
    const cd = state.customDistrict;
    if (cd.viewport) {
      mapState.map.fitBounds(cd.viewport);
    } else if (cd.location) {
      mapState.map.panTo(cd.location);
      if (mapState.map.getZoom() < 11) {
        mapState.map.setZoom(11);
      }
    }
    updateMapMarkerHighlights();
    if (mapState.customMarker) {
      openDistrictInfoWindow(cd, mapState.customMarker, cd.address || '', cd.coordsText || '');
    }
    updateSelectedInfoBar();
    return;
  }

  const dist = getDistrict();
  const place = await resolvePlaceByText(dist.id, dist.searchQuery);
  if (!place || !place.location) return;

  const marker = ensureDistrictMarker(dist, place);
  mapState.selectedAddress = place.formattedAddress || '';
  mapState.selectedCoords = formatCoords(place.location);
  updateMapMarkerHighlights();
  if (place.viewport) {
    mapState.map.fitBounds(place.viewport);
  } else {
    mapState.map.panTo(place.location);
    mapState.map.setZoom(10);
  }
  if (marker) {
    openDistrictInfoWindow(dist, marker, place.formattedAddress || '', mapState.selectedCoords);
  }
  updateSelectedInfoBar();
}

function matchBuiltInDistrict(name, address) {
  const haystack = `${name || ''} ${address || ''}`.toLowerCase();
  for (const dist of DISTRICTS) {
    if (dist.matchTerms.some((term) => haystack.includes(term))) {
      return dist;
    }
  }
  return null;
}

function pickRegionalTemplate(name, address) {
  const haystack = `${name || ''} ${address || ''}`.toLowerCase();
  if (/sughd|sogd|суғд|согд|khujand|худжанд|хуҷанд|istaravshan|истаравшан|isfara|исфара|panjakent|пенджикент|панҷакент|kanibadam|конибодом|канибадам|spitamen|спитамен|jabbor|ҷаббор|dewashtich|деваштич|shahriston|шаҳристон|ayni|айнӣ|айни/.test(haystack)) {
    return { template: DISTRICTS.find((d) => d.id === 'matcha') || DISTRICTS[0], regionRu: 'Согдийская обл.', regionTj: 'вилояти Суғд' };
  }
  if (/khatlon|хатлон|bokhtar|бохтар|kurgan|қӯрғонтеппа|kulob|kulyab|кӯлоб|куляб|vakhsh|вахш|kubodiyon|қубодиён|farkhor|фархор|shahritus|шаҳритус|hamadoni|ҳамадонӣ|vose|восеъ|jomi|ҷомӣ|panj|панҷ|jayhun|ҷайҳун|norak|норак|нурек|levakant|левакант|temurmalik|темурмалик|muminobod|мӯъминобод/.test(haystack)) {
    return { template: DISTRICTS.find((d) => d.id === 'dangara') || DISTRICTS[0], regionRu: 'Хатлонская обл.', regionTj: 'вилояти Хатлон' };
  }
  if (/gbao|badakhshan|бадахшон|бадахшан|khorog|khorugh|хоруғ|хорог|rushon|рӯшон|shughnon|шуғнон|ishkoshim|ишкошим|murghob|мурғоб|darvoz|дарвоз|vanj|ванҷ/.test(haystack)) {
    return { template: DISTRICTS.find((d) => d.id === 'rudaki') || DISTRICTS[0], regionRu: 'ГБАО', regionTj: 'ВМКБ' };
  }
  return { template: DISTRICTS.find((d) => d.id === 'rudaki') || DISTRICTS[0], regionRu: 'РРП / Душанбе', regionTj: 'НТҶ / Душанбе' };
}

function pickRegionalTemplateByCoords(lat, lng) {
  if (Number.isFinite(lat) && Number.isFinite(lng)) {
    if (lat >= 39.25) {
      return { template: DISTRICTS.find((d) => d.id === 'asht') || DISTRICTS[0], regionRu: 'Согдийская обл.', regionTj: 'вилояти Суғд' };
    }
    if (lng > 70.3) {
      return { template: DISTRICTS.find((d) => d.id === 'rudaki') || DISTRICTS[0], regionRu: 'ГБАО', regionTj: 'ВМКБ' };
    }
    if (lat <= 38.35) {
      return { template: DISTRICTS.find((d) => d.id === 'dangara') || DISTRICTS[0], regionRu: 'Хатлонская обл.', regionTj: 'вилояти Хатлон' };
    }
  }
  return { template: DISTRICTS.find((d) => d.id === 'rudaki') || DISTRICTS[0], regionRu: 'РРП / Душанбе', regionTj: 'НТҶ / Душанбе' };
}

function setOrMoveCustomPin(position, label) {
  if (!mapState.map || !mapState.AdvancedMarkerCtor) return null;
  if (mapState.customMarker && mapState.customPinEl) {
    mapState.customMarker.position = position;
    mapState.customMarker.map = mapState.map;
    mapState.customMarker.title = label;
    const labelSpan = mapState.customPinEl.lastElementChild;
    if (labelSpan) labelSpan.textContent = label;
    mapState.customPinEl.classList.add('is-active');
    return mapState.customMarker;
  }

  const pinEl = createPinElement(label, true);
  const marker = new mapState.AdvancedMarkerCtor({
    map: mapState.map,
    position,
    title: label,
    gmpClickable: true
  });
  marker.append(pinEl);
  marker.addListener('click', () => {
    if (!state.customDistrict) return;
    mapState.selectedAddress = state.customDistrict.address || '';
    mapState.selectedCoords = state.customDistrict.coordsText || '';
    setDistrict('custom-map', false);
    openDistrictInfoWindow(
      state.customDistrict,
      marker,
      state.customDistrict.address || '',
      state.customDistrict.coordsText || ''
    );
    if (state.customDistrict.location) {
      mapState.map.panTo(state.customDistrict.location);
    }
  });

  mapState.customMarker = marker;
  mapState.customPinEl = pinEl;
  return marker;
}

async function resolveNearestPlaceAtPoint(clickedPos, placeId) {
  if (!mapState.PlaceCtor) return null;

  if (placeId) {
    try {
      const place = new mapState.PlaceCtor({ id: placeId });
      await place.fetchFields({ fields: ['displayName', 'formattedAddress'] });
      return place;
    } catch (err) {
      if (isQuotaError(err)) {
        notifyQuotaExceeded();
        return null;
      }
      console.warn('Place.fetchFields on clicked POI error:', err);
    }
  }

  const rankPref = mapState.SearchNearbyRankPreference?.DISTANCE || 'DISTANCE';
  for (const radius of [15000, 45000]) {
    try {
      const { places } = await mapState.PlaceCtor.searchNearby({
        fields: ['displayName', 'formattedAddress', 'location'],
        locationRestriction: { center: clickedPos, radius },
        maxResultCount: 1,
        rankPreference: rankPref,
        internalUsageAttributionIds: [MAPS_ATTRIBUTION_ID]
      });
      if (places && places[0]) {
        return places[0];
      }
    } catch (err) {
      if (isQuotaError(err)) {
        notifyQuotaExceeded();
        return null;
      }
      console.warn('Place.searchNearby error:', err);
    }
  }
  return null;
}

async function handleMapClick(event) {
  if (!mapState.ready || !mapState.map || !event?.latLng) return;

  if (event.placeId && typeof event.stop === 'function') {
    event.stop();
  }

  const lat = event.latLng.lat();
  const lng = event.latLng.lng();
  const clickedPos = { lat, lng };
  const coordsText = formatCoords(clickedPos);
  const reqId = ++mapState.clickReqId;

  const isRu = state.lang === 'ru';
  const t = I18N[state.lang];
  const fallbackRegion = pickRegionalTemplateByCoords(lat, lng);

  // Immediately drop the pin on the exact clicked point
  const initialLabel = isRu ? I18N.ru.mapPointDefault : I18N.tj.mapPointDefault;
  const marker = setOrMoveCustomPin(clickedPos, initialLabel);

  state.customDistrict = {
    id: 'custom-map',
    nameRu: `${I18N.ru.mapPointDefault} (${coordsText})`,
    nameTj: `${I18N.tj.mapPointDefault} (${coordsText})`,
    shortRu: I18N.ru.mapPointDefault,
    shortTj: I18N.tj.mapPointDefault,
    regionRu: fallbackRegion.regionRu,
    regionTj: fallbackRegion.regionTj,
    cascadeRu: fallbackRegion.template.cascadeRu,
    cascadeTj: fallbackRegion.template.cascadeTj,
    templateNameRu: fallbackRegion.template.nameRu,
    templateNameTj: fallbackRegion.template.nameTj,
    base: false,
    isCustom: true,
    lifts: fallbackRegion.template.lifts,
    address: t.mapResolvingPoint,
    coordsText,
    location: clickedPos,
    viewport: null
  };

  mapState.selectedAddress = t.mapResolvingPoint;
  mapState.selectedCoords = coordsText;
  setDistrict('custom-map', false);
  if (marker) {
    openDistrictInfoWindow(state.customDistrict, marker, t.mapResolvingPoint, coordsText);
  }

  // Resolve nearest place/locality via Places API (New) while keeping pin locked to clickedPos
  const nearestPlace = await resolveNearestPlaceAtPoint(clickedPos, event.placeId || null);
  if (reqId !== mapState.clickReqId) return;

  const displayName = nearestPlace
    ? (typeof nearestPlace.displayName === 'string'
      ? nearestPlace.displayName
      : (nearestPlace.displayName?.text || ''))
    : '';
  const address = nearestPlace?.formattedAddress || '';

  const matched = matchBuiltInDistrict(displayName, address);
  const regional = matched
    ? { template: matched, regionRu: matched.regionRu, regionTj: matched.regionTj }
    : (displayName || address
      ? pickRegionalTemplate(displayName, address)
      : fallbackRegion);

  const labelRu = displayName || (address ? address.split(',')[0].trim() : I18N.ru.mapPointDefault);
  const labelTj = displayName || (address ? address.split(',')[0].trim() : I18N.tj.mapPointDefault);
  const shortRu = labelRu.length > 26 ? `${labelRu.slice(0, 25)}…` : labelRu;
  const shortTj = labelTj.length > 26 ? `${labelTj.slice(0, 25)}…` : labelTj;

  state.customDistrict = {
    id: 'custom-map',
    nameRu: labelRu,
    nameTj: labelTj,
    shortRu,
    shortTj,
    regionRu: regional.regionRu,
    regionTj: regional.regionTj,
    cascadeRu: regional.template.cascadeRu,
    cascadeTj: regional.template.cascadeTj,
    templateNameRu: regional.template.nameRu,
    templateNameTj: regional.template.nameTj,
    base: false,
    isCustom: true,
    lifts: regional.template.lifts,
    address: address || (isRu ? `${regional.regionRu} · ${regional.template.cascadeRu}` : `${regional.regionTj} · ${regional.template.cascadeTj}`),
    coordsText,
    location: clickedPos,
    viewport: null
  };

  const updatedMarker = setOrMoveCustomPin(clickedPos, state.lang === 'ru' ? shortRu : shortTj);
  mapState.selectedAddress = state.customDistrict.address;
  mapState.selectedCoords = coordsText;
  setDistrict('custom-map', false);
  if (updatedMarker) {
    openDistrictInfoWindow(state.customDistrict, updatedMarker, state.customDistrict.address, coordsText);
  }
}

function handleAutocompletePlace(place) {
  if (!place || !place.location || !mapState.map) return;

  const displayName = typeof place.displayName === 'string'
    ? place.displayName
    : (place.displayName?.text || '');
  const address = place.formattedAddress || '';
  const coordsText = formatCoords(place.location);
  const matched = matchBuiltInDistrict(displayName, address);

  if (matched) {
    mapState.placeCache.set(matched.id, place);
    ensureDistrictMarker(matched, place);
    mapState.selectedAddress = address;
    mapState.selectedCoords = coordsText;
    setDistrict(matched.id, false);
    if (place.viewport) {
      mapState.map.fitBounds(place.viewport);
    } else {
      mapState.map.panTo(place.location);
      mapState.map.setZoom(11);
    }
    const entry = mapState.markers.get(matched.id);
    if (entry) {
      openDistrictInfoWindow(matched, entry.marker, address, coordsText);
    }
    updateSelectedInfoBar();
    return;
  }

  // Any other city or district in Tajikistan: bind to closest regional hydraulic profile
  const { template, regionRu, regionTj } = pickRegionalTemplate(displayName, address);
  const shortLabel = displayName || address.split(',')[0] || 'Тоҷикистон';

  state.customDistrict = {
    id: 'custom-map',
    nameRu: shortLabel,
    nameTj: shortLabel,
    shortRu: shortLabel,
    shortTj: shortLabel,
    regionRu,
    regionTj,
    cascadeRu: template.cascadeRu,
    cascadeTj: template.cascadeTj,
    templateNameRu: template.nameRu,
    templateNameTj: template.nameTj,
    base: false,
    isCustom: true,
    lifts: template.lifts,
    address,
    coordsText,
    location: place.location,
    viewport: place.viewport || null
  };

  const marker = setOrMoveCustomPin(place.location, shortLabel);
  mapState.selectedAddress = address;
  mapState.selectedCoords = coordsText;

  setDistrict('custom-map', false);
  if (place.viewport) {
    mapState.map.fitBounds(place.viewport);
  } else {
    mapState.map.panTo(place.location);
    mapState.map.setZoom(11);
  }
  if (marker) {
    openDistrictInfoWindow(state.customDistrict, marker, address, coordsText);
  }
  updateSelectedInfoBar();
}

async function showAllDistrictsOnMap() {
  if (!mapState.ready || !mapState.map || !mapState.LatLngBoundsCtor) return;
  const t = I18N[state.lang];
  const btn = /** @type {HTMLButtonElement | null} */ (document.getElementById('btn-map-all-districts'));
  if (btn) btn.disabled = true;
  setMapOverlay(t.mapLoadingAll);

  try {
    const bounds = new mapState.LatLngBoundsCtor();
    let count = 0;

    for (const dist of DISTRICTS) {
      const place = await resolvePlaceByText(dist.id, dist.searchQuery);
      if (place && place.location) {
        ensureDistrictMarker(dist, place);
        bounds.extend(place.location);
        count++;
      }
    }

    if (state.customDistrict?.location) {
      bounds.extend(state.customDistrict.location);
    }

    updateMapMarkerHighlights();
    if (count > 0) {
      mapState.map.fitBounds(bounds, 36);
    }
  } finally {
    setMapOverlay('');
    if (btn) btn.disabled = false;
  }
}

async function showAllTajikistanOnMap() {
  if (!mapState.ready || !mapState.map) return;
  const place = await resolvePlaceByText('__country_tj__', 'Tajikistan');
  if (place?.viewport) {
    mapState.map.fitBounds(place.viewport);
  } else if (place?.location) {
    mapState.map.panTo(place.location);
    mapState.map.setZoom(6);
  }
}

async function initTajikistanMap() {
  if (mapState.loading || mapState.ready) return;
  const mapEl = document.getElementById('tajikistan-map');
  if (!mapEl) return;

  const t = I18N[state.lang];
  const apiKey = /** @type {any} */ (import.meta).env?.VITE_GOOGLE_MAPS_API_KEY || '';
  if (!apiKey) {
    setMapOverlay(t.mapNoKey);
    return;
  }

  mapState.loading = true;
  setMapOverlay(t.mapLoading);

  try {
    setOptions({
      key: apiKey,
      v: 'weekly',
      language: 'ru',
      region: 'TJ'
    });

    const [mapsLib, markerLib, placesLib, coreLib] = await Promise.all([
      importLibrary('maps'),
      importLibrary('marker'),
      importLibrary('places'),
      importLibrary('core')
    ]);

    const { Map: GoogleMap, InfoWindow } = /** @type {any} */ (mapsLib);
    const { AdvancedMarkerElement } = /** @type {any} */ (markerLib);
    const { Place, PlaceAutocompleteElement, SearchNearbyRankPreference } = /** @type {any} */ (placesLib);
    const { LatLngBounds } = /** @type {any} */ (coreLib);

    mapState.PlaceCtor = Place;
    mapState.SearchNearbyRankPreference = SearchNearbyRankPreference || null;
    mapState.AdvancedMarkerCtor = AdvancedMarkerElement;
    mapState.LatLngBoundsCtor = LatLngBounds;

    // Resolve initial active district live via Places API (no hardcoded coordinates)
    const initialDist = getDistrict();
    let initialPlace = await resolvePlaceByText(initialDist.id, initialDist.searchQuery);
    if (!initialPlace) {
      initialPlace = await resolvePlaceByText('__country_tj__', 'Tajikistan');
    }

    if (!initialPlace || !initialPlace.location) {
      setMapOverlay(I18N[state.lang].mapError);
      mapState.loading = false;
      return;
    }

    const map = new GoogleMap(mapEl, {
      center: initialPlace.location,
      zoom: 10,
      mapId: 'DEMO_MAP_ID',
      gestureHandling: 'cooperative',
      mapTypeControl: true,
      streetViewControl: false,
      fullscreenControl: true,
      internalUsageAttributionIds: [MAPS_ATTRIBUTION_ID]
    });

    mapState.map = map;
    mapState.infoWindow = new InfoWindow();
    mapState.ready = true;
    mapState.loading = false;

    map.addListener('click', (event) => {
      void handleMapClick(event);
    });

    // Mount Places Autocomplete restricted to Tajikistan ('tj')
    const searchSlot = document.getElementById('map-search-slot');
    if (searchSlot && PlaceAutocompleteElement) {
      searchSlot.innerHTML = '';
      const ac = new PlaceAutocompleteElement({
        includedRegionCodes: ['tj']
      });
      ac.setAttribute('internal-usage-attribution-ids', MAPS_ATTRIBUTION_ID);
      ac.placeholder = I18N[state.lang].mapSearchPlaceholder;

      ac.addEventListener('gmp-select', async (evt) => {
        const placePrediction = /** @type {any} */ (evt).placePrediction;
        if (!placePrediction) return;
        try {
          const place = placePrediction.toPlace();
          await place.fetchFields({
            fields: ['displayName', 'formattedAddress', 'location', 'viewport']
          });
          handleAutocompletePlace(place);
        } catch (err) {
          if (isQuotaError(err)) {
            notifyQuotaExceeded();
          }
          console.warn('PlaceAutocomplete fetchFields error:', err);
        }
      });

      searchSlot.appendChild(ac);
      mapState.autocompleteEl = ac;
    }

    // Place initial active district marker & focus viewport
    const marker = ensureDistrictMarker(initialDist, initialPlace);
    mapState.selectedAddress = initialPlace.formattedAddress || '';
    mapState.selectedCoords = formatCoords(initialPlace.location);
    if (initialPlace.viewport) {
      map.fitBounds(initialPlace.viewport);
    }
    if (marker) {
      openDistrictInfoWindow(initialDist, marker, initialPlace.formattedAddress || '', mapState.selectedCoords);
    }

    setMapOverlay('');
    refreshMapLabels();
  } catch (err) {
    if (isQuotaError(err)) {
      notifyQuotaExceeded();
    }
    console.warn('Google Maps initialization error:', err);
    mapState.loading = false;
    setMapOverlay(I18N[state.lang].mapError);
  }
}

function render(skipPriceInputRebuild = false) {
  const t = I18N[state.lang];
  const isRu = state.lang === 'ru';
  const dist = getDistrict();
  const crop = getCrop();
  const lm = computeLiftMetrics();
  const all = CROPS.map((c) => calcCrop(c, lm, c.id === state.cropId));
  const cur = all.find((r) => r.crop.id === state.cropId) || all[0];

  document.documentElement.lang = isRu ? 'ru' : 'tg';
  document.title = `${t.brand}: ${t.sub}`;

  // Header & static copy
  setText('brand-title', t.brand);
  setText('hero-title', t.brand);
  setText('hero-subtitle', t.sub);
  setText('nav-inputs', t.navInputs);
  setText('nav-verdict', t.navVerdict);
  setText('nav-comparison', t.navComp);
  setText('nav-structure', t.navStruct);
  setText('disclaimer-top', t.disclaimer);
  setText('disclaimer-bottom', t.disclaimer);
  setText('footer-right', t.footerR);
  setText('btn-reset', t.reset);

  const btnRu = document.getElementById('btn-lang-ru');
  const btnTj = document.getElementById('btn-lang-tj');
  if (btnRu) btnRu.classList.toggle('is-active', isRu);
  if (btnTj) btnTj.classList.toggle('is-active', !isRu);

  // Step 1: District + Map labels
  setText('step1-title', t.s1Title);
  setText('step1-hint', t.s1Hint);
  setText('map-title', t.mapTitle);
  setText('map-hint', t.mapHint);
  setText('btn-map-all-districts', t.mapAllBtn);
  setText('btn-map-country', t.mapCountryBtn);

  const sel = /** @type {HTMLSelectElement | null} */ (document.getElementById('district-select'));
  if (sel) {
    const optionsList = state.customDistrict ? [state.customDistrict, ...DISTRICTS] : DISTRICTS;
    sel.innerHTML = optionsList.map((d) => {
      const lbl = isRu
        ? `${d.nameRu} (${d.regionRu}) — ${d.cascadeRu}`
        : `${d.nameTj} (${d.regionTj}) — ${d.cascadeTj}`;
      return `<option value="${d.id}" ${d.id === state.districtId ? 'selected' : ''}>${lbl}</option>`;
    }).join('');
  }

  if (dist.isCustom) {
    setText('district-note', t.customRegNote(isRu ? dist.templateNameRu : dist.templateNameTj, dist.coordsText || ''));
  } else {
    setText('district-note', dist.base ? t.baseNote : t.regNote);
  }
  updateSelectedInfoBar();

  // Step 2: Lifts + Electricity & Water Tariffs
  setText('step2-title', t.s2Title);
  setText('step2-hint', t.s2Hint);
  const liftBox = document.getElementById('lift-buttons');
  if (liftBox) {
    liftBox.innerHTML = dist.lifts.map((s) => {
      const active = s.level === state.lift;
      return `<button type="button" data-lift="${s.level}" class="lift-btn ${active ? 'is-active' : ''}" aria-pressed="${active}">
        <div class="lift-btn-top">
          <span class="lift-code mono">${isRu ? s.codeRu : s.codeTj}</span>
          ${getLiftGlyphSvg(s.level, active)}
        </div>
        <div>
          <div class="lift-name">${t.lift(s.level)}</div>
          <div class="lift-head mono">${s.cumH} ${t.mUnit}</div>
        </div>
      </button>`;
    }).join('');
  }

  setText(
    'lift-meta',
    `${isRu ? lm.stage.codeRu : lm.stage.codeTj} · ${lm.stage.cumH} ${t.mUnit} · ${t.etaLabel} ${fmtDec(lm.stage.etaP)} / ${fmtDec(lm.stage.etaN)} · ${fmtInt(lm.stage.om)} ${t.cur} / ${fmtInt(lm.stage.area)} ${t.ha}`
  );

  setText('tariff-el-label', t.elTariffLbl);
  setText('tariff-el-unit', t.elUnit);
  setText('tariff-el-hint', t.elTariffHint);
  setText('tariff-el-reset', t.elReset);

  const elInput = /** @type {HTMLInputElement | null} */ (document.getElementById('electricity-tariff-input'));
  if (elInput && document.activeElement !== elInput) {
    elInput.value = String(state.electricityTariffDiram);
  }
  const elResetBtn = document.getElementById('tariff-el-reset');
  if (elResetBtn) {
    elResetBtn.classList.toggle('is-hidden', Math.abs(state.electricityTariffDiram - DEFAULT_ELECTRICITY_TARIFF_DIRAM) <= 0.001);
  }

  setText('tariff-water-label', t.waterTariffLbl);
  setText('tariff-water-unit', t.waterUnit);
  setText('tariff-water-hint', t.waterTariffHint);
  setText('tariff-water-reset', t.waterReset);

  const waterInput = /** @type {HTMLInputElement | null} */ (document.getElementById('water-tariff-input'));
  if (waterInput && document.activeElement !== waterInput) {
    waterInput.value = String(state.waterTariffDiram);
  }
  const waterResetBtn = document.getElementById('tariff-water-reset');
  if (waterResetBtn) {
    waterResetBtn.classList.toggle('is-hidden', Math.abs(state.waterTariffDiram - DEFAULT_WATER_TARIFF_DIRAM) <= 0.001);
  }

  // Step 3: 10 Crops
  setText('step3-title', t.s3Title);
  setText('step3-hint', t.s3Hint);
  const cropGrid = document.getElementById('crop-grid');
  if (cropGrid) {
    cropGrid.innerHTML = CROPS.map((c) => {
      const active = c.id === state.cropId;
      const r = all.find((x) => x.crop.id === c.id) || cur;
      const isLoss = r.netHa <= 0;
      const yieldStr = fmtDec(c.yield, c.yield % 1 === 0 ? 0 : 1);
      return `<button type="button" data-crop="${c.id}" class="crop-btn ${active ? 'is-selected' : ''} ${isLoss ? 'is-loss' : ''}" aria-pressed="${active}">
        <span class="crop-icon-box">${getCropSvg(c.id)}</span>
        <span class="crop-meta">
          <span class="crop-name" style="display:block;">${isRu ? c.nameRu : c.nameTj}</span>
          <span class="crop-sub mono" style="display:block;">${yieldStr} т/га · ${fmtInt(c.normAvg)} м³/га</span>
          <span class="crop-status mono ${isLoss ? 'is-loss' : 'is-profit'}" style="display:block;">
            ${isLoss ? t.cardLoss : t.cardProfit}: ${fmtMoney(r.netHa, true)}/${t.ha}
          </span>
        </span>
      </button>`;
    }).join('');
  }

  const cropNormNote = document.getElementById('crop-norm-note');
  if (cropNormNote) {
    cropNormNote.innerHTML = `
      <div class="crop-norm-range mono">${t.normLabel}: ${crop.range} м³/га (${t.inCalc}: ${fmtInt(crop.normAvg)} м³/га)</div>
      <div class="crop-norm-desc">${isRu ? crop.noteRu : crop.noteTj}</div>
    `;
  }

  // Step 4: Land Area
  setText('step4-title', t.s4Title);
  setText('step4-hint', t.s4Hint);
  setText('area-unit', t.ha);
  const areaNum = /** @type {HTMLInputElement | null} */ (document.getElementById('area-number'));
  if (areaNum && document.activeElement !== areaNum) {
    areaNum.value = String(state.areaHa);
  }
  const areaSlider = /** @type {HTMLInputElement | null} */ (document.getElementById('area-slider'));
  if (areaSlider) {
    areaSlider.value = String(state.areaHa);
  }
  const presetsWrap = document.getElementById('area-presets');
  if (presetsWrap) {
    presetsWrap.innerHTML = [1, 5, 10, 25, 50].map((p) =>
      `<button type="button" data-area="${p}" class="preset-btn mono ${state.areaHa === p ? 'is-active' : ''}">${p} ${t.ha}</button>`
    ).join('');
  }

  // Step 5: Price Mode
  setText('step5-title', t.s5Title);
  setText('step5-hint', t.s5Hint);
  const pmSwitch = document.getElementById('price-mode-switch');
  if (pmSwitch) {
    pmSwitch.innerHTML = [
      { id: 'standard', lbl: t.modeStd },
      { id: 'custom', lbl: t.modeCustom }
    ].map((m) =>
      `<button type="button" role="radio" aria-checked="${state.priceMode === m.id}" data-price-mode="${m.id}" class="segment-btn ${state.priceMode === m.id ? 'is-active' : ''}">${m.lbl}</button>`
    ).join('');
  }

  if (!skipPriceInputRebuild) {
    const priceControls = document.getElementById('price-controls');
    if (priceControls) {
      if (state.priceMode === 'standard') {
        priceControls.innerHTML = `<div class="price-tier-grid">${[
          { id: 'low', l: t.pLow, s: t.pLowSub, v: crop.prices.low },
          { id: 'base', l: t.pBase, s: t.pBaseSub, v: crop.prices.base },
          { id: 'high', l: t.pHigh, s: t.pHighSub, v: crop.prices.high }
        ].map((x) => `<button type="button" data-price-tier="${x.id}" class="price-tier-btn ${state.priceTier === x.id ? 'is-active' : ''}" aria-pressed="${state.priceTier === x.id}">
          <div class="price-tier-name">${x.l}</div>
          <div class="price-tier-sub">${x.s}</div>
          <div class="price-tier-val mono">${fmtMoney(x.v)} <span class="price-tier-unit">${t.curT}</span></div>
        </button>`).join('')}</div>`;
      } else {
        priceControls.innerHTML = `<div class="custom-price-box">
          <label for="custom-price-input" class="custom-price-label">${t.customLbl}</label>
          <div class="custom-price-row">
            <input id="custom-price-input" type="number" min="0" step="50" value="${state.customPrice}" class="number-input custom-price-input mono" />
            <span class="unit-label">${t.curT}</span>
          </div>
        </div>`;
        const customInput = document.getElementById('custom-price-input');
        if (customInput) {
          customInput.addEventListener('input', (e) => {
            const target = /** @type {HTMLInputElement} */ (e.target);
            state.customPrice = Math.max(0, Number(target.value) || 0);
            render(true);
          });
        }
      }
    }
  }

  const breakEvenEl = document.getElementById('breakeven-line');
  if (breakEvenEl) {
    breakEvenEl.innerHTML = `${t.breakEven}: <strong>${fmtMoney(cur.breakEven)} ${t.curT}</strong>`;
  }

  // Verdict Card + 1-5 Lift Strip
  const prof = cur.netTot > 0;
  const profCrops = [...all].filter((r) => r.netTot > 0).sort((a, b) => b.netTot - a.netTot);
  const lossCrops = [...all].filter((r) => r.netTot <= 0).sort((a, b) => a.netTot - b.netTot);
  const top3 = profCrops.filter((r) => r.crop.id !== cur.crop.id).slice(0, 3);
  const liftSummaries = [1, 2, 3, 4, 5].map((l) => {
    const lMetrics = computeLiftMetrics(l);
    const lCalc = calcCrop(crop, lMetrics, true);
    return { l, netHa: lCalc.netHa, pos: lCalc.netTot > 0 };
  });

  const cropShort = isRu ? crop.shortRu : crop.shortTj;
  const verdictCard = document.getElementById('verdict-card');
  if (verdictCard) {
    verdictCard.className = `verdict-card ${prof ? 'is-profit' : 'is-loss'}`;
    verdictCard.innerHTML = `
      <div class="verdict-banner">
        <span class="verdict-badge">${prof ? t.profitBadge : t.lossBadge}</span>
        <span class="verdict-tag mono">${cropShort} · ${t.lift(state.lift)} · ${state.areaHa} ${t.ha}</span>
      </div>
      <div class="verdict-body">
        <p class="verdict-lead">${prof ? t.profitLine : t.lossLine}</p>
        <div class="verdict-amount-row">
          <span class="verdict-amount mono">${fmtMoney(cur.netTot, true)}</span>
          <span class="verdict-currency">${t.cur}</span>
        </div>
        ${!prof ? `<p class="verdict-warning">${t.lossExplain(cropShort, fmtInt(cur.grossHa), state.lift)}</p>` : ''}
        <div class="verdict-split">
          <div>
            <div class="verdict-sub-label">${t.perHa}</div>
            <div class="verdict-sub-val mono">${fmtMoney(cur.netHa, true)} <span class="verdict-sub-unit">${t.curHa}</span></div>
          </div>
          <div>
            <div class="verdict-sub-label">${t.forArea(state.areaHa)}</div>
            <div class="verdict-sub-val mono">${fmtMoney(cur.netTot, true)} <span class="verdict-sub-unit">${t.cur}</span></div>
          </div>
        </div>
        <div class="lift-strip-wrap">
          <div class="lift-strip-title">${t.liftStripTitle(cropShort)}</div>
          <div class="lift-strip-grid">
            ${liftSummaries.map((x) => `<button type="button" data-lift="${x.l}" class="lift-chip ${x.pos ? 'is-pos' : 'is-neg'} ${x.l === state.lift ? 'is-current' : ''}">
              <div class="lift-chip-lvl">${t.liftShort(x.l)}</div>
              <div class="lift-chip-val mono">${fmtMoney(x.netHa, true)}</div>
            </button>`).join('')}
          </div>
        </div>
        ${!prof ? `<div class="advice-wrap">
          <div class="advice-title">${t.adviceTitle}</div>
          ${top3.length ? `<div class="advice-grid">${top3.map((x) => `<button type="button" data-crop="${x.crop.id}" class="advice-btn">
            <div class="advice-crop">${getCropSvg(x.crop.id)}<span>${isRu ? x.crop.shortRu : x.crop.shortTj}</span></div>
            <div class="advice-val mono">${fmtMoney(x.netTot, true)} ${t.cur}</div>
          </button>`).join('')}</div>` : `<p class="verdict-warning">${t.allLoss}</p>`}
        </div>` : ''}
      </div>
    `;
  }

  // Profit vs Loss Warning Board
  const warnBoard = document.getElementById('warning-board');
  if (warnBoard) {
    warnBoard.innerHTML = `
      <h3 class="section-title">${t.warnTitle(state.lift)}</h3>
      <p class="section-hint">${t.warnSub}</p>
      <div class="warning-columns">
        <div class="warn-panel ${lossCrops.length ? 'is-loss' : 'is-neutral'}">
          <div class="warn-panel-title">${t.warnLossHead(lossCrops.length)}</div>
          ${lossCrops.length
            ? `<div class="warn-list">${lossCrops.map((x) => `<button type="button" data-crop="${x.crop.id}" class="warn-row-btn is-loss-row ${x.crop.id === state.cropId ? 'is-active' : ''}">
                <span class="warn-row-name">${getCropSvg(x.crop.id)}<span>${isRu ? x.crop.shortRu : x.crop.shortTj}</span></span>
                <span class="warn-row-val mono">${fmtMoney(x.netTot, true)}</span>
              </button>`).join('')}</div>`
            : `<p class="warn-empty">${t.warnNoLoss(state.lift)}</p>`
          }
        </div>
        <div class="warn-panel is-profit">
          <div class="warn-panel-title">${t.warnProfitHead(profCrops.length)}</div>
          <div class="warn-list">${profCrops.map((x) => `<button type="button" data-crop="${x.crop.id}" class="warn-row-btn is-profit-row ${x.crop.id === state.cropId ? 'is-active' : ''}">
            <span class="warn-row-name">${getCropSvg(x.crop.id)}<span>${isRu ? x.crop.shortRu : x.crop.shortTj}</span></span>
            <span class="warn-row-val mono">${fmtMoney(x.netTot, true)}</span>
          </button>`).join('')}</div>
        </div>
      </div>
    `;
  }

  // 4 KPI Cards
  const kpiGrid = document.getElementById('kpi-grid');
  if (kpiGrid) {
    kpiGrid.innerHTML = `
      <div class="kpi-card">
        <div class="kpi-label">${t.kpiRev}</div>
        <div class="kpi-value mono">${fmtMoney(cur.revTot)} <span class="kpi-unit">${t.cur}</span></div>
        <div class="kpi-sub mono">${fmtMoney(cur.revHa)} ${t.curHa}</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">${t.kpiWater}</div>
        <div class="kpi-value is-teal mono">${fmtMoney(cur.waterTot)} <span class="kpi-unit">${t.cur}</span></div>
        <div class="kpi-sub mono">${fmtInt(cur.grossHa)} м³/га · ${fmtDec(cur.waterSharePct, 1)}%</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">${t.kpiAgro}</div>
        <div class="kpi-value mono">${fmtMoney(cur.agroTot)} <span class="kpi-unit">${t.cur}</span></div>
        <div class="kpi-sub mono">${fmtMoney(cur.agroHa)} ${t.curHa}</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">${t.kpiUnit}</div>
        <div class="kpi-value mono">${fmtDec(lm.fullCost, 3)} <span class="kpi-unit">${t.curM3}</span></div>
        <div class="kpi-sub mono">${t.kpiUnitSub(fmtDec(lm.cEl + lm.cGrid, 2), fmtDec(lm.cOm, 2), fmtDec(lm.cWaterTariff, 2))}</div>
      </div>
    `;
  }

  // Hydraulic Summary Strip
  const hydStrip = document.getElementById('hydraulic-strip');
  if (hydStrip) {
    hydStrip.innerHTML = `
      <div class="hyd-title">${t.hydTitle}</div>
      <div class="hyd-grid">
        <div>
          <div class="hyd-item-label">${t.specE}</div>
          <div class="hyd-item-val mono">${fmtDec(lm.eTotal, 3)} ${t.kwh}/м³</div>
        </div>
        <div>
          <div class="hyd-item-label">${t.totW}</div>
          <div class="hyd-item-val mono">${fmtInt(cur.grossTot)} м³</div>
        </div>
        <div>
          <div class="hyd-item-label">${t.totE}</div>
          <div class="hyd-item-val mono">${fmtInt(cur.energyTot)} ${t.kwh}</div>
        </div>
        <div>
          <div class="hyd-item-label">${t.fullW}</div>
          <div class="hyd-item-val is-teal mono">${fmtDec(lm.fullCost, 3)} ${t.curM3}</div>
        </div>
      </div>
    `;
  }

  // Print Header
  const printHeader = document.getElementById('print-header');
  if (printHeader) {
    const coordsSuffix = (dist.isCustom ? dist.coordsText : mapState.selectedCoords)
      ? ` (${dist.isCustom ? dist.coordsText : mapState.selectedCoords})`
      : '';
    printHeader.innerHTML = `
      <h1>${t.memoTitle}</h1>
      <p>${t.disclaimer}</p>
      <p>${isRu ? dist.nameRu : dist.nameTj}${coordsSuffix} · ${t.lift(state.lift)} (${lm.stage.cumH} ${t.mUnit}) · ${isRu ? crop.nameRu : crop.nameTj} · ${state.areaHa} ${t.ha}</p>
    `;
  }

  // Mobile sticky verdict bar
  const mb = document.getElementById('mobile-bar');
  if (mb) {
    mb.className = `mobile-bar no-print ${prof ? 'is-profit' : 'is-loss'}`;
    mb.innerHTML = `
      <span class="mobile-bar-left">${getCropSvg(crop.id)}<span>${cropShort} · ${t.lift(state.lift)}</span></span>
      <span class="mobile-bar-val mono">${fmtMoney(cur.netTot, true)} ${t.cur}</span>
    `;
  }

  // Chart & Export labels
  setText('chart-comp-title', t.compTitle);
  setText('chart-comp-sub', t.compSub(state.areaHa, state.lift));
  setText('chart-click-hint', t.clickHint);
  setText('legend-profit', t.legP);
  setText('legend-loss', t.legL);
  setText('chart-struct-title', t.structTitle);
  setText('chart-struct-sub', t.structSub);
  setText('memo-title', t.memoTitle);
  setText('memo-desc', t.memoDesc);
  setText('btn-gsheets-label', t.btnSheets);
  setText('btn-csv', t.btnCsv);
  setText('btn-print', t.btnPrint);
  renderWorkspaceAuthUI();

  renderCharts(all, cur, t, isRu);
}

function renderCharts(all, cur, t, isRu) {
  const ChartCtor = /** @type {any} */ (window).Chart;
  if (!ChartCtor) return;

  const sorted = [...all].sort((a, b) => b.netTot - a.netTot);
  const compCanvas = document.getElementById('comparison-canvas');
  if (compCanvas) {
    if (compChart) compChart.destroy();
    compChart = new ChartCtor(compCanvas, {
      type: 'bar',
      data: {
        labels: sorted.map((r) => (isRu ? r.crop.shortRu : r.crop.shortTj)),
        datasets: [{
          data: sorted.map((r) => Math.round(r.netTot)),
          backgroundColor: sorted.map((r) =>
            r.netTot >= 0
              ? (r.crop.id === state.cropId ? '#047857' : '#10B981')
              : (r.crop.id === state.cropId ? '#B91C1C' : '#EF4444')
          ),
          borderColor: sorted.map((r) => (r.crop.id === state.cropId ? '#111827' : 'transparent')),
          borderWidth: sorted.map((r) => (r.crop.id === state.cropId ? 2 : 0)),
          borderRadius: 6,
          barThickness: 22
        }]
      },
      options: {
        indexAxis: 'y',
        responsive: true,
        maintainAspectRatio: false,
        animation: { duration: 180 },
        onClick: (_evt, els) => {
          if (els && els.length) {
            const target = sorted[els[0].index];
            if (target) setCrop(target.crop.id);
          }
        },
        plugins: {
          legend: { display: false },
          tooltip: {
            callbacks: {
              label: (ctx) => {
                const r = sorted[ctx.dataIndex];
                return [`${fmtMoney(r.netTot, true)} ${t.cur}`, `${t.perHa}: ${fmtMoney(r.netHa, true)} ${t.curHa}`];
              }
            }
          }
        },
        scales: {
          x: {
            grid: {
              color: (c) => (c.tick.value === 0 ? '#1F2937' : 'rgba(15, 23, 42, 0.08)'),
              lineWidth: (c) => (c.tick.value === 0 ? 1.8 : 1)
            }
          },
          y: {
            grid: { display: false }
          }
        }
      }
    });
  }

  const segs = [
    { label: t.slWater, val: cur.waterTot, color: '#0F6E6E' },
    { label: t.slAgro, val: cur.agroTot, color: '#D97706' }
  ];
  if (cur.netTot > 0) {
    segs.push({ label: t.slProf, val: cur.netTot, color: '#10B981' });
  }
  const totSeg = segs.reduce((acc, s) => acc + s.val, 0);

  const structCanvas = document.getElementById('structure-canvas');
  if (structCanvas) {
    if (structChart) structChart.destroy();
    structChart = new ChartCtor(structCanvas, {
      type: 'doughnut',
      data: {
        labels: segs.map((s) => s.label),
        datasets: [{
          data: segs.map((s) => Math.round(s.val)),
          backgroundColor: segs.map((s) => s.color),
          borderColor: '#FFFFFF',
          borderWidth: 2
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        cutout: '64%',
        animation: { duration: 180 },
        plugins: { legend: { display: false } }
      }
    });
  }

  const dCenter = document.getElementById('doughnut-center');
  if (dCenter) {
    dCenter.innerHTML = `<span class="doughnut-center-label">${t.slWater}</span><span class="doughnut-center-val mono">${fmtDec(cur.waterSharePct, 1)}%</span>`;
  }

  const sTable = document.getElementById('structure-table');
  if (sTable) {
    sTable.innerHTML = segs.map((s) => {
      const pct = totSeg > 0 ? (s.val / totSeg) * 100 : 0;
      return `<div class="structure-row">
        <span class="structure-row-left"><span class="legend-swatch" style="background:${s.color}"></span><span>${s.label}</span></span>
        <span class="mono"><strong>${fmtMoney(s.val)} ${t.cur}</strong><span class="structure-pct">${fmtDec(pct, 1)}%</span></span>
      </div>`;
    }).join('') + (cur.netTot <= 0
      ? `<div class="structure-row is-loss"><span>${t.slDef}</span><span class="mono">${fmtMoney(cur.netTot, true)} ${t.cur}</span></div>`
      : '');
  }

  setText('structure-note', `${t.slWater}: ${fmtDec(cur.waterSharePct, 1)}%`);
}

function downloadCsv() {
  const t = I18N[state.lang];
  const isRu = state.lang === 'ru';
  const dist = getDistrict();
  const lm = computeLiftMetrics();
  const all = CROPS.map((c) => calcCrop(c, lm, c.id === state.cropId));
  const cur = all.find((r) => r.crop.id === state.cropId) || all[0];

  const rows = [
    [t.memoTitle],
    [t.disclaimer],
    [],
    [isRu ? 'Район' : 'Ноҳия', isRu ? dist.nameRu : dist.nameTj],
    ...((dist.isCustom ? dist.coordsText : mapState.selectedCoords)
      ? [[t.mapCoordsLabel, dist.isCustom ? dist.coordsText : mapState.selectedCoords]]
      : []),
    [isRu ? 'Подъём' : 'Бардошт', `${state.lift} (${lm.stage.cumH} ${t.mUnit})`],
    [t.elTariffLbl, `${fmtDec(state.electricityTariffDiram, 2)} ${t.elUnit}`],
    [t.waterTariffLbl, `${fmtDec(state.waterTariffDiram, 2)} ${t.waterUnit}`],
    [t.fullW, `${fmtDec(lm.fullCost, 3)} ${t.curM3}`],
    [isRu ? 'Культура' : 'Зироат', isRu ? cur.crop.nameRu : cur.crop.nameTj],
    [isRu ? 'Площадь (га)' : 'Масоҳат (га)', String(state.areaHa)],
    [t.kpiRev, String(Math.round(cur.revTot))],
    [t.kpiWater, String(Math.round(cur.waterTot))],
    [t.kpiAgro, String(Math.round(cur.agroTot))],
    [isRu ? 'Чистый итог' : 'Натиҷаи соф', String(Math.round(cur.netTot))],
    [],
    [isRu ? 'Культура' : 'Зироат', isRu ? 'Итог (сомони)' : 'Натиҷа (сомонӣ)', t.perHa],
    ...all
      .sort((a, b) => b.netTot - a.netTot)
      .map((r) => [isRu ? r.crop.nameRu : r.crop.nameTj, String(Math.round(r.netTot)), String(Math.round(r.netHa))])
  ];

  const csv = '\uFEFF' + rows.map((r) => r.join(';')).join('\r\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `farmer_irrigation_${dist.id}_lift${state.lift}.csv`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

function renderWorkspaceAuthUI() {
  const t = I18N[state.lang];
  const signinWrap = document.getElementById('google-signin-wrap');
  const userWrap = document.getElementById('google-user-wrap');
  const signinBtn = /** @type {HTMLButtonElement | null} */ (document.getElementById('btn-google-signin'));
  const sheetsBtn = /** @type {HTMLButtonElement | null} */ (document.getElementById('btn-gsheets'));
  const confirmBtn = /** @type {HTMLButtonElement | null} */ (document.getElementById('btn-gsheets-confirm'));

  setText('btn-google-signin-label', t.gsSignIn);
  setText('google-auth-hint', t.gsAuthHint);
  setText('btn-google-signout', t.gsSignOut);
  setText('gsheets-modal-title', t.gsModalTitle);
  setText('gsheets-modal-desc', t.gsModalDesc);
  setText('gsheets-filename-label', t.gsFileLabel);
  setText('btn-gsheets-cancel', t.gsCancel);
  if (confirmBtn) {
    confirmBtn.textContent = workspaceState.saving ? t.gsSaving : t.gsConfirm;
    confirmBtn.disabled = workspaceState.saving;
  }

  const isConnected = Boolean(workspaceState.user && workspaceState.hasToken);
  if (signinWrap) signinWrap.classList.toggle('is-hidden', isConnected);
  if (userWrap) userWrap.classList.toggle('is-hidden', !isConnected);

  if (isConnected) {
    const label = workspaceState.user.email || workspaceState.user.displayName || 'Google';
    setText('google-user-label', t.gsSignedInAs(label));
  }

  if (signinBtn) signinBtn.disabled = workspaceState.signingIn || workspaceState.saving;
  if (sheetsBtn) sheetsBtn.disabled = workspaceState.signingIn || workspaceState.saving;

  renderGoogleSheetsStatus();
}

function renderGoogleSheetsStatus() {
  const box = document.getElementById('gsheets-status');
  if (!box) return;
  const st = workspaceState.status;
  if (!st) {
    box.className = 'gsheets-status is-hidden';
    box.innerHTML = '';
    return;
  }

  const t = I18N[state.lang];
  box.className = `gsheets-status is-${st.type}`;
  box.innerHTML = '';

  const textSpan = document.createElement('span');
  textSpan.textContent = st.text;
  box.appendChild(textSpan);

  if (st.url) {
    const link = document.createElement('a');
    link.href = st.url;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.className = 'gsheets-open-link';
    link.textContent = t.gsOpenLink;
    box.appendChild(link);
  }
}

function setGoogleSheetsStatus(status) {
  workspaceState.status = status;
  renderGoogleSheetsStatus();
}

function getDefaultSheetTitle() {
  const isRu = state.lang === 'ru';
  const dist = getDistrict();
  const crop = getCrop();
  const distName = isRu ? dist.shortRu : dist.shortTj;
  const cropName = isRu ? crop.shortRu : crop.shortTj;
  const dateStr = new Date().toISOString().slice(0, 10);
  return isRu
    ? `Расчёт орошения — ${distName} — ${cropName} (${state.lift}-й подъём, ${dateStr})`
    : `Ҳисоби обёрӣ — ${distName} — ${cropName} (Бардошти ${state.lift}-ум, ${dateStr})`;
}

function openGoogleSheetsModal() {
  const modal = document.getElementById('gsheets-modal');
  const input = /** @type {HTMLInputElement | null} */ (document.getElementById('gsheets-filename-input'));
  const summaryEl = document.getElementById('gsheets-modal-summary');
  if (!modal || !input) return;

  const t = I18N[state.lang];
  const isRu = state.lang === 'ru';
  const dist = getDistrict();
  const crop = getCrop();
  const lm = computeLiftMetrics();
  const cur = calcCrop(crop, lm, true);
  const coords = dist.isCustom ? dist.coordsText : mapState.selectedCoords;

  input.value = getDefaultSheetTitle();
  if (summaryEl) {
    const parts = [
      `${isRu ? dist.nameRu : dist.nameTj}${coords ? ` (${coords})` : ''}`,
      `${t.lift(state.lift)} (${lm.stage.cumH} ${t.mUnit})`,
      `${isRu ? crop.nameRu : crop.nameTj} · ${state.areaHa} ${t.ha}`,
      `${isRu ? 'Итог' : 'Натиҷа'}: ${fmtMoney(cur.netTot, true)} ${t.cur}`
    ];
    summaryEl.textContent = parts.join(' · ');
  }

  modal.classList.remove('is-hidden');
  input.focus();
  input.select();
}

function closeGoogleSheetsModal() {
  const modal = document.getElementById('gsheets-modal');
  if (modal) modal.classList.add('is-hidden');
}

function buildGoogleSheetPayload(customTitle) {
  const t = I18N[state.lang];
  const isRu = state.lang === 'ru';
  const dist = getDistrict();
  const crop = getCrop();
  const lm = computeLiftMetrics();
  const all = CROPS.map((c) => calcCrop(c, lm, c.id === state.cropId));
  const cur = all.find((r) => r.crop.id === state.cropId) || all[0];
  const coords = dist.isCustom ? dist.coordsText : mapState.selectedCoords;
  const address = dist.isCustom ? (dist.address || '') : (mapState.selectedAddress || '');
  const nowStr = new Date().toLocaleString(isRu ? 'ru-RU' : 'tg-TJ');

  const liftRows = [1, 2, 3, 4, 5].map((lvl) => {
    const m = computeLiftMetrics(lvl);
    const calc = calcCrop(crop, m, true);
    return [
      t.lift(lvl),
      `${m.stage.cumH} ${t.mUnit}`,
      Math.round(calc.netHa),
      Math.round(calc.netTot)
    ];
  });

  const summaryRows = [
    [isRu ? 'Параметр' : 'Нишондиҳанда', isRu ? 'Значение' : 'Қимат', isRu ? 'Единица / Примечание' : 'Воҳид / Эзоҳ'],
    [isRu ? 'Отчёт' : 'Ҳисобот', t.memoTitle, nowStr],
    [isRu ? 'Модель' : 'Модел', t.disclaimer, ''],
    [isRu ? 'Район / Точка' : 'Ноҳия / Нуқта', isRu ? dist.nameRu : dist.nameTj, isRu ? dist.cascadeRu : dist.cascadeTj],
    ...(coords ? [[t.mapCoordsLabel, coords, address]] : []),
    [isRu ? 'Уровень подъёма насоса' : 'Зинаи бардошти насос', t.lift(state.lift), `${lm.stage.cumH} ${t.mUnit}`],
    [t.elTariffLbl, Number(state.electricityTariffDiram.toFixed(2)), t.elUnit],
    [t.waterTariffLbl, Number(state.waterTariffDiram.toFixed(2)), t.waterUnit],
    [t.fullW, Number(lm.fullCost.toFixed(3)), t.curM3],
    [t.specE, Number(lm.eTotal.toFixed(3)), `${t.kwh}/м³`],
    [isRu ? 'Выбранная культура' : 'Зироати интихобшуда', isRu ? cur.crop.nameRu : cur.crop.nameTj, `${cur.netM3} м³/га`],
    [isRu ? 'Площадь поля' : 'Масоҳати замин', state.areaHa, t.ha],
    [isRu ? 'Цена продажи' : 'Нархи фурӯш', Math.round(cur.price), t.curT],
    [t.breakEven, Math.round(cur.breakEven), t.curT],
    [t.totW, Math.round(cur.grossTot), 'м³'],
    [t.totE, Math.round(cur.energyTot), t.kwh],
    [t.kpiRev, Math.round(cur.revTot), `${t.cur} (${Math.round(cur.revHa)} ${t.curHa})`],
    [t.kpiWater, Math.round(cur.waterTot), `${t.cur} (${cur.waterSharePct.toFixed(1)}%)`],
    [t.kpiAgro, Math.round(cur.agroTot), `${t.cur} (${Math.round(cur.agroHa)} ${t.curHa})`],
    [isRu ? 'Чистый итог' : 'Натиҷаи соф', Math.round(cur.netTot), `${t.cur} (${Math.round(cur.netHa)} ${t.curHa})`],
    [isRu ? 'Вердикт' : 'Хулоса', cur.netTot > 0 ? t.profitBadge : t.lossBadge, ''],
    [],
    [
      isRu ? `Доходность «${crop.shortRu}» по ступеням (1–5)` : `Фоиданокии «${crop.shortTj}» дар зинаҳои 1–5`,
      isRu ? 'Напор' : 'Фишор',
      isRu ? 'На 1 га (сомони)' : 'Барои 1 га (сомонӣ)',
      isRu ? `На ${state.areaHa} га (сомони)` : `Барои ${state.areaHa} га (сомонӣ)`
    ],
    ...liftRows
  ];

  const cropsRows = [
    [
      isRu ? 'Культура' : 'Зироат',
      isRu ? 'Норма орошения (м³/га)' : 'Меъёри обёрӣ (м³/га)',
      isRu ? 'Подача брутто (м³/га)' : 'Ҳаҷми умумӣ (м³/га)',
      isRu ? 'Урожайность (т/га)' : 'Ҳосилнокӣ (т/га)',
      isRu ? 'Выручка (сомони)' : 'Даромад (сомонӣ)',
      isRu ? 'Затраты на воду (сомони)' : 'Хароҷоти об (сомонӣ)',
      isRu ? 'Агрозатраты (сомони)' : 'Агрохароҷот (сомонӣ)',
      isRu ? 'Чистый итог (сомони)' : 'Натиҷаи соф (сомонӣ)'
    ],
    ...[...all]
      .sort((a, b) => b.netTot - a.netTot)
      .map((r) => [
        isRu ? r.crop.nameRu : r.crop.nameTj,
        r.netM3,
        Math.round(r.grossHa),
        r.effYield,
        Math.round(r.revTot),
        Math.round(r.waterTot),
        Math.round(r.agroTot),
        Math.round(r.netTot)
      ])
  ];

  return {
    title: customTitle || getDefaultSheetTitle(),
    summaryTabTitle: t.gsTabSummary,
    cropsTabTitle: t.gsTabCrops,
    summaryRows,
    cropsRows
  };
}

async function handleGoogleSignInClick() {
  const t = I18N[state.lang];
  workspaceState.signingIn = true;
  setGoogleSheetsStatus({ type: 'info', text: t.gsSigningIn });
  renderWorkspaceAuthUI();

  try {
    const res = await signInWithGoogle();
    workspaceState.user = res.user;
    workspaceState.hasToken = Boolean(res.accessToken);
    setGoogleSheetsStatus(null);
    return true;
  } catch (err) {
    const code = /** @type {any} */ (err)?.code || '';
    if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
      setGoogleSheetsStatus({ type: 'error', text: t.gsErrPopupClosed });
    } else {
      console.warn('Google Sign-In error:', err);
      setGoogleSheetsStatus({ type: 'error', text: t.gsErrAuth });
    }
    return false;
  } finally {
    workspaceState.signingIn = false;
    renderWorkspaceAuthUI();
  }
}

async function handleSaveToGoogleSheetsClick() {
  if (workspaceState.saving || workspaceState.signingIn) return;
  const token = getAccessToken();
  if (!token) {
    const signedIn = await handleGoogleSignInClick();
    if (!signedIn) return;
  }
  openGoogleSheetsModal();
}

async function confirmSaveToGoogleSheets() {
  if (workspaceState.saving) return;
  const t = I18N[state.lang];
  const input = /** @type {HTMLInputElement | null} */ (document.getElementById('gsheets-filename-input'));
  const customTitle = input ? input.value.trim() : '';

  workspaceState.saving = true;
  renderWorkspaceAuthUI();
  setGoogleSheetsStatus({ type: 'info', text: t.gsSaving });

  try {
    const payload = buildGoogleSheetPayload(customTitle);
    const result = await createFarmerGoogleSheet(payload);
    closeGoogleSheetsModal();
    setGoogleSheetsStatus({
      type: 'success',
      text: t.gsSuccess(result.title),
      url: result.spreadsheetUrl
    });
  } catch (err) {
    const code = /** @type {any} */ (err)?.code || '';
    closeGoogleSheetsModal();
    if (code === 'AUTH_REQUIRED' || code === 'AUTH_EXPIRED') {
      workspaceState.hasToken = false;
      setGoogleSheetsStatus({ type: 'error', text: t.gsErrExpired });
    } else {
      console.warn('Google Sheets save error:', err);
      setGoogleSheetsStatus({ type: 'error', text: t.gsErrGeneric });
    }
  } finally {
    workspaceState.saving = false;
    renderWorkspaceAuthUI();
  }
}

function injectStaticIcons() {
  const map = [
    ['icon-map', UI_ICONS.map],
    ['icon-lift', UI_ICONS.lift],
    ['icon-zap', UI_ICONS.zap],
    ['icon-drop-tariff', UI_ICONS.dropSm],
    ['icon-crop', UI_ICONS.drop],
    ['icon-area', UI_ICONS.area],
    ['icon-price', UI_ICONS.price]
  ];
  for (const [id, svg] of map) {
    const el = document.getElementById(id);
    if (el) el.innerHTML = svg;
  }
}

function bindEvents() {
  document.getElementById('btn-lang-ru')?.addEventListener('click', () => setLang('ru'));
  document.getElementById('btn-lang-tj')?.addEventListener('click', () => setLang('tj'));
  document.getElementById('btn-reset')?.addEventListener('click', resetDefaults);
  document.getElementById('btn-csv')?.addEventListener('click', downloadCsv);
  document.getElementById('btn-print')?.addEventListener('click', () => window.print());

  document.getElementById('btn-gsheets')?.addEventListener('click', () => {
    void handleSaveToGoogleSheetsClick();
  });
  document.getElementById('btn-google-signin')?.addEventListener('click', () => {
    void handleGoogleSignInClick();
  });
  document.getElementById('btn-google-signout')?.addEventListener('click', async () => {
    await signOutGoogle();
    workspaceState.user = null;
    workspaceState.hasToken = false;
    setGoogleSheetsStatus(null);
    renderWorkspaceAuthUI();
  });
  document.getElementById('btn-gsheets-cancel')?.addEventListener('click', closeGoogleSheetsModal);
  document.getElementById('btn-gsheets-confirm')?.addEventListener('click', () => {
    void confirmSaveToGoogleSheets();
  });
  document.getElementById('gsheets-modal')?.addEventListener('click', (e) => {
    if (e.target === e.currentTarget && !workspaceState.saving) {
      closeGoogleSheetsModal();
    }
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !workspaceState.saving) {
      closeGoogleSheetsModal();
    }
  });

  document.getElementById('btn-map-all-districts')?.addEventListener('click', () => {
    void showAllDistrictsOnMap();
  });
  document.getElementById('btn-map-country')?.addEventListener('click', () => {
    void showAllTajikistanOnMap();
  });

  document.getElementById('district-select')?.addEventListener('change', (e) => {
    const target = /** @type {HTMLSelectElement} */ (e.target);
    setDistrict(target.value, true);
  });

  document.getElementById('electricity-tariff-input')?.addEventListener('input', (e) => {
    const target = /** @type {HTMLInputElement} */ (e.target);
    const n = Number(target.value);
    if (!Number.isNaN(n) && n >= 0) {
      state.electricityTariffDiram = Math.min(500, n);
      render();
    }
  });

  document.getElementById('tariff-el-reset')?.addEventListener('click', () => {
    state.electricityTariffDiram = DEFAULT_ELECTRICITY_TARIFF_DIRAM;
    const input = /** @type {HTMLInputElement | null} */ (document.getElementById('electricity-tariff-input'));
    if (input) input.value = String(DEFAULT_ELECTRICITY_TARIFF_DIRAM);
    render();
  });

  document.getElementById('water-tariff-input')?.addEventListener('input', (e) => {
    const target = /** @type {HTMLInputElement} */ (e.target);
    const n = Number(target.value);
    if (!Number.isNaN(n) && n >= 0) {
      state.waterTariffDiram = Math.min(500, n);
      render();
    }
  });

  document.getElementById('tariff-water-reset')?.addEventListener('click', () => {
    state.waterTariffDiram = DEFAULT_WATER_TARIFF_DIRAM;
    const input = /** @type {HTMLInputElement | null} */ (document.getElementById('water-tariff-input'));
    if (input) input.value = String(DEFAULT_WATER_TARIFF_DIRAM);
    render();
  });

  document.getElementById('area-number')?.addEventListener('input', (e) => {
    const target = /** @type {HTMLInputElement} */ (e.target);
    setArea(target.value);
  });

  document.getElementById('area-slider')?.addEventListener('input', (e) => {
    const target = /** @type {HTMLInputElement} */ (e.target);
    setArea(target.value);
  });

  // Event delegation for dynamically rendered buttons
  document.addEventListener('click', (e) => {
    const target = /** @type {HTMLElement | null} */ (e.target instanceof HTMLElement ? e.target : null);
    if (!target) return;

    const liftBtn = target.closest('[data-lift]');
    if (liftBtn) {
      const lvl = Number(liftBtn.getAttribute('data-lift'));
      if (lvl >= 1 && lvl <= 5) setLift(lvl);
      return;
    }

    const cropBtn = target.closest('[data-crop]');
    if (cropBtn) {
      const id = cropBtn.getAttribute('data-crop');
      if (id) setCrop(id);
      return;
    }

    const areaBtn = target.closest('[data-area]');
    if (areaBtn) {
      const a = areaBtn.getAttribute('data-area');
      if (a) setArea(a);
      return;
    }

    const modeBtn = target.closest('[data-price-mode]');
    if (modeBtn) {
      const mode = modeBtn.getAttribute('data-price-mode');
      if (mode === 'standard' || mode === 'custom') setPriceMode(mode);
      return;
    }

    const tierBtn = target.closest('[data-price-tier]');
    if (tierBtn) {
      const tier = tierBtn.getAttribute('data-price-tier');
      if (tier === 'low' || tier === 'base' || tier === 'high') setPriceTier(tier);
    }
  });
}

function bootstrap() {
  injectStaticIcons();
  bindEvents();
  initWorkspaceAuth(({ user, hasToken }) => {
    workspaceState.user = user;
    workspaceState.hasToken = hasToken;
    renderWorkspaceAuthUI();
  });
  render();
  void initTajikistanMap();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', bootstrap);
} else {
  bootstrap();
}
