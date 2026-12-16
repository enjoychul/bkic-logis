# 창고 환경 모니터링 대시보드 (logis.bkic.kr)

창고의 온도·습도·문 개폐를 한 화면에서 보는 웹앱입니다. PC 웹과 휴대폰 웹앱(홈 화면에 추가)을 한 벌의 코드로 씁니다.
**지금은 데모이며 모든 값은 가상 데이터입니다.**

## 구성

| 파일 | 역할 |
|---|---|
| `index.html` | 화면 틀 |
| `css/app.css` | 디자인 |
| `js/config.js` | 현장 구성표: 창고·구역 수·문·경보 기준 |
| `js/data-mock.js` | 가상 데이터 공급기 |
| `js/app.js` | 화면 그리기 |
| `manifest.webmanifest`, `sw.js`, `icons/` | 휴대폰 웹앱(설치·오프라인 열기) |
| `CNAME` | 주소 logis.bkic.kr |

## 화면

- 전체 현황 (`#all`), 창고별 현황 (`#wh-la`, `#wh-lb`, `#wh-ma`, `#wh-mb`), 경보 이력 (`#events`)
- 좁은 화면에서는 좌측 메뉴 대신 아래 탭으로 바뀝니다.

## 실제 신호를 붙일 때

화면은 `window.LogisData.load()` 하나만 부릅니다. `js/data-mock.js` 맨 위 설명과 같은 모양의 값을 돌려주는 파일을 만들어 `index.html`에서 바꿔 끼우면 됩니다.

## 내 PC에서 보기

```
python -m http.server 8000
```

브라우저에서 http://localhost:8000 을 엽니다.
