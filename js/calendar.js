/**
 * 일정 · D-Day · 월간 달력 · 메모 모듈 (js/calendar.js)
 */

function parseNameList(str) {
  return String(str || '')
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
}

function classifyCalendarOwner(calendarName) {
  const name = String(calendarName || '').trim().toLowerCase();
  if (!name) return 'joint';

  const mapping = appSettings.calendarMapping || DEFAULT_SETTINGS.calendarMapping;
  const jointList = parseNameList(mapping.joint);
  const wifeList = parseNameList(mapping.wife);
  const mineList = parseNameList(mapping.mine);

  if (wifeList.some((k) => name === k || name.includes(k))) return 'wife';
  if (jointList.some((k) => name === k || name.includes(k))) return 'joint';
  if (mineList.some((k) => name === k || name.includes(k))) return 'mine';

  if (name.includes('한울')) return 'wife';
  if (name.includes('가족') || name.includes('기념') || name.includes('💕')) return 'joint';
  return 'mine';
}

function getDiscoveredCalendarNames() {
  const source = isRemoteSynced ? remoteCalendarEvents : DEFAULT_SAMPLE_EVENTS;
  const set = new Set();
  (source || []).forEach((ev) => {
    const c = String(ev?.calendarName || '').trim();
    if (c) set.add(c);
  });
  if (Array.isArray(appSettings.selectedCalendars)) {
    appSettings.selectedCalendars.forEach((c) => {
      if (c) set.add(c);
    });
  }
  return Array.from(set);
}

function isCalendarAllowed(calendarName) {
  if (!Array.isArray(appSettings.selectedCalendars)) return true; // null이면 전체 표시
  const name = String(calendarName || '').trim();
  if (!name) return true;
  return appSettings.selectedCalendars.includes(name);
}

function getAllEventsMerged() {
  const source = isRemoteSynced ? remoteCalendarEvents : DEFAULT_SAMPLE_EVENTS;
  const list = [];

  (source || []).forEach((ev, idx) => {
    if (!ev || !ev.date || !ev.title) return;
    if (!isCalendarAllowed(ev.calendarName)) return;
    list.push({
      id: `cal_${idx}_${ev.date}`,
      date: ev.date,
      time: ev.time || '',
      title: String(ev.title).trim(),
      calendarName: ev.calendarName || '',
      owner: classifyCalendarOwner(ev.calendarName),
      isMemo: false,
    });
  });

  Object.keys(calendarMemos || {}).forEach((dateKey) => {
    const entry = normalizeMemoEntry(calendarMemos[dateKey]);
    if (!entry || !entry.text.trim()) return;
    list.push({
      id: `memo_${dateKey}`,
      date: dateKey,
      time: '',
      title: entry.text.trim(),
      calendarName: '대시보드 메모',
      owner: entry.owner,
      isMemo: true,
    });
  });

  list.sort((a, b) => {
    if (a.date !== b.date) return a.date.localeCompare(b.date);
    if (!a.time && b.time) return -1;
    if (a.time && !b.time) return 1;
    return (a.time || '').localeCompare(b.time || '');
  });

  return list;
}

function getEventDDayKey(title, date) {
  return `${String(date || '').trim()}::${String(title || '').trim()}`;
}

function findDDayIndexForEvent(title, date) {
  const key = getEventDDayKey(title, date);
  return (appSettings.ddays || []).findIndex(
    (d) => (d.eventKey && d.eventKey === key) || (d.title === title && d.date === date)
  );
}

function toggleEventDDay(ev) {
  if (!ev || !ev.title || !ev.date) return;
  if (!Array.isArray(appSettings.ddays)) appSettings.ddays = [];

  const existingIdx = findDDayIndexForEvent(ev.title, ev.date);
  if (existingIdx >= 0) {
    const removed = appSettings.ddays.splice(existingIdx, 1)[0];
    appSettings.ddaysUpdatedAt = Date.now();
    saveJSON(STORAGE_KEYS.SETTINGS, appSettings);
    pushSharedStateToCloud({ ddays: appSettings.ddays, ddaysUpdatedAt: appSettings.ddaysUpdatedAt });
    renderDDays();
    renderWeeklySchedule();
    renderCalendar();
    renderDDayPickerList();
    showToast(`'${removed.title}' D-Day 고정을 해제했습니다.`);
  } else {
    appSettings.ddays.push({
      id: `d_ev_${Date.now()}`,
      title: ev.title,
      date: ev.date,
      mode: 'countdown',
      eventKey: getEventDDayKey(ev.title, ev.date),
    });
    appSettings.ddaysUpdatedAt = Date.now();
    saveJSON(STORAGE_KEYS.SETTINGS, appSettings);
    pushSharedStateToCloud({ ddays: appSettings.ddays, ddaysUpdatedAt: appSettings.ddaysUpdatedAt });
    renderDDays();
    renderWeeklySchedule();
    renderCalendar();
    renderDDayPickerList();
    showToast(`'${ev.title}' 일정을 상단 D-Day에 고정했습니다!`);
  }
}

