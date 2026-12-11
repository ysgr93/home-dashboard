/**
 * 냉장고 재료 · 소비/되돌리기 · 가격 비교 · 가계부 모듈 (js/fridge.js)
 */

function getDaysUntilExpiry(expiryStr) {
  const now = new Date();
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const exp = parseDateKey(expiryStr);
  return Math.round((exp - todayStart) / 86400000);
}

function getExpiryBadgeInfo(daysLeft) {
  if (daysLeft < 0) {
    return { label: `만료 ${Math.abs(daysLeft)}일`, cls: 'bg-[#C85A53] text-white' };
  }
  if (daysLeft === 0) {
    return { label: '오늘까지', cls: 'bg-[#C85A53] text-white' };
  }
  if (daysLeft <= 3) {
    return { label: `D-${daysLeft}`, cls: 'bg-[#D97706]/15 text-[#B45309] border border-[#D97706]/30' };
  }
  if (daysLeft <= 7) {
    return { label: `D-${daysLeft}`, cls: 'bg-[#8B6B4F]/12 text-[#8B6B4F]' };
  }
  return { label: `D-${daysLeft}`, cls: 'bg-[#4A6B53]/12 text-[#4A6B53]' };
}

function updateFridgeHistoryControls() {
  const countEl = document.getElementById('fridge-history-count');
  const undoBtn = document.getElementById('btn-quick-undo');
  if (countEl) countEl.textContent = String(fridgeHistory.length);
  if (undoBtn) {
    if (lastConsumedItemId && fridgeHistory.some((h) => h.id === lastConsumedItemId)) {
      undoBtn.classList.remove('hidden');
      undoBtn.classList.add('flex');
    } else {
      undoBtn.classList.add('hidden');
      undoBtn.classList.remove('flex');
    }
  }
}

function renderFridgeList() {
  const listEl = document.getElementById('fridge-list');
  const urgentBadge = document.getElementById('fridge-urgent-badge');
  const recipeUrgentPill = document.getElementById('recipe-urgent-pill');
  const compactSubtitle = document.getElementById('compact-topbar-subtitle');
  if (!listEl) return;

  const counts = { 전체: fridgeItems.length, 냉장: 0, 냉동: 0, 김치냉장고: 0, 실온: 0 };
  let urgentCount = 0;
  fridgeItems.forEach((item) => {
    if (counts[item.storage] !== undefined) counts[item.storage]++;
    if (getDaysUntilExpiry(item.expiryDate) <= 3) urgentCount++;
  });

  document.querySelectorAll('.fridge-tab').forEach((tab) => {
    const key = tab.dataset.filter;
    const shortName = key === '전체' ? '전체' : (STORAGE_META[key]?.shortLabel || key);
    tab.textContent = `${shortName} ${counts[key] ?? 0}`;
  });

  if (urgentCount > 0) {
    urgentBadge.textContent = `임박 ${urgentCount}`;
    urgentBadge.classList.remove('hidden');
    if (recipeUrgentPill) recipeUrgentPill.textContent = `임박 ${urgentCount}개 활용`;
  } else {
    urgentBadge.classList.add('hidden');
    if (recipeUrgentPill) recipeUrgentPill.textContent = 'AI 메뉴 추천';
  }

  updateRecipeButtonPreview();
  updateFridgeHistoryControls();

  if (compactSubtitle && isOnlyFridgeActive()) {
    compactSubtitle.textContent = `보유 ${fridgeItems.length}개${urgentCount > 0 ? ` · 임박 ${urgentCount}개` : ''}`;
  }

  const q = (fridgeSearchQuery || '').trim().toLowerCase();
  const filtered = fridgeItems
    .filter((item) => (currentFridgeFilter === '전체' ? true : item.storage === currentFridgeFilter))
    .filter((item) => {
      if (!q) return true;
      return `${item.name} ${item.note} ${item.storage}`.toLowerCase().includes(q);
    })
    .sort((a, b) => getDaysUntilExpiry(a.expiryDate) - getDaysUntilExpiry(b.expiryDate));

  if (filtered.length === 0) {
    listEl.innerHTML = `<li class="py-10 text-center text-xs text-[#7A6E65]">등록된 재료가 없습니다.</li>`;
    if (activeModules.ledger) renderLedgerSection();
    return;
  }

  listEl.innerHTML = '';
  filtered.forEach((item) => {
    const daysLeft = getDaysUntilExpiry(item.expiryDate);
    const badge = getExpiryBadgeInfo(daysLeft);
    const sMeta = STORAGE_META[item.storage] || STORAGE_META.냉장;

    const li = document.createElement('li');
    li.className = 'p-3 rounded-2xl bg-[#F5F1EB]/75 border border-[#E6DFD5] hover:border-[#8B6B4F]/40 transition flex items-center justify-between gap-2.5';
    li.innerHTML = `
      <div class="min-w-0 flex-1 cursor-pointer item-edit-area">
        <div class="flex items-center gap-1.5 flex-wrap">
          <span class="text-xs select-none" title="${escapeHTML(item.storage)}">${sMeta.icon}</span>
          <span class="text-sm font-bold text-[#2E2620] truncate">${escapeHTML(item.name)}</span>
          <span class="text-[10px] font-bold px-2 py-0.5 rounded-full tabular-nums ${badge.cls}">${badge.label}</span>
        </div>
        <div class="text-[11px] text-[#7A6E65] mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5">
          <span class="tabular-nums">${escapeHTML(item.expiryDate)}까지</span>
          ${item.note ? `<span class="truncate max-w-[200px] font-medium text-[#2E2620]/80">📝 ${escapeHTML(item.note)}</span>` : ''}
        </div>
      </div>
      <button type="button" class="btn-consume-item shrink-0 px-3 py-2 rounded-xl bg-white hover:bg-[#4A6B53] hover:text-white hover:border-[#4A6B53] active:scale-95 transition border border-[#D8CEC0] shadow-sm text-xs font-bold text-[#4A6B53] flex items-center gap-1">
        <span>✓</span>
        <span>소비</span>
      </button>
    `;

    li.querySelector('.item-edit-area').addEventListener('click', () => openFridgeModal(item));
    li.querySelector('.btn-consume-item').addEventListener('click', () => consumeFridgeItem(item.id));
    listEl.appendChild(li);
  });

  if (activeModules.ledger) renderLedgerSection();
}

