/**
 * 생활 날씨 브리핑 모듈 (js/weather.js)
 */

function getWeatherCodeInfo(code) {
  if (code === 0) return { icon: '☀️', desc: '맑음', isPrecip: false };
  if (code === 1 || code === 2) return { icon: '⛅', desc: '구름 조금', isPrecip: false };
  if (code === 3) return { icon: '☁️', desc: '흐림', isPrecip: false };
  if (code === 45 || code === 48) return { icon: '🌫️', desc: '안개', isPrecip: false };
  if (code >= 51 && code <= 57) return { icon: '🌦️', desc: '이슬비', isPrecip: true };
  if ((code >= 61 && code <= 67) || (code >= 80 && code <= 82)) return { icon: '🌧️', desc: '비', isPrecip: true };
  if ((code >= 71 && code <= 77) || (code >= 85 && code <= 86)) return { icon: '❄️', desc: '눈', isPrecip: true };
  if (code >= 95) return { icon: '⛈️', desc: '뇌우', isPrecip: true };
  return { icon: '⛅', desc: '보통', isPrecip: false };
}

async function fetchWeather(showFeedback = false) {
  const loc = appSettings.weatherLocation || DEFAULT_SETTINGS.weatherLocation;
  const locNameEl = document.getElementById('weather-location-name');
  if (locNameEl) locNameEl.textContent = loc.name || '내 위치';

  try {
    const weatherUrl =
      `https://api.open-meteo.com/v1/forecast?latitude=${loc.lat}&longitude=${loc.lon}` +
      `&current=temperature_2m,apparent_temperature,weather_code,precipitation` +
      `&hourly=temperature_2m,apparent_temperature,precipitation_probability,weather_code` +
      `&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max` +
      `&past_days=1&forecast_days=3&timezone=Asia%2FSeoul`;

    const airUrl =
      `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${loc.lat}&longitude=${loc.lon}` +
      `&current=pm10,pm2_5&timezone=Asia%2FSeoul`;

    const [wRes, aRes] = await Promise.all([
      fetch(weatherUrl),
      fetch(airUrl).catch(() => null),
    ]);
    if (!wRes.ok) throw new Error('날씨 API 응답 오류');

    const wData = await wRes.json();
    const aData = aRes && aRes.ok ? await aRes.json() : null;
    lastWeatherPayload = { wData, aData };
    renderWeather(wData, aData);
    if (showFeedback) showToast('날씨 정보를 새로고침했습니다.');
  } catch (err) {
    const descEl = document.getElementById('weather-desc');
    if (descEl) descEl.textContent = '날씨 연결 지연';
  }
}

function getOutfitLayerGuide(baseTemp) {
  if (baseTemp <= 4) return { emoji: '🧥', guide: '패딩·두꺼운 코트, 목도리·기모 이너 필수' };
  if (baseTemp <= 8) return { emoji: '🧥', guide: '울 코트·경량패딩 + 니트 레이어드' };
  if (baseTemp <= 11) return { emoji: '🧥', guide: '트렌치코트·자켓 + 니트나 맨투맨' };
  if (baseTemp <= 16) return { emoji: '🧶', guide: '가디건·자켓 + 긴팔 티셔츠' };
  if (baseTemp <= 19) return { emoji: '👕', guide: '얇은 가디건·맨투맨·긴팔 셔츠' };
  if (baseTemp <= 22) return { emoji: '👕', guide: '얇은 긴팔 또는 반팔 + 얇은 겉옷' };
  if (baseTemp <= 27) return { emoji: '🩳', guide: '반팔·얇은 셔츠·면바지' };
  return { emoji: '🥵', guide: '민소매·린넨·통풍 잘 되는 시원한 옷' };
}

