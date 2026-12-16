# blender/ — 창고 3D 모델 만들기

웹 화면(three.js)에 들어갈 물품(랙, 팔레트, 지게차, 센서 노드, 게이트웨이, 도크 셔터)을
**Blender 파이썬 스크립트로 실제 치수(미터)대로 만들어** GLB 파일로 내보낸다.
손으로 만든 모델도 같은 규칙만 지키면 그대로 쓸 수 있다.

```
blender/
  scripts/build_assets.py   모델 7종을 코드로 만들고 GLB 로 내보냄
  scenes/                   손으로 다듬는 .blend 원본 (선택)
assets/models/*.glb         결과물 — 웹 화면이 이 파일을 불러옴
lab/                        시험장 페이지 (GLB + 효과 확인용)
lib/                        three.js · postprocessing · N8AO · GSAP (외부 CDN 없이 저장소 안에)
```

## 모델 다시 만들기

PC (Blender 설치 후, PowerShell):

```powershell
cd C:\claude\bkic-logis\blender\scripts
& "C:\Program Files\Blender Foundation\Blender 5.3\blender.exe" -b -P build_assets.py
```

Blender 버전 폴더 이름은 설치한 버전에 맞춰 바꾼다 (`dir "C:\Program Files\Blender Foundation"` 로 확인).

파이썬 모듈로 (Blender 화면 없이, Python 3.13 필요):

```powershell
pip install bpy
python build_assets.py
```

## 모델 규칙 (손으로 만들 때도 같음)

| 항목 | 규칙 |
|---|---|
| 단위 | 1 = 1 m. 팔레트 T11 은 1.1 × 1.1 × 0.15 |
| 원점 | 바닥 가운데. 내려놓으면 바로 바닥에 닿게 |
| 방향 | 앞(정면) = Blender −Y. 지게차 포크는 +X |
| 재질 | Principled BSDF 하나. 텍스처 없이 색·금속·거칠기만 |
| 특수 재질 이름 | `status` = 상태 등 (웹에서 정상/주의/경보 색으로 칠하고 깜빡임) · `screen` = 화면 · 반투명은 Alpha < 1 |
| 움직이는 부품 | 따로 이름 붙인 물체로 (예: `door_shutter`). 웹에서 그 이름으로 찾아 움직임 |
| 삼각형 수 | 물품 하나 3천 개 이하 목표. 같은 물품을 여러 번 놓을 땐 웹에서 복제 |
| 내보내기 | glTF 2.0 바이너리 (.glb), +Y Up, 수정자 적용 |

## 웹에서 불러오기 (요약)

```js
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
const g = await new GLTFLoader().loadAsync('../assets/models/rack_bay.glb');
scene.add(g.scene.clone(true));
```

전체 예시는 `lab/lab.js`.