function renderDDays() {
  const container = document.getElementById('dday-container');
  if (!container) return;
  container.innerHTML = '';

  const today = new Date();
  const todayStart = new Date(today.getFullYear(), today.getMonth(), today.getDate());

  const enriched = (appSettings.ddays || [])
    .filter((item) => item && item.title && item.date)
    .map((item) => {
      const target = parseDateKey(item.date);
      const diffDays = Math.round((target - todayStart) / 86400000);
      let group = 0;
      let sortVal = diffDays;
      if (item.mode === 'countup') {
        group = 1;
        sortVal = -diffDays;
      } else if (diffDays < 0) {
        group = 2;
        sortVal = Math.abs(diffDays);
      }
      return { item, target, diffDays, group, sortVal };
    })
    .sort((a, b) => {
      if (a.group !== b.group) return a.group - b.group;
      return a.sortVal - b.sortVal;
    });

  enriched.forEach(({ item, target, diffDays }) => {
    let badgeLabel = '';
    let badgeColor = 'bg-[#F5F1EB] text-[#8B6B4F] border-[#E6DFD5]';

    if (item.mode === 'countup') {
      const elapsed = Math.floor((todayStart - target) / 86400000) + 1;
      badgeLabel = elapsed > 0 ? `+${elapsed}일` : `D${elapsed - 1}`;
    } else {
      if (diffDays === 0) {
        badgeLabel = 'D-DAY';
        badgeColor = 'bg-[#C85A53] text-white border-[#C85A53]';
      } else if (diffDays > 0) {
        badgeLabel = `D-${diffDays}`;
        if (diffDays <= 3) badgeColor = 'bg-[#C85A53]/15 text-[#C85A53] border-[#C85A53]/30';
      } else {
        badgeLabel = `D+${Math.abs(diffDays)}`;
        badgeColor = 'bg-[#F5F1EB] text-[#7A6E65] border-[#E6DFD5]';
      }
    }

    const pill = document.createElement('button');
    pill.type = 'button';
    pill.title = `${item.title} (${item.date}) — 눌러서 D-Day 설정 열기`;
    pill.className = `inline-flex items-center gap-1.5 px-2.5 py-1 rounded-2xl border text-xs font-bold transition active:scale-95 ${badgeColor}`;
    pill.innerHTML = `
      <span class="max-w-[110px] truncate">${escapeHTML(item.title)}</span>
      <span class="tabular-nums opacity-95">${badgeLabel}</span>
    `;
    pill.addEventListener('click', openDDayPickerModal);
    container.appendChild(pill);
  });
}

function openDDayPickerModal() {
  document.getElementById('dday-picker-search').value = '';
  updateDDayPickerTabStyles();
  renderDDayPickerList();
  const modal = document.getElementById('dday-picker-modal');
  modal.classList.remove('hidden');
  modal.classList.add('flex');
}

function closeDDayPickerModal() {
  const modal = document.getElementById('dday-picker-modal');
  modal.classList.add('hidden');
  modal.classList.remove('flex');
  const settingsModal = document.getElementById('settings-modal');
  if (settingsModal && !settingsModal.classList.contains('hidden')) {
    renderSettingsDDayRows(appSettings.ddays || []);
  }
}

function updateDDayPickerTabStyles() {
  const upBtn = document.getElementById('dday-picker-tab-upcoming');
  const allBtn = document.getElementById('dday-picker-tab-all');
  if (!ddayPickerShowAll) {
    upBtn.className = 'px-2.5 py-1.5 rounded-lg bg-white text-[#2E2620] shadow-sm transition';
    allBtn.className = 'px-2.5 py-1.5 rounded-lg text-[#7A6E65] hover:text-[#2E2620] transition';
  } else {
    allBtn.className = 'px-2.5 py-1.5 rounded-lg bg-white text-[#2E2620] shadow-sm transition';
    upBtn.className = 'px-2.5 py-1.5 rounded-lg text-[#7A6E65] hover:text-[#2E2620] transition';
  }
}

