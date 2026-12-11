/**
 * Gemini AI 사진 인식(영역 자르기) & 보유 재료 추천 요리 모듈 (js/ai.js)
 */

// --- AI 사진 인식 (1단계: 인터랙티브 영역 자르기 -> 2단계: 고속/정밀 인식) ---
function loadImageFromFile(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('파일 읽기 실패'));
    reader.onload = (e) => {
      const img = new Image();
      img.onerror = () => reject(new Error('이미지 디코딩 실패'));
      img.onload = () => resolve({ img, dataUrl: e.target.result });
      img.src = e.target.result;
    };
    reader.readAsDataURL(file);
  });
}

function showAIScanStage(stage) {
  const cropStage = document.getElementById('ai-crop-stage');
  const analyzeStage = document.getElementById('ai-analyze-stage');
  const titleEl = document.getElementById('ai-scan-modal-title');
  const cropSubmitBtn = document.getElementById('btn-crop-submit');
  const confirmBtn = document.getElementById('ai-scan-confirm');

  if (stage === 'crop') {
    titleEl.textContent = '1단계: 인식할 영역 자르기';
    cropStage.classList.remove('hidden');
    analyzeStage.classList.add('hidden');
    cropSubmitBtn.classList.remove('hidden');
    confirmBtn.classList.add('hidden');
  } else {
    titleEl.textContent = '2단계: AI 식재료 인식 결과';
    cropStage.classList.add('hidden');
    analyzeStage.classList.remove('hidden');
    cropSubmitBtn.classList.add('hidden');
    confirmBtn.classList.remove('hidden');
  }
}

function updateCropBoxVisual() {
  const selEl = document.getElementById('crop-selection');
  const hintEl = document.getElementById('crop-size-hint');
  if (!selEl || !cropState.img) return;

  const { x, y, w, h } = cropState.rect;
  selEl.style.left = `${(x * 100).toFixed(2)}%`;
  selEl.style.top = `${(y * 100).toFixed(2)}%`;
  selEl.style.width = `${(w * 100).toFixed(2)}%`;
  selEl.style.height = `${(h * 100).toFixed(2)}%`;

  const srcW = Math.round(cropState.img.naturalWidth * w);
  const srcH = Math.round(cropState.img.naturalHeight * h);
  let outW = srcW;
  let outH = srcH;
  if (outW > cropState.maxDim || outH > cropState.maxDim) {
    if (outW >= outH) { outH = Math.round((outH * cropState.maxDim) / outW); outW = cropState.maxDim; }
    else { outW = Math.round((outW * cropState.maxDim) / outH); outH = cropState.maxDim; }
  }
  const modeLabel = cropState.maxDim <= 800 ? '⚡ 빠른 인식' : '🔍 고화질';
  if (hintEl) {
    hintEl.textContent = `${modeLabel} · 선택 영역 ${outW} × ${outH}px로 축소 전송 (원본 대비 용량 절감)`;
  }
}

function setCropPreset(type) {
  if (type === 'full') cropState.rect = { x: 0.02, y: 0.02, w: 0.96, h: 0.96 };
  else if (type === 'receipt') cropState.rect = { x: 0.08, y: 0.16, w: 0.84, h: 0.64 };
  else if (type === 'center') cropState.rect = { x: 0.14, y: 0.14, w: 0.72, h: 0.72 };
  updateCropBoxVisual();
}

function setupCropPointerEvents() {
  const selEl = document.getElementById('crop-selection');
  const imgBox = document.getElementById('crop-image-box');
  if (!selEl || !imgBox) return;

  const getPoint = (e) => (e.touches && e.touches[0]) ? e.touches[0] : e;

  const onStart = (e) => {
    const handleEl = e.target.closest('.crop-handle');
    const mode = handleEl ? handleEl.dataset.handle : (e.target.closest('#crop-selection') ? 'move' : null);
    if (!mode) return;
    e.preventDefault();
    const pt = getPoint(e);
    cropState.dragMode = mode;
    cropState.startClientX = pt.clientX;
    cropState.startClientY = pt.clientY;
    cropState.startRect = Object.assign({}, cropState.rect);
  };

  const onMove = (e) => {
    if (!cropState.dragMode || !cropState.startRect) return;
    e.preventDefault();
    const bounds = imgBox.getBoundingClientRect();
    if (!bounds.width || !bounds.height) return;

    const pt = getPoint(e);
    const dx = (pt.clientX - cropState.startClientX) / bounds.width;
    const dy = (pt.clientY - cropState.startClientY) / bounds.height;
    const sr = cropState.startRect;
    const minSize = 0.12;
    let { x, y, w, h } = sr;

    if (cropState.dragMode === 'move') {
      x = Math.max(0, Math.min(1 - w, sr.x + dx));
      y = Math.max(0, Math.min(1 - h, sr.y + dy));
    } else {
      let left = sr.x;
      let top = sr.y;
      let right = sr.x + sr.w;
      let bottom = sr.y + sr.h;

      if (cropState.dragMode.includes('w')) left = Math.max(0, Math.min(right - minSize, sr.x + dx));
      if (cropState.dragMode.includes('e')) right = Math.min(1, Math.max(left + minSize, sr.x + sr.w + dx));
      if (cropState.dragMode.includes('n')) top = Math.max(0, Math.min(bottom - minSize, sr.y + dy));
      if (cropState.dragMode.includes('s')) bottom = Math.min(1, Math.max(top + minSize, sr.y + sr.h + dy));

      x = left;
      y = top;
      w = right - left;
      h = bottom - top;
    }

    cropState.rect = { x, y, w, h };
    updateCropBoxVisual();
  };

  const onEnd = () => {
    cropState.dragMode = null;
    cropState.startRect = null;
  };

  selEl.addEventListener('mousedown', onStart);
  selEl.addEventListener('touchstart', onStart, { passive: false });
  window.addEventListener('mousemove', onMove);
  window.addEventListener('touchmove', onMove, { passive: false });
  window.addEventListener('mouseup', onEnd);
  window.addEventListener('touchend', onEnd);
}

