/**
 * Google Apps Script 클라우드 동기화 & 대시보드 설정 모듈 (js/sync-settings.js)
 */

// =========================================================================
// Google Apps Script 클라우드 전체 동기화 (D-Day 타임스탬프 + 캘린더 필터 공유)
// =========================================================================
async function syncFromCloud(showFeedback = false) {
  const gasUrl = (appSettings.gasUrl || '').trim();
  if (!gasUrl) {
    if (showFeedback) {
      showToast(isOnlyFridgeActive()
        ? '설정에서 Apps Script URL을 넣으면 기기 간 동기화됩니다.'
        : '날씨를 새로고침했습니다. (일정은 샘플 모드)');
    }
    autoUpdateDailyRecipeIfNeeded();
    return;
  }

  try {
    const res = await fetch(`${gasUrl}?action=sync`, { method: 'GET' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();

    let settingsChanged = false;
    let weatherLocChanged = false;
    let calendarNeedRender = false;

    if (Array.isArray(data.calendarEvents)) {
      remoteCalendarEvents = data.calendarEvents;
      isRemoteSynced = true;
      saveJSON(STORAGE_KEYS.CAL_EVENTS, remoteCalendarEvents);
      calendarNeedRender = true;
    }
    if (Array.isArray(data.fridgeItems)) {
      fridgeItems = data.fridgeItems.map(normalizeFridgeItem).filter(Boolean);
      saveJSON(STORAGE_KEYS.FRIDGE, fridgeItems);
      renderFridgeList();
    }
    if (Array.isArray(data.fridgeHistory)) {
      fridgeHistory = data.fridgeHistory.map(normalizeFridgeItem).filter(Boolean);
      saveJSON(STORAGE_KEYS.FRIDGE_HISTORY, fridgeHistory);
      updateFridgeHistoryControls();
    }

    // D-Day 동기화: 클라우드에 D-Day가 있으면 로컬과 비교해 최신 데이터 반영
    if (Array.isArray(data.ddays)) {
      const remoteDdayTs = Number(data.ddaysUpdatedAt || 0);
      const localDdayTs = Number(appSettings.ddaysUpdatedAt || 0);
      if (remoteDdayTs > 0 && localDdayTs > remoteDdayTs) {
        // 이 기기에서 더 최근에 D-Day를 바꾼 경우 클라우드로 밀어올림
        pushSharedStateToCloud({ ddays: appSettings.ddays, ddaysUpdatedAt: localDdayTs });
      } else {
        appSettings.ddays = data.ddays;
        appSettings.ddaysUpdatedAt = remoteDdayTs || Date.now();
        settingsChanged = true;
        calendarNeedRender = true;
      }
    } else if (Array.isArray(appSettings.ddays) && appSettings.ddays.length > 0) {
      // 클라우드가 비어 있고 로컬에 D-Day가 있으면 클라우드로 업로드
      if (!appSettings.ddaysUpdatedAt) appSettings.ddaysUpdatedAt = Date.now();
      pushSharedStateToCloud({ ddays: appSettings.ddays, ddaysUpdatedAt: appSettings.ddaysUpdatedAt });
    }

    if (data.calendarMapping && typeof data.calendarMapping === 'object') {
      appSettings.calendarMapping = Object.assign(deepClone(DEFAULT_SETTINGS.calendarMapping), data.calendarMapping);
      settingsChanged = true;
      calendarNeedRender = true;
    }
    if (Array.isArray(data.selectedCalendars)) {
      appSettings.selectedCalendars = data.selectedCalendars;
      settingsChanged = true;
      calendarNeedRender = true;
    }
    if (data.weatherLocation && typeof data.weatherLocation.lat === 'number' && typeof data.weatherLocation.lon === 'number') {
      const curLoc = appSettings.weatherLocation || {};
      if (curLoc.name !== data.weatherLocation.name || curLoc.lat !== data.weatherLocation.lat || curLoc.lon !== data.weatherLocation.lon) {
        weatherLocChanged = true;
      }
      appSettings.weatherLocation = data.weatherLocation;
      settingsChanged = true;
    }
    if (data.calendarMemos && typeof data.calendarMemos === 'object') {
      calendarMemos = data.calendarMemos;
      saveJSON(STORAGE_KEYS.MEMOS, calendarMemos);
      calendarNeedRender = true;
    }
    if (data.recipeCache && data.recipeCache.data) {
      const remoteTs = new Date(data.recipeCache.updatedAt || 0).getTime();
      const localTs = new Date(recipeCache?.updatedAt || 0).getTime();
      if (!recipeCache || !recipeCache.data || remoteTs >= localTs) {
        recipeCache = data.recipeCache;
        saveJSON(STORAGE_KEYS.RECIPE_CACHE, recipeCache);
        updateRecipeButtonPreview();
      }
    }

    if (settingsChanged) {
      saveJSON(STORAGE_KEYS.SETTINGS, appSettings);
      renderDDays();
    }
    if (calendarNeedRender) {
      renderWeeklySchedule();
      renderCalendar();
    }
    if (weatherLocChanged) {
      fetchWeather(false);
    }

    const isCloudSharedEmpty =
      data.ddays === null &&
      data.calendarMemos === null &&
      data.weatherLocation === null &&
      data.calendarMapping === null;
    if (isCloudSharedEmpty) {
      pushSharedStateToCloud({
        ddays: appSettings.ddays || [],
        ddaysUpdatedAt: appSettings.ddaysUpdatedAt || Date.now(),
        calendarMemos: calendarMemos || {},
        weatherLocation: appSettings.weatherLocation,
        calendarMapping: appSettings.calendarMapping,
        selectedCalendars: appSettings.selectedCalendars,
        recipeCache: recipeCache || null,
      });
    }

    if (showFeedback) {
      showToast(isOnlyFridgeActive()
        ? '냉장고·추천 요리를 최신으로 동기화했습니다.'
        : '날씨·일정·D-Day·냉장고를 모두 동기화했습니다.');
    }

    autoUpdateDailyRecipeIfNeeded();
  } catch (err) {
    if (showFeedback) {
      showToast('클라우드 동기화 실패: Apps Script URL을 확인해 주세요.');
    }
    autoUpdateDailyRecipeIfNeeded();
  }
}

async function pushFridgeToCloud() {
  const gasUrl = (appSettings.gasUrl || '').trim();
  if (!gasUrl) return;
  try {
    await fetch(gasUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({
        action: 'saveFridge',
        items: fridgeItems,
        history: fridgeHistory,
      }),
    });
  } catch (err) {}
}

async function pushSharedStateToCloud(partialState) {
  const gasUrl = (appSettings.gasUrl || '').trim();
  if (!gasUrl || !partialState) return;
  try {
    await fetch(gasUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(Object.assign({ action: 'saveSharedState' }, partialState)),
    });
  } catch (err) {}
}