function renderDDayPickerList() {
  const listEl = document.getElementById('dday-picker-list');
  const countEl = document.getElementById('dday-picker-count');
  const query = (document.getElementById('dday-picker-search').value || '').trim().toLowerCase();
  if (!listEl) return;

  const todayKey = formatDateKey(new Date());
  const todayStart = parseDateKey(todayKey);
  const events = getAllEventsMerged().filter((ev) => {
    if (!ddayPickerShowAll && ev.date < todayKey) return false;
    if (query) {
      const hay = `${ev.title} ${ev.calendarName} ${ev.date}`.toLowerCase();
      if (!hay.includes(query)) return false;
    }
    return true;
  });

  countEl.textContent = `현재 상단 D-Day ${(appSettings.ddays || []).length}개 고정됨`;

  if (events.length === 0) {
    listEl.innerHTML = `<div class="py-10 text-center text-xs text-[#7A6E65]">조건에 맞는 등록된 일정이 없습니다.</div>`;
    return;
  }

  listEl.innerHTML = '';
  events.forEach((ev) => {
    const isPinned = findDDayIndexForEvent(ev.title, ev.date) >= 0;
    const ownerMeta = OWNER_META[ev.owner] || OWNER_META.joint;
    const diffDays = Math.round((parseDateKey(ev.date) - todayStart) / 86400000);
    const dText = diffDays === 0 ? 'D-DAY' : diffDays > 0 ? `D-${diffDays}` : `D+${Math.abs(diffDays)}`;

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `w-full text-left p-3 rounded-2xl border transition flex items-center justify-between gap-2.5 ${
      isPinned
        ? 'bg-[#8B6B4F]/10 border-[#8B6B4F]/40'
        : 'bg-[#F5F1EB]/70 border-[#E6DFD5] hover:bg-[#F5F1EB]'
    }`;
    btn.innerHTML = `
      <div class="min-w-0 flex-1">
        <div class="flex items-center gap-1.5 flex-wrap">
          <span class="w-2 h-2 rounded-full ${ownerMeta.dotClass} shrink-0"></span>
          <span class="text-xs font-bold text-[#2E2620] truncate">${escapeHTML(ev.title)}</span>
          <span class="text-[10px] font-semibold px-1.5 py-0.5 rounded-md bg-white border border-[#E6DFD5] text-[#7A6E65]">${escapeHTML(ev.calendarName || ownerMeta.label)}</span>
        </div>
        <div class="text-[11px] text-[#7A6E65] mt-1 tabular-nums">
          ${ev.date} (${WEEKDAYS_SHORT[parseDateKey(ev.date).getDay()]})${ev.time ? ` · ${ev.time}` : ''} · <strong class="text-[#8B6B4F]">${dText}</strong>
        </div>
      </div>
      <span class="shrink-0 px-2.5 py-1.5 rounded-xl text-[11px] font-bold ${
        isPinned ? 'bg-[#8B6B4F] text-white' : 'bg-white text-[#8B6B4F] border border-[#E6DFD5]'
      }">
        ${isPinned ? '📌 고정됨' : '+ 고정'}
      </span>
    `;
    btn.addEventListener('click', () => toggleEventDDay(ev));
    listEl.appendChild(btn);
  });
}

function getRelativeDayMeta(diffDays, dateObj) {
  const dateStr = `${dateObj.getMonth() + 1}/${dateObj.getDate()}(${WEEKDAYS_SHORT[dateObj.getDay()]})`;
  if (diffDays === 0) {
    return {
      primary: '오늘',
      sub: dateStr,
      cardCls: 'bg-[#8B6B4F]/[0.09] border-[#8B6B4F]/40',
      badgeCls: 'bg-[#8B6B4F] text-white',
    };
  }
  if (diffDays === 1) {
    return {
      primary: '내일',
      sub: `D-1 · ${dateStr}`,
      cardCls: 'bg-[#4A6B53]/[0.07] border-[#4A6B53]/30',
      badgeCls: 'bg-[#4A6B53] text-white',
    };
  }
  if (diffDays === 2) {
    return {
      primary: '모레',
      sub: `D-2 · ${dateStr}`,
      cardCls: 'bg-[#527A9E]/[0.06] border-[#527A9E]/25',
      badgeCls: 'bg-[#527A9E] text-white',
    };
  }
  return {
    primary: `${diffDays}일 뒤`,
    sub: dateStr,
    cardCls: 'bg-[#F5F1EB]/75 border-[#E6DFD5]',
    badgeCls: 'bg-white text-[#8B6B4F] border border-[#E6DFD5]',
  };
}

