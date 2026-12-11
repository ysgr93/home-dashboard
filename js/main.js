/**
 * 앱 진입점 및 전체 이벤트 바인딩 모듈 (js/main.js)
 */

function init() {
  activeModules = resolveInitialModules();

  updateClock();
  setInterval(updateClock, 1000);

  renderDDays();
  renderWeeklySchedule();
  renderCalendar();
  applyModulesLayout();
  updateRecipeButtonPreview();
  setupCropPointerEvents();

  fetchWeather(false);
  setInterval(() => {
    fetchWeather(false);
    autoUpdateDailyRecipeIfNeeded();
  }, 1800000);

  syncFromCloud(false);
  setInterval(() => {
    if ((appSettings.gasUrl || '').trim()) {
      syncFromCloud(false);
    }
  }, 180000);

  // 토스트 액션 버튼
  document.getElementById('toast-action-btn').addEventListener('click', () => {
    const fn = currentToastAction;
    hideToast();
    if (typeof fn === 'function') fn();
  });

  // 상단 버튼 및 화면 모듈 커스텀 모달
  document.getElementById('btn-open-modules').addEventListener('click', openModuleModal);
  document.getElementById('btn-compact-modules').addEventListener('click', openModuleModal);
  document.getElementById('btn-settings-open-modules').addEventListener('click', () => {
    closeSettingsModal();
    openModuleModal();
  });
  document.getElementById('module-modal-close').addEventListener('click', closeModuleModal);
  document.getElementById('module-modal-done').addEventListener('click', closeModuleModal);
  document.querySelectorAll('[data-module-preset]').forEach((btn) => {
    btn.addEventListener('click', () => applyModulePreset(btn.dataset.modulePreset));
  });

  const copyModulesUrlHandler = () => {
    try {
      copyTextToClipboard(buildShareableModulesUrl(), '현재 모듈 조합 주소가 복사되었습니다!');
    } catch (e) {
      showToast('주소 복사에 실패했습니다.');
    }
  };
  document.getElementById('btn-copy-module-url').addEventListener('click', copyModulesUrlHandler);
  document.getElementById('btn-copy-fridge-url').addEventListener('click', copyModulesUrlHandler);

  document.getElementById('btn-compact-refresh').addEventListener('click', () => {
    if (activeModules.weather) fetchWeather(false);
    syncFromCloud(true);
  });
  document.getElementById('btn-compact-settings').addEventListener('click', openSettingsModal);
  document.getElementById('btn-settings').addEventListener('click', openSettingsModal);
  document.getElementById('btn-weather-loc').addEventListener('click', openSettingsModal);
  document.getElementById('btn-refresh').addEventListener('click', () => {
    fetchWeather(false);
    syncFromCloud(true);
  });
  document.getElementById('fridge-search-input').addEventListener('input', (e) => {
    fridgeSearchQuery = e.target.value;
    renderFridgeList();
  });
  document.getElementById('ledger-search-input').addEventListener('input', renderLedgerSection);
  document.getElementById('btn-export-ledger-csv').addEventListener('click', exportLedgerCSV);

  // 설정 모달 내 캘린더 전체 선택 / 해제 버튼
  document.getElementById('btn-cal-select-all').addEventListener('click', () => {
    document.querySelectorAll('#settings-calendar-selector .cal-sync-checkbox').forEach((cb) => {
      cb.checked = true;
      cb.dispatchEvent(new Event('change'));
    });
  });
  document.getElementById('btn-cal-select-none').addEventListener('click', () => {
    document.querySelectorAll('#settings-calendar-selector .cal-sync-checkbox').forEach((cb) => {
      cb.checked = false;
      cb.dispatchEvent(new Event('change'));
    });
  });

  // 주간 일정 7일/2주 전환, 날짜순/사람별 전환, 필터 칩 및 빠른 메모
  const btnRange7 = document.getElementById('btn-range-7');
  const btnRange14 = document.getElementById('btn-range-14');
  btnRange7.addEventListener('click', () => {
    weeklyRangeDays = 7;
    btnRange7.className = 'px-2.5 py-1 rounded-lg bg-white text-[#2E2620] shadow-sm transition';
    btnRange14.className = 'px-2.5 py-1 rounded-lg text-[#7A6E65] hover:text-[#2E2620] transition';
    renderWeeklySchedule();
  });
  btnRange14.addEventListener('click', () => {
    weeklyRangeDays = 14;
    btnRange14.className = 'px-2.5 py-1 rounded-lg bg-white text-[#2E2620] shadow-sm transition';
    btnRange7.className = 'px-2.5 py-1 rounded-lg text-[#7A6E65] hover:text-[#2E2620] transition';
    renderWeeklySchedule();
  });

  const btnViewTimeline = document.getElementById('btn-weekly-view-timeline');
  const btnViewOwner = document.getElementById('btn-weekly-view-owner');
  btnViewTimeline.addEventListener('click', () => {
    weeklyViewMode = 'timeline';
    btnViewTimeline.className = 'px-2.5 py-1 rounded-lg bg-white text-[#2E2620] shadow-sm transition';
    btnViewOwner.className = 'px-2.5 py-1 rounded-lg text-[#7A6E65] hover:text-[#2E2620] transition';
    renderWeeklySchedule();
  });
  btnViewOwner.addEventListener('click', () => {
    weeklyViewMode = 'owner';
    btnViewOwner.className = 'px-2.5 py-1 rounded-lg bg-white text-[#2E2620] shadow-sm transition';
    btnViewTimeline.className = 'px-2.5 py-1 rounded-lg text-[#7A6E65] hover:text-[#2E2620] transition';
    renderWeeklySchedule();
  });

  document.getElementById('btn-weekly-quick-memo').addEventListener('click', () => {
    openMemoModal(formatDateKey(new Date()));
  });

  document.querySelectorAll('.weekly-filter-chip').forEach((chip) => {
    chip.addEventListener('click', () => {
      weeklyOwnerFilter = chip.dataset.weeklyFilter;
      document.querySelectorAll('.weekly-filter-chip').forEach((c) => {
        const key = c.dataset.weeklyFilter;
        const active = key === weeklyOwnerFilter;
        if (key === 'all') {
          c.className = active
            ? 'weekly-filter-chip px-3 py-1.5 rounded-xl bg-[#2E2620] text-white transition'
            : 'weekly-filter-chip px-3 py-1.5 rounded-xl bg-[#F5F1EB] text-[#7A6E65] border border-[#E6DFD5] transition';
        } else if (key === 'joint') {
          c.className = active
            ? 'weekly-filter-chip px-3 py-1.5 rounded-xl bg-[#4A6B53] text-white transition flex items-center gap-1.5'
            : 'weekly-filter-chip px-3 py-1.5 rounded-xl bg-[#F5F1EB] text-[#4A6B53] border border-[#4A6B53]/25 hover:bg-[#4A6B53]/10 transition flex items-center gap-1.5';
        } else if (key === 'mine') {
          c.className = active
            ? 'weekly-filter-chip px-3 py-1.5 rounded-xl bg-[#527A9E] text-white transition flex items-center gap-1.5'
            : 'weekly-filter-chip px-3 py-1.5 rounded-xl bg-[#F5F1EB] text-[#527A9E] border border-[#527A9E]/25 hover:bg-[#527A9E]/10 transition flex items-center gap-1.5';
        } else if (key === 'wife') {
          c.className = active
            ? 'weekly-filter-chip px-3 py-1.5 rounded-xl bg-[#C86D67] text-white transition flex items-center gap-1.5'
            : 'weekly-filter-chip px-3 py-1.5 rounded-xl bg-[#F5F1EB] text-[#C86D67] border border-[#C86D67]/25 hover:bg-[#C86D67]/10 transition flex items-center gap-1.5';
        }
      });
      renderWeeklySchedule();
    });
  });

  // 일정에서 D-Day 선택 모달
  document.getElementById('btn-open-dday-picker').addEventListener('click', openDDayPickerModal);
  document.getElementById('btn-settings-pick-dday').addEventListener('click', openDDayPickerModal);
  document.getElementById('dday-picker-close').addEventListener('click', closeDDayPickerModal);
  document.getElementById('dday-picker-done').addEventListener('click', closeDDayPickerModal);
  document.getElementById('dday-picker-search').addEventListener('input', renderDDayPickerList);
  document.getElementById('dday-picker-tab-upcoming').addEventListener('click', () => {
    ddayPickerShowAll = false;
    updateDDayPickerTabStyles();
    renderDDayPickerList();
  });
  document.getElementById('dday-picker-tab-all').addEventListener('click', () => {
    ddayPickerShowAll = true;
    updateDDayPickerTabStyles();
    renderDDayPickerList();
  });

  // AI 추천 요리 모달
  document.getElementById('btn-open-recipe-modal').addEventListener('click', openRecipeModal);
  document.getElementById('recipe-modal-close').addEventListener('click', closeRecipeModal);
  document.getElementById('recipe-modal-done').addEventListener('click', closeRecipeModal);
  document.getElementById('btn-refresh-recipe').addEventListener('click', () => generateRecipeSuggestions(true, false));
  document.querySelectorAll('.recipe-theme-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      currentRecipeTheme = btn.dataset.theme;
      document.querySelectorAll('.recipe-theme-btn').forEach((b) => {
        b.className = 'recipe-theme-btn px-2.5 py-1.5 rounded-xl bg-[#F5F1EB] text-[#7A6E65] hover:text-[#2E2620] transition';
      });
      btn.className = 'recipe-theme-btn px-2.5 py-1.5 rounded-xl bg-[#4A6B53] text-white transition';
      generateRecipeSuggestions(false, false);
    });
  });

  // 날씨 프리셋 & 위치 감지
  document.getElementById('select-weather-preset').addEventListener('change', (e) => {
    const val = e.target.value;
    if (!val) return;
    const [name, lat, lon] = val.split('|');
    document.getElementById('input-weather-name').value = name;
    document.getElementById('input-weather-lat').value = lat;
    document.getElementById('input-weather-lon').value = lon;
  });

  document.getElementById('btn-detect-location').addEventListener('click', () => {
    if (!navigator.geolocation) {
      showToast('이 브라우저에서는 위치 감지를 지원하지 않습니다.');
      return;
    }
    showToast('현재 위치를 확인하고 있습니다...');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        document.getElementById('input-weather-lat').value = pos.coords.latitude.toFixed(4);
        document.getElementById('input-weather-lon').value = pos.coords.longitude.toFixed(4);
        if (!document.getElementById('input-weather-name').value.trim()) {
          document.getElementById('input-weather-name').value = '현재 위치';
        }
        showToast('현재 위치 좌표를 불러왔습니다. 저장을 눌러 적용하세요.');
      },
      () => showToast('위치 권한이 거부되었거나 확인할 수 없습니다. 지역을 직접 선택해 주세요.'),
      { timeout: 8000 }
    );
  });

  // 달력 필터 & 네비게이션
  document.querySelectorAll('.cal-filter-tab').forEach((tab) => {
    tab.addEventListener('click', () => {
      currentCalendarFilter = tab.dataset.calFilter;
      document.querySelectorAll('.cal-filter-tab').forEach((t) => {
        t.className = 'cal-filter-tab py-1 rounded-xl text-[#7A6E65] hover:text-[#2E2620] transition flex items-center justify-center gap-1';
      });
      tab.className = 'cal-filter-tab py-1 rounded-xl bg-white text-[#2E2620] shadow-sm transition flex items-center justify-center gap-1';
      renderCalendar();
    });
  });

  document.getElementById('cal-prev').addEventListener('click', () => {
    viewMonth--;
    if (viewMonth < 0) { viewMonth = 11; viewYear--; }
    renderCalendar();
  });
  document.getElementById('cal-next').addEventListener('click', () => {
    viewMonth++;
    if (viewMonth > 11) { viewMonth = 0; viewYear++; }
    renderCalendar();
  });
  document.getElementById('cal-today').addEventListener('click', () => {
    const now = new Date();
    viewYear = now.getFullYear();
    viewMonth = now.getMonth();
    selectedDateStr = formatDateKey(now);
    renderCalendar();
  });

  // 메모 모달
  document.getElementById('btn-open-memo').addEventListener('click', () => openMemoModal(selectedDateStr));
  document.getElementById('memo-modal-close').addEventListener('click', closeMemoModal);
  document.getElementById('memo-cancel-btn').addEventListener('click', closeMemoModal);
  document.getElementById('memo-date-input').addEventListener('change', (e) => {
    if (e.target.value) loadMemoFieldsForDate(e.target.value);
  });
  document.getElementById('memo-save-btn').addEventListener('click', () => {
    const targetDate = document.getElementById('memo-date-input').value || selectedDateStr;
    const text = document.getElementById('memo-textarea').value.trim();
    const owner = document.querySelector('input[name="memo-owner"]:checked')?.value || 'joint';
    if (text) calendarMemos[targetDate] = { text, owner };
    else delete calendarMemos[targetDate];
    selectedDateStr = targetDate;
    saveJSON(STORAGE_KEYS.MEMOS, calendarMemos);
    pushSharedStateToCloud({ calendarMemos });
    closeMemoModal();
    renderWeeklySchedule();
    renderCalendar();
    showToast('메모가 저장되고 기기 간 동기화되었습니다.');
  });
  document.getElementById('memo-delete-btn').addEventListener('click', () => {
    const targetDate = document.getElementById('memo-date-input').value || selectedDateStr;
    delete calendarMemos[targetDate];
    saveJSON(STORAGE_KEYS.MEMOS, calendarMemos);
    pushSharedStateToCloud({ calendarMemos });
    closeMemoModal();
    renderWeeklySchedule();
    renderCalendar();
    showToast('메모가 삭제되었습니다.');
  });

  // 냉장고 필터 탭
  document.querySelectorAll('.fridge-tab').forEach((tab) => {
    tab.addEventListener('click', () => {
      currentFridgeFilter = tab.dataset.filter;
      document.querySelectorAll('.fridge-tab').forEach((t) => {
        t.className = 'fridge-tab py-1 rounded-xl text-[#7A6E65] hover:text-[#2E2620] transition truncate';
      });
      tab.className = 'fridge-tab py-1 rounded-xl bg-white text-[#2E2620] shadow-sm transition truncate';
      renderFridgeList();
    });
  });

  // 소비 기록 · 가격 비교 · 빠른 되돌리기
  document.getElementById('btn-open-fridge-history').addEventListener('click', () => openFridgeHistoryModal('consumed'));
  document.getElementById('btn-quick-undo').addEventListener('click', () => {
    if (lastConsumedItemId) restoreFridgeItem(lastConsumedItemId);
  });
  document.getElementById('fridge-history-close').addEventListener('click', closeFridgeHistoryModal);
  document.getElementById('fridge-history-done').addEventListener('click', closeFridgeHistoryModal);
  document.getElementById('history-tab-consumed').addEventListener('click', () => {
    currentHistoryTab = 'consumed';
    updateHistoryTabStyles();
    renderFridgeHistoryModal();
  });
  document.getElementById('history-tab-compare').addEventListener('click', () => {
    currentHistoryTab = 'compare';
    updateHistoryTabStyles();
    renderFridgeHistoryModal();
  });
  document.getElementById('fridge-history-search').addEventListener('input', renderFridgeHistoryModal);

  // 냉장고 수동 등록/수정
  document.getElementById('btn-open-fridge-add').addEventListener('click', () => openFridgeModal(null));
  document.getElementById('fridge-modal-close').addEventListener('click', closeFridgeModal);
  document.getElementById('fridge-modal-cancel').addEventListener('click', closeFridgeModal);

  document.querySelectorAll('.quick-date-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const days = Number(btn.dataset.addDays);
      document.getElementById('fridge-input-expiry').value = addDaysStr(days);
    });
  });

  document.getElementById('fridge-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const editId = document.getElementById('fridge-edit-id').value;
    const name = document.getElementById('fridge-input-name').value.trim();
    const store = document.getElementById('fridge-input-store').value.trim();
    const priceRaw = document.getElementById('fridge-input-price').value.trim();
    const parsedPrice = priceRaw ? Number(priceRaw.replace(/[^0-9]/g, '')) : null;
    const price = (parsedPrice && !Number.isNaN(parsedPrice) && parsedPrice > 0) ? parsedPrice : null;
    const storage = document.getElementById('fridge-input-storage').value;
    const note = document.getElementById('fridge-input-note').value.trim();
    const expiryDate = document.getElementById('fridge-input-expiry').value;

    if (!name || !expiryDate) return;

    if (editId) {
      const target = fridgeItems.find((f) => f.id === editId);
      if (target) {
        target.name = name;
        target.store = store;
        target.price = price;
        target.storage = storage;
        target.note = note;
        target.expiryDate = expiryDate;
      }
      showToast(`'${name}' 정보가 수정되었습니다.`);
    } else {
      fridgeItems.push({
        id: `f_${Date.now()}`,
        name,
        store,
        price,
        storage,
        note,
        expiryDate,
        purchasedAt: formatDateKey(new Date()),
      });
      showToast(`'${name}' 냉장고에 등록되었습니다.`);
    }

    saveJSON(STORAGE_KEYS.FRIDGE, fridgeItems);
    closeFridgeModal();
    renderFridgeList();
    pushFridgeToCloud();
  });

  // AI 사진 인식 & 1단계 영역 자르기
  document.getElementById('fridge-photo-input').addEventListener('change', (e) => {
    const file = e.target.files?.[0];
    if (file) handleFridgePhotoSelected(file);
  });
  document.getElementById('btn-crop-full').addEventListener('click', () => setCropPreset('full'));
  document.getElementById('btn-crop-receipt').addEventListener('click', () => setCropPreset('receipt'));
  document.getElementById('btn-crop-center').addEventListener('click', () => setCropPreset('center'));

  const btnFast = document.getElementById('btn-crop-quality-fast');
  const btnHd = document.getElementById('btn-crop-quality-hd');
  btnFast.addEventListener('click', () => {
    cropState.maxDim = 800;
    btnFast.className = 'px-2.5 py-1 rounded-lg bg-white text-[#2E2620] shadow-sm transition';
    btnHd.className = 'px-2.5 py-1 rounded-lg text-[#7A6E65] hover:text-[#2E2620] transition';
    updateCropBoxVisual();
  });
  btnHd.addEventListener('click', () => {
    cropState.maxDim = 1280;
    btnHd.className = 'px-2.5 py-1 rounded-lg bg-white text-[#2E2620] shadow-sm transition';
    btnFast.className = 'px-2.5 py-1 rounded-lg text-[#7A6E65] hover:text-[#2E2620] transition';
    updateCropBoxVisual();
  });

  document.getElementById('btn-crop-submit').addEventListener('click', runAIScanFromCrop);
  document.getElementById('btn-recrop-photo').addEventListener('click', () => {
    showAIScanStage('crop');
    requestAnimationFrame(updateCropBoxVisual);
  });

  document.getElementById('btn-apply-bulk-store').addEventListener('click', () => {
    const bulkStore = document.getElementById('ai-bulk-store-input').value.trim();
    if (!bulkStore) {
      showToast('일괄 적용할 구매처 이름을 입력해 주세요.');
      return;
    }
    syncAIScanInputsToState();
    scannedPendingItems.forEach((item) => {
      item.store = bulkStore;
    });
    renderAIScanResults();
    showToast(`모든 항목의 구매처를 '${bulkStore}'(으)로 적용했습니다.`);
  });
  document.getElementById('ai-scan-close').addEventListener('click', closeAIScanModal);
  document.getElementById('ai-scan-cancel').addEventListener('click', closeAIScanModal);
  document.getElementById('ai-scan-confirm').addEventListener('click', () => {
    syncAIScanInputsToState();
    let addedCount = 0;
    scannedPendingItems.forEach((item, idx) => {
      if (item.name && item.expiryDate) {
        fridgeItems.push({
          id: `f_${Date.now()}_${idx}`,
          name: item.name,
          store: item.store || '',
          price: item.price > 0 ? item.price : null,
          storage: STORAGE_TYPES.includes(item.storage) ? item.storage : '냉장',
          note: item.note || '',
          expiryDate: item.expiryDate,
          purchasedAt: item.purchasedAt || formatDateKey(new Date()),
        });
        addedCount++;
      }
    });

    saveJSON(STORAGE_KEYS.FRIDGE, fridgeItems);
    closeAIScanModal();
    renderFridgeList();
    pushFridgeToCloud();
    if (addedCount > 0) {
      showToast(`${addedCount}개 식재료를 냉장고에 등록했습니다!`);
    }
  });

  // 설정 모달
  document.getElementById('btn-copy-gas').addEventListener('click', () => copyTextToClipboard(APPS_SCRIPT_TEMPLATE));
  document.getElementById('settings-close').addEventListener('click', closeSettingsModal);
  document.getElementById('settings-cancel').addEventListener('click', closeSettingsModal);
  document.getElementById('settings-save').addEventListener('click', saveSettingsFromModal);
  document.getElementById('btn-add-dday-row').addEventListener('click', () => {
    document.getElementById('settings-ddays-list').appendChild(createDDayRowElement());
  });
}

window.addEventListener('DOMContentLoaded', init);