function openFridgeModal(editItem = null) {
  const titleEl = document.getElementById('fridge-modal-title');
  const editIdEl = document.getElementById('fridge-edit-id');
  const nameEl = document.getElementById('fridge-input-name');
  const storeEl = document.getElementById('fridge-input-store');
  const priceEl = document.getElementById('fridge-input-price');
  const storageEl = document.getElementById('fridge-input-storage');
  const noteEl = document.getElementById('fridge-input-note');
  const expiryEl = document.getElementById('fridge-input-expiry');

  if (editItem) {
    titleEl.textContent = '냉장고 재료 수정';
    editIdEl.value = editItem.id;
    nameEl.value = editItem.name || '';
    storeEl.value = editItem.store || '';
    priceEl.value = editItem.price || '';
    storageEl.value = STORAGE_TYPES.includes(editItem.storage) ? editItem.storage : '냉장';
    noteEl.value = editItem.note || '';
    expiryEl.value = editItem.expiryDate || addDaysStr(7);
  } else {
    titleEl.textContent = '냉장고 재료 등록';
    editIdEl.value = '';
    nameEl.value = '';
    storeEl.value = '';
    priceEl.value = '';
    storageEl.value = STORAGE_TYPES.includes(currentFridgeFilter) ? currentFridgeFilter : '냉장';
    noteEl.value = '';
    expiryEl.value = addDaysStr(7);
  }

  const modal = document.getElementById('fridge-modal');
  modal.classList.remove('hidden');
  modal.classList.add('flex');
}

function closeFridgeModal() {
  const modal = document.getElementById('fridge-modal');
  modal.classList.add('hidden');
  modal.classList.remove('flex');
}

function consumeFridgeItem(id) {
  const idx = fridgeItems.findIndex((i) => i.id === id);
  if (idx < 0) return;

  const [removed] = fridgeItems.splice(idx, 1);
  const historyItem = Object.assign({}, removed, { consumedAt: new Date().toISOString() });
  fridgeHistory.unshift(historyItem);
  if (fridgeHistory.length > 120) fridgeHistory = fridgeHistory.slice(0, 120);
  lastConsumedItemId = historyItem.id;

  saveJSON(STORAGE_KEYS.FRIDGE, fridgeItems);
  saveJSON(STORAGE_KEYS.FRIDGE_HISTORY, fridgeHistory);
  renderFridgeList();
  pushFridgeToCloud();

  showToast(`'${removed.name}' 소비 완료!`, {
    duration: 6000,
    actionLabel: '↩ 되돌리기',
    onAction: () => restoreFridgeItem(historyItem.id),
  });
}