function renderWeeklySchedule() {
  const today = new Date();
  const startKey = formatDateKey(today);
  const todayStart = parseDateKey(startKey);
  const endDate = new Date(today.getFullYear(), today.getMonth(), today.getDate() + weeklyRangeDays - 1);
  const endKey = formatDateKey(endDate);

  const rangeEl = document.getElementById('weekly-range-text');
  if (rangeEl) {
    rangeEl.textContent = `${formatShortDateLabel(today)} ~ ${formatShortDateLabel(endDate)}`;
  }

  const syncBadge = document.getElementById('weekly-sync-badge');
  if (syncBadge) {
    if (isRemoteSynced) {
      const totalCals = getDiscoveredCalendarNames().length;
      const activeCals = Array.isArray(appSettings.selectedCalendars) ? appSettings.selectedCalendars.length : totalCals;
      syncBadge.textContent = (Array.isArray(appSettings.selectedCalendars) && totalCals > 0)
        ? `캘린더 ${activeCals}/${totalCals}개 선택됨`
        : '캘린더 연동됨';
      syncBadge.className = 'text-[11px] font-semibold px-2 py-0.5 rounded-full bg-[#4A6B53]/12 text-[#4A6B53] border border-[#4A6B53]/25';
    } else {
      syncBadge.textContent = '샘플 미리보기';
      syncBadge.className = 'text-[11px] font-semibold px-2 py-0.5 rounded-full bg-[#F5F1EB] text-[#7A6E65] border border-[#E6DFD5]';
    }
  }

  const allInRange = getAllEventsMerged().filter((ev) => ev.date >= startKey && ev.date <= endKey);
  const counts = { joint: 0, mine: 0, wife: 0 };
  allInRange.forEach((ev) => {
    if (counts[ev.owner] !== undefined) counts[ev.owner]++;
  });
  ['joint', 'mine', 'wife'].forEach((o) => {
    const el = document.getElementById(`weekly-chip-count-${o}`);
    if (el) el.textContent = String(counts[o]);
  });

  const filtersRow = document.getElementById('weekly-owner-filters');
  const boardEl = document.getElementById('weekly-board-container');
  if (!boardEl) return;

  if (weeklyViewMode === 'timeline') {
    if (filtersRow) filtersRow.classList.remove('hidden');
    boardEl.className = 'space-y-2.5';
    boardEl.innerHTML = '';

    const filtered = weeklyOwnerFilter === 'all'
      ? allInRange
      : allInRange.filter((ev) => ev.owner === weeklyOwnerFilter);

    const byDate = {};
    filtered.forEach((ev) => {
      if (!byDate[ev.date]) byDate[ev.date] = [];
      byDate[ev.date].push(ev);
    });

    const daysToRender = [];
    for (let offset = 0; offset < weeklyRangeDays; offset++) {
      const dKey = addDaysStr(offset, todayStart);
      const dayEvs = byDate[dKey] || [];
      if (offset <= 1 || dayEvs.length > 0) {
        daysToRender.push({ offset, dKey, dateObj: parseDateKey(dKey), events: dayEvs });
      }
    }

    daysToRender.forEach(({ offset, dKey, dateObj, events }) => {
      const rel = getRelativeDayMeta(offset, dateObj);
      const block = document.createElement('div');
      block.className = `rounded-2xl border p-3.5 transition ${rel.cardCls}`;

      block.innerHTML = `
        <div class="flex items-center justify-between gap-2 ${events.length > 0 ? 'mb-2.5' : ''}">
          <div class="flex items-center gap-2">
            <span class="px-2.5 py-1 rounded-xl text-xs sm:text-sm font-extrabold tracking-tight ${rel.badgeCls}">${rel.primary}</span>
            <span class="text-xs sm:text-sm font-bold text-[#7A6E65] tabular-nums">${rel.sub}</span>
          </div>
          <button type="button" class="btn-day-add-memo text-[11px] font-semibold text-[#8B6B4F] hover:underline">+ 메모</button>
        </div>
      `;
      block.querySelector('.btn-day-add-memo').addEventListener('click', () => openMemoModal(dKey));

      if (events.length === 0) {
        const empty = document.createElement('p');
        empty.className = 'text-xs sm:text-sm font-medium text-[#7A6E65]/80 mt-2 pl-1';
        empty.textContent = offset === 0 ? '오늘 예정된 일정이 없습니다.' : '내일 예정된 일정이 없습니다.';
        block.appendChild(empty);
      } else {
        const listWrap = document.createElement('div');
        listWrap.className = 'space-y-2';
        events.forEach((ev) => {
          const meta = OWNER_META[ev.owner] || OWNER_META.joint;
          const isPinned = findDDayIndexForEvent(ev.title, ev.date) >= 0;
          const row = document.createElement('div');
          row.className = 'px-3 py-2.5 rounded-xl bg-white/95 border border-[#E6DFD5]/90 hover:border-[#8B6B4F]/45 transition cursor-pointer flex items-center justify-between gap-2.5';
          row.innerHTML = `
            <div class="flex items-center gap-2.5 min-w-0 flex-1">
              <span class="shrink-0 inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[11px] font-bold ${meta.softBgClass} ${meta.textClass} border ${meta.borderClass}">
                <span class="w-1.5 h-1.5 rounded-full ${meta.dotClass}"></span>
                <span>${meta.label}</span>
              </span>
              <div class="min-w-0 flex-1">
                <div class="text-sm sm:text-base font-bold text-[#2E2620] leading-snug break-words">${escapeHTML(ev.title)}</div>
              </div>
            </div>
            <div class="flex items-center gap-2 shrink-0">
              ${ev.time ? `<span class="text-xs sm:text-sm font-bold text-[#8B6B4F] tabular-nums">${escapeHTML(ev.time)}</span>` : `<span class="text-[11px] font-semibold text-[#7A6E65]">종일</span>`}
              <button type="button" class="btn-pin-dday px-2 py-1 rounded-lg text-[11px] font-bold transition ${
                isPinned
                  ? 'bg-[#8B6B4F] text-white'
                  : 'bg-[#F5F1EB] text-[#7A6E65] hover:bg-[#8B6B4F]/15 hover:text-[#8B6B4F]'
              }" title="상단 D-Day 고정/해제">
                ${isPinned ? '📌' : 'D-Day'}
              </button>
            </div>
          `;
          row.addEventListener('click', (e) => {
            if (e.target.closest('.btn-pin-dday')) return;
            selectedDateStr = ev.date;
            viewYear = dateObj.getFullYear();
            viewMonth = dateObj.getMonth();
            renderCalendar();
          });
          row.querySelector('.btn-pin-dday').addEventListener('click', (e) => {
            e.stopPropagation();
            toggleEventDDay(ev);
          });
          listWrap.appendChild(row);
        });
        block.appendChild(listWrap);
      }

      boardEl.appendChild(block);
    });
  } else {
    if (filtersRow) filtersRow.classList.add('hidden');
    boardEl.className = 'grid grid-cols-1 sm:grid-cols-3 gap-3';
    boardEl.innerHTML = '';

    const grouped = { joint: [], mine: [], wife: [] };
    allInRange.forEach((ev) => {
      if (grouped[ev.owner]) grouped[ev.owner].push(ev);
    });

    ['joint', 'mine', 'wife'].forEach((owner) => {
      const meta = OWNER_META[owner];
      const items = grouped[owner];
      const col = document.createElement('div');
      col.className = `rounded-2xl p-3 flex flex-col border ${meta.borderClass} ${meta.softBgClass}`;
      col.innerHTML = `
        <div class="flex items-center justify-between gap-1.5 pb-2 mb-2 border-b ${meta.borderClass}">
          <div class="flex items-center gap-1.5 min-w-0">
            <span class="w-2.5 h-2.5 rounded-full ${meta.dotClass} shrink-0"></span>
            <h3 class="text-sm font-bold text-[#2E2620] truncate">${meta.fullLabel}</h3>
            <span class="text-[11px] font-bold px-1.5 py-0.5 rounded-full bg-white/80 ${meta.textClass}">${items.length}</span>
          </div>
          <button type="button" class="btn-col-add w-6 h-6 rounded-lg bg-white/90 hover:bg-[#2E2620] hover:text-white ${meta.textClass} border ${meta.borderClass} text-xs font-bold flex items-center justify-center transition">+</button>
        </div>
        <div class="col-items space-y-2 max-h-64 overflow-y-auto pr-0.5"></div>
      `;
      col.querySelector('.btn-col-add').addEventListener('click', () => openMemoModal(startKey, owner));

      const listWrap = col.querySelector('.col-items');
      if (items.length === 0) {
        listWrap.innerHTML = `<div class="py-6 text-center text-xs text-[#7A6E65]/80">예정된 일정이 없어요</div>`;
      } else {
        items.forEach((ev) => {
          const evDate = parseDateKey(ev.date);
          const diff = Math.round((evDate - todayStart) / 86400000);
          const rel = getRelativeDayMeta(diff, evDate);
          const isPinned = findDDayIndexForEvent(ev.title, ev.date) >= 0;

          const card = document.createElement('div');
          card.className = 'p-2.5 rounded-xl bg-white/95 border border-[#E6DFD5]/80 hover:border-[#8B6B4F]/40 transition cursor-pointer flex items-start justify-between gap-2';
          card.innerHTML = `
            <div class="min-w-0 flex-1">
              <div class="flex items-center gap-1.5 flex-wrap">
                <span class="text-[11px] font-extrabold px-2 py-0.5 rounded-md ${rel.badgeCls}">${rel.primary}</span>
                <span class="text-[11px] font-semibold text-[#7A6E65] tabular-nums">${formatShortDateLabel(evDate)}${ev.time ? ` ${ev.time}` : ''}</span>
              </div>
              <div class="text-sm font-bold text-[#2E2620] mt-1 leading-snug break-words">${escapeHTML(ev.title)}</div>
            </div>
            <button type="button" class="btn-pin-dday shrink-0 px-1.5 py-1 rounded-lg text-[10px] font-bold transition ${
              isPinned ? 'bg-[#8B6B4F] text-white' : 'bg-[#F5F1EB] text-[#7A6E65] hover:bg-[#8B6B4F]/15 hover:text-[#8B6B4F]'
            }">
              ${isPinned ? '📌' : 'D-Day'}
            </button>
          `;
          card.addEventListener('click', (e) => {
            if (e.target.closest('.btn-pin-dday')) return;
            selectedDateStr = ev.date;
            viewYear = evDate.getFullYear();
            viewMonth = evDate.getMonth();
            renderCalendar();
          });
          card.querySelector('.btn-pin-dday').addEventListener('click', (e) => {
            e.stopPropagation();
            toggleEventDDay(ev);
          });
          listWrap.appendChild(card);
        });
      }
      boardEl.appendChild(col);
    });
  }
}

