/**
 * 나무💚 임신 주차 · 인터랙티브 캐릭터 · 공신력 기반 주별 가이드 모듈 (js/baby.js)
 * - 플러그인(Plug-and-Play) 구조: 기존 core.js / sync-settings.js / main.js 수정 없이 동작
 * - index.html 하단에서 sync-settings.js 다음, main.js 바로 앞에 1줄만 추가하면 자동 마운트됨
 * - 기준 출처: 보건복지부 임신육아종합포털 '아이사랑' · 질병관리청 국가건강정보포털
 * - 버전: v1.4.0
 */

(function () {
  const BABY_MODULE_VERSION = 'v1.4.0';

  // =========================================================================
  // 1. 공통 코어(core.js) 설정 및 화면 모듈 목록에 자동 등록
  // =========================================================================
  if (typeof STORAGE_KEYS !== 'undefined') {
    STORAGE_KEYS.BABY_VOICE = 'home_dash_baby_voice_v1';
  }

  if (typeof MODULE_DEFINITIONS !== 'undefined' && !MODULE_DEFINITIONS.some((m) => m.key === 'baby')) {
    MODULE_DEFINITIONS.splice(2, 0, {
      key: 'baby',
      icon: '🌱',
      label: '나무💚 임신 주차 · 주별 가이드',
      desc: '자동 주차·D-Day · 터치 반응형 아기 캐릭터/말소리 · 공신력 주별 정보',
    });
  }

  if (typeof DEFAULT_MODULES !== 'undefined' && typeof DEFAULT_MODULES.baby === 'undefined') {
    DEFAULT_MODULES.baby = true;
  }

  if (typeof DEFAULT_SETTINGS !== 'undefined') {
    DEFAULT_SETTINGS.babyInfo = {
      name: '나무💚',
      dueDate: '2027-04-05',
    };
  }

  if (typeof appSettings !== 'undefined') {
    appSettings.babyInfo = Object.assign(
      { name: '나무💚', dueDate: '2027-04-05' },
      appSettings.babyInfo || {}
    );
  }

  // 모듈 내부 상태
  let babyViewingWeek = null;
  let babyActiveTab = 'baby';
  let babyBubbleIndex = Math.floor(Date.now() / 86400000);
  let babyPoseIndex = Math.floor(Date.now() / 86400000) % 5;
  let babyVoiceEnabled = typeof loadJSON === 'function'
    ? loadJSON('home_dash_baby_voice_v1', true)
    : true;
  let babyLastDateKey = typeof formatDateKey === 'function' ? formatDateKey(new Date()) : '';

  // =========================================================================
  // 2. 아기 포즈·표정(5종) 및 주차 성장 단계별 커스텀 SVG 생성
  // =========================================================================
  const BABY_POSES = [
    {
      id: 'sleep',
      moodLabel: '😴 새근새근',
      effectIcon: '💤',
      messages: [
        '엄마 나는 건강해요! 너무 걱정하지 말아요',
        '엄마 심장 소리가 자장가처럼 들려서 너무 포근해요',
        '오늘도 뱃속에서 푹 자면서 쑥쑥 크고 있어요!',
      ],
    },
    {
      id: 'smile',
      moodLabel: '😊 방긋 웃음',
      effectIcon: '🌸',
      messages: [
        '엄마, 아빠를 만나기 위해 열심히 준비 중이에요!',
        '엄마가 웃으면 나도 뱃속에서 기분이 엄청 좋아져요!',
        '오늘도 맛있는 거 먹고 기분 좋은 하루 보내요!',
      ],
    },
    {
      id: 'kick',
      moodLabel: '🦶 꼼지락 태동',
      effectIcon: '💫',
      messages: [
        '엄마! 나 여기 있어요~ 톡톡 발차기 인사!',
        '아빠 손 배에 올려주세요, 내가 인사해 줄게요!',
        '오늘 컨디션 최고! 뱃속에서 체조하는 중이에요!',
      ],
    },
    {
      id: 'love',
      moodLabel: '💚 하트 뿅뿅',
      effectIcon: '💚',
      messages: [
        '아빠 목소리 들릴 때가 제일 편안하고 좋아요',
        '엄마 아빠 사랑해요! 우리 곧 만나요!',
        '우리 가족 만날 날을 손꼽아 기다리고 있어요',
      ],
    },
    {
      id: 'stretch',
      moodLabel: '✨ 기지개 쭉',
      effectIcon: '✨',
      messages: [
        '기지개 쭉~ 어제보다 조금 더 컸답니다!',
        '엄마 오늘도 물 많이 마시고 잠깐씩 꼭 쉬어주세요!',
        '건강하게 자라서 예쁜 모습으로 찾아갈게요!',
      ],
    },
  ];

  function getBabyStageKey(weeks, isBorn) {
    if (isBorn) return 'born';
    if (weeks <= 13) return 'early';
    if (weeks <= 27) return 'mid';
    return 'late';
  }

  function buildBabyAvatarSVG(stageKey, poseIdx) {
    const pose = BABY_POSES[Math.abs(poseIdx) % BABY_POSES.length] || BABY_POSES[0];
    const bgColor = stageKey === 'born'
      ? '#FCEEE8'
      : stageKey === 'late'
        ? '#E6F4EC'
        : stageKey === 'early'
          ? '#EEF6E8'
          : '#E9F2EC';

    // 임신 주차 성장 단계에 따른 아기 크기·체형 변화
    const headR = stageKey === 'early' ? 11.5 : (stageKey === 'late' || stageKey === 'born') ? 15.2 : 13.8;
    const bodyRx = stageKey === 'early' ? 11 : (stageKey === 'late' || stageKey === 'born') ? 17 : 14.5;
    const bodyRy = stageKey === 'early' ? 9.5 : (stageKey === 'late' || stageKey === 'born') ? 13.5 : 11.8;

    let faceSvg = '';
    if (pose.id === 'sleep') {
      faceSvg = `
        <path d="M32 34 Q34.5 36.5 37 34" fill="none" stroke="#6E4E42" stroke-width="1.7" stroke-linecap="round" />
        <path d="M41 34 Q43.5 36.5 46 34" fill="none" stroke="#6E4E42" stroke-width="1.7" stroke-linecap="round" />
        <path d="M37.5 39 Q39.5 40.5 41.5 39" fill="none" stroke="#B67267" stroke-width="1.4" stroke-linecap="round" />
        <text x="53" y="25" font-size="8" font-weight="bold" fill="#4A6B53" opacity="0.85">zZ</text>
      `;
    } else if (pose.id === 'smile') {
      faceSvg = `
        <path d="M32 35 Q34.5 31.5 37 35" fill="none" stroke="#5A3E34" stroke-width="1.8" stroke-linecap="round" />
        <path d="M41 35 Q43.5 31.5 46 35" fill="none" stroke="#5A3E34" stroke-width="1.8" stroke-linecap="round" />
        <path d="M36 39 Q39.5 43.2 43 39 Z" fill="#E68A82" />
      `;
    } else if (pose.id === 'kick') {
      faceSvg = `
        <circle cx="34.5" cy="34" r="2.1" fill="#4B342C" />
        <circle cx="33.8" cy="33.3" r="0.7" fill="#FFFFFF" />
        <circle cx="43.5" cy="34" r="2.1" fill="#4B342C" />
        <circle cx="42.8" cy="33.3" r="0.7" fill="#FFFFFF" />
        <circle cx="39" cy="39.5" r="2.1" fill="#E68A82" />
        <path d="M22 57 L18 55 M23 61 L19 62" stroke="#D97706" stroke-width="1.6" stroke-linecap="round" />
      `;
    } else if (pose.id === 'love') {
      faceSvg = `
        <path d="M32 35 Q34.5 31.8 37 35" fill="none" stroke="#5A3E34" stroke-width="1.8" stroke-linecap="round" />
        <circle cx="43.5" cy="34" r="2.0" fill="#4B342C" />
        <circle cx="42.9" cy="33.3" r="0.65" fill="#FFFFFF" />
        <path d="M36.8 39 Q39.5 42 42.2 39" fill="none" stroke="#C86D67" stroke-width="1.7" stroke-linecap="round" />
        <path d="M56 26 C56 23.5, 59.5 23.5, 59.5 26 C59.5 28.2, 56 30.2, 56 30.2 C56 30.2, 52.5 28.2, 52.5 26 C52.5 23.5, 56 23.5, 56 26 Z" fill="#4A6B53" />
      `;
    } else {
      faceSvg = `
        <circle cx="34.5" cy="34" r="2.0" fill="#4B342C" />
        <circle cx="33.9" cy="33.2" r="0.75" fill="#FFFFFF" />
        <circle cx="43.5" cy="34" r="2.0" fill="#4B342C" />
        <circle cx="42.9" cy="33.2" r="0.75" fill="#FFFFFF" />
        <path d="M36.5 39 Q39.5 42.2 42.5 39" fill="none" stroke="#C86D67" stroke-width="1.7" stroke-linecap="round" />
        <path d="M56 22 L57 24.5 L59.5 25.5 L57 26.5 L56 29 L55 26.5 L52.5 25.5 L55 24.5 Z" fill="#D97706" />
      `;
    }

    const limbsSvg = pose.id === 'stretch'
      ? `
        <circle cx="24" cy="43" r="3.6" fill="#FDE0D2" stroke="#EABAA7" stroke-width="0.8" />
        <circle cx="55" cy="41" r="3.6" fill="#FDE0D2" stroke="#EABAA7" stroke-width="0.8" />
        <ellipse cx="32" cy="61" rx="4.4" ry="2.9" fill="#FDE0D2" />
        <ellipse cx="48" cy="61" rx="4.4" ry="2.9" fill="#FDE0D2" />
      `
      : pose.id === 'kick'
        ? `
          <circle cx="51" cy="46" r="3.5" fill="#FDE0D2" stroke="#EABAA7" stroke-width="0.8" />
          <ellipse cx="28" cy="58" rx="4.8" ry="3.0" transform="rotate(-22 28 58)" fill="#FDE0D2" stroke="#EABAA7" stroke-width="0.8" />
          <ellipse cx="43" cy="61" rx="4.2" ry="2.8" fill="#FDE0D2" />
        `
        : `
          <circle cx="49" cy="46" r="3.5" fill="#FDE0D2" stroke="#EABAA7" stroke-width="0.8" />
          <ellipse cx="33" cy="60" rx="4.2" ry="2.8" fill="#FDE0D2" />
        `;

    // 출생 전: 나무 새싹 포인트 / 출생 후: 포근한 신생아 속싸개
    const stageDetailSvg = stageKey === 'born'
      ? `
        <path d="M25 50 Q40 45 55 50 Q56 64 40 66 Q24 64 25 50 Z" fill="#FFFFFF" stroke="#E6DFD5" stroke-width="1.2" />
        <path d="M29 52 L50 61" stroke="#E6DFD5" stroke-width="1.2" stroke-linecap="round" />
        <path d="M39 16 C39 10, 46 8, 49 12 C46 15, 42 15.5, 39 16 Z" fill="#4A6B53" />
      `
      : `
        <ellipse cx="41" cy="52" rx="${bodyRx}" ry="${bodyRy}" fill="#FBD5C4" />
        ${limbsSvg}
        <path d="M39 17 C39 11, 46 8, 49 12 C46 15, 42 16, 39 17 Z" fill="#4A6B53" />
        <path d="M39 17 C39 12, 33 9, 30 13 C33 16, 36 16, 39 17 Z" fill="#6D9778" />
      `;

    return `
      <svg viewBox="0 0 80 80" class="w-full h-full" aria-hidden="true">
        <circle cx="40" cy="42" r="31" fill="${bgColor}" />
        ${stageDetailSvg}
        <circle cx="39" cy="34" r="${headR}" fill="#FDE0D2" />
        <circle cx="${(39 - headR + 0.5).toFixed(1)}" cy="35" r="3.1" fill="#FBD5C4" />
        <circle cx="32.5" cy="38.2" r="2.4" fill="#F5A8A0" opacity="0.58" />
        <circle cx="45.5" cy="38.2" r="2.4" fill="#F5A8A0" opacity="0.58" />
        ${faceSvg}
      </svg>
    `;
  }

  // 한국어 TTS 음성 출력
  function speakBabyMessage(text) {
    if (!babyVoiceEnabled || !text) return;
    try {
      if (!('speechSynthesis' in window)) return;
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text);
      utter.lang = 'ko-KR';
      utter.pitch = 1.38;
      utter.rate = 1.02;
      utter.volume = 0.9;
      const voices = window.speechSynthesis.getVoices ? window.speechSynthesis.getVoices() : [];
      const koVoice = voices.find((v) => v.lang && v.lang.toLowerCase().startsWith('ko'));
      if (koVoice) utter.voice = koVoice;
      window.speechSynthesis.speak(utter);
    } catch (e) {}
  }

  function updateBabyVoiceButtonUI() {
    const btn = document.getElementById('baby-voice-toggle');
    if (!btn) return;
    if (babyVoiceEnabled) {
      btn.textContent = '🔊';
      btn.title = '말소리 켜짐 (눌러서 무음 전환)';
      btn.className = 'shrink-0 w-9 h-9 rounded-2xl bg-[#4A6B53]/12 hover:bg-[#4A6B53]/20 active:scale-95 transition border border-[#4A6B53]/30 text-sm flex items-center justify-center';
    } else {
      btn.textContent = '🔇';
      btn.title = '무음 모드 (눌러서 말소리 켜기)';
      btn.className = 'shrink-0 w-9 h-9 rounded-2xl bg-[#F5F1EB] hover:bg-[#E6DFD5]/70 active:scale-95 transition border border-[#E6DFD5] text-sm flex items-center justify-center opacity-75';
    }
  }

  function triggerBabyInteraction(shouldSpeak = true) {
    babyPoseIndex = (babyPoseIndex + 1) % BABY_POSES.length;
    babyBubbleIndex++;
    renderBabySection();

    const wrap = document.getElementById('baby-svg-wrap');
    if (wrap) {
      wrap.classList.remove('baby-svg-idle', 'baby-svg-pop');
      void wrap.offsetWidth;
      wrap.classList.add('baby-svg-pop');
      setTimeout(() => {
        wrap.classList.remove('baby-svg-pop');
        wrap.classList.add('baby-svg-idle');
      }, 500);
    }

    const pose = BABY_POSES[babyPoseIndex % BABY_POSES.length];
    const effectLayer = document.getElementById('baby-effect-layer');
    if (effectLayer) {
      const pop = document.createElement('span');
      pop.className = 'baby-heart-pop absolute left-1/2 top-1 text-base select-none pointer-events-none';
      pop.textContent = pose.effectIcon;
      effectLayer.appendChild(pop);
      setTimeout(() => pop.remove(), 950);
    }

    const msgList = pose.messages || [];
    const spokenText = msgList[Math.abs(babyBubbleIndex) % msgList.length] || '';
    if (shouldSpeak) speakBabyMessage(spokenText);
  }

  // =========================================================================
  // 3. 공신력 기관 기준 주별 가이드 데이터 (보건복지부 아이사랑 · 질병관리청)
  // =========================================================================
  const PREGNANCY_WEEKLY_DATA = {
    20: {
      size: '약 25cm · 300g',
      compare: '🍌 바나나 한 개 크기',
      babyTitle: '임신 반환점! 태동이 또렷해져요',
      baby: '임신 기간의 딱 절반을 지났어요. 피부를 보호하는 태지가 생기고, 손가락·발가락 움직임이 활발해져 초산모도 몽글몽글한 태동을 느끼기 시작하는 시기입니다.',
      momTitle: '자궁이 배꼽 높이까지 올라와요',
      mom: '배가 본격적으로 나오며 무게중심이 변해 허리·등이 뻐근할 수 있어요. 철분 요구량이 늘어나므로 철분제 복용을 시작하고 균형 잡힌 식단을 유지하세요.',
      dadTitle: '정밀 초음파 함께 보러 가기',
      dad: '20~24주 사이에 진행하는 중기 정밀 초음파에 함께 동행해 아기의 손발과 심장 소리를 확인하면 큰 감동과 응원이 됩니다.',
      checkupTitle: '중기 정밀 초음파 · 철분제 복용 시작',
      checkup: '정기 산전진찰(4주 간격)과 함께 태아의 주요 장기와 구조를 자세히 확인하는 중기 정밀 초음파를 시행하는 시기입니다(20~24주).',
    },
    21: {
      size: '약 26.5cm · 360g',
      compare: '🥕 큰 당근 크기',
      babyTitle: '양수를 삼키며 소화 연습을 해요',
      baby: '태아가 매일 양수를 조금씩 삼키며 소화기관과 신장 기능을 연습합니다. 눈썹과 눈꺼풀이 완성되고 팔다리 비율이 점차 균형을 잡아가요.',
      momTitle: '다리 붓기와 정맥류 예방이 필요해요',
      mom: '혈액량이 크게 늘면서 다리가 쉽게 붓고 밤에 종아리에 쥐가 날 수 있어요. 오래 서 있기를 피하고 잠들기 전 가벼운 종아리 스트레칭이 도움이 됩니다.',
      dadTitle: '잠자기 전 다리·발 마사지 챙기기',
      dad: '한울님 다리가 붓거나 쥐가 날 때 발끝을 부드럽게 당겨주고 종아리를 아래에서 위로 쓸어 올려 마사지해 주세요.',
      checkupTitle: '정기 산전진찰(4주 간격) · 정밀 초음파',
      checkup: '혈압·체중·소변(단백뇨·당뇨) 검사를 정기적으로 확인하며, 정밀 초음파가 남았다면 24주 전까지 예약·진행합니다.',
    },
    22: {
      size: '약 27.5cm · 430g',
      compare: '🥭 파파야 크기',
      babyTitle: '입술·눈꺼풀이 또렷해지고 감각이 자라요',
      baby: '신생아의 축소판처럼 얼굴 윤곽이 또렷해집니다. 촉각과 청각 신경이 발달해 엄마의 심장 박동과 혈류 소리를 늘 들으며 안정감을 느껴요.',
      momTitle: '튼살 보습과 구강 관리에 신경 쓰세요',
      mom: '배와 가슴 피부가 빠르게 늘어나 가렵거나 튼살이 생기기 쉬워요. 보습제를 넉넉히 바르고, 임신성 치은염 예방을 위해 부드러운 칫솔로 관리하세요.',
      dadTitle: '튼살 크림 발라주며 태담 나누기',
      dad: '저녁에 배에 보습 크림을 부드럽게 발라주면서 하루 일과를 들려주면, 아기 태교와 엄마 케어를 한 번에 챙길 수 있어요.',
      checkupTitle: '중기 정밀 초음파 마무리 · 치과 검진',
      checkup: '임신 중기는 치과 스케일링 등 구강 진료를 받기 가장 안전한 시기입니다. 24~28주 임신성 당뇨 검사 일정을 미리 체크해 두세요.',
    },
    23: {
      size: '약 29cm · 500~540g',
      compare: '🍜 라면 봉지 / 큰 망고 크기',
      babyTitle: '청력이 거의 완성되어 소리를 잘 들어요',
      baby: '청각 기관이 거의 완성되어 자궁 밖 엄마·아빠 목소리와 주변 소리를 또렷하게 듣습니다. 폐의 혈관이 발달해 호흡 연습을 시작하고, 표정이 한층 풍부해져요.',
      momTitle: '변비·치질 예방과 부종 관리가 중요해요',
      mom: '황체 호르몬과 커진 자궁의 압박으로 변비·치질과 손발 부종이 생기기 쉽습니다. 수분과 식이섬유를 충분히 섭취하고, 증상이 있으면 따뜻한 좌욕이 도움이 됩니다.',
      dadTitle: '둘만의 소소한 데이트 & 부드러운 태담',
      dad: '임신 후기로 갈수록 둘만의 외출이 어려워지니 가벼운 식사·산책 데이트를 계획해 보세요. 태아 청력이 발달한 시기라 아빠의 차분한 목소리 태담이 아주 좋아요.',
      checkupTitle: '임신성 당뇨 선별검사(24~28주) 예고',
      checkup: '정기 검진(4주 간격)을 유지하며, 다음 검진(24~28주)에 시행할 임신성 당뇨 선별검사(경구 당부하 검사)와 중기 빈혈 검사 일정을 확인하세요.',
    },
    24: {
      size: '약 30cm · 600g',
      compare: '🌽 옥수수 한 자루 크기',
      babyTitle: '폐에서 호흡을 돕는 물질이 만들어져요',
      baby: '폐포 발달과 함께 호흡을 돕는 계면활성제 생성이 시작됩니다. 내이(평형기관)가 발달해 양수 속에서 몸의 위아래 방향을 느끼며 활발히 움직여요.',
      momTitle: '임신성 당뇨·빈혈 관리에 유의하세요',
      mom: '임신 중반을 넘기며 인슐린 저항성이 커져 혈당이 오르기 쉽습니다. 단 음식과 과도한 탄수화물을 줄이고, 어지럼증이나 피로가 심하면 빈혈 수치를 확인하세요.',
      dadTitle: '임당 검사 동행 & 건강한 간식 챙기기',
      dad: '임신성 당뇨 검사는 시약을 마시고 1시간 대기해야 해 속이 울렁거릴 수 있어요. 가능하면 병원에 동행하고, 견과류·토마토 같은 건강한 간식을 챙겨주세요.',
      checkupTitle: '임신성 당뇨 선별검사 · 중기 빈혈 검사(24~28주)',
      checkup: '50g 경구 당부하 검사(임신성 당뇨 선별)와 혈액 빈혈 검사를 시행하는 핵심 시기입니다. 기준치 초과 시 100g 확진 검사를 진행합니다.',
    },
    25: {
      size: '약 34cm · 660~700g',
      compare: '🥦 콜리플라워 크기',
      babyTitle: '모세혈관이 자라 피부가 분홍빛이 돼요',
      baby: '피부 아래 모세혈관이 촘촘히 형성되고, 콧구멍이 열려 호흡 연습이 더욱 활발해집니다. 규칙적인 수면과 각성 리듬이 생겨 특정 시간대에 태동이 잦아져요.',
      momTitle: '속쓰림·소화불량엔 소량씩 자주 드세요',
      mom: '자궁이 위를 아래에서 밀어 올려 식후 더부룩함이나 역류성 속쓰림이 생길 수 있어요. 한 번에 많이 먹기보다 조금씩 나누어 먹고, 식후 바로 눕지 않는 게 좋습니다.',
      dadTitle: '무거운 집안일 전담 & 수면 환경 점검',
      dad: '청소기 돌리기·장보기처럼 허리에 부담이 가는 일은 아빠가 전담해 주세요. 잠잘 때 답답하지 않도록 실내 온습도를 쾌적하게 맞춰주면 좋습니다.',
      checkupTitle: '임신성 당뇨·빈혈 검사 적기(24~28주)',
      checkup: '아직 임신성 당뇨와 빈혈 검사를 받지 않았다면 28주 이전에 꼭 완료하세요. 매 검진 시 혈압과 소변 단백뇨 수치를 꼼꼼히 확인합니다.',
    },
    26: {
      size: '약 35.5cm · 760~800g',
      compare: '🥬 작은 양상추 크기',
      babyTitle: '감고 있던 눈을 조금씩 뜨기 시작해요',
      baby: '붙어 있던 눈꺼풀이 열리며 빛 자극에 반응하기 시작합니다. 뇌파 활동이 활발해져 엄마·아빠의 목소리와 손길에 즉각적으로 반응하는 경우가 늘어나요.',
      momTitle: '왼쪽으로 눕는 수면 자세가 편안해요',
      mom: '임신 중기 막바지로 배가 묵직해지며 허리·골반 통증과 불면이 생기기 쉬워요. 왼쪽 옆으로 누워 무릎 사이에 바디필로우를 끼우면 태반 혈류 순환에 유리합니다.',
      dadTitle: '조리원·산후도우미 & 육아휴직 계획 점검',
      dad: '산후조리원, 산후도우미 예약과 출산·육아휴직 일정을 함께 점검하기 좋은 시기입니다. 밤에 뒤척이는 한울님 등을 가볍게 토닥여 주세요.',
      checkupTitle: '임당 검사 결과 확인 · Rh 음성 주사 확인',
      checkup: '임신성 당뇨 검사 결과를 확인하고 식단·운동 관리 여부를 점검합니다. 산모가 Rh 음성 혈액형이라면 28주 항체 주사(로감) 일정을 미리 확인하세요.',
    },
    27: {
      size: '약 36.5cm · 870~950g',
      compare: '🥬 작은 배추 크기',
      babyTitle: '뇌 주름이 생기고 딸꾹질도 해요',
      baby: '뇌 표면에 주름이 잡히며 신경 회로가 빠르게 발달합니다. 양수를 삼키며 딸꾹질을 하기도 해서 배에서 규칙적이고 톡톡 튀는 작은 떨림이 느껴질 수 있어요.',
      momTitle: '임신 후기 진입 직전! 휴식이 보약이에요',
      mom: '이제 곧 임신 후기(28주)입니다. 손발 부종과 피로감이 커질 수 있으니 틈틈이 다리를 심장보다 높게 올려 쉬고, 짠 음식 섭취를 줄여주세요.',
      dadTitle: '백일해(Tdap) 가족 예방접종 함께 챙기기',
      dad: '27~36주는 산모 백일해(Tdap) 접종 권장 기간입니다. 아빠와 양가 조부모 등 아기를 돌볼 가족도 출산 최소 2주 전까지 함께 접종하는 것이 안전합니다.',
      checkupTitle: '백일해(Tdap) 예방접종 권장 기간(27~36주) 시작',
      checkup: '질병관리청 권장: 매 임신 시 27~36주 사이 산모 Tdap(백일해) 접종을 통해 신생아에게 방어 항체를 전달합니다. 임당·빈혈 검사도 마무리하세요.',
    },
    28: {
      size: '약 37.5cm · 1.0~1.1kg',
      compare: '🎃 작은 단호박 크기',
      babyTitle: '드디어 1kg 돌파! 임신 후기 시작',
      baby: '태아 체중이 1kg을 넘기고 피하지방이 쌓이기 시작합니다. 시각·청각·미각이 한층 정교해지며 렘(REM) 수면 단계가 나타나 꿈을 꾸듯 눈동자가 움직여요.',
      momTitle: '가진통(배 뭉침)과 호흡곤란에 유의하세요',
      mom: '임신 후기(8개월)에 접어들며 간헐적이고 불규칙한 배 뭉침(가진통)이 나타날 수 있어요. 휴식해도 가라앉지 않는 규칙적 통증이나 출혈이 있으면 즉시 병원에 연락하세요.',
      dadTitle: '2주 간격 검진 일정 함께 챙기기',
      dad: '28주부터는 산전 검진이 2주 간격으로 잦아집니다. 입체 초음파나 정기 검진 일정을 가족 캘린더에 등록해 두고 가능한 함께 동행해 주세요.',
      checkupTitle: '정기 검진 2주 간격 전환(28~36주) · 백일해 접종',
      checkup: '28주부터는 2주마다 산전 진찰을 받습니다. 백일해(Tdap) 접종, Rh 음성 산모 로감 주사, 28~30주 입체 초음파를 확인하는 시기입니다.',
    },
    29: {
      size: '약 38.5cm · 1.15~1.25kg',
      compare: '🍈 작은 멜론 크기',
      babyTitle: '뼈와 근육이 단단해지고 태동이 묵직해요',
      baby: '뼈에 칼슘이 활발히 축적되고 근육과 폐가 빠르게 성숙합니다. 자궁 안 공간이 조금씩 좁아지면서 발차기나 팔꿈치 밀기 같은 힘 있는 태동이 느껴져요.',
      momTitle: '철분·칼슘·단백질 섭취를 늘려주세요',
      mom: '태아 성장 속도가 빨라져 철분과 칼슘 소모가 크게 늘어납니다. 철분제는 비타민C와 함께 먹으면 흡수가 잘되고, 유제품·두부 등으로 칼슘을 보충하세요.',
      dadTitle: '출산·육아 필수품 리스트 함께 정리하기',
      dad: '한울님 영양제 복용을 챙겨주시고, 아기 침대·카시트·유모차·배냇저고리 등 필수 출산용품 목록을 부담 없이 조금씩 준비해 나가세요.',
      checkupTitle: '2주 간격 정기 검진 · 태아 위치 확인 시작',
      checkup: '혈압·부종·단백뇨 체크로 임신중독증 징후를 살피고, 초음파로 태아 성장 속도와 위치(두위/역아)를 확인하기 시작합니다.',
    },
    30: {
      size: '약 40cm · 1.3~1.4kg',
      compare: '🥬 양배추 한 통 크기',
      babyTitle: '키 40cm 도달! 뇌가 빠르게 발달해요',
      baby: '태아 키가 약 40cm까지 자랐고 뇌 용량이 크게 늘어납니다. 스스로 체온을 조절하는 능력이 생기면서 몸을 덮고 있던 솜털이 서서히 빠지기 시작해요.',
      momTitle: '빈뇨와 요통이 잦아지니 무리하지 마세요',
      mom: '배 무게가 늘어나 허리·골반 부담이 커지고 밤에 화장실을 자주 가게 됩니다. 장시간 이동이나 무리한 외출은 줄이고 틈틈이 누워 휴식을 취하세요.',
      dadTitle: '임신 후기 휴식 중심 일상으로 전환',
      dad: '근교 나들이나 만삭 사진 촬영을 계획하신다면 체력 부담이 덜한 30~32주 전후가 적당합니다. 이동 동선은 최대한 여유롭게 잡아주세요.',
      checkupTitle: '2주 간격 정기 검진 · 백일해 접종 체크',
      checkup: '2주 간격 정기 산전진찰을 이어갑니다. 아직 백일해(Tdap) 예방접종을 하지 않았다면 36주 전(가급적 32주 전후)에 접종을 권장합니다.',
    },
    31: {
      size: '약 41cm · 1.5~1.6kg',
      compare: '🥥 코코넛 크기',
      babyTitle: '오감이 모두 깨어나고 통통해져요',
      baby: '시각·청각·미각·후각·촉각이 모두 작동하며, 피하지방이 쌓여 팔다리가 통통해집니다. 엄마가 먹은 음식의 은은한 향도 양수를 통해 느낄 수 있어요.',
      momTitle: '초유 비침과 불규칙 배 뭉침을 살피세요',
      mom: '유방에서 맑거나 노란빛 초유가 조금씩 비칠 수 있는데 자연스러운 수유 준비 과정입니다. 배 뭉침이 잦다면 억지로 참지 말고 바로 옆으로 누워 쉬세요.',
      dadTitle: '응급 분만실 연락처 & 이동 경로 숙지',
      dad: '출산 예정 병원 분만실 직통 번호와 야간 이동 경로를 휴대폰에 저장해 두고, 산모수첩 보관 위치도 함께 확인해 두세요.',
      checkupTitle: '2주 간격 정기 검진 · 양수량/태반 위치 확인',
      checkup: '초음파로 태아 예상 체중, 양수량, 태반 위치를 점검합니다. 중기에 전치태반 소견이 있었다면 자궁 성장에 따라 올라갔는지 재확인합니다.',
    },
    32: {
      size: '약 42.5cm · 1.7~1.8kg',
      compare: '🍍 파인애플 크기',
      babyTitle: '머리를 아래로 두고 출산 자세를 잡아요',
      baby: '대부분의 태아가 출산을 준비하며 머리가 골반 쪽을 향하는 두위 자세로 돌아눕습니다. 손톱·발톱과 머리카락이 제법 자라고 폐 성숙이 막바지에 가까워져요.',
      momTitle: '매일 태동 체크 습관을 들여보세요',
      mom: '자궁이 갈비뼈 가까이 올라와 숨이 차고 속쓰림이 심해질 수 있어요. 식사 후 조용히 누워 2시간 이내 태동이 10회 이상 느껴지는지 살피는 습관이 안심에 도움이 됩니다.',
      dadTitle: '대형 육아용품 세척·설치 미리 시작하기',
      dad: '출산 직전에는 체력이 많이 떨어지므로 아기 침대 조립, 아기 옷 세탁, 젖병 소독기 정리 등을 32~35주 사이에 미리 해두면 훨씬 여유롭습니다.',
      checkupTitle: '후기 혈액검사 · 태아 위치(두위/역아) 확인',
      checkup: '2주 간격 정기 검진과 함께 임신 후기 빈혈·간기능 혈액검사를 진행하며, 태아가 머리를 아래로 잘 돌렸는지 확인합니다.',
    },
    33: {
      size: '약 43.5cm · 1.9~2.0kg',
      compare: '🍍 큰 파인애플 크기',
      babyTitle: '체중 2kg 도달! 엄마 면역력을 받아요',
      baby: '몸무게가 약 2kg에 이르며 태반을 통해 엄마의 면역 항체를 전달받습니다. 두개골은 출산 시 산도를 유연하게 통과할 수 있도록 아직 부드럽게 열려 있어요.',
      momTitle: '손목 저림과 골반 뻐근함을 풀어주세요',
      mom: '부종으로 손목·손가락이 저리는 수근관 증후군이 나타날 수 있어요. 손목 무리를 피하고 따뜻한 물 찜질과 가벼운 스트레칭으로 순환을 도와주세요.',
      dadTitle: '출산 가방(입원 준비물) 체크리스트 시작',
      dad: '산모수첩, 신분증, 수유브라, 산모패드, 세면도구, 아기 배냇저고리·속싸개 등 출산 가방 품목을 함께 리스트업해 챙기기 시작하세요.',
      checkupTitle: '2주 간격 정기 검진 · 백일해 접종 마감 임박',
      checkup: '혈압·단백뇨·태아 성장을 정기적으로 확인합니다. 백일해(Tdap) 미접종 시 36주 전까지 꼭 접종 완료하세요.',
    },
    34: {
      size: '약 45cm · 2.1~2.3kg',
      compare: '🍈 큰 멜론 크기',
      babyTitle: '폐와 신경계가 거의 성숙했어요',
      baby: '폐와 중추신경계가 크게 발달해 외부 환경에 적응할 준비가 거의 되어갑니다. 피부가 매끄럽게 펴지고, 출산 시 마찰을 줄여줄 태지가 두꺼워져요.',
      momTitle: '급격한 부종·두통·시야 흐림은 즉시 확인',
      mom: '피로가 커지니 낮에 30분 정도 짧은 낮잠으로 체력을 보충하세요. 단, 얼굴·손이 갑자기 심하게 붓거나 두통·시야 흐림이 동반되면 임신중독증 확인이 필요합니다.',
      dadTitle: '신생아 카시트 장착 & 출산 휴가 공유',
      dad: '퇴원할 때 신생아 카시트는 필수입니다! 차량에 미리 설치해 각도와 벨트를 연습해 두고, 직장에 출산 예정일과 비상 연락 계획을 공유해 두세요.',
      checkupTitle: '막달 종합검사(34~36주) 일정 확인',
      checkup: '분만 시 마취와 출혈 대비를 위한 막달 검사(심전도·흉부 X선·혈액/응고 검사) 일정을 병원에서 안내받는 시기입니다.',
    },
    35: {
      size: '약 46cm · 2.4~2.5kg',
      compare: '🍈 허니듀 멜론 크기',
      babyTitle: '간·신장 완성! 좁아진 공간에서 기지개',
      baby: '신장과 간 기능이 거의 완성되어 대사 활동이 원활합니다. 자궁 안이 꽉 차서 크게 회전하기보다 팔다리를 쭉 뻗거나 밀어내는 묵직한 움직임이 많아져요.',
      momTitle: '배가 살짝 내려오며 치골·방광 압박이 커져요',
      mom: '태아가 골반 쪽으로 내려오면서 위 압박은 조금 덜해지지만, 방광이 눌려 소변이 자주 마렵고 치골 부위가 뻐근할 수 있습니다.',
      dadTitle: '출산 가방 패킹 완료 & 현관에 대기',
      dad: '출산 가방을 완전히 싸서 현관이나 차량에 바로 들고 나갈 수 있게 두세요. 보조배터리·충전기·슬리퍼·가벼운 간식도 꼭 챙겨두면 유용합니다.',
      checkupTitle: 'B군 연쇄상구균(GBS) 검사 · 막달 검사 · 태동검사(NST)',
      checkup: '35~37주 사이에 신생아 감염 예방을 위한 B군 연쇄상구균(GBS) 검사와 막달 종합검사, 태아 심박수를 확인하는 비수축 태동검사(NST)를 시행합니다.',
    },
    36: {
      size: '약 47.5cm · 2.6~2.7kg',
      compare: '🍉 작은 수박 크기',
      babyTitle: '매주 200g씩 쑥쑥! 수유 근육 완성',
      baby: '출산 전 마지막 살을 찌우며 매주 200g 이상 체중이 늡니다. 머리가 골반 입구에 자리 잡기 시작하고, 젖을 빠는 볼 근육이 발달해 수유 준비를 마쳐요.',
      momTitle: '다음 주부터 만삭! 진통·파수 징후 숙지',
      mom: '37주부터는 언제 출산해도 정상인 만삭입니다. 불규칙한 가진통과 달리 간격이 짧아지고 강해지는 진진통, 맑은 물이 흐르는 양수 파수 징후를 꼭 숙지하세요.',
      dadTitle: '매주 검진 시작 & 언제든 출동 대기 모드',
      dad: '36주부터는 매주 병원에 갑니다. 음주나 먼 출장을 자제하고, 언제든 연락이 오면 바로 병원으로 이동할 수 있도록 휴대폰 벨소리를 켜두세요.',
      checkupTitle: '정기 검진 매주 1회 전환(36주~출산) · NST',
      checkup: '이제 출산까지 매주 1회 검진을 받습니다. 태동검사(NST), B군 연쇄상구균(GBS) 검사, 자궁경부 상태(내진)와 태아 예상 체중을 확인합니다.',
    },
    37: {
      size: '약 48.5cm · 2.8~2.9kg',
      compare: '🍉 작은 수박 크기',
      babyTitle: '드디어 만삭 진입! 언제 만나도 건강해요',
      baby: '의학적으로 만삭(조기 만삭, Early Term)에 진입했습니다! 모든 주요 장기가 자궁 밖에서 스스로 기능할 만큼 성숙했고, 호흡과 빨기 연습을 이어가요.',
      momTitle: '5-1-1 진통 규칙과 양수 파수 기억하기',
      mom: '가벼운 산책과 호흡 연습으로 순산을 준비하세요. 초산 기준 5~10분 간격의 규칙적 진통이 1시간 이상 지속되거나, 양수가 터지면 바로 병원으로 가야 합니다.',
      dadTitle: '분만 호흡법 맞추기 & 산후 식단 준비',
      dad: '분만실에서 옆을 지키며 함께할 호흡법과 허리 마사지를 미리 맞춰보고, 출산 후 집에서 먹을 미역국 재료나 간편식을 미리 채워두세요.',
      checkupTitle: '매주 정기 검진(NST · 태아 체중 · 양수량)',
      checkup: '매주 태동검사(NST), 초음파(양수량·태아 예상 체중), 자궁경부 숙화 정도를 확인하며 출산 시기를 살핍니다.',
    },
    38: {
      size: '약 49.5cm · 3.0~3.1kg',
      compare: '🍉 수박 한 통 크기',
      babyTitle: '약 3kg 도달! 솜털이 벗겨지고 말끔해져요',
      baby: '체중이 3kg 안팎에 도달하며 솜털과 태지가 대부분 벗겨집니다. 장 속에는 첫 대변(태변)이 쌓여 출생 후 배출될 준비를 마쳤어요.',
      momTitle: '이슬이 비치면 출산이 머지않았다는 신호',
      mom: '피가 살짝 섞인 점액(이슬)이 비치거나 배 뭉침이 잦아질 수 있습니다. 이슬 후 수 시간~수일 내 진통이 시작되므로 무리하지 말고 충분히 체력을 아껴두세요.',
      dadTitle: '퇴원 동선 & 출생신고·정부지원 절차 확인',
      dad: '한울님이 긴장하지 않도록 따뜻하게 다독여 주세요. 병원→조리원/집 이동 동선과 출산 후 출생신고·첫만남이용권 등 신청 절차를 미리 살펴두면 좋습니다.',
      checkupTitle: '매주 정기 검진 · 분만 방식 최종 확인',
      checkup: '태동검사(NST), 양수지수, 태반 성숙도, 자궁경부 개대 여부를 점검하며 자연분만/제왕절개 등 분만 계획을 최종 확인합니다.',
    },
    39: {
      size: '약 50.5cm · 3.2~3.3kg',
      compare: '🍉 큰 수박 크기',
      babyTitle: '완전 만삭! 체온 유지와 호흡 준비 완료',
      baby: '완전 만삭(Full Term)에 도달했습니다. 피하지방이 충분히 쌓여 스스로 체온을 유지할 수 있고, 폐 계면활성제도 충분해 건강하게 세상에 나올 준비가 끝났어요.',
      momTitle: '태동 변화와 규칙적 진통만 잘 살피세요',
      mom: '자궁경부가 부드러워지며 출산이 임박했습니다. 태동이 평소보다 확연히 줄어들거나, 파수·출혈·규칙적 진통이 오면 지체 없이 병원에 연락하세요.',
      dadTitle: '최종 점검 완료! 설레는 마음으로 기다리기',
      dad: '출산 가방, 산모수첩, 신분증, 카시트가 모두 준비되었는지 최종 점검하고, 곧 만날 우리 아기를 설레는 마음으로 함께 기다려요.',
      checkupTitle: '매주 정기 검진 · 예정일 경과 시 계획 상담',
      checkup: '매주 태동검사(NST)와 양수량을 확인하고, 예정일이 지나도 진통이 없을 경우의 유도분만 시기를 주치의와 미리 상의합니다.',
    },
    40: {
      size: '약 51cm · 3.3~3.5kg',
      compare: '👶 건강한 신생아 크기',
      babyTitle: '출산 예정 주간! 280일의 기적 완성',
      baby: '280일의 긴 여정을 마치고 엄마·아빠 품에 안길 모든 준비를 끝냈습니다. 이제 곧 나무의 첫 울음소리와 따뜻한 온기를 만날 시간이에요.',
      momTitle: '예정일이 며칠 지나도 너무 조급해 마세요',
      mom: '정확히 예정일에 출산하는 경우는 약 5% 내외로, 41주 이내 자연 진통이 오는 경우가 많습니다. 편안한 마음으로 태동과 진통 간격만 잘 살피세요.',
      dadTitle: '40주 동안 고생한 한울님께 진심의 감사',
      dad: '열 달 동안 아기를 품어온 한울님께 따뜻한 감사 인사를 전해 주세요. 분만 당일 침착하고 든든하게 곁을 지켜주는 것이 가장 큰 힘입니다!',
      checkupTitle: '주 1~2회 태동검사(NST) · 유도분만 상담',
      checkup: '예정일 전후로는 주 1~2회 태동검사(NST)와 양수량 확인으로 태아 안녕을 세심하게 체크하며, 41주 전후 유도분만 여부를 주치의와 결정합니다.',
    },
  };

  function getPregnancyGuideForWeek(weekNum) {
    const clamped = Math.max(4, Math.min(40, Number(weekNum) || 23));
    if (PREGNANCY_WEEKLY_DATA[clamped]) return PREGNANCY_WEEKLY_DATA[clamped];

    if (clamped <= 7) {
      return {
        size: '약 0.5~1.3cm · 1g 미만',
        compare: '🫐 블루베리 크기',
        babyTitle: '심장이 뛰기 시작하는 임신 초기',
        baby: '아기집과 난황이 확인되고 작은 심장이 힘차게 뛰기 시작합니다. 뇌와 척추 등 중추신경계의 기초가 형성되는 아주 중요한 시기예요.',
        momTitle: '입덧·피로감 시작, 엽산 복용 필수',
        mom: '몸이 나른하고 입덧이나 아랫배 뻐근함이 나타날 수 있어요. 신경관 결손 예방을 위해 매일 엽산을 챙겨 드시고 무리한 활동은 피하세요.',
        dadTitle: '초기 안정 최우선! 냄새·가사 배려하기',
        dad: '임신 초기는 입덧과 피로가 심한 시기입니다. 음식 냄새가 나지 않게 환기를 자주 해주고 집안일을 적극적으로 맡아주세요.',
        checkupTitle: '임신 확인 · 초기 혈액/소변 기본 검사',
        checkup: '초음파로 아기집과 심장 박동을 확인하고, 혈액형·빈혈·B형간염·풍진 항체·소변 등 임신 초기 기본 산전검사를 진행합니다.',
      };
    }
    if (clamped <= 12) {
      return {
        size: '약 2~6cm · 10~15g',
        compare: '🍓 딸기 ~ 자두 크기',
        babyTitle: '손가락·발가락과 주요 장기가 완성돼요',
        baby: '팔다리와 손가락·발가락이 뚜렷해지고 심장·간·신장 등 주요 장기의 기본 구조가 대부분 완성됩니다. 초음파에서 꼬물거리는 움직임도 볼 수 있어요.',
        momTitle: '입덧 절정기, 수분 보충이 중요해요',
        mom: '입덧이 가장 심할 수 있으나 12주 전후로 서서히 가라앉기 시작합니다. 입에 맞는 음식을 소량씩 먹고 물·이온음료로 탈수를 예방하세요.',
        dadTitle: '1차 기형아 검사 동행 & 엽산 챙기기',
        dad: '11~13주 목투명대 초음파 검사에 함께 다녀오며 아기의 귀여운 첫 움직임을 영상으로 남겨두세요.',
        checkupTitle: '1차 기형아 선별검사(11~13주) · 목투명대 측정',
        checkup: '초음파로 태아 목투명대(NT) 두께를 측정하고 1차 혈액 기형아 선별검사(또는 NIPT 상담)를 진행하는 시기입니다.',
      };
    }
    if (clamped <= 15) {
      return {
        size: '약 8~11cm · 40~70g',
        compare: '🍋 레몬 ~ 사과 크기',
        babyTitle: '태반 완성! 임신 안정기 진입',
        baby: '태반이 완전히 형성되어 산소와 영양분이 안정적으로 공급됩니다. 얼굴 근육이 발달해 표정을 짓고 손가락을 빨기도 해요.',
        momTitle: '입덧이 줄고 식욕이 서서히 돌아와요',
        mom: '임신 중기(안정기)에 들어서며 컨디션이 한결 나아집니다. 갑작스러운 체중 증가를 막기 위해 단백질과 채소 위주로 골고루 드세요.',
        dadTitle: '임신 중기 안정기 · 가벼운 산책 함께하기',
        dad: '컨디션이 좋아지는 시기이니 하루 20~30분 가볍게 함께 산책하며 체력을 길러주세요.',
        checkupTitle: '정기 산전진찰(4주 간격) · 2차 기형아 검사 예고',
        checkup: '4주 간격 정기 검진을 유지하며, 16~18주에 시행할 2차 기형아 선별검사(쿼드/통합검사) 일정을 확인하세요.',
      };
    }
    return {
      size: '약 12~16cm · 100~240g',
      compare: '🥑 아보카도 ~ 망고 크기',
      babyTitle: '성별 확인 & 청각·근육이 빠르게 자라요',
      baby: '뼈가 단단해지고 귀 구조가 발달해 엄마 심장 소리를 듣기 시작합니다. 초음파로 아기의 성별을 확인할 수 있는 시기이며, 이르면 첫 태동이 느껴지기도 해요.',
      momTitle: '배가 살짝 나오기 시작하고 철분이 필요해요',
      mom: '아랫배가 눈에 띄게 불러오며 인대가 늘어나 사타구니가 당길 수 있어요. 16~20주 사이 철분제 복용 시작 시점을 주치의와 상의하세요.',
      dadTitle: '태명 불러주며 소통 시작하기',
      dad: '16주 이후부터 태아의 청각이 자라기 시작하므로 배에 손을 얹고 태명을 자주 불러주세요.',
      checkupTitle: '2차 기형아 선별검사(16~18주) · 철분제 준비',
      checkup: '16~18주 2차 기형아 선별검사(쿼드/통합검사)를 시행하고, 20~24주 중기 정밀 초음파 일정을 예약합니다.',
    };
  }

  function getPregnancyProgress() {
    const info = (typeof appSettings !== 'undefined' && appSettings.babyInfo) || { name: '나무💚', dueDate: '2027-04-05' };
    const dueStr = info.dueDate || '2027-04-05';
    const dueDate = parseDateKey(dueStr);
    const now = new Date();
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const diffDays = Math.round((dueDate - todayStart) / 86400000);

    const isBorn = diffDays < 0;
    const elapsedDays = isBorn ? 280 : Math.max(0, 280 - diffDays);
    const weeks = Math.min(40, Math.floor(elapsedDays / 7));
    const days = weeks >= 40 ? 0 : (elapsedDays % 7);
    const progressPct = Math.max(0, Math.min(100, Math.round((elapsedDays / 280) * 100)));
    const bornDays = isBorn ? Math.abs(diffDays) + 1 : 0;

    return {
      name: (info.name || '나무💚').trim() || '나무💚',
      dueDateStr: dueStr,
      dueDateDot: dueStr.replace(/-/g, '.'),
      diffDays,
      weeks,
      days,
      progressPct,
      isBorn,
      bornDays,
    };
  }

  // =========================================================================
  // 4. 화면 렌더링
  // =========================================================================
  function updateBabyTabStyles() {
    document.querySelectorAll('.baby-tab-btn').forEach((btn) => {
      const active = btn.dataset.babyTab === babyActiveTab;
      btn.className = active
        ? 'baby-tab-btn py-1.5 rounded-xl bg-white text-[#2E2620] shadow-sm transition'
        : 'baby-tab-btn py-1.5 rounded-xl text-[#7A6E65] hover:text-[#2E2620] transition';
    });
  }

  function renderBabySection() {
    const section = document.getElementById('baby-section');
    if (!section) return;

    const prog = getPregnancyProgress();
    const currentGuideWeek = Math.max(4, Math.min(40, prog.weeks));
    if (babyViewingWeek === null) babyViewingWeek = currentGuideWeek;
    const viewWeek = Math.max(4, Math.min(40, babyViewingWeek));
    const guide = getPregnancyGuideForWeek(viewWeek);

    const prefixEl = document.getElementById('baby-title-prefix');
    const ddayBadgeEl = document.getElementById('baby-dday-badge');
    const headlineEl = document.getElementById('baby-week-headline');
    const sizeChipEl = document.getElementById('baby-size-chip');
    const progBarEl = document.getElementById('baby-progress-bar');
    const progTextEl = document.getElementById('baby-progress-text');
    const speechEl = document.getElementById('baby-speech-text');
    const compareEl = document.getElementById('baby-compare-badge');
    const curBtnEl = document.getElementById('baby-week-current');
    const prevBtnEl = document.getElementById('baby-week-prev');
    const nextBtnEl = document.getElementById('baby-week-next');
    const svgWrapEl = document.getElementById('baby-svg-wrap');
    const moodPillEl = document.getElementById('baby-mood-pill');

    if (prog.isBorn) {
      prefixEl.textContent = `${prog.name}와 함께한 지`;
      ddayBadgeEl.textContent = `생후 ${prog.bornDays}일`;
      ddayBadgeEl.className = 'text-[11px] font-extrabold px-2 py-0.5 rounded-full bg-[#C86D67] text-white tabular-nums';
      headlineEl.textContent = `생후 ${prog.bornDays}일차`;
      progBarEl.style.width = '100%';
      progTextEl.textContent = `100% · 예정일 ${prog.dueDateDot}`;
    } else {
      prefixEl.textContent = `${prog.name}와 만난 지`;
      ddayBadgeEl.textContent = prog.diffDays === 0 ? 'D-DAY' : `D-${prog.diffDays}`;
      ddayBadgeEl.className = prog.diffDays <= 7
        ? 'text-[11px] font-extrabold px-2 py-0.5 rounded-full bg-[#C85A53] text-white tabular-nums'
        : 'text-[11px] font-extrabold px-2 py-0.5 rounded-full bg-[#4A6B53] text-white tabular-nums';
      headlineEl.textContent = `${prog.weeks}주 ${prog.days}일차`;
      progBarEl.style.width = `${prog.progressPct}%`;
      progTextEl.textContent = `${prog.progressPct}% · 예정일 ${prog.dueDateDot}`;
    }

    sizeChipEl.textContent = `📏 ${guide.size}`;
    compareEl.textContent = guide.compare;

    const stageKey = getBabyStageKey(viewWeek, prog.isBorn);
    const currentPose = BABY_POSES[Math.abs(babyPoseIndex) % BABY_POSES.length];
    if (svgWrapEl) svgWrapEl.innerHTML = buildBabyAvatarSVG(stageKey, babyPoseIndex);
    if (moodPillEl) moodPillEl.textContent = currentPose.moodLabel;

    const poseMsgs = currentPose.messages || [];
    const msgIdx = Math.abs(babyBubbleIndex) % poseMsgs.length;
    speechEl.textContent = `"${poseMsgs[msgIdx] || '엄마 나는 건강해요!'}"`;
    updateBabyVoiceButtonUI();

    const isCurrent = viewWeek === currentGuideWeek;
    curBtnEl.textContent = isCurrent ? `${viewWeek}주(현재)` : `${viewWeek}주 보기`;
    curBtnEl.className = isCurrent
      ? 'px-2.5 py-1 rounded-xl bg-[#4A6B53]/12 hover:bg-[#4A6B53]/20 active:scale-95 transition text-[11px] font-bold text-[#4A6B53] border border-[#4A6B53]/30 tabular-nums'
      : 'px-2.5 py-1 rounded-xl bg-[#8B6B4F] hover:bg-[#2E2620] active:scale-95 transition text-[11px] font-bold text-white border border-[#8B6B4F] tabular-nums';
    prevBtnEl.disabled = viewWeek <= 4;
    nextBtnEl.disabled = viewWeek >= 40;
    prevBtnEl.classList.toggle('opacity-40', viewWeek <= 4);
    nextBtnEl.classList.toggle('opacity-40', viewWeek >= 40);

    updateBabyTabStyles();

    const infoHeadlineEl = document.getElementById('baby-info-headline');
    const infoWeekTagEl = document.getElementById('baby-info-week-tag');
    const infoBodyEl = document.getElementById('baby-info-body');
    const infoCardEl = document.getElementById('baby-info-card');

    const tabContentMap = {
      baby: {
        title: guide.babyTitle,
        body: guide.baby,
        tag: `${viewWeek}주 태아 발달`,
        cardCls: 'p-3.5 rounded-2xl bg-[#4A6B53]/[0.06] border border-[#4A6B53]/20 space-y-1.5',
        tagCls: 'text-[10px] font-bold px-2 py-0.5 rounded-full bg-white text-[#4A6B53] border border-[#4A6B53]/25',
      },
      mom: {
        title: guide.momTitle,
        body: guide.mom,
        tag: `${viewWeek}주 산모 변화`,
        cardCls: 'p-3.5 rounded-2xl bg-[#C86D67]/[0.06] border border-[#C86D67]/20 space-y-1.5',
        tagCls: 'text-[10px] font-bold px-2 py-0.5 rounded-full bg-white text-[#C86D67] border border-[#C86D67]/25',
      },
      dad: {
        title: guide.dadTitle,
        body: guide.dad,
        tag: `${viewWeek}주 아빠 케어`,
        cardCls: 'p-3.5 rounded-2xl bg-[#527A9E]/[0.06] border border-[#527A9E]/20 space-y-1.5',
        tagCls: 'text-[10px] font-bold px-2 py-0.5 rounded-full bg-white text-[#527A9E] border border-[#527A9E]/25',
      },
      checkup: {
        title: guide.checkupTitle,
        body: guide.checkup,
        tag: `${viewWeek}주 산전 검사`,
        cardCls: 'p-3.5 rounded-2xl bg-[#8B6B4F]/[0.08] border border-[#8B6B4F]/25 space-y-1.5',
        tagCls: 'text-[10px] font-bold px-2 py-0.5 rounded-full bg-white text-[#8B6B4F] border border-[#8B6B4F]/25',
      },
    };

    const activeContent = tabContentMap[babyActiveTab] || tabContentMap.baby;
    infoCardEl.className = activeContent.cardCls;
    infoHeadlineEl.textContent = `"${activeContent.title}"`;
    infoWeekTagEl.textContent = activeContent.tag;
    infoWeekTagEl.className = activeContent.tagCls;
    infoBodyEl.textContent = activeContent.body;
  }

  // =========================================================================
  // 5. 기존 코어·설정 함수와 자연스럽게 연동 (기존 파일 수정 불필요)
  // =========================================================================
  if (typeof applyModulesLayout === 'function') {
    const _origApplyModulesLayout = applyModulesLayout;
    applyModulesLayout = function () {
      _origApplyModulesLayout.apply(this, arguments);
      const babySec = document.getElementById('baby-section');
      if (babySec && typeof activeModules !== 'undefined') {
        babySec.classList.toggle('hidden', !activeModules.baby);
      }
    };
  }

  if (typeof isOnlyFridgeActive === 'function') {
    const _origIsOnlyFridgeActive = isOnlyFridgeActive;
    isOnlyFridgeActive = function () {
      return _origIsOnlyFridgeActive.apply(this, arguments) && !(typeof activeModules !== 'undefined' && activeModules.baby);
    };
  }

  if (typeof applyModulePreset === 'function') {
    const _origApplyModulePreset = applyModulePreset;
    applyModulePreset = function (presetName) {
      _origApplyModulePreset.apply(this, arguments);
      if (typeof activeModules !== 'undefined') {
        activeModules.baby = (presetName === 'all' || presetName === 'morning');
        if (typeof renderModuleToggleList === 'function') renderModuleToggleList();
        if (typeof saveAndApplyModules === 'function') saveAndApplyModules(true);
      }
    };
  }

  if (typeof updateClock === 'function') {
    const _origUpdateClock = updateClock;
    updateClock = function () {
      _origUpdateClock.apply(this, arguments);
      const todayKey = formatDateKey(new Date());
      if (todayKey !== babyLastDateKey) {
        babyLastDateKey = todayKey;
        renderBabySection();
      }
    };
  }

  if (typeof openSettingsModal === 'function') {
    const _origOpenSettingsModal = openSettingsModal;
    openSettingsModal = function () {
      const baby = (appSettings && appSettings.babyInfo) || { name: '나무💚', dueDate: '2027-04-05' };
      const nameEl = document.getElementById('input-baby-name');
      const dueEl = document.getElementById('input-baby-duedate');
      if (nameEl) nameEl.value = baby.name || '나무💚';
      if (dueEl) dueEl.value = baby.dueDate || '2027-04-05';
      return _origOpenSettingsModal.apply(this, arguments);
    };
  }

  if (typeof saveSettingsFromModal === 'function') {
    const _origSaveSettingsFromModal = saveSettingsFromModal;
    saveSettingsFromModal = async function () {
      const nameEl = document.getElementById('input-baby-name');
      const dueEl = document.getElementById('input-baby-duedate');
      if (nameEl && dueEl && typeof appSettings !== 'undefined') {
        appSettings.babyInfo = {
          name: nameEl.value.trim() || '나무💚',
          dueDate: dueEl.value || '2027-04-05',
        };
        babyViewingWeek = null;
      }
      const result = await _origSaveSettingsFromModal.apply(this, arguments);
      renderBabySection();
      if (typeof pushSharedStateToCloud === 'function' && appSettings && appSettings.babyInfo) {
        pushSharedStateToCloud({ babyInfo: appSettings.babyInfo });
      }
      return result;
    };
  }

  // =========================================================================
  // 6. DOM 자동 마운트 (스타일 · 나무 카드 · 설정 입력란 · 버전 배지)
  // =========================================================================
  function mountBabyModuleUI() {
    // 1) 애니메이션 CSS 주입
    if (!document.getElementById('baby-module-style')) {
      const style = document.createElement('style');
      style.id = 'baby-module-style';
      style.textContent = `
        @keyframes babyFloat {
          0%, 100% { transform: translateY(0px) rotate(0deg); }
          50% { transform: translateY(-2.5px) rotate(1.2deg); }
        }
        @keyframes babyBouncePop {
          0% { transform: scale(1); }
          35% { transform: scale(1.13) rotate(-4deg); }
          68% { transform: scale(0.95) rotate(3deg); }
          100% { transform: scale(1) rotate(0deg); }
        }
        @keyframes babyHeartRise {
          0% { opacity: 0; transform: translate(-50%, 6px) scale(0.6); }
          25% { opacity: 1; transform: translate(-50%, -4px) scale(1.1); }
          100% { opacity: 0; transform: translate(-50%, -26px) scale(0.95); }
        }
        .baby-svg-idle { animation: babyFloat 3.4s ease-in-out infinite; }
        .baby-svg-pop { animation: babyBouncePop 0.48s cubic-bezier(0.22, 1, 0.36, 1); }
        .baby-heart-pop { animation: babyHeartRise 0.9s ease-out forwards; }
      `;
      document.head.appendChild(style);
    }

    // 2) 스탠바이미 등 대화면 대응 최대 폭 확장
    const appContainer = document.getElementById('app-container');
    if (appContainer) {
      appContainer.classList.add('lg:max-w-4xl');
    }

    // 3) 메인 나무💚 섹션 자동 삽입 (날씨 카드 바로 아래)
    if (!document.getElementById('baby-section')) {
      const section = document.createElement('section');
      section.id = 'baby-section';
      section.className = 'bg-white border border-[#E6DFD5] rounded-3xl p-4 sm:p-5 shadow-sm space-y-3.5';
      section.innerHTML = `
        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3.5">
          <div class="flex items-center gap-3.5 min-w-0">
            <button id="baby-avatar-btn" type="button" title="나무를 눌러보세요! 표정과 말이 바뀌어요"
              class="group w-[72px] h-[72px] sm:w-20 sm:h-20 rounded-2xl bg-[#4A6B53]/10 hover:bg-[#4A6B53]/15 active:scale-95 transition border border-[#4A6B53]/25 flex items-center justify-center shrink-0 select-none relative overflow-visible cursor-pointer">
              <div id="baby-svg-wrap" class="w-16 h-16 sm:w-[72px] sm:h-[72px] flex items-center justify-center baby-svg-idle"></div>
              <div id="baby-effect-layer" class="pointer-events-none absolute inset-0 overflow-visible"></div>
              <span id="baby-mood-pill" class="absolute -bottom-1.5 left-1/2 -translate-x-1/2 px-2 py-0.5 rounded-full bg-white border border-[#4A6B53]/30 text-[9px] font-extrabold text-[#4A6B53] shadow-sm whitespace-nowrap">
                😴 새근새근
              </span>
            </button>
            <div class="min-w-0 flex-1">
              <div class="flex items-center gap-1.5 flex-wrap">
                <span id="baby-title-prefix" class="text-xs font-bold text-[#4A6B53]">나무💚와 만난 지</span>
                <span id="baby-dday-badge" class="text-[11px] font-extrabold px-2 py-0.5 rounded-full bg-[#4A6B53] text-white tabular-nums">D-115</span>
              </div>
              <div class="flex items-baseline gap-2 mt-0.5 flex-wrap">
                <h2 id="baby-week-headline" class="text-2xl sm:text-3xl font-extrabold text-[#2E2620] tracking-tight tabular-nums">23주 4일차</h2>
                <span id="baby-size-chip" class="text-[11px] font-semibold text-[#8B6B4F] bg-[#F5F1EB] px-2 py-0.5 rounded-xl border border-[#E6DFD5]">📏 약 29cm · 500~540g</span>
              </div>
              <div class="mt-1.5 flex items-center gap-2">
                <div class="flex-1 max-w-[210px] h-1.5 rounded-full bg-[#F5F1EB] overflow-hidden border border-[#E6DFD5]/80">
                  <div id="baby-progress-bar" class="h-full rounded-full bg-[#4A6B53] transition-all duration-500" style="width: 59%;"></div>
                </div>
                <span id="baby-progress-text" class="text-[11px] font-semibold text-[#7A6E65] tabular-nums">59% · 예정일 2027.04.05</span>
              </div>
            </div>
          </div>

          <div class="flex flex-col items-stretch sm:items-end gap-2 shrink-0 sm:max-w-[310px]">
            <div class="flex items-center gap-1.5">
              <button id="baby-speech-btn" type="button" title="눌러서 나무의 모습과 한마디 바꾸기"
                class="flex-1 px-3.5 py-2 rounded-2xl bg-[#F5F1EB] hover:bg-[#E6DFD5]/70 active:scale-[0.98] transition border border-[#E6DFD5] text-left sm:text-right">
                <span id="baby-speech-text" class="text-xs font-semibold text-[#2E2620] leading-snug block">"엄마 나는 건강해요! 너무 걱정하지 말아요"</span>
              </button>
              <button id="baby-voice-toggle" type="button" title="터치 시 아기 말소리 켜기/끄기"
                class="shrink-0 w-9 h-9 rounded-2xl bg-[#4A6B53]/12 hover:bg-[#4A6B53]/20 active:scale-95 transition border border-[#4A6B53]/25 text-sm flex items-center justify-center"
                aria-label="아기 말소리 켜기/끄기">🔊</button>
            </div>

            <div class="flex items-center justify-between sm:justify-end gap-1.5 text-xs">
              <span id="baby-compare-badge" class="text-[11px] font-semibold text-[#4A6B53] bg-[#4A6B53]/10 px-2.5 py-1 rounded-xl border border-[#4A6B53]/20 truncate">🍜 라면 봉지 크기</span>
              <div class="inline-flex items-center gap-1 shrink-0">
                <button id="baby-week-prev" type="button" title="이전 주 보기"
                  class="p-1.5 rounded-xl bg-[#F5F1EB] hover:bg-[#E6DFD5]/70 active:scale-95 transition text-[#2E2620] border border-[#E6DFD5]">
                  <svg xmlns="http://www.w3.org/2000/svg" class="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.5">
                    <path stroke-linecap="round" stroke-linejoin="round" d="M15 19l-7-7 7-7" />
                  </svg>
                </button>
                <button id="baby-week-current" type="button" title="현재 주차로 돌아가기"
                  class="px-2.5 py-1 rounded-xl bg-[#F5F1EB] hover:bg-[#E6DFD5]/70 active:scale-95 transition text-[11px] font-bold text-[#8B6B4F] border border-[#E6DFD5] tabular-nums">23주(현재)</button>
                <button id="baby-week-next" type="button" title="다음 주 보기"
                  class="p-1.5 rounded-xl bg-[#F5F1EB] hover:bg-[#E6DFD5]/70 active:scale-95 transition text-[#2E2620] border border-[#E6DFD5]">
                  <svg xmlns="http://www.w3.org/2000/svg" class="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.5">
                    <path stroke-linecap="round" stroke-linejoin="round" d="M9 5l7 7-7 7" />
                  </svg>
                </button>
              </div>
            </div>
          </div>
        </div>

        <div class="space-y-2.5">
          <div id="baby-info-tabs" class="grid grid-cols-4 gap-1 bg-[#F5F1EB] p-1 rounded-2xl text-xs font-semibold">
            <button type="button" data-baby-tab="baby" class="baby-tab-btn py-1.5 rounded-xl bg-white text-[#2E2620] shadow-sm transition">👶 아기는?</button>
            <button type="button" data-baby-tab="mom" class="baby-tab-btn py-1.5 rounded-xl text-[#7A6E65] hover:text-[#2E2620] transition">🤰 엄마는?</button>
            <button type="button" data-baby-tab="dad" class="baby-tab-btn py-1.5 rounded-xl text-[#7A6E65] hover:text-[#2E2620] transition">👨 아빠는?</button>
            <button type="button" data-baby-tab="checkup" class="baby-tab-btn py-1.5 rounded-xl text-[#7A6E65] hover:text-[#2E2620] transition">🩺 주별 검사</button>
          </div>

          <div id="baby-info-card" class="p-3.5 rounded-2xl bg-[#F5F1EB]/75 border border-[#E6DFD5] space-y-1.5">
            <div class="flex items-center justify-between gap-2 flex-wrap">
              <h3 id="baby-info-headline" class="text-sm font-bold text-[#2E2620]">"청력이 거의 완성되어 소리를 잘 들어요"</h3>
              <span id="baby-info-week-tag" class="text-[10px] font-bold px-2 py-0.5 rounded-full bg-white text-[#4A6B53] border border-[#4A6B53]/25">23주 태아 발달</span>
            </div>
            <p id="baby-info-body" class="text-xs sm:text-[13px] text-[#2E2620]/90 leading-relaxed"></p>
          </div>

          <div class="flex flex-wrap items-center justify-between gap-2 px-1 text-[11px] text-[#7A6E65]">
            <span>📚 기준: 보건복지부 아이사랑 · 질병관리청 국가건강정보포털</span>
            <div class="flex items-center gap-2.5 font-semibold text-[#8B6B4F]">
              <a href="https://www.childcare.go.kr" target="_blank" rel="noopener noreferrer" class="hover:underline">아이사랑 원문 ↗</a>
              <a href="https://health.kdca.go.kr" target="_blank" rel="noopener noreferrer" class="hover:underline">질병관리청 ↗</a>
            </div>
          </div>
        </div>
      `;

      const weatherSec = document.getElementById('weather-section');
      if (weatherSec) {
        weatherSec.insertAdjacentElement('afterend', section);
      } else if (appContainer) {
        appContainer.appendChild(section);
      }
    }

    // 4) 설정 모달 내부에 태명·출산 예정일 설정 카드 자동 삽입
    if (!document.getElementById('input-baby-name')) {
      const ddayListEl = document.getElementById('settings-ddays-list');
      const ddayWrapper = ddayListEl ? ddayListEl.parentElement : null;
      if (ddayWrapper) {
        const card = document.createElement('div');
        card.className = 'p-4 rounded-2xl bg-[#F5F1EB]/70 border border-[#E6DFD5] space-y-3';
        card.innerHTML = `
          <div class="flex items-center justify-between gap-2">
            <h4 class="text-sm font-bold text-[#4A6B53] uppercase tracking-wider">🌱 우리 아기 · 임신 주차 설정</h4>
            <span class="text-[11px] font-semibold text-[#7A6E65]">${BABY_MODULE_VERSION}</span>
          </div>
          <div class="grid grid-cols-2 gap-2.5">
            <div class="min-w-0">
              <label class="block text-xs font-medium text-[#7A6E65] mb-1">태명 / 이름</label>
              <input id="input-baby-name" type="text" placeholder="예: 나무💚"
                class="w-full bg-white border border-[#E6DFD5] rounded-2xl px-3 py-2 text-xs text-[#2E2620] focus:outline-none focus:border-[#4A6B53]" />
            </div>
            <div class="min-w-0">
              <label class="block text-xs font-medium text-[#7A6E65] mb-1">출산 예정일</label>
              <input id="input-baby-duedate" type="date"
                class="w-full bg-white border border-[#E6DFD5] rounded-2xl px-3 py-2 text-xs text-[#2E2620] focus:outline-none focus:border-[#4A6B53]" />
            </div>
          </div>
          <p class="text-[11px] text-[#7A6E65] leading-relaxed">
            출산 예정일(40주 기준)을 바탕으로 매일 자동으로 주차·일차·D-Day와 공신력 있는 주별 가이드가 업데이트됩니다.
          </p>
        `;
        ddayWrapper.insertAdjacentElement('beforebegin', card);
      }
    }

    // 5) 하단 버전 표시 바 자동 추가
    if (appContainer && !document.getElementById('dashboard-version-footer')) {
      const footer = document.createElement('footer');
      footer.id = 'dashboard-version-footer';
      footer.className = 'pt-1 pb-2 flex items-center justify-between gap-2 text-[11px] text-[#7A6E65] px-1';
      footer.innerHTML = `
        <span class="font-semibold text-[#8B6B4F]">우리집 홈 대시보드</span>
        <span class="px-2 py-0.5 rounded-full bg-white border border-[#E6DFD5] font-bold text-[#2E2620] tabular-nums">${BABY_MODULE_VERSION}</span>
      `;
      appContainer.appendChild(footer);
    }

    // 6) 이벤트 연결
    const avatarBtn = document.getElementById('baby-avatar-btn');
    const speechBtn = document.getElementById('baby-speech-btn');
    const voiceBtn = document.getElementById('baby-voice-toggle');
    const prevBtn = document.getElementById('baby-week-prev');
    const nextBtn = document.getElementById('baby-week-next');
    const curBtn = document.getElementById('baby-week-current');

    if (avatarBtn) avatarBtn.addEventListener('click', () => triggerBabyInteraction(true));
    if (speechBtn) speechBtn.addEventListener('click', () => triggerBabyInteraction(true));
    if (voiceBtn) {
      voiceBtn.addEventListener('click', () => {
        babyVoiceEnabled = !babyVoiceEnabled;
        if (typeof saveJSON === 'function') saveJSON('home_dash_baby_voice_v1', babyVoiceEnabled);
        updateBabyVoiceButtonUI();
        if (!babyVoiceEnabled && 'speechSynthesis' in window) {
          try { window.speechSynthesis.cancel(); } catch (e) {}
        }
        if (typeof showToast === 'function') {
          showToast(babyVoiceEnabled ? '🔊 나무 말소리를 켰습니다. 캐릭터를 눌러보세요!' : '🔇 나무 말소리를 무음으로 전환했습니다.');
        }
      });
    }
    if (prevBtn) {
      prevBtn.addEventListener('click', () => {
        const cur = babyViewingWeek ?? Math.max(4, Math.min(40, getPregnancyProgress().weeks));
        if (cur > 4) {
          babyViewingWeek = cur - 1;
          renderBabySection();
        }
      });
    }
    if (nextBtn) {
      nextBtn.addEventListener('click', () => {
        const cur = babyViewingWeek ?? Math.max(4, Math.min(40, getPregnancyProgress().weeks));
        if (cur < 40) {
          babyViewingWeek = cur + 1;
          renderBabySection();
        }
      });
    }
    if (curBtn) {
      curBtn.addEventListener('click', () => {
        babyViewingWeek = null;
        renderBabySection();
      });
    }
    document.querySelectorAll('.baby-tab-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        babyActiveTab = btn.dataset.babyTab || 'baby';
        renderBabySection();
      });
    });

    renderBabySection();
  }

  // 전역 노출 및 DOM 로드 시 main.js의 init()보다 먼저 마운트 실행
  window.renderBabySection = renderBabySection;
  window.addEventListener('DOMContentLoaded', mountBabyModuleUI);
})();