function exportCroppedBase64() {
  const img = cropState.img;
  const { x, y, w, h } = cropState.rect;
  const sx = Math.round(img.naturalWidth * x);
  const sy = Math.round(img.naturalHeight * y);
  const sw = Math.max(10, Math.round(img.naturalWidth * w));
  const sh = Math.max(10, Math.round(img.naturalHeight * h));

  let dw = sw;
  let dh = sh;
  const maxDim = cropState.maxDim || 800;
  if (dw > maxDim || dh > maxDim) {
    if (dw >= dh) { dh = Math.round((dh * maxDim) / dw); dw = maxDim; }
    else { dw = Math.round((dw * maxDim) / dh); dh = maxDim; }
  }

  const canvas = document.createElement('canvas');
  canvas.width = dw;
  canvas.height = dh;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, dw, dh);
  const quality = maxDim <= 800 ? 0.78 : 0.86;
  const dataUrl = canvas.toDataURL('image/jpeg', quality);
  return { dataUrl, base64: dataUrl.split(',')[1], mimeType: 'image/jpeg' };
}

function closeAIScanModal() {
  const modal = document.getElementById('ai-scan-modal');
  modal.classList.add('hidden');
  modal.classList.remove('flex');
  document.getElementById('fridge-photo-input').value = '';
  scannedPendingItems = [];
  cropState.img = null;
  cropState.dataUrl = '';
}

function syncAIScanInputsToState() {
  const rows = document.querySelectorAll('#ai-scan-results .ai-item-card');
  const updated = [];
  rows.forEach((row) => {
    const name = row.querySelector('.ai-name').value.trim();
    const storage = row.querySelector('.ai-storage').value;
    const expiryDate = row.querySelector('.ai-expiry').value;
    const store = row.querySelector('.ai-store').value.trim();
    const priceRaw = row.querySelector('.ai-price').value.trim();
    const priceNum = priceRaw ? Number(priceRaw.replace(/[^0-9]/g, '')) : null;
    const note = row.querySelector('.ai-note').value.trim();
    updated.push({
      name,
      storage: STORAGE_TYPES.includes(storage) ? storage : '냉장',
      expiryDate: expiryDate || addDaysStr(7),
      store,
      price: (priceNum && !Number.isNaN(priceNum) && priceNum > 0) ? priceNum : null,
      note,
    });
  });
  scannedPendingItems = updated;
}

function renderAIScanResults() {
  const resultsEl = document.getElementById('ai-scan-results');
  const bulkBar = document.getElementById('ai-bulk-store-bar');
  const confirmBtn = document.getElementById('ai-scan-confirm');
  resultsEl.innerHTML = '';

  if (scannedPendingItems.length === 0) {
    resultsEl.innerHTML = `<p class="text-xs text-center text-[#7A6E65] py-4">인식된 식재료가 없습니다. 수동 추가를 이용해 주세요.</p>`;
    bulkBar.classList.add('hidden');
    confirmBtn.disabled = true;
  } else {
    bulkBar.classList.remove('hidden');
    confirmBtn.disabled = false;
    scannedPendingItems.forEach((item, idx) => {
      const card = document.createElement('div');
      card.className = 'ai-item-card p-3 rounded-2xl bg-[#F5F1EB] border border-[#E6DFD5] space-y-2';
      card.innerHTML = `
        <div class="flex items-center gap-2">
          <input type="text" value="${escapeHTML(item.name)}" placeholder="재료명"
            class="ai-name flex-1 bg-white border border-[#E6DFD5] rounded-xl px-3 py-1.5 text-sm font-bold text-[#2E2620] focus:outline-none focus:border-[#8B6B4F]" />
          <button type="button" class="btn-remove-ai-row p-1.5 rounded-xl bg-white border border-[#E6DFD5] text-[#C85A53] hover:bg-red-50 text-xs font-bold">✕</button>
        </div>
        <div class="grid grid-cols-2 gap-2">
          <select class="ai-storage bg-white border border-[#E6DFD5] rounded-xl px-2.5 py-1.5 text-xs text-[#2E2620]">
            <option value="냉장" ${item.storage === '냉장' ? 'selected' : ''}>냉장</option>
            <option value="냉동" ${item.storage === '냉동' ? 'selected' : ''}>냉동</option>
            <option value="김치냉장고" ${item.storage === '김치냉장고' ? 'selected' : ''}>김치냉장고</option>
            <option value="실온" ${item.storage === '실온' ? 'selected' : ''}>실온</option>
          </select>
          <input type="date" value="${escapeHTML(item.expiryDate)}"
            class="ai-expiry bg-white border border-[#E6DFD5] rounded-xl px-2.5 py-1.5 text-xs text-[#2E2620]" />
        </div>
        <div class="grid grid-cols-3 gap-2">
          <input type="text" value="${escapeHTML(item.store || '')}" placeholder="구매처"
            class="ai-store bg-white border border-[#E6DFD5] rounded-xl px-2.5 py-1.5 text-xs text-[#2E2620]" />
          <input type="number" inputmode="numeric" value="${item.price || ''}" placeholder="가격(원)"
            class="ai-price bg-white border border-[#E6DFD5] rounded-xl px-2.5 py-1.5 text-xs text-[#2E2620]" />
          <input type="text" value="${escapeHTML(item.note || '')}" placeholder="비고/수량"
            class="ai-note bg-white border border-[#E6DFD5] rounded-xl px-2.5 py-1.5 text-xs text-[#2E2620]" />
        </div>
      `;
      card.querySelector('.btn-remove-ai-row').addEventListener('click', () => {
        syncAIScanInputsToState();
        scannedPendingItems.splice(idx, 1);
        renderAIScanResults();
      });
      resultsEl.appendChild(card);
    });
  }

  document.getElementById('ai-scan-loading').classList.add('hidden');
  resultsEl.classList.remove('hidden');
}