function restoreFridgeItem(id) {
  const idx = fridgeHistory.findIndex((h) => h.id === id);
  if (idx < 0) {
    showToast('되돌릴 재료를 찾지 못했습니다.');
    return;
  }

  const [restored] = fridgeHistory.splice(idx, 1);
  delete restored.consumedAt;
  fridgeItems.push(restored);
  if (lastConsumedItemId === id) {
    lastConsumedItemId = fridgeHistory[0]?.id || null;
  }

  saveJSON(STORAGE_KEYS.FRIDGE, fridgeItems);
  saveJSON(STORAGE_KEYS.FRIDGE_HISTORY, fridgeHistory);
  renderFridgeList();
  const historyModal = document.getElementById('fridge-history-modal');
  if (historyModal && !historyModal.classList.contains('hidden')) {
    renderFridgeHistoryModal();
  }
  pushFridgeToCloud();
  showToast(`'${restored.name}' 재료를 냉장고로 되돌렸습니다!`);
}

function deleteFridgeHistoryItem(id) {
  const idx = fridgeHistory.findIndex((h) => h.id === id);
  if (idx < 0) return;
  const [removed] = fridgeHistory.splice(idx, 1);
  if (lastConsumedItemId === id) {
    lastConsumedItemId = fridgeHistory[0]?.id || null;
  }
  saveJSON(STORAGE_KEYS.FRIDGE_HISTORY, fridgeHistory);
  updateFridgeHistoryControls();
  renderFridgeHistoryModal();
  if (activeModules.ledger) renderLedgerSection();
  pushFridgeToCloud();
  showToast(`'${removed.name}' 소비 기록을 삭제했습니다.`);
}

function openFridgeHistoryModal(tab = 'consumed') {
  currentHistoryTab = tab;
  document.getElementById('fridge-history-search').value = '';
  updateHistoryTabStyles();
  renderFridgeHistoryModal();
  const modal = document.getElementById('fridge-history-modal');
  modal.classList.remove('hidden');
  modal.classList.add('flex');
}

function closeFridgeHistoryModal() {
  const modal = document.getElementById('fridge-history-modal');
  modal.classList.add('hidden');
  modal.classList.remove('flex');
}

function updateHistoryTabStyles() {
  const consumedTab = document.getElementById('history-tab-consumed');
  const compareTab = document.getElementById('history-tab-compare');
  const hintEl = document.getElementById('fridge-history-footer-hint');
  if (currentHistoryTab === 'consumed') {
    consumedTab.className = 'py-2 rounded-xl bg-white text-[#2E2620] shadow-sm transition';
    compareTab.className = 'py-2 rounded-xl text-[#7A6E65] hover:text-[#2E2620] transition';
    if (hintEl) hintEl.textContent = '실수로 소비 처리한 재료는 언제든 냉장고로 되돌릴 수 있어요.';
  } else {
    compareTab.className = 'py-2 rounded-xl bg-white text-[#2E2620] shadow-sm transition';
    consumedTab.className = 'py-2 rounded-xl text-[#7A6E65] hover:text-[#2E2620] transition';
    if (hintEl) hintEl.textContent = '보유 중 + 소비 완료 기록을 합쳐 최저가를 비교합니다.';
  }
}