function renderCalendar() {
  const titleEl = document.getElementById('calendar-title');
  const gridEl = document.getElementById('calendar-grid');
  if (!titleEl || !gridEl) return;

  titleEl.textContent = `${viewYear}년 ${viewMonth + 1}월`;
  gridEl.innerHTML = '';

  const allEvents = getAllEventsMerged().filter((ev) =>
    currentCalendarFilter === 'all' ? true : ev.owner === currentCalendarFilter
  );
  const eventsByDate = {};
  allEvents.forEach((ev) => {
    if (!eventsByDate[ev.date]) eventsByDate[ev.date] = [];
    eventsByDate[ev.date].push(ev);
  });

  const firstDay = new Date(viewYear, viewMonth, 1).getDay();
  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
  const todayKey = formatDateKey(new Date());

  for (let i = 0; i < firstDay; i++) {
    const blank = document.createElement('div');
    blank.className = 'h-10 sm:h-11';
    gridEl.appendChild(blank);
  }

  for (let day = 1; day <= daysInMonth; day++) {
    const dateKey = `${viewYear}-${String(viewMonth + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    const dayOfWeek = new Date(viewYear, viewMonth, day).getDay();
    const isToday = dateKey === todayKey;
    const isSelected = dateKey === selectedDateStr;
    const dayEvents = eventsByDate[dateKey] || [];

    const ownersPresent = [];
    ['joint', 'mine', 'wife'].forEach((o) => {
      if (dayEvents.some((ev) => ev.owner === o)) ownersPresent.push(o);
    });

    let textColor = 'text-[#2E2620]';
    if (dayOfWeek === 0) textColor = 'text-[#C85A53]';
    else if (dayOfWeek === 6) textColor = 'text-[#527A9E]';

    let bgStyle = 'hover:bg-[#F5F1EB]';
    if (isSelected) {
      bgStyle = 'bg-[#8B6B4F] text-white shadow-sm';
      textColor = 'text-white';
    } else if (isToday) {
      bgStyle = 'bg-[#8B6B4F]/15 ring-1 ring-[#8B6B4F]/40 font-bold';
    }

    const dotsHtml = ownersPresent.map((o) =>
      `<span class="w-1.5 h-1.5 rounded-full ${isSelected ? 'bg-white/90' : OWNER_META[o].dotClass}"></span>`
    ).join('');

    const cell = document.createElement('button');
    cell.type = 'button';
    cell.className = `h-10 sm:h-11 rounded-2xl flex flex-col items-center justify-center gap-0.5 transition active:scale-95 ${bgStyle}`;
    cell.innerHTML = `
      <span class="text-xs sm:text-sm font-semibold leading-none ${textColor}">${day}</span>
      <div class="flex items-center justify-center gap-0.5 h-1.5">${dotsHtml}</div>
    `;
    cell.addEventListener('click', () => {
      selectedDateStr = dateKey;
      renderCalendar();
    });
    gridEl.appendChild(cell);
  }

  renderSelectedDateEvents(eventsByDate[selectedDateStr] || []);
}

function renderSelectedDateEvents(dayEvents) {
  const labelEl = document.getElementById('selected-date-label');
  const listEl = document.getElementById('selected-date-events');
  if (!labelEl || !listEl) return;

  const dObj = parseDateKey(selectedDateStr);
  labelEl.textContent = `${dObj.getMonth() + 1}월 ${dObj.getDate()}일 (${WEEKDAYS_SHORT[dObj.getDay()]}) 일정`;

  if (!dayEvents || dayEvents.length === 0) {
    listEl.innerHTML = `<p class="text-xs text-[#7A6E65]/80 py-1.5">등록된 일정이 없습니다.</p>`;
    return;
  }

  listEl.innerHTML = '';
  dayEvents.forEach((ev) => {
    const meta = OWNER_META[ev.owner] || OWNER_META.joint;
    const isPinned = findDDayIndexForEvent(ev.title, ev.date) >= 0;
    const row = document.createElement('div');
    row.className = 'flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl bg-[#F5F1EB]/80 border border-[#E6DFD5]';
    row.innerHTML = `
      <div class="flex items-center gap-1.5 min-w-0">
        <span class="w-2 h-2 rounded-full ${meta.dotClass} shrink-0"></span>
        ${ev.time ? `<span class="text-[11px] font-semibold text-[#7A6E65] tabular-nums shrink-0">${escapeHTML(ev.time)}</span>` : ''}
        <span class="text-xs font-semibold text-[#2E2620] truncate">${escapeHTML(ev.title)}</span>
      </div>
      <button type="button" class="btn-sel-pin shrink-0 px-1.5 py-0.5 rounded-lg text-[10px] font-bold ${
        isPinned ? 'bg-[#8B6B4F] text-white' : 'bg-white text-[#8B6B4F] border border-[#E6DFD5]'
      }">
        ${isPinned ? '📌' : 'D-Day'}
      </button>
    `;
    row.querySelector('.btn-sel-pin').addEventListener('click', () => toggleEventDDay(ev));
    listEl.appendChild(row);
  });
}

function loadMemoFieldsForDate(dateKey, forcedOwner = null) {
  const entry = normalizeMemoEntry(calendarMemos[dateKey]);
  document.getElementById('memo-textarea').value = entry ? entry.text : '';
  const targetOwner = forcedOwner || (entry ? entry.owner : 'joint');
  const radio = document.querySelector(`input[name="memo-owner"][value="${targetOwner}"]`);
  if (radio) radio.checked = true;
}

function openMemoModal(dateKey, forcedOwner = null) {
  document.getElementById('memo-date-input').value = dateKey || selectedDateStr;
  loadMemoFieldsForDate(dateKey || selectedDateStr, forcedOwner);
  const modal = document.getElementById('memo-modal');
  modal.classList.remove('hidden');
  modal.classList.add('flex');
}

function closeMemoModal() {
  const modal = document.getElementById('memo-modal');
  modal.classList.add('hidden');
  modal.classList.remove('flex');
}