async function handleFridgePhotoSelected(file) {
  try {
    const { img, dataUrl } = await loadImageFromFile(file);
    cropState.img = img;
    cropState.dataUrl = dataUrl;
    cropState.rect = { x: 0.04, y: 0.06, w: 0.92, h: 0.88 };

    const srcImgEl = document.getElementById('crop-source-img');
    srcImgEl.src = dataUrl;
    showAIScanStage('crop');

    const modal = document.getElementById('ai-scan-modal');
    modal.classList.remove('hidden');
    modal.classList.add('flex');
    requestAnimationFrame(updateCropBoxVisual);
  } catch (err) {
    showToast('사진을 불러오지 못했습니다. 다시 시도해 주세요.');
  }
}

// 공통 Gemini API 호출 함수
async function callGeminiAPI(payload) {
  const apiKey = (appSettings.geminiApiKey || '').trim();
  const models = apiKey
    ? ['gemini-3.8-flash', 'gemini-3.5-flash-lite', 'gemini-flash-latest']
    : ['gemini-3-flash-preview'];

  let lastErr = null;
  for (const model of models) {
    try {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;
      const res = await fetchWithBackoff(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
        body: JSON.stringify(payload),
      }, 1);
      const data = await res.json();
      const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text;
      if (rawText) return rawText;
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr || new Error('AI 응답 실패');
}

async function runAIScanFromCrop() {
  if (!cropState.img) return;
  try {
    const { dataUrl, base64, mimeType } = exportCroppedBase64();
    document.getElementById('ai-scan-preview').src = dataUrl;
    document.getElementById('ai-scan-status').textContent = '선택한 영역을 분석하고 있습니다...';
    document.getElementById('ai-scan-loading').classList.remove('hidden');
    document.getElementById('ai-scan-results').classList.add('hidden');
    document.getElementById('ai-bulk-store-bar').classList.add('hidden');
    document.getElementById('ai-bulk-store-input').value = '';
    document.getElementById('ai-scan-confirm').disabled = true;
    showAIScanStage('analyze');

    const todayStr = formatDateKey(new Date());
    const prompt = `오늘 날짜는 ${todayStr}입니다. 이 사진(식재료, 식품 포장, 또는 장보기 영수증)에서 냉장고에 등록할 식재료 목록을 추출해 JSON으로 응답하세요.
규칙:
- name: 한국어 식재료/상품명 (예: 서울우유 1L, 삼겹살, 배추김치)
- storage: 반드시 "냉장", "냉동", "김치냉장고", "실온" 중 하나
- expiryDate: YYYY-MM-DD 형식. 사진에 소비기한이 보이면 그대로, 없으면 오늘(${todayStr}) 기준으로 해당 식재료의 일반적인 권장 소비기한을 추정
- store: 영수증이나 포장지에 구매처(코스트코, 이마트, 쿠팡 등)가 보이면 입력, 없으면 ""
- price: 원 단위 숫자만 (없으면 0)
- note: 수량·용량·할인 여부 등 짧은 메모 (없으면 "")
- purchasedAt: 영수증에 구매일이 보이면 YYYY-MM-DD, 없으면 "${todayStr}"`;

    const payload = {
      contents: [{
        role: 'user',
        parts: [
          { text: prompt },
          { inlineData: { mimeType, data: base64 } },
        ],
      }],
      generationConfig: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: 'OBJECT',
          properties: {
            items: {
              type: 'ARRAY',
              items: {
                type: 'OBJECT',
                properties: {
                  name: { type: 'STRING' },
                  storage: { type: 'STRING' },
                  expiryDate: { type: 'STRING' },
                  store: { type: 'STRING' },
                  price: { type: 'NUMBER' },
                  note: { type: 'STRING' },
                  purchasedAt: { type: 'STRING' },
                },
                required: ['name', 'storage', 'expiryDate', 'store', 'price', 'note'],
              },
            },
          },
          required: ['items'],
        },
      },
    };

    const rawText = await callGeminiAPI(payload);
    const parsed = JSON.parse(rawText);
    scannedPendingItems = (parsed.items || []).map((it) => ({
      name: String(it.name || '').trim(),
      storage: STORAGE_TYPES.includes(it.storage) ? it.storage : '냉장',
      expiryDate: /^\d{4}-\d{2}-\d{2}$/.test(it.expiryDate || '') ? it.expiryDate : addDaysStr(7),
      store: String(it.store || '').trim(),
      price: Number(it.price) > 0 ? Math.round(Number(it.price)) : null,
      note: String(it.note || '').trim(),
      purchasedAt: /^\d{4}-\d{2}-\d{2}$/.test(it.purchasedAt || '') ? it.purchasedAt : todayStr,
    })).filter((it) => it.name);

    document.getElementById('ai-scan-status').textContent = `${scannedPendingItems.length}개 식재료를 인식했습니다! 확인 후 등록해 주세요.`;
    renderAIScanResults();
  } catch (err) {
    document.getElementById('ai-scan-loading').classList.add('hidden');
    document.getElementById('ai-scan-status').textContent = 'AI 사진 인식에 실패했습니다.';
    const resultsEl = document.getElementById('ai-scan-results');
    resultsEl.innerHTML = `<p class="text-xs text-[#C85A53] bg-red-50 border border-red-200 rounded-2xl p-3">설정(톱니바퀴)에 무료 Gemini API 키가 올바르게 입력되어 있는지 확인해 주세요.</p>`;
    resultsEl.classList.remove('hidden');
  }
}

