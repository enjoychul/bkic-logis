# 3D 화면 공용 라이브러리

외부 서버에 의존하지 않도록 사이트 안에 함께 넣어 둔 라이브러리입니다. 새 3D 화면은 아래처럼 불러옵니다.

```html
<script type="importmap">{ "imports": {
  "three": "../lib/three/three.module.min.js",
  "three/addons/": "../lib/three/addons/",
  "three/examples/jsm/": "../lib/three/addons/",
  "postprocessing": "../lib/postprocessing/postprocessing.js",
  "n8ao": "../lib/n8ao/N8AO.js"
} }</script>
<script src="../lib/gsap/gsap.min.js"></script>  <!-- window.gsap -->
```

| 라이브러리 | 버전 | 용도 | 라이선스 |
|---|---|---|---|
| three.js | 0.170.0 | 3D 그리기 | MIT |
| three.js 확장 | 0.170.0 | 돌려 보기, 글자 이름표, GLB 불러오기, 환경 조명, 후처리 | MIT |
| postprocessing (pmndrs) | 6.39.6 | 빛 번짐·계단 제거 등 효과 묶음 | Zlib |
| N8AO | 2.1.1 | 틈새 그림자(앰비언트 오클루전) | ISC |
| GSAP | 3.15.1 | 카메라 이동 애니메이션 | GSAP Standard License |

버전을 올릴 때는 three.js 와 postprocessing 이 서로 맞는지 확인합니다 (postprocessing 6.39.6 은 three 0.168~0.187).

## fonts/
- `outfit.woff2` — Outfit (가변 글꼴, 라틴). 관제 화면의 숫자·영문에 씀. SIL OFL 1.1 (`licenses/outfit-OFL.txt`). 출처: npm `@fontsource-variable/outfit` 5.3.1