function renderFridgeHistoryModal() {
  const bodyEl = document.getElementById('fridge-history-body');
  const q = (document.getElementById('fridge-history-search').value || '').trim().toLowerCase();
  if (!bodyEl) return;

  bodyEl.innerHTML = '';

  if (currentHistoryTab === 'consumed') {
    const list = fridgeHistory.filter((item) => {
      if (!q) return true;
      return `${item.name} ${item.store} ${item.note}`.toLowerCase().includes(q);
    });

    if (list.length === 0) {
      bodyEl.innerHTML = `<div class="py-10 text-center text-xs text-[#7A6E65]">소비 완료 기록이 없습니다.</div>`;
      return;
    }

    list.forEach((item) => {
      const sMeta = STORAGE_META[item.storage] || STORAGE_META.냉장;
      const timeLabel = formatUpdatedTimeLabel(item.consumedAt);
      const priceStr = formatPrice(item.price);
      const metaParts = [];
      if (item.store) metaParts.push(`🏷️ ${item.store}`);
      if (priceStr) metaParts.push(priceStr);
      if (item.note) metaParts.push(`📝 ${item.note}`);

      const row = document.createElement('div');
      row.className = 'p-3 rounded-2xl bg-[#F5F1EB]/75 border border-[#E6DFD5] flex items-center justify-between gap-2';
      row.innerHTML = `
        <div class="min-w-0 flex-1">
          <div class="flex items-center gap-1.5 flex-wrap">
            <span class="text-xs">${sMeta.icon}</span>
            <span class="text-sm font-bold text-[#2E2620] truncate">${escapeHTML(item.name)}</span>
            ${timeLabel ? `<span class="text-[10px] text-[#7A6E65] tabular-nums">${timeLabel} 소비</span>` : ''}
          </div>
          <div class="text-[11px] text-[#7A6E65] mt-0.5 truncate">
            ${metaParts.length > 0 ? escapeHTML(metaParts.join(' · ')) : `소비기한 ${escapeHTML(item.expiryDate)}`}
          </div>
        </div>
        <div class="flex items-center gap-1.5 shrink-0">
          <button type="button" class="btn-restore px-2.5 py-1.5 rounded-xl bg-[#8B6B4F] hover:bg-[#2E2620] text-white text-xs font-bold transition active:scale-95">
            ↩ 되돌리기
          </button>
          <button type="button" class="btn-del-history p-1.5 rounded-xl bg-white border border-[#E6DFD5] text-[#C85A53] hover:bg-red-50 text-xs font-bold" title="기록 영구 삭제">
            ✕
          </button>
        </div>
      `;
      row.querySelector('.btn-restore').addEventListener('click', () => restoreFridgeItem(item.id));
      row.querySelector('.btn-del-history').addEventListener('click', () => deleteFridgeHistoryItem(item.id));
      bodyEl.appendChild(row);
    });
  } else {
    const records = getAllLedgerRecords()
      .filter((item) => (!q ? true : `${item.name} ${item.store} ${item.note}`.toLowerCase().includes(q)))
      .sort((a, b) => {
        if (q) {
          if (a.price && b.price) return a.price - b.price;
          if (a.price) return -1;
          if (b.price) return 1;
        }
        return (b.purchasedAt || '').localeCompare(a.purchasedAt || '');
      });

    if (records.length === 0) {
      bodyEl.innerHTML = `<div class="py-10 text-center text-xs text-[#7A6E65]">비교할 구매처·가격 기록이 없습니다.</div>`;
      return;
    }

    const minPrice = q ? (records.find((r) => r.price > 0)?.price || null) : null;
    records.forEach((item) => {
      const isCheapest = Boolean(q && minPrice && item.price === minPrice);
      const card = document.createElement('div');
      card.className = `p-3 rounded-2xl border flex items-center justify-between gap-2 ${
        isCheapest ? 'bg-[#4A6B53]/10 border-[#4A6B53]/35' : 'bg-[#F5F1EB]/75 border-[#E6DFD5]'
      }`;
      card.innerHTML = `
        <div class="min-w-0 flex-1">
          <div class="flex items-center gap-1.5 flex-wrap">
            <span class="text-sm font-bold text-[#2E2620] truncate">${escapeHTML(item.name)}</span>
            ${isCheapest ? `<span class="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-[#4A6B53] text-white">최저가</span>` : ''}
            <span class="text-[10px] px-1.5 py-0.5 rounded-md bg-white border border-[#E6DFD5] text-[#7A6E65]">${item._status}</span>
          </div>
          <div class="text-xs text-[#7A6E65] mt-0.5 truncate">
            🏷️ ${escapeHTML(item.store || '구매처 미입력')}${item.note ? ` · ${escapeHTML(item.note)}` : ''}
          </div>
        </div>
        <div class="text-right shrink-0">
          <div class="text-sm font-bold text-[#8B6B4F] tabular-nums">${formatPrice(item.price) || '-'}</div>
          <div class="text-[10px] text-[#7A6E65] tabular-nums">${escapeHTML(item.purchasedAt || '')}</div>
        </div>
      `;
      bodyEl.appendChild(card);
    });
  }
}

function getAllLedgerRecords() {
  return [
    ...fridgeItems.map((i) => Object.assign({}, i, { _status: '보유중' })),
    ...fridgeHistory.map((i) => Object.assign({}, i, { _status: '소비완료' })),
  ].filter((item) => Boolean(item.store || item.price));
}

