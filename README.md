# 창고 환경 모니터링 대시보드 (logis.bkic.kr)

창고의 온도·습도·문 개폐를 한 화면에서 보는 웹앱입니다. PC 웹과 휴대폰 웹앱(홈 화면에 추가)을 한 벌의 코드로 씁니다.
**지금은 데모이며 모든 값은 가상 데이터입니다.**

## 구성

PC 화면과 휴대폰 화면을 따로 두고, 데이터 부분만 함께 씁니다.

| 파일 | 역할 |
|---|---|
| `index.html` + `v5/` | **PC 첫 화면 = 관제 화면** (logis.bkic.kr). 휴대폰으로 열면 `m/` 으로 감 |
| `v1/index.html`, `css/app.css`, `js/app.js` | 이전 PC 첫 화면 (logis.bkic.kr/v1/) |
| `m/index.html`, `m/app.css`, `m/app.js` | **휴대폰 화면** (logis.bkic.kr/m/) |
| `js/config.js` | 함께 씀 — 현장 구성표: 창고·구역 수·문·경보 기준 |
| `js/data-mock.js` | 함께 씀 — 가상 데이터 공급기 |
| `js/core.js` | 함께 씀 — 값 가공(상태 판정), 그래프, 기록 줄 |
| `manifest.webmanifest`, `sw.js`, `icons/` | 휴대폰 웹앱(홈 화면 추가). 아이콘으로 열면 `/m/` 로 시작 |
| `CNAME` | 주소 logis.bkic.kr |

- `v2/` 는 **PC 화면 새 디자인 미리보기**입니다 (logis.bkic.kr/v2/). 확정되면 PC 화면과 바꿉니다.
- `v3/` 는 **창고 입체 보기 시안**입니다 (logis.bkic.kr/v3/). 어두운 바탕에 선으로 그린 입체 창고.
- `v4/` 는 **three.js 3D 보기 시안**입니다 (logis.bkic.kr/v4/). three.js 0.170.0 을 `v4/lib/` 에 함께 넣어 두었습니다 (MIT 라이선스, `v4/lib/LICENSE-three.txt`).
- `v5/` 는 **관제 화면**입니다. 2026-12-16 부터 첫 화면(logis.bkic.kr)이 이 화면을 씁니다 (logis.bkic.kr/v5/ 로도 열림). 가운데 원 안에 v4 창고 3D, 왼쪽에 창고 메뉴·구역 습도·문, 오른쪽에 AI 분석·경보·센서 노드·기록.
- `lab/` 은 **3D 모델 시험장**입니다 (logis.bkic.kr/lab/). Blender 로 만든 GLB 모델을 불러와 조명·틈새 그림자(N8AO)·빛 번짐·카메라 이동(GSAP)을 시험합니다.
- `lib/` 은 3D 화면들이 같이 쓰는 라이브러리입니다 (three.js 0.170.0, postprocessing 6.39.6, N8AO 2.1.1, GSAP 3.15.1). 외부 CDN 없이 저장소 안에서 불러옵니다. 라이선스는 `lib/licenses/`.
- `blender/` 는 모델을 만드는 Blender 스크립트, `assets/models/` 는 그 결과 GLB 입니다. 사용법은 `blender/README.md`.
- 휴대폰(폭 760px 이하)으로 `logis.bkic.kr` 을 열면 자동으로 `/m/` 으로 넘어갑니다.
- 휴대폰 화면 아래 "PC 화면 보기"를 누르면 PC 화면을 축소해서 보여 줍니다. PC 화면 좌측 아래 "휴대폰 화면 보기"로 돌아옵니다.

## 화면

- PC: 전체 현황 (`#all`), 창고별 현황 (`#wh-la` 등), 경보 이력 (`#events`)
- 휴대폰: 아래 탭 전체 (`#all`) / 창고 (`#list`, `#wh-la` 등) / 경보 (`#events`) / 설정 (`#settings`, 준비 중)

## 실제 신호를 붙일 때

화면은 `window.LogisData.load()` 하나만 부릅니다. `js/data-mock.js` 맨 위 설명과 같은 모양의 값을 돌려주는 파일을 만들어 `index.html`에서 바꿔 끼우면 됩니다.

## 내 PC에서 보기

```
python -m http.server 8000
```

브라우저에서 http://localhost:8000 을 엽니다.