// =========================================================================
// 설정 모달, Apps Script 코드 템플릿 및 저장
// =========================================================================
const APPS_SCRIPT_TEMPLATE = `// Google Apps Script (script.google.com)에 붙여넣고 '웹 앱(모든 사용자 액세스)'으로 배포하세요.
// - 자동 분할 저장(Chunking) 적용: 9KB 용량 제한 없이 수백 개 이상의 일정·냉장고·소비기록·D-Day·메모·AI추천 저장
// - 기기 간 공유: 통합 일정, 캘린더 선택, 냉장고 재료, 소비 기록, D-Day, 대시보드 메모, 날씨 지역, 일일 AI 추천 요리

function setChunkedProp(props, key, obj) {
  const str = JSON.stringify(obj);
  const chunkSize = 7500;
  const oldCount = Number(props.getProperty(key + '__chunks') || 0);
  const newCount = Math.ceil(str.length / chunkSize);
  const toSet = {};
  toSet[key + '__chunks'] = String(newCount);
  for (let i = 0; i < newCount; i++) {
    toSet[key + '__' + i] = str.slice(i * chunkSize, (i + 1) * chunkSize);
  }
  props.setProperties(toSet, false);
  props.deleteProperty(key);
  for (let i = newCount; i < oldCount; i++) {
    props.deleteProperty(key + '__' + i);
  }
}

function getChunkedProp(props, key) {
  const countRaw = props.getProperty(key + '__chunks');
  if (countRaw !== null) {
    const count = Number(countRaw);
    let str = '';
    for (let i = 0; i < count; i++) {
      str += (props.getProperty(key + '__' + i) || '');
    }
    return str ? JSON.parse(str) : null;
  }
  const legacy = props.getProperty(key);
  return legacy ? JSON.parse(legacy) : null;
}

function doGet(e) {
  const props = PropertiesService.getScriptProperties();

  let events = getChunkedProp(props, 'SYNCED_CAL_EVENTS');
  if (!Array.isArray(events)) {
    events = [];
    const now = new Date();
    const start = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const end = new Date(now.getFullYear(), now.getMonth() + 2, 0);
    CalendarApp.getAllCalendars().forEach(cal => {
      const calName = cal.getName();
      cal.getEvents(start, end).forEach(ev => {
        const s = ev.getStartTime();
        const date = Utilities.formatDate(s, 'Asia/Seoul', 'yyyy-MM-dd');
        const time = ev.isAllDayEvent() ? '' : Utilities.formatDate(s, 'Asia/Seoul', 'HH:mm');
        events.push({ date, time, title: ev.getTitle(), calendarName: calName });
      });
    });
  }

  const payload = {
    calendarEvents: events,
    fridgeItems: getChunkedProp(props, 'FRIDGE_ITEMS'),
    fridgeHistory: getChunkedProp(props, 'FRIDGE_HISTORY'),
    ddays: getChunkedProp(props, 'SHARED_DDAYS'),
    ddaysUpdatedAt: Number(props.getProperty('SHARED_DDAYS_UPDATED_AT') || 0),
    calendarMemos: getChunkedProp(props, 'SHARED_MEMOS'),
    weatherLocation: getChunkedProp(props, 'SHARED_WEATHER_LOC'),
    calendarMapping: getChunkedProp(props, 'SHARED_CAL_MAPPING'),
    selectedCalendars: getChunkedProp(props, 'SHARED_SELECTED_CALS'),
    recipeCache: getChunkedProp(props, 'SHARED_RECIPE_CACHE'),
  };

  return ContentService.createTextOutput(JSON.stringify(payload))
    .setMimeType(ContentService.MimeType.JSON);
}

function doPost(e) {
  const raw = (e.postData && e.postData.contents) ? e.postData.contents : '';
  const props = PropertiesService.getScriptProperties();

  if (raw.indexOf('CALSYNC') === 0) {
    const lines = raw.split(/\\r?\\n/).slice(1);
    const parsed = [];
    lines.forEach(line => {
      if (!line.trim()) return;
      const parts = line.split('|');
      if (parts.length < 5) return;
      const date = parts[0].trim();
      const rawTime = parts[1].trim();
      const allDayFlag = parts[2].trim().toLowerCase();
      const isAllDay = (allDayFlag === 'yes' || allDayFlag === 'true' || allDayFlag === '1' || allDayFlag === '예');
      const calendarName = parts[3].trim();
      const title = parts.slice(4).join('|').trim();
      if (date && title) {
        parsed.push({ date, time: isAllDay ? '' : rawTime, calendarName, title });
      }
    });
    setChunkedProp(props, 'SYNCED_CAL_EVENTS', parsed);
    return ContentService.createTextOutput(JSON.stringify({ ok: true, count: parsed.length }))
      .setMimeType(ContentService.MimeType.JSON);
  }

  try {
    const body = JSON.parse(raw);
    if (body.action === 'saveFridge') {
      setChunkedProp(props, 'FRIDGE_ITEMS', body.items || []);
      if (Array.isArray(body.history)) {
        setChunkedProp(props, 'FRIDGE_HISTORY', body.history.slice(0, 120));
      }
      return ContentService.createTextOutput(JSON.stringify({ ok: true }))
        .setMimeType(ContentService.MimeType.JSON);
    }
    if (body.action === 'saveSharedState') {
      if (Array.isArray(body.ddays)) {
        setChunkedProp(props, 'SHARED_DDAYS', body.ddays);
        props.setProperty('SHARED_DDAYS_UPDATED_AT', String(body.ddaysUpdatedAt || Date.now()));
      }
      if (body.calendarMemos && typeof body.calendarMemos === 'object') {
        setChunkedProp(props, 'SHARED_MEMOS', body.calendarMemos);
      }
      if (body.weatherLocation && typeof body.weatherLocation === 'object') {
        setChunkedProp(props, 'SHARED_WEATHER_LOC', body.weatherLocation);
      }
      if (body.calendarMapping && typeof body.calendarMapping === 'object') {
        setChunkedProp(props, 'SHARED_CAL_MAPPING', body.calendarMapping);
      }
      if (body.selectedCalendars === null) {
        props.deleteProperty('SHARED_SELECTED_CALS');
        const oldChunks = Number(props.getProperty('SHARED_SELECTED_CALS__chunks') || 0);
        props.deleteProperty('SHARED_SELECTED_CALS__chunks');
        for (let i = 0; i < oldChunks; i++) props.deleteProperty('SHARED_SELECTED_CALS__' + i);
      } else if (Array.isArray(body.selectedCalendars)) {
        setChunkedProp(props, 'SHARED_SELECTED_CALS', body.selectedCalendars);
      }
      if (body.recipeCache && typeof body.recipeCache === 'object') {
        setChunkedProp(props, 'SHARED_RECIPE_CACHE', body.recipeCache);
      }
      return ContentService.createTextOutput(JSON.stringify({ ok: true }))
        .setMimeType(ContentService.MimeType.JSON);
    }
    if (body.action === 'syncCalendar' && Array.isArray(body.events)) {
      setChunkedProp(props, 'SYNCED_CAL_EVENTS', body.events);
      return ContentService.createTextOutput(JSON.stringify({ ok: true, count: body.events.length }))
        .setMimeType(ContentService.MimeType.JSON);
    }
  } catch (err) {}

  return ContentService.createTextOutput(JSON.stringify({ ok: false }))
    .setMimeType(ContentService.MimeType.JSON);
}`;