// =========================================================================
// 냉장고 재료 기반 추천 요리 & 임박 재료 활용
// =========================================================================
function getFridgeSignature() {
  return [...fridgeItems]
    .map((i) => `${i.name}|${i.storage}|${i.expiryDate}`)
    .sort()
    .join(';;');
}

function formatUpdatedTimeLabel(isoStr) {
  if (!isoStr) return '';
  const dt = new Date(isoStr);
  if (Number.isNaN(dt.getTime())) return '';
  const todayKey = formatDateKey(new Date());
  const dtKey = formatDateKey(dt);
  const hh = String(dt.getHours()).padStart(2, '0');
  const mm = String(dt.getMinutes()).padStart(2, '0');
  return dtKey === todayKey ? `오늘 ${hh}:${mm}` : `${dt.getMonth() + 1}/${dt.getDate()} ${hh}:${mm}`;
}

function updateRecipeButtonPreview() {
  const previewEl = document.getElementById('recipe-btn-preview');
  if (!previewEl) return;

  if (fridgeItems.length === 0) {
    previewEl.textContent = '재료를 등록하면 맞춤 요리를 추천해 드려요';
    return;
  }
  if (isRecipeUpdating) {
    previewEl.textContent = '오늘의 추천 요리 자동 업데이트 중...';
    return;
  }
  if (recipeCache && recipeCache.data && Array.isArray(recipeCache.data.recipes) && recipeCache.data.recipes.length > 0) {
    const firstDish = recipeCache.data.recipes[0].name;
    const extraCnt = recipeCache.data.recipes.length - 1;
    const timeStr = formatUpdatedTimeLabel(recipeCache.updatedAt);
    const suffix = extraCnt > 0 ? ` 외 ${extraCnt}가지` : '';
    previewEl.textContent = `추천: ${firstDish}${suffix}${timeStr ? ` · ${timeStr}` : ''}`;
  } else {
    previewEl.textContent = '매일 1회 자동 업데이트 · 눌러서 보기';
  }
}

function updateRecipeMetaBar() {
  const metaBar = document.getElementById('recipe-meta-bar');
  const updatedLabel = document.getElementById('recipe-updated-label');
  const staleBadge = document.getElementById('recipe-stale-badge');
  if (!metaBar || !updatedLabel || !staleBadge) return;

  if (!recipeCache || !recipeCache.data) {
    metaBar.classList.add('hidden');
    metaBar.classList.remove('flex');
    return;
  }

  const timeStr = formatUpdatedTimeLabel(recipeCache.updatedAt);
  const modeText = recipeCache.isFallback ? '기본 추천' : 'AI 자동 갱신 · 기기 간 공유';
  updatedLabel.textContent = `${timeStr ? `${timeStr} 업데이트` : '업데이트 완료'} (${modeText})`;

  const isStale = recipeCache.signature && recipeCache.signature !== getFridgeSignature();
  if (isStale) staleBadge.classList.remove('hidden');
  else staleBadge.classList.add('hidden');

  metaBar.classList.remove('hidden');
  metaBar.classList.add('flex');
}

function renderRecipeUrgentBar() {
  const bar = document.getElementById('recipe-urgent-bar');
  const chips = document.getElementById('recipe-urgent-chips');
  const urgent = [...fridgeItems]
    .filter((i) => getDaysUntilExpiry(i.expiryDate) <= 3)
    .sort((a, b) => getDaysUntilExpiry(a.expiryDate) - getDaysUntilExpiry(b.expiryDate));

  if (urgent.length === 0) {
    bar.classList.add('hidden');
    bar.classList.remove('flex');
    return;
  }

  chips.innerHTML = urgent.map((i) => {
    const d = getDaysUntilExpiry(i.expiryDate);
    const dLabel = d < 0 ? `만료 ${Math.abs(d)}일` : d === 0 ? '오늘까지' : `D-${d}`;
    return `<span class="px-2 py-0.5 rounded-full bg-[#C85A53]/12 text-[#C85A53] font-bold">${escapeHTML(i.name)} (${dLabel})</span>`;
  }).join('');
  bar.classList.remove('hidden');
  bar.classList.add('flex');
}

