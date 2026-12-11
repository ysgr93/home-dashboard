/**
 * 아이패드 미니 홈 대시보드 — 공통 코어 모듈 (js/core.js)
 * - 기본 상수, 날짜/스토리지 유틸, 전역 상태, 토스트 알림, 실시간 시계, 화면 모듈 레이아웃
 */

// =========================================================================
// 1. 기본 상수 및 유틸리티
// =========================================================================
const STORAGE_KEYS = {
  SETTINGS: 'home_dash_settings_v3',
  FRIDGE: 'home_dash_fridge_v1',
  FRIDGE_HISTORY: 'home_dash_fridge_history_v1',
  MEMOS: 'home_dash_memos_v2',
  CAL_EVENTS: 'home_dash_cal_events_v2',
  VIEW_MODE: 'home_dash_view_mode_v1',
  MODULES: 'home_dash_modules_v1',
  RECIPE_CACHE: 'home_dash_recipe_cache_v1',
};

const MODULE_DEFINITIONS = [
  { key: 'header', icon: '🕒', label: '시계 · 날짜 · D-Day', desc: '상단 실시간 시계 및 임박순 D-Day 배지' },
  { key: 'weather', icon: '🌤️', label: '생활 날씨 브리핑', desc: '기온 비교 · 우산 · 저녁엔 내일 옷차림 안내' },
  { key: 'weekly', icon: '📋', label: '오늘 · 다가오는 일정', desc: '오늘/내일/모레 기준 직관적 일정 타임라인' },
  { key: 'calendar', icon: '📅', label: '전체 월간 달력', desc: '한 달 일정 점 표시 및 날짜별 상세 보기' },
  { key: 'fridge', icon: '🧊', label: '냉장고 재료 · 요리 추천', desc: '보유 재료 소비기한 관리 및 AI 요리 제안' },
  { key: 'ledger', icon: '🏷️', label: '장보기 가격 비교 · 가계부', desc: '영수증/구매처별 최저가 비교 및 월 지출 요약' },
];

const DEFAULT_MODULES = {
  header: true,
  weather: true,
  weekly: true,
  calendar: true,
  fridge: true,
  ledger: false,
};

const STORAGE_TYPES = ['냉장', '냉동', '김치냉장고', '실온'];
const STORAGE_META = {
  냉장: { icon: '🧊', shortLabel: '냉장' },
  냉동: { icon: '❄️', shortLabel: '냉동' },
  김치냉장고: { icon: '🥬', shortLabel: '김치' },
  실온: { icon: '🧺', shortLabel: '실온' },
};

const OWNER_META = {
  joint: {
    label: '공동',
    fullLabel: '공동 일정',
    dotClass: 'bg-[#4A6B53]',
    textClass: 'text-[#4A6B53]',
    softBgClass: 'bg-[#4A6B53]/12',
    borderClass: 'border-[#4A6B53]/25',
  },
  mine: {
    label: '승원',
    fullLabel: '승원 일정',
    dotClass: 'bg-[#527A9E]',
    textClass: 'text-[#527A9E]',
    softBgClass: 'bg-[#527A9E]/12',
    borderClass: 'border-[#527A9E]/25',
  },
  wife: {
    label: '한울',
    fullLabel: '한울 일정',
    dotClass: 'bg-[#C86D67]',
    textClass: 'text-[#C86D67]',
    softBgClass: 'bg-[#C86D67]/12',
    borderClass: 'border-[#C86D67]/25',
  },
};

const WEEKDAYS_FULL = ['일요일', '월요일', '화요일', '수요일', '목요일', '금요일', '토요일'];
const WEEKDAYS_SHORT = ['일', '월', '화', '수', '목', '금', '토'];