function copyTextToClipboard(text, successMsg = 'Apps Script 중계 코드가 클립보드에 복사되었습니다!') {
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.style.position = 'fixed';
  ta.style.opacity = '0';
  document.body.appendChild(ta);
  ta.select();
  try {
    document.execCommand('copy');
    showToast(successMsg);
  } catch (e) {
    showToast('복사에 실패했습니다.');
  }
  document.body.removeChild(ta);
}

function renderSettingsCalendarSelector() {
  const container = document.getElementById('settings-calendar-selector');
  if (!container) return;
  const calNames = getDiscoveredCalendarNames();

  if (calNames.length === 0) {
    container.innerHTML = `<span class="text-xs text-[#7A6E65] py-1">아직 동기화된 캘린더가 없습니다. 단축어로 일정을 동기화하면 여기에 캘린더 목록이 자동으로 나타납니다.</span>`;
    return;
  }

  container.innerHTML = '';
  calNames.forEach((calName) => {
    const isChecked = isCalendarAllowed(calName);
    const owner = classifyCalendarOwner(calName);
    const ownerMeta = OWNER_META[owner] || OWNER_META.joint;

    const label = document.createElement('label');
    label.className = `cursor-pointer inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-xs font-semibold transition select-none ${
      isChecked
        ? 'bg-[#8B6B4F]/12 border-[#8B6B4F]/40 text-[#2E2620]'
        : 'bg-[#F5F1EB]/60 border-[#E6DFD5] text-[#7A6E65] opacity-65'
    }`;
    label.innerHTML = `
      <input type="checkbox" class="cal-sync-checkbox accent-[#8B6B4F] w-3.5 h-3.5" value="${escapeHTML(calName)}" ${isChecked ? 'checked' : ''} />
      <span class="w-2 h-2 rounded-full ${ownerMeta.dotClass}"></span>
      <span>${escapeHTML(calName)}</span>
    `;
    const cb = label.querySelector('input');
    cb.addEventListener('change', () => {
      if (cb.checked) {
        label.className = 'cursor-pointer inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-xs font-semibold transition select-none bg-[#8B6B4F]/12 border-[#8B6B4F]/40 text-[#2E2620]';
      } else {
        label.className = 'cursor-pointer inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-xs font-semibold transition select-none bg-[#F5F1EB]/60 border-[#E6DFD5] text-[#7A6E65] opacity-65';
      }
    });
    container.appendChild(label);
  });
}