function openRecipeModal() {
  renderRecipeUrgentBar();
  const modal = document.getElementById('recipe-modal');
  modal.classList.remove('hidden');
  modal.classList.add('flex');

  if (fridgeItems.length === 0) {
    document.getElementById('recipe-loading').classList.add('hidden');
    document.getElementById('recipe-meta-bar').classList.add('hidden');
    document.getElementById('recipe-content').innerHTML = `
      <div class="py-10 text-center space-y-2">
        <p class="text-sm font-bold text-[#2E2620]">냉장고에 등록된 재료가 없습니다.</p>
        <p class="text-xs text-[#7A6E65]">재료를 먼저 등록하시면 맞춤 요리와 임박 재료 활용법을 추천해 드립니다.</p>
      </div>
    `;
    return;
  }

  if (recipeCache && recipeCache.data && recipeCache.theme === currentRecipeTheme) {
    document.getElementById('recipe-loading').classList.add('hidden');
    updateRecipeMetaBar();
    renderRecipeResult(recipeCache.data, recipeCache.isFallback);
    const todayKey = formatDateKey(new Date());
    if (recipeCache.dateKey !== todayKey) {
      autoUpdateDailyRecipeIfNeeded();
    }
  } else {
    generateRecipeSuggestions(false, false);
  }
}

function closeRecipeModal() {
  const modal = document.getElementById('recipe-modal');
  modal.classList.add('hidden');
  modal.classList.remove('flex');
}

function buildLocalFallbackRecipes(sortedItems) {
  const joined = sortedItems.map((i) => i.name).join(' ');
  const urgentItems = sortedItems.filter((i) => getDaysUntilExpiry(i.expiryDate) <= 3);
  const focusItems = urgentItems.length > 0 ? urgentItems : sortedItems.slice(0, 2);

  const urgentTips = focusItems.slice(0, 3).map((item) => {
    const d = getDaysUntilExpiry(item.expiryDate);
    const dLabel = d < 0 ? `만료 ${Math.abs(d)}일` : d === 0 ? '오늘까지' : `D-${d}`;
    let actionTitle = '빠른 가열 조리 또는 소분 냉동';
    let tip = '오늘 반찬·국·볶음 요리에 우선 사용하고, 남으면 1회분씩 소분해 냉동 보관하세요.';

    if (/두부/.test(item.name)) {
      actionTitle = '두부부침·김치찌개 소진 또는 썰어 냉동';
      tip = '물기를 빼고 노릇하게 부쳐 간장 양념을 얹거나 찌개에 바로 넣으세요. 남은 두부는 썰어 얼려두면 찌개용으로 오래 씁니다.';
    } else if (/우유/.test(item.name)) {
      actionTitle = '라떼·프렌치토스트·스크램블 활용';
      tip = '계란과 섞어 프렌치토스트나 스크램블 에그에 쓰면 금방 소진됩니다. 얼음틀에 얼려두면 아이스 라떼용으로 좋아요.';
    } else if (/계란|유정란|달걀/.test(item.name)) {
      actionTitle = '계란장조림으로 보관 연장';
      tip = '반숙으로 삶아 간장·물·설탕 양념에 절여두면 3~4일 동안 든든한 밥반찬이 됩니다.';
    } else if (/김치/.test(item.name)) {
      actionTitle = '김치찌개·김치볶음밥·두부김치';
      tip = '잘 익은 김치는 설탕을 아주 살짝 넣어 볶으면 신맛이 부드러워져 볶음밥이나 두부김치에 딱 맞습니다.';
    } else if (/양파/.test(item.name)) {
      actionTitle = '채 썰어 소분 냉동';
      tip = '껍질을 까서 채 썰어 지퍼백에 납작하게 얼려두면 찌개·볶음밥에 꺼내 쓰기 아주 편합니다.';
    } else if (/닭|고기|돼지|소고기/.test(item.name)) {
      actionTitle = '양념 재워두기 또는 1회분 냉동';
      tip = '간장·고추장 양념에 재워두면 하루이틀 더 신선하게 보관되며 내일 저녁 메인 반찬으로 바로 구울 수 있어요.';
    }

    return { ingredient: item.name, dDayLabel: dLabel, actionTitle, tip };
  });

  const recipes = [];
  const pickMatching = (regexList) => sortedItems.filter((i) => regexList.some((r) => r.test(i.name))).map((i) => i.name);

  if (/두부/.test(joined) && /김치/.test(joined)) {
    recipes.push({
      name: '두부김치 & 초간단 김치찌개',
      cookTime: '15분',
      difficulty: '쉬움',
      reason: '소비기한이 가까운 두부와 김치냉장고 김치를 가장 맛있게 먹는 정석 집밥입니다.',
      usedIngredients: pickMatching([/두부/, /김치/, /양파/]),
      urgentUsed: urgentItems.filter((i) => /두부|김치|양파/.test(i.name)).map((i) => i.name),
      extraIngredients: ['참기름', '다진마늘', '고춧가루'],
      steps: [
        '김치와 양파를 먹기 좋게 썰어 참기름에 달달 볶아줍니다.',
        '물을 붓고 끓이다가 두부를 큼직하게 썰어 넣어 7분 더 끓입니다.',
        '간을 보고 대파나 참치를 곁들이면 완성입니다.',
      ],
    });
  }

  if (/우유/.test(joined) && /계란|유정란|달걀/.test(joined)) {
    recipes.push({
      name: '부드러운 우유 스크램블 에그',
      cookTime: '10분',
      difficulty: '초간단',
      reason: '우유와 계란으로 아침·브런치에 부담 없이 소진할 수 있는 검증된 메뉴입니다.',
      usedIngredients: pickMatching([/우유/, /계란|유정란|달걀/]),
      urgentUsed: urgentItems.filter((i) => /우유|계란|유정란|달걀/.test(i.name)).map((i) => i.name),
      extraIngredients: ['버터 또는 식용유', '소금·후추'],
      steps: [
        '계란 3알에 우유 3큰술, 소금 한 꼬집을 넣고 곱게 풀어줍니다.',
        '약불 팬에 버터를 녹인 뒤 천천히 저어가며 부드럽게 익힙니다.',
        '식빵이나 따뜻한 밥 위에 얹어 후추를 뿌려 드세요.',
      ],
    });
  }

  if (/닭|양파/.test(joined)) {
    recipes.push({
      name: '닭가슴살 양파 간장덮밥',
      cookTime: '15분',
      difficulty: '쉬움',
      reason: '담백한 닭가슴살과 양파에 기본 간장 양념만 더해 실패 없는 한 그릇 식사가 됩니다.',
      usedIngredients: pickMatching([/닭/, /양파/, /계란|유정란|달걀/]),
      urgentUsed: urgentItems.filter((i) => /닭|양파|계란|유정란|달걀/.test(i.name)).map((i) => i.name),
      extraIngredients: ['밥', '간장 2T', '올리고당 1T'],
      steps: [
        '채 썬 양파와 닭가슴살을 물 4큰술·간장·올리고당과 함께 졸여줍니다.',
        '양파가 투명해지면 기호에 따라 풀어둔 계란을 둘러 반숙으로 익힙니다.',
        '따뜻한 밥 위에 그대로 얹어 마무리합니다.',
      ],
    });
  }

  if (recipes.length === 0) {
    recipes.push({
      name: '기본 간장계란밥 & 냉장고 반찬 한상',
      cookTime: '10분',
      difficulty: '초간단',
      reason: '설정에서 무료 Gemini API 키를 등록하시면 현재 보유 재료에 딱 맞는 실제 집밥 레시피를 추천해 드립니다.',
      usedIngredients: sortedItems.slice(0, 2).map((i) => i.name),
      urgentUsed: urgentItems.slice(0, 2).map((i) => i.name),
      extraIngredients: ['밥', '간장', '참기름'],
      steps: [
        '따뜻한 밥 위에 반숙 계란프라이를 올립니다.',
        '간장 1큰술과 참기름 1큰술을 두르고 잘 비벼줍니다.',
        '냉장고에 있는 김치나 기본 반찬을 곁들여 드세요.',
      ],
    });
  }

  return { urgentTips, recipes };
}