function formatDateKey(dateObj) {
  const y = dateObj.getFullYear();
  const m = String(dateObj.getMonth() + 1).padStart(2, '0');
  const d = String(dateObj.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function parseDateKey(dateStr) {
  if (!dateStr) return new Date();
  const parts = String(dateStr).split('-').map(Number);
  if (parts.length !== 3 || !parts[0] || !parts[1] || !parts[2]) return new Date();
  return new Date(parts[0], parts[1] - 1, parts[2]);
}

function formatShortDateLabel(dateObj) {
  return `${dateObj.getMonth() + 1}/${dateObj.getDate()}(${WEEKDAYS_SHORT[dateObj.getDay()]})`;
}

function formatPrice(price) {
  if (price === null || price === undefined || price === '') return '';
  const num = Number(price);
  if (Number.isNaN(num) || num <= 0) return '';
  return `${num.toLocaleString('ko-KR')}원`;
}

function addDaysStr(days, baseDate = new Date()) {
  const d = new Date(baseDate.getFullYear(), baseDate.getMonth(), baseDate.getDate());
  d.setDate(d.getDate() + days);
  return formatDateKey(d);
}

function deepClone(obj) {
  return JSON.parse(JSON.stringify(obj));
}

function loadJSON(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return deepClone(fallback);
    return JSON.parse(raw);
  } catch (e) {
    return deepClone(fallback);
  }
}

function saveJSON(key, data) {
  try {
    localStorage.setItem(key, JSON.stringify(data));
  } catch (e) {
    showToast('저장 공간이 부족하여 저장하지 못했습니다.');
  }
}

function escapeHTML(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

async function fetchWithBackoff(url, options, maxRetries = 2) {
  let attempt = 0;
  let lastError = null;
  while (attempt <= maxRetries) {
    try {
      const res = await fetch(url, options);
      if (res.ok) return res;
      if (res.status === 429 || res.status >= 500) {
        throw new Error(`HTTP ${res.status}`);
      }
      const errText = await res.text();
      throw new Error(`HTTP ${res.status}: ${errText.slice(0, 120)}`);
    } catch (err) {
      lastError = err;
      if (attempt === maxRetries) break;
      await new Promise((r) => setTimeout(r, 800 * Math.pow(2, attempt)));
      attempt++;
    }
  }
  throw lastError;
}

// =========================================================================
// 2. 토스트 알림 및 시계
// =========================================================================
let toastTimer = null;
let currentToastAction = null;
let lastClockDateKey = formatDateKey(new Date());
let lastWeatherIsEvening = new Date().getHours() >= 18;
let lastWeatherPayload = null;

function hideToast() {
  const toast = document.getElementById('toast');
  const actionBtn = document.getElementById('toast-action-btn');
  if (toastTimer) {
    clearTimeout(toastTimer);
    toastTimer = null;
  }
  currentToastAction = null;
  if (toast) toast.classList.add('opacity-0', 'translate-y-2', 'pointer-events-none');
  if (actionBtn) actionBtn.classList.add('hidden');
}

function showToast(msg, options = {}) {
  const toast = document.getElementById('toast');
  const msgEl = document.getElementById('toast-msg');
  const actionBtn = document.getElementById('toast-action-btn');
  if (!toast || !msgEl) return;

  if (toastTimer) clearTimeout(toastTimer);
  msgEl.textContent = msg;

  if (options.actionLabel && typeof options.onAction === 'function') {
    currentToastAction = options.onAction;
    actionBtn.textContent = options.actionLabel;
    actionBtn.classList.remove('hidden');
    toast.classList.remove('pointer-events-none');
  } else {
    currentToastAction = null;
    actionBtn.classList.add('hidden');
    toast.classList.add('pointer-events-none');
  }

  toast.classList.remove('opacity-0', 'translate-y-2');
  const duration = options.duration || 2800;
  toastTimer = setTimeout(hideToast, duration);
}

function updateClock() {
  const now = new Date();
  const hours = now.getHours();
  const ampm = hours < 12 ? '오전' : '오후';
  const displayHour = hours % 12 === 0 ? 12 : hours % 12;
  const mins = String(now.getMinutes()).padStart(2, '0');
  const secs = String(now.getSeconds()).padStart(2, '0');

  const ampmEl = document.getElementById('clock-ampm');
  const timeEl = document.getElementById('clock-time');
  const secEl = document.getElementById('clock-sec');
  const dateEl = document.getElementById('date-text');

  if (ampmEl) ampmEl.textContent = ampm;
  if (timeEl) timeEl.textContent = `${String(displayHour).padStart(2, '0')}:${mins}`;
  if (secEl) secEl.textContent = secs;
  if (dateEl) {
    dateEl.textContent = `${now.getFullYear()}년 ${now.getMonth() + 1}월 ${now.getDate()}일 ${WEEKDAYS_FULL[now.getDay()]}`;
  }

  // 18시(저녁) 진입 시 날씨·옷차림 가이드를 즉시 '내일' 기준으로 재렌더링
  const isEveningNow = hours >= 18;
  if (isEveningNow !== lastWeatherIsEvening) {
    lastWeatherIsEvening = isEveningNow;
    if (lastWeatherPayload) {
      renderWeather(lastWeatherPayload.wData, lastWeatherPayload.aData);
    }
  }

  const currentDateKey = formatDateKey(now);
  if (currentDateKey !== lastClockDateKey) {
    lastClockDateKey = currentDateKey;
    renderDDays();
    renderWeeklySchedule();
    renderCalendar();
    renderFridgeList();
    autoUpdateDailyRecipeIfNeeded();
  }
}

// =========================================================================
// 3. 기본 데이터 및 상태 초기화
// =========================================================================
const DEFAULT_SETTINGS = {
  weatherLocation: {
    name: '대전 유성구',
    lat: 36.3622,
    lon: 127.3565,
  },
  gasUrl: '',
  geminiApiKey: '',
  calendarMapping: {
    joint: '가족, 👫가족기념일, 💕',
    mine: '승원 일정, swyang.work@gmail.com, 구글 캘린더, 내 캘린더, 연구실_iCloud, 개인',
    wife: '한울 일정',
  },
  // null이면 감지된 모든 캘린더 표시, 배열이면 선택한 캘린더명만 표시
  selectedCalendars: null,
  ddays: [
    { id: 'd_sample_1', title: '결혼기념일', date: addDaysStr(28), mode: 'countdown', eventKey: '' },
  ],
  ddaysUpdatedAt: 0,
};

const DEFAULT_FRIDGE = [
  { id: 'f_1', name: '서울우유 1L', storage: '냉장', expiryDate: addDaysStr(2), store: '이마트', price: 2980, note: '1팩' },
  { id: 'f_2', name: '국산콩 두부', storage: '냉장', expiryDate: addDaysStr(1), store: '쿠팡', price: 2450, note: '300g 1모' },
  { id: 'f_3', name: '배추김치', storage: '김치냉장고', expiryDate: addDaysStr(45), store: '본가', price: null, note: '김치통 2개' },
  { id: 'f_4', name: '닭가슴살 소분', storage: '냉동', expiryDate: addDaysStr(25), store: '코스트코', price: 14900, note: '5팩 남음' },
  { id: 'f_5', name: '햇양파', storage: '실온', expiryDate: addDaysStr(10), store: '로컬마트', price: 3500, note: '1망 4개' },
];

const DEFAULT_SAMPLE_EVENTS = [
  { date: addDaysStr(0), time: '19:30', title: '저녁 장보기 (마트)', calendarName: '가족' },
  { date: addDaysStr(0), time: '14:00', title: '연구실 주간 미팅', calendarName: '승원 일정' },
  { date: addDaysStr(1), time: '11:00', title: '필라테스 수업', calendarName: '한울 일정' },
  { date: addDaysStr(2), time: '', title: '관리비 자동이체일', calendarName: '가족' },
  { date: addDaysStr(3), time: '18:30', title: '팀 회식', calendarName: '승원 일정' },
  { date: addDaysStr(4), time: '15:00', title: '치과 정기검진', calendarName: '한울 일정' },
  { date: addDaysStr(5), time: '12:00', title: '양가 부모님 식사', calendarName: '👫가족기념일' },
];

function normalizeFridgeItem(item) {
  if (!item || typeof item !== 'object' || !item.name) return null;
  const numPrice = item.price !== null && item.price !== undefined && item.price !== ''
    ? Number(String(item.price).replace(/[^0-9]/g, ''))
    : null;
  return {
    id: item.id || `f_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    name: String(item.name).trim(),
    storage: STORAGE_TYPES.includes(item.storage) ? item.storage : '냉장',
    expiryDate: item.expiryDate || addDaysStr(7),
    store: String(item.store || '').trim(),
    price: (numPrice && !Number.isNaN(numPrice) && numPrice > 0) ? numPrice : null,
    note: String(item.note || item.qty || '').trim(),
    purchasedAt: item.purchasedAt || formatDateKey(new Date()),
    consumedAt: item.consumedAt || null,
  };
}

function normalizeMemoEntry(entry) {
  if (!entry) return null;
  if (typeof entry === 'string') return { text: entry, owner: 'joint' };
  if (typeof entry === 'object' && entry.text) {
    return { text: String(entry.text), owner: OWNER_META[entry.owner] ? entry.owner : 'joint' };
  }
  return null;
}

const loadedSettings = loadJSON(STORAGE_KEYS.SETTINGS, DEFAULT_SETTINGS);
let appSettings = Object.assign(deepClone(DEFAULT_SETTINGS), loadedSettings);
appSettings.weatherLocation = Object.assign(deepClone(DEFAULT_SETTINGS.weatherLocation), loadedSettings.weatherLocation || {});
appSettings.calendarMapping = Object.assign(deepClone(DEFAULT_SETTINGS.calendarMapping), loadedSettings.calendarMapping || {});
if (!Array.isArray(appSettings.ddays)) appSettings.ddays = deepClone(DEFAULT_SETTINGS.ddays);
if (typeof appSettings.ddaysUpdatedAt !== 'number') appSettings.ddaysUpdatedAt = 0;
if (!Array.isArray(appSettings.selectedCalendars)) appSettings.selectedCalendars = null;

let fridgeItems = loadJSON(STORAGE_KEYS.FRIDGE, DEFAULT_FRIDGE).map(normalizeFridgeItem).filter(Boolean);
let fridgeHistory = loadJSON(STORAGE_KEYS.FRIDGE_HISTORY, []).map(normalizeFridgeItem).filter(Boolean);
let calendarMemos = loadJSON(STORAGE_KEYS.MEMOS, {});
let remoteCalendarEvents = loadJSON(STORAGE_KEYS.CAL_EVENTS, []);
let isRemoteSynced = Array.isArray(remoteCalendarEvents) && remoteCalendarEvents.length > 0 && Boolean((appSettings.gasUrl || '').trim());
let recipeCache = loadJSON(STORAGE_KEYS.RECIPE_CACHE, null);

const nowInit = new Date();
let viewYear = nowInit.getFullYear();
let viewMonth = nowInit.getMonth();
let selectedDateStr = formatDateKey(nowInit);
let currentCalendarFilter = 'all';
let weeklyRangeDays = 7;
let weeklyViewMode = 'timeline';
let weeklyOwnerFilter = 'all';
let currentFridgeFilter = '전체';
let currentHistoryTab = 'consumed';
let currentRecipeTheme = '임박 재료 우선 홈쿡';
let ddayPickerShowAll = false;
let activeModules = deepClone(DEFAULT_MODULES);
let fridgeSearchQuery = '';
let lastConsumedItemId = null;
let scannedPendingItems = [];
let isRecipeUpdating = false;
let lastRecipeAutoAttemptAt = 0;

// 사진 자르기(Crop) 상태
let cropState = {
  img: null,
  dataUrl: '',
  rect: { x: 0.05, y: 0.05, w: 0.9, h: 0.9 },
  maxDim: 800,
  dragMode: null,
  startClientX: 0,
  startClientY: 0,
  startRect: null,
};

// =========================================================================
// 4. 기기별 화면 모듈 ON/OFF 관리 (URL 파라미터 + 기기별 저장)
// =========================================================================
function resolveInitialModules() {
  let mods = deepClone(DEFAULT_MODULES);
  try {
    const saved = localStorage.getItem(STORAGE_KEYS.MODULES);
    if (saved) {
      const parsed = JSON.parse(saved);
      MODULE_DEFINITIONS.forEach((m) => {
        if (typeof parsed[m.key] === 'boolean') mods[m.key] = parsed[m.key];
      });
    } else if (localStorage.getItem(STORAGE_KEYS.VIEW_MODE) === 'fridge') {
      mods = { header: false, weather: false, weekly: false, calendar: false, fridge: true, ledger: false };
    }

    const params = new URLSearchParams(window.location.search);
    const modulesParam = params.get('modules');
    const modeParam = params.get('mode');

    if (modulesParam) {
      const allowSet = new Set(modulesParam.split(',').map((s) => s.trim()).filter(Boolean));
      if (allowSet.size > 0) {
        MODULE_DEFINITIONS.forEach((m) => {
          mods[m.key] = allowSet.has(m.key);
        });
        saveJSON(STORAGE_KEYS.MODULES, mods);
      }
    } else if (modeParam === 'fridge') {
      mods = { header: false, weather: false, weekly: false, calendar: false, fridge: true, ledger: false };
      saveJSON(STORAGE_KEYS.MODULES, mods);
    } else if (modeParam === 'full') {
      mods = deepClone(DEFAULT_MODULES);
      saveJSON(STORAGE_KEYS.MODULES, mods);
    }
  } catch (e) {}

  if (!Object.values(mods).some(Boolean)) {
    mods.fridge = true;
  }
  return mods;
}

function getEnabledModuleKeys() {
  return MODULE_DEFINITIONS.filter((m) => activeModules[m.key]).map((m) => m.key);
}

function isOnlyFridgeActive() {
  return activeModules.fridge && !activeModules.header && !activeModules.weather && !activeModules.weekly && !activeModules.calendar;
}

function buildShareableModulesUrl() {
  const url = new URL(window.location.href);
  url.searchParams.delete('mode');
  const keys = getEnabledModuleKeys();
  url.searchParams.set('modules', keys.join(','));
  return url.toString();
}

function applyModulesLayout() {
  const compactTopbar = document.getElementById('compact-topbar');
  const compactIcon = document.getElementById('compact-topbar-icon');
  const compactTitle = document.getElementById('compact-topbar-title');
  const compactSubtitle = document.getElementById('compact-topbar-subtitle');

  const dashHeader = document.getElementById('dashboard-header');
  const weatherSec = document.getElementById('weather-section');
  const weeklySec = document.getElementById('weekly-section');
  const mainGrid = document.getElementById('main-grid');
  const calSec = document.getElementById('calendar-section');
  const fridgeSec = document.getElementById('fridge-section');
  const ledgerSec = document.getElementById('ledger-section');
  const searchWrap = document.getElementById('fridge-search-wrap');
  const fridgeList = document.getElementById('fridge-list');
  const appTitleMeta = document.querySelector('meta[name="apple-mobile-web-app-title"]');

  if (!activeModules.header) {
    compactTopbar.classList.remove('hidden');
    compactTopbar.classList.add('flex');
    dashHeader.classList.add('hidden');
  } else {
    compactTopbar.classList.add('hidden');
    compactTopbar.classList.remove('flex');
    dashHeader.classList.remove('hidden');
  }

  weatherSec.classList.toggle('hidden', !activeModules.weather);
  weeklySec.classList.toggle('hidden', !activeModules.weekly);
  calSec.classList.toggle('hidden', !activeModules.calendar);
  fridgeSec.classList.toggle('hidden', !activeModules.fridge);
  ledgerSec.classList.toggle('hidden', !activeModules.ledger);

  const bothGrid = activeModules.calendar && activeModules.fridge;
  const anyGrid = activeModules.calendar || activeModules.fridge;
  mainGrid.classList.toggle('hidden', !anyGrid);

  if (bothGrid) {
    mainGrid.classList.add('sm:grid-cols-12');
    mainGrid.classList.remove('grid-cols-1');
    calSec.classList.add('sm:col-span-6');
    calSec.classList.remove('sm:col-span-12');
    fridgeSec.classList.add('sm:col-span-6');
    fridgeSec.classList.remove('sm:col-span-12');
    fridgeList.classList.remove('max-h-[58vh]');
    fridgeList.classList.add('max-h-80', 'sm:max-h-[340px]');
  } else if (anyGrid) {
    mainGrid.classList.add('sm:grid-cols-12');
    calSec.classList.remove('sm:col-span-6');
    calSec.classList.add('sm:col-span-12');
    fridgeSec.classList.remove('sm:col-span-6');
    fridgeSec.classList.add('sm:col-span-12');
    fridgeList.classList.remove('max-h-80', 'sm:max-h-[340px]');
    fridgeList.classList.add('max-h-[58vh]');
  }

  searchWrap.classList.toggle('hidden', bothGrid);

  const enabledDefs = MODULE_DEFINITIONS.filter((m) => activeModules[m.key]);
  if (isOnlyFridgeActive()) {
    compactIcon.textContent = '🧊';
    compactTitle.textContent = activeModules.ledger ? '냉장고 · 장보기' : '우리집 냉장고';
    document.title = compactTitle.textContent;
    if (appTitleMeta) appTitleMeta.setAttribute('content', compactTitle.textContent);
  } else {
    compactIcon.textContent = enabledDefs[0]?.icon || '🏠';
    compactTitle.textContent = enabledDefs.length === 1 ? enabledDefs[0].label : '우리집 대시보드';
    compactSubtitle.textContent = enabledDefs.map((m) => m.label.split(' ')[0]).join(' · ');
    document.title = '홈 대시보드';
    if (appTitleMeta) appTitleMeta.setAttribute('content', '홈 대시보드');
  }

  renderFridgeList();
  if (activeModules.ledger) renderLedgerSection();
}

function saveAndApplyModules(silent = false) {
  saveJSON(STORAGE_KEYS.MODULES, activeModules);
  try {
    const url = new URL(window.location.href);
    url.searchParams.delete('mode');
    url.searchParams.set('modules', getEnabledModuleKeys().join(','));
    window.history.replaceState({}, '', url.toString());
  } catch (e) {}
  applyModulesLayout();
  if (!silent) showToast('화면 모듈 구성을 적용했습니다.');
}

function openModuleModal() {
  renderModuleToggleList();
  const modal = document.getElementById('module-modal');
  modal.classList.remove('hidden');
  modal.classList.add('flex');
}

function closeModuleModal() {
  const modal = document.getElementById('module-modal');
  modal.classList.add('hidden');
  modal.classList.remove('flex');
}

function renderModuleToggleList() {
  const container = document.getElementById('module-toggle-list');
  if (!container) return;
  container.innerHTML = '';

  MODULE_DEFINITIONS.forEach((mod) => {
    const isOn = Boolean(activeModules[mod.key]);
    const row = document.createElement('button');
    row.type = 'button';
    row.className = `w-full p-3 rounded-2xl border transition flex items-center justify-between gap-3 text-left ${
      isOn ? 'bg-[#8B6B4F]/[0.08] border-[#8B6B4F]/40' : 'bg-[#F5F1EB]/60 border-[#E6DFD5] opacity-75'
    }`;
    row.innerHTML = `
      <div class="flex items-center gap-2.5 min-w-0">
        <span class="text-lg shrink-0 select-none">${mod.icon}</span>
        <div class="min-w-0">
          <div class="text-xs sm:text-sm font-bold text-[#2E2620] truncate">${mod.label}</div>
          <div class="text-[11px] text-[#7A6E65] truncate">${mod.desc}</div>
        </div>
      </div>
      <div class="w-11 h-6 rounded-full p-0.5 transition shrink-0 flex items-center ${
        isOn ? 'bg-[#8B6B4F] justify-end' : 'bg-[#D8CEC0] justify-start'
      }">
        <div class="w-5 h-5 rounded-full bg-white shadow-sm"></div>
      </div>
    `;
    row.addEventListener('click', () => {
      const nextState = !activeModules[mod.key];
      if (!nextState && getEnabledModuleKeys().length <= 1) {
        showToast('최소 1개 이상의 모듈은 켜져 있어야 합니다.');
        return;
      }
      activeModules[mod.key] = nextState;
      renderModuleToggleList();
      saveAndApplyModules(true);
    });
    container.appendChild(row);
  });
}

function applyModulePreset(presetName) {
  if (presetName === 'all') {
    activeModules = { header: true, weather: true, weekly: true, calendar: true, fridge: true, ledger: false };
  } else if (presetName === 'fridge') {
    activeModules = { header: false, weather: false, weekly: false, calendar: false, fridge: true, ledger: false };
  } else if (presetName === 'morning') {
    activeModules = { header: true, weather: true, weekly: true, calendar: false, fridge: false, ledger: false };
  } else if (presetName === 'shopping') {
    activeModules = { header: false, weather: false, weekly: false, calendar: false, fridge: true, ledger: true };
  }
  renderModuleToggleList();
  saveAndApplyModules(false);
}