function openSettingsModal() {
  const activeNames = MODULE_DEFINITIONS.filter((m) => activeModules[m.key]).map((m) => m.label.split(' ')[0]);
  const summaryEl = document.getElementById('settings-active-modules-summary');
  if (summaryEl) {
    summaryEl.textContent = `켜진 모듈: ${activeNames.join(', ')}`;
  }

  renderSettingsCalendarSelector();

  const mapping = appSettings.calendarMapping || DEFAULT_SETTINGS.calendarMapping;
  document.getElementById('input-map-joint').value = mapping.joint || '';
  document.getElementById('input-map-mine').value = mapping.mine || '';
  document.getElementById('input-map-wife').value = mapping.wife || '';

  const loc = appSettings.weatherLocation || DEFAULT_SETTINGS.weatherLocation;
  document.getElementById('select-weather-preset').value = '';
  document.getElementById('input-weather-name').value = loc.name || '';
  document.getElementById('input-weather-lat').value = loc.lat;
  document.getElementById('input-weather-lon').value = loc.lon;

  document.getElementById('input-gas-url').value = appSettings.gasUrl || '';
  document.getElementById('input-gemini-key').value = appSettings.geminiApiKey || '';

  renderSettingsDDayRows(appSettings.ddays || []);

  const modal = document.getElementById('settings-modal');
  modal.classList.remove('hidden');
  modal.classList.add('flex');
}

function closeSettingsModal() {
  const modal = document.getElementById('settings-modal');
  modal.classList.add('hidden');
  modal.classList.remove('flex');
}