function renderWeather(wData, aData) {
  const cur = wData.current || {};
  const daily = wData.daily || {};
  const hourly = wData.hourly || {};

  const curTemp = typeof cur.temperature_2m === 'number' ? cur.temperature_2m : 0;
  const feelsTemp = typeof cur.apparent_temperature === 'number' ? cur.apparent_temperature : curTemp;
  const codeInfo = getWeatherCodeInfo(cur.weather_code ?? 0);

  // past_days=1 이므로 daily index 0 = 어제, index 1 = 오늘, index 2 = 내일
  const yMax = daily.temperature_2m_max?.[0];
  const tMax = daily.temperature_2m_max?.[1];
  const tMin = daily.temperature_2m_min?.[1];
  const tmMax = daily.temperature_2m_max?.[2];
  const tmMin = daily.temperature_2m_min?.[2];

  document.getElementById('weather-icon').textContent = codeInfo.icon;
  document.getElementById('weather-temp').textContent = `${Math.round(curTemp)}°`;
  document.getElementById('weather-desc').textContent = codeInfo.desc;
  document.getElementById('weather-minmax').textContent =
    `체감 ${Math.round(feelsTemp)}° · 최저 ${tMin !== undefined ? Math.round(tMin) : '--'}° / 최고 ${tMax !== undefined ? Math.round(tMax) : '--'}°`;

  // 미세먼지 배지
  const dustBadge = document.getElementById('weather-dust-badge');
  const pm10 = aData?.current?.pm10;
  const pm25 = aData?.current?.pm2_5;
  if (typeof pm10 === 'number' || typeof pm25 === 'number') {
    let dustLabel = '미세 좋음';
    let dustClass = 'bg-[#4A6B53]/12 text-[#4A6B53]';
    if ((pm10 ?? 0) > 80 || (pm25 ?? 0) > 35) {
      dustLabel = '미세 나쁨 😷';
      dustClass = 'bg-[#C85A53]/15 text-[#C85A53]';
    } else if ((pm10 ?? 0) > 30 || (pm25 ?? 0) > 15) {
      dustLabel = '미세 보통';
      dustClass = 'bg-[#D97706]/15 text-[#B45309]';
    }
    dustBadge.textContent = dustLabel;
    dustBadge.className = `text-[10px] font-bold px-2 py-0.5 rounded-full ${dustClass}`;
    dustBadge.classList.remove('hidden');
  } else {
    dustBadge.classList.add('hidden');
  }

  const now = new Date();
  const isEvening = now.getHours() >= 18; // 저녁 6시 이후부터는 내일 외출 준비 모드
  const todayKey = formatDateKey(now);
  const yestKey = addDaysStr(-1, now);
  const tomorrowKey = addDaysStr(1, now);

  const hourlyTimes = hourly.time || [];
  const hourlyTemps = hourly.temperature_2m || [];
  const hourlyFeels = hourly.apparent_temperature || [];
  const hourlyProbs = hourly.precipitation_probability || [];
  const hourlyCodes = hourly.weather_code || [];

  const compCard = document.getElementById('weather-compare-card');
  const compIcon = document.getElementById('weather-compare-icon');
  const compLabel = document.getElementById('weather-compare-label');
  const compText = document.getElementById('weather-compare-text');

  const umbCard = document.getElementById('weather-umbrella-card');
  const umbIcon = document.getElementById('weather-umbrella-icon');
  const umbLabel = document.getElementById('weather-umbrella-label');
  const umbText = document.getElementById('weather-umbrella-text');

  const outfitTitle = document.getElementById('weather-outfit-title');
  const outfitTag = document.getElementById('weather-outfit-tag');
  const outfitText = document.getElementById('weather-outfit-text');

  if (isEvening && typeof tmMax === 'number' && typeof tmMin === 'number') {
    // ================= 저녁 모드 (18:00~23:59): 내일 옷차림·기온·우산 안내 =================
    compLabel.textContent = '내일 기온 예보';
    umbLabel.textContent = '내일 우산 챙기기';
    outfitTitle.textContent = '내일의 옷차림 가이드 (저녁 브리핑)';

    const diffTomorrowMax = typeof tMax === 'number' ? Number((tmMax - tMax).toFixed(1)) : null;
    let outfitRelTag = '오늘과 비슷하게';
    let outfitRelPrefix = `내일은 최저 ${Math.round(tmMin)}° / 최고 ${Math.round(tmMax)}°로 오늘과 비슷해요.`;

    if (diffTomorrowMax !== null) {
      const absDiff = Math.abs(diffTomorrowMax).toFixed(1);
      if (diffTomorrowMax <= -3) {
        compIcon.textContent = '🥶';
        compText.textContent = `내일 낮 ${Math.round(tmMax)}° (오늘보다 ${absDiff}° 추움)`;
        compCard.className = 'p-2.5 rounded-2xl bg-[#527A9E]/10 border border-[#527A9E]/25 flex items-center gap-2.5';
        outfitRelTag = '오늘보다 따뜻하게';
        outfitRelPrefix = `내일은 오늘보다 ${absDiff}° 낮으니 더 따뜻하게 입으세요.`;
      } else if (diffTomorrowMax <= -1.2) {
        compIcon.textContent = '🌬️';
        compText.textContent = `내일 낮 ${Math.round(tmMax)}° (오늘보다 ${absDiff}° 쌀쌀)`;
        compCard.className = 'p-2.5 rounded-2xl bg-[#527A9E]/[0.07] border border-[#527A9E]/20 flex items-center gap-2.5';
        outfitRelTag = '오늘보다 한 겹 더';
        outfitRelPrefix = `내일은 오늘보다 살짝 쌀쌀하니 겉옷을 챙기세요.`;
      } else if (diffTomorrowMax >= 3) {
        compIcon.textContent = '🌤️';
        compText.textContent = `내일 낮 ${Math.round(tmMax)}° (오늘보다 ${absDiff}° 포근)`;
        compCard.className = 'p-2.5 rounded-2xl bg-[#D97706]/10 border border-[#D97706]/25 flex items-center gap-2.5';
        outfitRelTag = '오늘보다 가볍게';
        outfitRelPrefix = `내일은 오늘보다 ${absDiff}° 따뜻하니 한결 가볍게 입으세요.`;
      } else if (diffTomorrowMax >= 1.2) {
        compIcon.textContent = '☀️';
        compText.textContent = `내일 낮 ${Math.round(tmMax)}° (오늘보다 ${absDiff}° 따뜻)`;
        compCard.className = 'p-2.5 rounded-2xl bg-[#D97706]/[0.07] border border-[#D97706]/20 flex items-center gap-2.5';
        outfitRelTag = '오늘보다 살짝 얇게';
        outfitRelPrefix = `내일은 오늘보다 조금 풀려요.`;
      } else {
        compIcon.textContent = '🌡️';
        compText.textContent = `내일 최저 ${Math.round(tmMin)}° / 최고 ${Math.round(tmMax)}° (오늘과 비슷)`;
        compCard.className = 'p-2.5 rounded-2xl bg-[#F5F1EB]/85 border border-[#E6DFD5] flex items-center gap-2.5';
      }
    }

    // 내일 시간대(06~22시) 강수 및 체감온도 분석
    let maxTomProb = 0;
    let firstTomRainHour = null;
    let tomSnow = false;
    const tomDayFeels = [];

    hourlyTimes.forEach((t, idx) => {
      if (!t.startsWith(tomorrowKey)) return;
      const h = Number(t.slice(11, 13));
      const prob = hourlyProbs[idx] ?? 0;
      const cInfo = getWeatherCodeInfo(hourlyCodes[idx] ?? 0);
      if (prob > maxTomProb) maxTomProb = prob;
      if ((prob >= 40 || cInfo.isPrecip) && firstTomRainHour === null) {
        firstTomRainHour = h;
      }
      if ((hourlyCodes[idx] >= 71 && hourlyCodes[idx] <= 77) || hourlyCodes[idx] === 85 || hourlyCodes[idx] === 86) {
        tomSnow = true;
      }
      if (h >= 7 && h <= 21 && typeof hourlyFeels[idx] === 'number') {
        tomDayFeels.push(hourlyFeels[idx]);
      }
    });

    if (maxTomProb >= 60) {
      umbIcon.textContent = '☔';
      umbText.textContent = `내일 우산 꼭 챙기세요 (${firstTomRainHour !== null ? `${firstTomRainHour}시경 ${tomSnow ? '눈·비' : '비'} · ` : ''}${maxTomProb}%)`;
      umbCard.className = 'p-2.5 rounded-2xl bg-[#527A9E]/12 border border-[#527A9E]/30 flex items-center gap-2.5';
    } else if (maxTomProb >= 35) {
      umbIcon.textContent = '🌂';
      umbText.textContent = `내일 접이식 우산 추천 (강수확률 ${maxTomProb}%)`;
      umbCard.className = 'p-2.5 rounded-2xl bg-[#D97706]/10 border border-[#D97706]/25 flex items-center gap-2.5';
    } else {
      umbIcon.textContent = '✨';
      umbText.textContent = `내일 우산 필요 없어요 (강수확률 ${maxTomProb}%)`;
      umbCard.className = 'p-2.5 rounded-2xl bg-[#F5F1EB]/85 border border-[#E6DFD5] flex items-center gap-2.5';
    }

    const avgTomFeels = tomDayFeels.length > 0
      ? (tomDayFeels.reduce((s, v) => s + v, 0) / tomDayFeels.length)
      : ((tmMin + tmMax) / 2);
    const { emoji, guide } = getOutfitLayerGuide(avgTomFeels);
    const tomRange = tmMax - tmMin;
    const rangeNote = tomRange >= 10 ? ` (일교차 ${Math.round(tomRange)}° 주의)` : '';

    document.getElementById('weather-outfit-icon').textContent = emoji;
    outfitTag.textContent = outfitRelTag;
    outfitTag.classList.remove('hidden');
    outfitText.textContent = `${outfitRelPrefix} ${guide}${rangeNote}`;
  } else {
    // ================= 낮 시간대 (00:00~17:59): 오늘 기준 안내 =================
    compLabel.textContent = '어제와 비교';
    umbLabel.textContent = '우산 챙기기';
    outfitTitle.textContent = '오늘의 옷차림 가이드';

    const curHourStr = String(now.getHours()).padStart(2, '0');
    const yestSameIdx = hourlyTimes.findIndex((t) => t.startsWith(`${yestKey}T${curHourStr}`));
    const yestSameTemp = yestSameIdx >= 0 ? hourlyTemps[yestSameIdx] : null;
    const diffNow = yestSameTemp !== null ? Number((curTemp - yestSameTemp).toFixed(1)) : null;
    const diffMax = (typeof tMax === 'number' && typeof yMax === 'number') ? Number((tMax - yMax).toFixed(1)) : null;

    let outfitRelTag = '어제와 비슷하게';
    let outfitRelPrefix = '어제와 기온이 비슷해요.';
    if (diffNow !== null) {
      const absDiff = Math.abs(diffNow).toFixed(1);
      if (diffNow <= -3) {
        compIcon.textContent = '🥶';
        compText.textContent = `어제보다 ${absDiff}° 낮아요 (확실히 추움)`;
        compCard.className = 'p-2.5 rounded-2xl bg-[#527A9E]/10 border border-[#527A9E]/25 flex items-center gap-2.5';
        outfitRelTag = '어제보다 따뜻하게';
        outfitRelPrefix = `어제보다 ${absDiff}° 추우니 더 따뜻하게 입으세요.`;
      } else if (diffNow <= -1.2) {
        compIcon.textContent = '🌬️';
        compText.textContent = `어제보다 ${absDiff}° 조금 쌀쌀해요`;
        compCard.className = 'p-2.5 rounded-2xl bg-[#527A9E]/[0.07] border border-[#527A9E]/20 flex items-center gap-2.5';
        outfitRelTag = '어제보다 한 겹 더';
        outfitRelPrefix = `어제보다 살짝 쌀쌀하니 겉옷을 챙기세요.`;
      } else if (diffNow >= 3) {
        compIcon.textContent = '🌤️';
        compText.textContent = `어제보다 ${absDiff}° 높아요 (훨씬 포근)`;
        compCard.className = 'p-2.5 rounded-2xl bg-[#D97706]/10 border border-[#D97706]/25 flex items-center gap-2.5';
        outfitRelTag = '어제보다 가볍게';
        outfitRelPrefix = `어제보다 ${absDiff}° 따뜻하니 한결 가볍게 입으세요.`;
      } else if (diffNow >= 1.2) {
        compIcon.textContent = '☀️';
        compText.textContent = `어제보다 ${absDiff}° 조금 따뜻해요`;
        compCard.className = 'p-2.5 rounded-2xl bg-[#D97706]/[0.07] border border-[#D97706]/20 flex items-center gap-2.5';
        outfitRelTag = '어제보다 살짝 얇게';
        outfitRelPrefix = `어제보다 조금 풀렸어요.`;
      } else {
        compIcon.textContent = '🌡️';
        compText.textContent = `어제 이 시간과 비슷해요 (${diffNow >= 0 ? '+' : ''}${diffNow}°)`;
        compCard.className = 'p-2.5 rounded-2xl bg-[#F5F1EB]/85 border border-[#E6DFD5] flex items-center gap-2.5';
      }
    } else if (diffMax !== null) {
      compText.textContent = `오늘 낮 최고는 어제보다 ${diffMax >= 0 ? '+' : ''}${diffMax}°`;
    }

    let maxRemainProb = 0;
    let firstRainHour = null;
    let isSnowExpected = false;

    hourlyTimes.forEach((t, idx) => {
      if (!t.startsWith(todayKey)) return;
      const h = Number(t.slice(11, 13));
      if (h < now.getHours()) return;
      const prob = hourlyProbs[idx] ?? 0;
      const cInfo = getWeatherCodeInfo(hourlyCodes[idx] ?? 0);
      if (prob > maxRemainProb) maxRemainProb = prob;
      if ((prob >= 40 || cInfo.isPrecip) && firstRainHour === null) {
        firstRainHour = h;
      }
      if ((hourlyCodes[idx] >= 71 && hourlyCodes[idx] <= 77) || hourlyCodes[idx] === 85 || hourlyCodes[idx] === 86) {
        isSnowExpected = true;
      }
    });

    if (codeInfo.isPrecip || (cur.precipitation ?? 0) > 0) {
      umbIcon.textContent = '☔';
      umbText.textContent = `우산 필수! 지금 ${isSnowExpected ? '눈' : '비'}가 오고 있어요`;
      umbCard.className = 'p-2.5 rounded-2xl bg-[#527A9E]/12 border border-[#527A9E]/30 flex items-center gap-2.5';
    } else if (maxRemainProb >= 60) {
      umbIcon.textContent = '☔';
      umbText.textContent = `우산 꼭 챙기세요 (${firstRainHour !== null ? `${firstRainHour}시경 · ` : ''}${maxRemainProb}%)`;
      umbCard.className = 'p-2.5 rounded-2xl bg-[#527A9E]/12 border border-[#527A9E]/30 flex items-center gap-2.5';
    } else if (maxRemainProb >= 35) {
      umbIcon.textContent = '🌂';
      umbText.textContent = `접이식 우산 추천 (강수확률 ${maxRemainProb}%)`;
      umbCard.className = 'p-2.5 rounded-2xl bg-[#D97706]/10 border border-[#D97706]/25 flex items-center gap-2.5';
    } else {
      umbIcon.textContent = '✨';
      umbText.textContent = `우산 필요 없어요 (강수확률 ${maxRemainProb}%)`;
      umbCard.className = 'p-2.5 rounded-2xl bg-[#F5F1EB]/85 border border-[#E6DFD5] flex items-center gap-2.5';
    }

    const baseTemp = typeof feelsTemp === 'number' ? feelsTemp : curTemp;
    const { emoji, guide } = getOutfitLayerGuide(baseTemp);
    const dayRange = (typeof tMax === 'number' && typeof tMin === 'number') ? (tMax - tMin) : 0;
    const rangeNote = dayRange >= 10 ? ` (일교차 ${Math.round(dayRange)}° 주의)` : '';

    document.getElementById('weather-outfit-icon').textContent = emoji;
    outfitTag.textContent = outfitRelTag;
    outfitTag.classList.remove('hidden');
    outfitText.textContent = `${outfitRelPrefix} ${guide}${rangeNote}`;
  }
}
