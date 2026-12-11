[readme.md](https://github.com/user-attachments/files/36218838/readme.md)
# home-dashboard# 🏠 우리집 홈 대시보드 (`home-dashboard`)

![Version](https://img.shields.io/badge/version-v1.3.0-4A6B53?style=flat-square)
![Architecture](https://img.shields.io/badge/architecture-Modular%20HTML%20%2B%207%20JS-8B6B4F?style=flat-square)
![Platform](https://img.shields.io/badge/platform-iPad%20%7C%20iPhone%20%7C%20LG%20StandByME-2E2620?style=flat-square)

아이패드 미니, 아이폰, **LG 스탠바이미(세로·가로)**에서 별도 서버 비용 없이 24시간 띄워두고 사용하는 가족 맞춤형 웹 홈 대시보드입니다.  
별도 빌드 도구 없이 **GitHub Pages + Google Apps Script + Gemini API**만으로 동작하며, 유지보수와 확장성을 위해 기능별 모듈 파일 구조로 분리되어 있습니다.

---

## 📁 폴더 및 파일 구조

```text
home-dashboard/
├── index.html            # 전체 화면 뼈대(HTML) 및 모달 UI
├── README.md             # 프로젝트 안내 및 유지보수 가이드
└── js/
    ├── core.js           # 공통 상수 · 유틸 · 전역 상태 · 실시간 시계 · 화면 모듈 ON/OFF
    ├── weather.js        # Open-Meteo 생활 날씨 브리핑 (18시 이후 내일 옷차림 자동 전환)
    ├── calendar.js       # 상단 D-Day · 주간 타임라인 · 전체 월간 달력 · 날짜별 메모
    ├── fridge.js         # 냉장고 재료 관리 · 소비/되돌리기 · 가격 비교 · 가계부 CSV
    ├── ai.js             # 사진 영역 자르기(Crop) · Gemini AI 인식 · 일일 추천 요리
    ├── sync-settings.js  # Google Apps Script 클라우드 동기화 · 대시보드 설정 모달
    └── main.js           # 앱 초기 실행(init) 및 전체 UI 이벤트 바인딩
```

> **스크립트 로드 순서:** `index.html` 하단에서 `core.js → weather.js → calendar.js → fridge.js → ai.js → sync-settings.js → main.js` 순서대로 로드됩니다.

---

## ✨ 현재 탑재된 주요 기능 (`v1.3.0`)

| 모듈 | 담당 파일 | 주요 기능 |
| :--- | :--- | :--- |
| **🕒 시계 · D-Day** | `core.js`, `calendar.js` | 실시간 시계, 날짜, 기념일 및 등록 일정 상단 D-Day 고정 (임박순 정렬 · 기기 간 동기화) |
| **🌤️ 생활 날씨 브리핑** | `weather.js` | Open-Meteo 현재 기온·미세먼지·어제 기온 비교·우산 여부·옷차림 추천 (**18시 이후 자동 내일 기준 전환**) |
| **📋 오늘 · 다가오는 일정** | `calendar.js` | 아이폰 단축어 연동(네이버·구글·iCloud 통합), 원하는 캘린더만 선택 필터, 오늘/내일/모레 타임라인 & 사람별 보기 |
| **📅 전체 월간 달력** | `calendar.js` | 공동(초록) / 승원(파랑) / 한울(코랄) 3색 일정 점 표시 및 날짜별 가족 메모 동기화 |
| **🧊 냉장고 · AI 요리 추천** | `fridge.js`, `ai.js` | 소비기한 D-Day순 정렬, **영수증/식품 사진 영역 자르기 AI 인식**, 일일 자동 AI 홈쿡 요리 추천, 소비 완료 되돌리기 |
| **🏷️ 장보기 가격 비교** | `fridge.js` | 구매처·가격 자동 누적, 품목별 최저가 하이라이트, 월별 식재료 지출 요약 및 CSV 엑셀 내보내기 |
| **🧩 화면 모듈 커스텀** | `core.js` | 기기별로 원하는 카드만 켜고 끄기 및 URL 조합 복사 |

---

## 🧩 기기별 화면 모듈 조합 (URL 프리셋)

우측 상단 **`🧩 화면 모듈`**에서 기기마다 표시할 카드를 자유롭게 켜고 끌 수 있으며, 주소 뒤에 `?modules=` 파라미터를 붙여 홈 화면에 바로가기로 추가할 수 있습니다.

* **아이패드 / 스탠바이미 전체:** `?modules=header,weather,weekly,calendar,fridge`
* **휴대폰 냉장고 전용:** `?modules=fridge`
* **아침 브리핑 (시계·날씨·일정):** `?modules=header,weather,weekly`
* **장보기 전용 (냉장고+가격비교):** `?modules=fridge,ledger`

---

## 🔧 유지보수 & 업데이트 가이드

### 1. 캐시 방지 버전 숫자 올리기 (`?v=`)
아이패드 Safari나 스탠바이미 브라우저는 `.js` 파일을 오래 캐싱합니다. 특정 JS 파일을 수정했다면 `index.html` 맨 아래 해당 파일의 버전 숫자도 함께 올려주세요.

```html
<script src="./js/weather.js?v=1.3.1"></script>
```

### 2. 버전 관리 규칙 (`vMajor.Minor.Patch`)
* **Major (`v2.0.0`):** 전체 구조 개편 또는 대형 시스템(예: Home Assistant) 통합
* **Minor (`v1.4.0`):** 새로운 독립 모듈 추가 (예: `js/baby.js`)
* **Patch (`v1.3.1`):** 기존 모듈의 버그 수정, UI·문구 미세 조정

### 3. 작업별 수정 대상 파일 안내
* **기존 기능 수정/개선:** 해당 기능 파일 1개만 수정 (예: 날씨 → `js/weather.js`, 냉장고 → `js/fridge.js`)
* **새로운 기능/모듈 추가:**
  * 필수: `index.html`, `js/core.js`, `js/main.js` (+ 새 모듈 `js/새이름.js` 생성)
  * 설정/동기화가 필요한 경우만 추가: `js/sync-settings.js`

---

## 🗺️ 예정된 확장 모듈 (Roadmap)

* **`v1.4.0` — `js/baby.js` (나무💚 임신 주차 · 주별 가이드):** 출산 예정일 기준 자동 주차·D-Day, 터치 반응형 아기 캐릭터 및 말소리(TTS), 보건복지부 아이사랑·질병관리청 기준 주별 정보
* **`v2.0.0` — `js/ha.js` (Home Assistant 통합 제어):** LG ThinQ(스타일러·환풍기), 월패드, 온습도 센서 대시보드 연동