async function autoUpdateDailyRecipeIfNeeded() {
  if (isRecipeUpdating || fridgeItems.length === 0) return;

  const todayKey = formatDateKey(new Date());
  const alreadyUpdatedToday = Boolean(
    recipeCache &&
    recipeCache.dateKey === todayKey &&
    recipeCache.data &&
    !recipeCache.isFallback
  );
  if (alreadyUpdatedToday) return;

  const nowMs = Date.now();
  if (nowMs - lastRecipeAutoAttemptAt < 1800000) return;
  lastRecipeAutoAttemptAt = nowMs;

  await generateRecipeSuggestions(false, true);
}

async function generateRecipeSuggestions(forceRefresh = false, silent = false) {
  if (isRecipeUpdating) return;
  const loadingEl = document.getElementById('recipe-loading');
  const contentEl = document.getElementById('recipe-content');
  const hintEl = document.getElementById('recipe-source-hint');
  const modalEl = document.getElementById('recipe-modal');
  const isModalOpen = modalEl && !modalEl.classList.contains('hidden');

  const sorted = [...fridgeItems].sort((a, b) => getDaysUntilExpiry(a.expiryDate) - getDaysUntilExpiry(b.expiryDate));
  if (sorted.length === 0) return;

  isRecipeUpdating = true;
  updateRecipeButtonPreview();

  if (!silent) {
    loadingEl.classList.remove('hidden');
    contentEl.innerHTML = '';
  }

  const ingredientsSummary = sorted.map((item) => {
    const d = getDaysUntilExpiry(item.expiryDate);
    const dText = d < 0 ? `만료 ${Math.abs(d)}일` : d === 0 ? '오늘까지' : `D-${d}`;
    return `- ${item.name} (${item.storage}, ${dText}${item.note ? `, ${item.note}` : ''})`;
  }).join('\n');

  const prompt = `당신은 한식·양식·일식·중식·브런치 등 다양한 가정식 홈쿡에 능통한 요리 연구가입니다.
아래 냉장고 보유 재료를 보고, **장르에 구애받지 않고 실제로 집에서 맛있게 해 먹는 검증된 정상 요리**만 골라 JSON으로 응답하세요.

[보유 재료]
${ingredientsSummary}

[요청 테마]
"${currentRecipeTheme}"${forceRefresh ? ' (이전 추천과 겹치지 않는 다른 정상 메뉴 추천)' : ''}

[절대 지켜야 할 품질 규칙 — 괴식 방지]
1. **억지 조합·창작 괴식 절대 금지!** 보유 재료를 한 요리에 다 넣으려 하지 마세요. 서로 자연스럽게 어울리는 핵심 재료 1~3개만 골라, 집에 흔히 있는 기본 양념·식재료(밥, 면, 빵, 간장, 버터, 올리브오일, 소금, 후추, 마늘, 굴소스 등)와 조합해 누구나 맛있게 먹을 검증된 메뉴(한식, 파스타, 덮밥, 카레, 오믈렛, 토스트, 샐러드, 볶음요리 등)를 추천하세요.
2. **과일·음료·요거트·간식·과자·아이스크림·커피** 등 식사 요리에 안 어울리는 품목은 찌개·볶음·파스타 등에 억지로 섞지 마세요. (프렌치토스트·요거트볼·스무디처럼 원래 자연스러운 브런치/간식 조합이 아니라면 'urgentTips'에서만 소진·보관 팁으로 안내하세요.)
3. **urgentTips**: 소비기한이 3일 이내인 임박 재료(없으면 가장 가까운 1~2개)를 대상으로, 바로 써먹을 수 있는 현실적인 소진·보관 연장 팁 최대 3개 작성.
4. **recipes**: 보유 재료 특성에 맞춰 서로 다른 느낌의 검증된 홈쿡 메뉴 3가지 추천. 각 요리의 usedIngredients에는 실제 그 요리에 자연스럽게 들어가는 보유 재료명만 적고, steps는 3단계로 명확하고 실용적으로 작성하세요.`;

  const basePayload = {
    contents: [{ role: 'user', parts: [{ text: prompt }] }],
    generationConfig: {
      temperature: 0.4,
      responseMimeType: 'application/json',
      responseSchema: {
        type: 'OBJECT',
        properties: {
          urgentTips: {
            type: 'ARRAY',
            items: {
              type: 'OBJECT',
              properties: {
                ingredient: { type: 'STRING' },
                dDayLabel: { type: 'STRING' },
                actionTitle: { type: 'STRING' },
                tip: { type: 'STRING' },
              },
              required: ['ingredient', 'dDayLabel', 'actionTitle', 'tip'],
            },
          },
          recipes: {
            type: 'ARRAY',
            items: {
              type: 'OBJECT',
              properties: {
                name: { type: 'STRING' },
                cookTime: { type: 'STRING' },
                difficulty: { type: 'STRING' },
                reason: { type: 'STRING' },
                usedIngredients: { type: 'ARRAY', items: { type: 'STRING' } },
                urgentUsed: { type: 'ARRAY', items: { type: 'STRING' } },
                extraIngredients: { type: 'ARRAY', items: { type: 'STRING' } },
                steps: { type: 'ARRAY', items: { type: 'STRING' } },
              },
              required: ['name', 'cookTime', 'difficulty', 'reason', 'usedIngredients', 'urgentUsed', 'extraIngredients', 'steps'],
            },
          },
        },
        required: ['urgentTips', 'recipes'],
      },
    },
  };

  try {
    const rawText = await callGeminiAPI(basePayload);
    const parsed = JSON.parse(rawText);
    recipeCache = {
      dateKey: formatDateKey(new Date()),
      signature: getFridgeSignature(),
      theme: currentRecipeTheme,
      data: parsed,
      isFallback: false,
      updatedAt: new Date().toISOString(),
    };
    saveJSON(STORAGE_KEYS.RECIPE_CACHE, recipeCache);
    pushSharedStateToCloud({ recipeCache });

    if (!silent || isModalOpen) {
      loadingEl.classList.add('hidden');
      hintEl.textContent = '하루 1회 자동 갱신되며 모든 기기에 공유됩니다.';
      updateRecipeMetaBar();
      renderRecipeResult(parsed, false);
    }
  } catch (err) {
    if (!silent || !recipeCache || !recipeCache.data) {
      const fallbackData = buildLocalFallbackRecipes(sorted);
      recipeCache = {
        dateKey: formatDateKey(new Date()),
        signature: getFridgeSignature(),
        theme: currentRecipeTheme,
        data: fallbackData,
        isFallback: true,
        updatedAt: new Date().toISOString(),
      };
      saveJSON(STORAGE_KEYS.RECIPE_CACHE, recipeCache);
      if (!silent || isModalOpen) {
        loadingEl.classList.add('hidden');
        hintEl.textContent = '기본 추천 모드입니다. 설정에서 무료 Gemini API 키를 넣으면 매일 AI 맞춤 레시피가 자동 갱신돼요.';
        updateRecipeMetaBar();
        renderRecipeResult(fallbackData, true);
      }
    }
  } finally {
    isRecipeUpdating = false;
    updateRecipeButtonPreview();
  }
}