function renderSettingsDDayRows(ddayList) {
  const container = document.getElementById('settings-ddays-list');
  container.innerHTML = '';
  ddayList.forEach((item) => {
    container.appendChild(createDDayRowElement(item));
  });
}

function createDDayRowElement(item = { title: '', date: formatDateKey(new Date()), mode: 'countdown' }) {
  const row = document.createElement('div');
  row.className = 'dday-row p-3 rounded-2xl bg-[#F5F1EB] border border-[#E6DFD5] grid grid-cols-12 gap-2 items-center';
  row.dataset.eventKey = item.eventKey || '';
  row.innerHTML = `
    <input type="text" placeholder="기념일 이름" value="${escapeHTML(item.title)}"
      class="dday-title col-span-4 bg-white border border-[#E6DFD5] rounded-xl px-2.5 py-2 text-sm focus:outline-none focus:border-[#8B6B4F]" />
    <input type="date" value="${escapeHTML(item.date)}"
      class="dday-date col-span-4 bg-white border border-[#E6DFD5] rounded-xl px-2 py-2 text-xs focus:outline-none focus:border-[#8B6B4F]" />
    <select class="dday-mode col-span-3 bg-white border border-[#E6DFD5] rounded-xl px-2 py-2 text-xs focus:outline-none focus:border-[#8B6B4F]">
      <option value="countdown" ${item.mode === 'countdown' ? 'selected' : ''}>D-Day</option>
      <option value="countup" ${item.mode === 'countup' ? 'selected' : ''}>+일수</option>
    </select>
    <button type="button" class="dday-remove col-span-1 text-[#C85A53] hover:bg-red-50 rounded-lg py-1.5 font-bold text-sm">✕</button>
  `;
  row.querySelector('.dday-remove').addEventListener('click', () => row.remove());
  return row;
}

async function saveSettingsFromModal() {
  const prevGasUrl = (appSettings.gasUrl || '').trim();

  // 선택된 캘린더 목록 저장
  const calCheckboxes = Array.from(document.querySelectorAll('#settings-calendar-selector .cal-sync-checkbox'));
  if (calCheckboxes.length > 0) {
    const checkedCals = calCheckboxes.filter((cb) => cb.checked).map((cb) => cb.value);
    appSettings.selectedCalendars = (checkedCals.length === calCheckboxes.length) ? null : checkedCals;
  }

  appSettings.calendarMapping = {
    joint: document.getElementById('input-map-joint').value.trim(),
    mine: document.getElementById('input-map-mine').value.trim(),
    wife: document.getElementById('input-map-wife').value.trim(),
  };

  const wName = document.getElementById('input-weather-name').value.trim() || '내 위치';
  const wLat = parseFloat(document.getElementById('input-weather-lat').value);
  const wLon = parseFloat(document.getElementById('input-weather-lon').value);
  if (!Number.isNaN(wLat) && !Number.isNaN(wLon)) {
    appSettings.weatherLocation = { name: wName, lat: wLat, lon: wLon };
  }

  appSettings.gasUrl = document.getElementById('input-gas-url').value.trim();
  appSettings.geminiApiKey = document.getElementById('input-gemini-key').value.trim();

  const newDDays = [];
  document.querySelectorAll('#settings-ddays-list .dday-row').forEach((row, i) => {
    const title = row.querySelector('.dday-title').value.trim();
    const date = row.querySelector('.dday-date').value;
    const mode = row.querySelector('.dday-mode').value;
    const eventKey = row.dataset.eventKey || '';
    if (title && date) {
      newDDays.push({ id: `d_${Date.now()}_${i}`, title, date, mode, eventKey });
    }
  });
  appSettings.ddays = newDDays;
  appSettings.ddaysUpdatedAt = Date.now();

  saveJSON(STORAGE_KEYS.SETTINGS, appSettings);
  closeSettingsModal();
  applyModulesLayout();
  renderDDays();
  renderWeeklySchedule();
  renderCalendar();
  fetchWeather(false);

  const isNewGasUrl = appSettings.gasUrl && appSettings.gasUrl !== prevGasUrl;
  if (isNewGasUrl) {
    showToast('설정이 저장되었습니다. 클라우드 데이터를 불러옵니다.');
    await syncFromCloud(false);
  } else {
    await pushSharedStateToCloud({
      ddays: appSettings.ddays,
      ddaysUpdatedAt: appSettings.ddaysUpdatedAt,
      weatherLocation: appSettings.weatherLocation,
      calendarMapping: appSettings.calendarMapping,
      selectedCalendars: appSettings.selectedCalendars,
    });
    showToast('설정이 저장되고 다른 기기와 동기화되었습니다.');
  }
}