function renderLedgerSection() {
  const monthTotalEl = document.getElementById('ledger-month-total');
  const countEl = document.getElementById('ledger-item-count');
  const topStoreEl = document.getElementById('ledger-top-store');
  const listEl = document.getElementById('ledger-list');
  if (!listEl) return;

  const records = getAllLedgerRecords();
  const now = new Date();
  const ymPrefix = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;

  let monthSum = 0;
  const storeFreq = {};
  records.forEach((r) => {
    const refDate = r.purchasedAt || (r.consumedAt ? r.consumedAt.slice(0, 10) : '');
    if (r.price && refDate.startsWith(ymPrefix)) {
      monthSum += Number(r.price) || 0;
    }
    if (r.store) {
      storeFreq[r.store] = (storeFreq[r.store] || 0) + 1;
    }
  });

  const topStore = Object.entries(storeFreq).sort((a, b) => b[1] - a[1])[0]?.[0] || '-';
  monthTotalEl.textContent = `${monthSum.toLocaleString('ko-KR')}원`;
  countEl.textContent = `${records.length}건`;
  topStoreEl.textContent = topStore;

  const q = (document.getElementById('ledger-search-input')?.value || '').trim().toLowerCase();
  const filtered = records
    .filter((r) => (!q ? true : `${r.name} ${r.store} ${r.note}`.toLowerCase().includes(q)))
    .sort((a, b) => {
      if (q) {
        if (a.price && b.price) return a.price - b.price;
        if (a.price) return -1;
        if (b.price) return 1;
      }
      return (b.purchasedAt || '').localeCompare(a.purchasedAt || '');
    });

  if (filtered.length === 0) {
    listEl.innerHTML = `<div class="py-8 text-center text-xs text-[#7A6E65]">저장된 구매처·가격 데이터가 없습니다. 영수증 AI 인식이나 수동 입력 시 자동으로 쌓입니다.</div>`;
    return;
  }

  const minPrice = q ? (filtered.find((i) => i.price > 0)?.price || null) : null;
  listEl.innerHTML = '';
  filtered.forEach((item) => {
    const isCheapest = Boolean(q && minPrice && item.price === minPrice);
    const card = document.createElement('div');
    card.className = `p-3 rounded-2xl border flex items-center justify-between gap-2 ${
      isCheapest ? 'bg-[#4A6B53]/10 border-[#4A6B53]/35' : 'bg-[#F5F1EB]/70 border-[#E6DFD5]'
    }`;
    card.innerHTML = `
      <div class="min-w-0 flex-1">
        <div class="flex items-center gap-1.5 flex-wrap">
          <span class="text-sm font-bold text-[#2E2620] truncate">${escapeHTML(item.name)}</span>
          ${isCheapest ? `<span class="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-[#4A6B53] text-white">최저가</span>` : ''}
          <span class="text-[10px] px-1.5 py-0.5 rounded-md bg-white border border-[#E6DFD5] text-[#7A6E65]">${item._status}</span>
        </div>
        <div class="text-xs text-[#7A6E65] mt-0.5">
          🏷️ ${escapeHTML(item.store || '구매처 미입력')}${item.note ? ` · ${escapeHTML(item.note)}` : ''}
        </div>
      </div>
      <div class="text-right shrink-0">
        <div class="text-sm font-bold text-[#8B6B4F] tabular-nums">${formatPrice(item.price) || '-'}</div>
        <div class="text-[10px] text-[#7A6E65] tabular-nums">구매 ${escapeHTML(item.purchasedAt || '-')}</div>
      </div>
    `;
    listEl.appendChild(card);
  });
}

function exportLedgerCSV() {
  const records = getAllLedgerRecords();
  if (records.length === 0) {
    showToast('내보낼 구매 데이터가 아직 없습니다.');
    return;
  }
  const header = ['구매일', '품목명', '구매처', '가격(원)', '비고', '보관위치', '소비기한', '상태'];
  const rows = records.map((r) => [
    r.purchasedAt || '',
    r.name || '',
    r.store || '',
    r.price || '',
    r.note || '',
    r.storage || '',
    r.expiryDate || '',
    r._status || '',
  ].map((v) => `"${String(v).replace(/"/g, '""')}"`).join(','));

  const csvContent = '\uFEFF' + [header.join(','), ...rows].join('\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `장보기_가계부_${formatDateKey(new Date())}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  showToast('장보기 가격 데이터를 CSV 파일로 내보냈습니다.');
}