function renderRecipeResult(result, isFallback = false) {
  const contentEl = document.getElementById('recipe-content');
  contentEl.innerHTML = '';

  if (isFallback) {
    const banner = document.createElement('div');
    banner.className = 'p-3 rounded-2xl bg-[#D97706]/10 border border-[#D97706]/25 text-[11px] text-[#92400E] leading-relaxed';
    banner.innerHTML = `<strong>💡 기본 스마트 추천 표시 중:</strong> 설정(톱니바퀴)에 무료 Gemini API 키를 입력하면 보유 재료에 맞춰 한식·양식·일식 등 다양한 AI 레시피가 매일 자동 갱신됩니다.`;
    contentEl.appendChild(banner);
  }

  if (Array.isArray(result.urgentTips) && result.urgentTips.length > 0) {
    const tipSection = document.createElement('div');
    tipSection.className = 'space-y-2';
    tipSection.innerHTML = `
      <h4 class="text-xs font-bold text-[#C85A53] uppercase tracking-wider flex items-center gap-1.5">
        <span>⏰</span>
        <span>소비기한 임박 재료 활용 & 보관 팁</span>
      </h4>
    `;
    const tipList = document.createElement('div');
    tipList.className = 'space-y-2';
    result.urgentTips.forEach((t) => {
      const card = document.createElement('div');
      card.className = 'p-3 rounded-2xl bg-[#C85A53]/[0.06] border border-[#C85A53]/20 space-y-1';
      card.innerHTML = `
        <div class="flex items-center justify-between gap-2 flex-wrap">
          <div class="flex items-center gap-1.5">
            <span class="text-xs font-bold text-[#2E2620]">${escapeHTML(t.ingredient)}</span>
            <span class="text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-[#C85A53] text-white">${escapeHTML(t.dDayLabel)}</span>
          </div>
          <span class="text-[11px] font-bold text-[#8B6B4F]">${escapeHTML(t.actionTitle)}</span>
        </div>
        <p class="text-xs text-[#2E2620]/85 leading-relaxed">${escapeHTML(t.tip)}</p>
      `;
      tipList.appendChild(card);
    });
    tipSection.appendChild(tipList);
    contentEl.appendChild(tipSection);
  }

  if (Array.isArray(result.recipes) && result.recipes.length > 0) {
    const recSection = document.createElement('div');
    recSection.className = 'space-y-2.5';
    recSection.innerHTML = `
      <h4 class="text-xs font-bold text-[#4A6B53] uppercase tracking-wider flex items-center gap-1.5">
        <span>🍽️</span>
        <span>냉장고 재료 위주 추천 요리</span>
      </h4>
    `;

    result.recipes.forEach((rec, idx) => {
      const urgentSet = new Set(rec.urgentUsed || []);
      const usedBadges = (rec.usedIngredients || []).map((ing) => {
        const isUrg = urgentSet.has(ing);
        return `<span class="text-[10px] font-bold px-2 py-0.5 rounded-full ${
          isUrg
            ? 'bg-[#C85A53]/15 text-[#C85A53] border border-[#C85A53]/30'
            : 'bg-[#4A6B53]/12 text-[#4A6B53] border border-[#4A6B53]/25'
        }">${isUrg ? '🔥 ' : '✓ '}${escapeHTML(ing)}</span>`;
      }).join('');

      const extraHtml = (rec.extraIngredients && rec.extraIngredients.length > 0)
        ? `<div class="text-[11px] text-[#7A6E65]"><strong class="text-[#8B6B4F]">추가 양념·재료:</strong> ${escapeHTML(rec.extraIngredients.join(', '))}</div>`
        : '';

      const stepsHtml = (rec.steps || []).map((s, sIdx) => `
        <li class="flex items-start gap-2 text-xs text-[#2E2620]/90 leading-relaxed">
          <span class="w-4 h-4 rounded-full bg-[#8B6B4F]/15 text-[#8B6B4F] text-[10px] font-bold flex items-center justify-center shrink-0 mt-0.5">${sIdx + 1}</span>
          <span>${escapeHTML(s)}</span>
        </li>
      `).join('');

      const card = document.createElement('div');
      card.className = 'p-4 rounded-2xl bg-[#F5F1EB]/75 border border-[#E6DFD5] space-y-2.5';
      card.innerHTML = `
        <div class="flex items-start justify-between gap-2">
          <div>
            <div class="flex items-center gap-1.5 flex-wrap">
              <span class="text-xs font-bold text-[#8B6B4F]">추천 ${idx + 1}</span>
              <h5 class="text-sm sm:text-base font-bold text-[#2E2620]">${escapeHTML(rec.name)}</h5>
            </div>
            <p class="text-xs text-[#7A6E65] mt-0.5 leading-snug">${escapeHTML(rec.reason)}</p>
          </div>
          <div class="flex flex-col items-end gap-1 shrink-0">
            <span class="text-[10px] font-bold px-2 py-0.5 rounded-lg bg-white border border-[#E6DFD5] text-[#2E2620]">⏱ ${escapeHTML(rec.cookTime)}</span>
            <span class="text-[10px] font-semibold text-[#7A6E65]">${escapeHTML(rec.difficulty)}</span>
          </div>
        </div>
        <div class="flex flex-wrap gap-1">${usedBadges}</div>
        ${extraHtml}
        <ol class="pt-2 border-t border-[#E6DFD5]/80 space-y-1.5">${stepsHtml}</ol>
      `;
      recSection.appendChild(card);
    });

    contentEl.appendChild(recSection);
  }
}

