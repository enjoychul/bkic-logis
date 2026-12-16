/* 3D 모델 시험장: Blender 로 만든 GLB 를 불러와 조명·틈새 그림자·빛 번짐·카메라 이동을 시험한다. 단위는 미터. */
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer, RenderPass, EffectPass, BloomEffect, SMAAEffect, ToneMappingEffect, ToneMappingMode } from 'postprocessing';
import { N8AOPostPass } from 'n8ao';

const host = document.getElementById('gl'), stat = document.getElementById('stat');
const gsap = window.gsap;

/* ---------- 그리기 준비 ---------- */
const renderer = new THREE.WebGLRenderer({ powerPreference: 'high-performance', antialias: false, stencil: false, depth: false });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
host.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0B0F17);
scene.fog = new THREE.Fog(0x0B0F17, 40, 90);
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;   // 파일 없이 만드는 실내 반사광
scene.environmentIntensity = 0.55;

const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 200);
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true; controls.maxPolarAngle = 1.48; controls.minDistance = 1.2; controls.maxDistance = 60;

scene.add(new THREE.HemisphereLight(0xC8D8FF, 0x1A1F28, 0.35));
const sun = new THREE.DirectionalLight(0xFFF2E0, 2.2);
sun.position.set(9, 16, 8); sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.02;
Object.assign(sun.shadow.camera, { left: -16, right: 16, top: 12, bottom: -12, near: 1, far: 50 });
scene.add(sun);

// 바닥: 콘크리트 + 통로 선
const floor = new THREE.Mesh(new THREE.PlaneGeometry(60, 40), new THREE.MeshStandardMaterial({ color: 0x2B3038, roughness: 0.92, metalness: 0.02 }));
floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
[[-1.0], [3.4]].forEach(([z]) => {
  const line = new THREE.Mesh(new THREE.PlaneGeometry(22, 0.12), new THREE.MeshStandardMaterial({ color: 0xE8B923, roughness: 0.7 }));
  line.rotation.x = -Math.PI / 2; line.position.set(0, 0.004, z); line.receiveShadow = true; scene.add(line);
});
// 뒷벽
const wall = new THREE.Mesh(new THREE.BoxGeometry(70, 14, 0.3), new THREE.MeshStandardMaterial({ color: 0x3A4250, roughness: 0.85 }));
wall.position.set(0, 7, -4.6); wall.receiveShadow = true; scene.add(wall);

/* ---------- 효과: 틈새 그림자 → 빛 번짐·톤 매핑·계단 제거 ---------- */
const composer = new EffectComposer(renderer, { frameBufferType: THREE.HalfFloatType });
composer.addPass(new RenderPass(scene, camera));
const ao = new N8AOPostPass(scene, camera, 1, 1);
Object.assign(ao.configuration, { aoRadius: 0.9, distanceFalloff: 1.2, intensity: 3.2, halfRes: true, gammaCorrection: false });
ao.setQualityMode('Medium');
composer.addPass(ao);
const bloom = new BloomEffect({ luminanceThreshold: 1.0, luminanceSmoothing: 0.2, intensity: 1.4, mipmapBlur: true });
const fxPass = new EffectPass(camera, bloom, new ToneMappingEffect({ mode: ToneMappingMode.ACES_FILMIC }), new SMAAEffect());
composer.addPass(fxPass);

/* ---------- 모델 불러오기 ---------- */
const NAMES = ['rack_bay', 'pallet_load', 'pallet_t11', 'forklift', 'sensor_node', 'edge_gateway', 'dock_door'];
const loader = new GLTFLoader(), proto = {};
const statusMats = [];                                          // 'status' 재질: 상태 색으로 칠하고 깜빡임
function place(name, x, y, z, ry) {
  const o = proto[name].clone(true);
  o.position.set(x, y, z); o.rotation.y = ry || 0;
  o.traverse((m) => {
    if (!m.isMesh) return;
    m.castShadow = !(m.material && m.material.transparent); m.receiveShadow = true;
    if (m.material && m.material.transparent) m.material.depthWrite = false;
    if (m.material && m.material.name === 'status') { m.material = m.material.clone(); statusMats.push(m.material); }
  });
  scene.add(o); return o;
}

let door = null;
Promise.all(NAMES.map((n) => loader.loadAsync('../assets/models/' + n + '.glb').then((g) => { proto[n] = g.scene; })))
  .then(() => {
    // 랙 3칸 (폭 2.7 m), 단 높이 1.5 / 3.0 / 4.5 m, 선반 윗면 = 단 높이 + 0.09 m
    const levels = [0, 1.59, 3.09, 4.59], fill = [[1, 1], [1, 0], [0, 1], [1, 1], [1, 1], [0, 0], [1, 0], [1, 1], [0, 1], [1, 1], [1, 0], [1, 1]];
    for (let b = 0; b < 3; b++) {
      const bx = (b - 1) * 2.88;
      place('rack_bay', bx, 0, -3.2);
      levels.forEach((ly, li) => {
        const f = fill[b * 4 + li];
        [-0.65, 0.65].forEach((dx, k) => { if (f[k]) place('pallet_load', bx + dx, ly, -3.2, 0); });
      });
    }
    // 센서 노드: 랙 기둥 앞면, 높이 3.3 m 와 1.2 m (높이별 습도)
    place('sensor_node', -1.47, 3.3, -2.62); place('sensor_node', -1.47, 1.2, -2.62);
    place('sensor_node', 1.41, 3.3, -2.62);
    // 지게차: 통로에서 팔레트를 든 모습
    const fk = place('forklift', 2.6, 0, 1.2, Math.PI * 0.92);
    const carried = place('pallet_load', 0, 0.12, 0, 0); fk.add(carried); carried.position.set(1.45, 0.12, 0); carried.rotation.y = 0;
    // 바닥 빈 팔레트 더미
    for (let i = 0; i < 5; i++) place('pallet_t11', -6.4, i * 0.152, 0.6, 0.02 * (i % 2));
    place('pallet_load', -6.4, 0, 2.2, 0.05);
    // 도크 셔터 (뒷벽 오른쪽) + 게이트웨이 (뒷벽 왼쪽)
    door = place('dock_door', 7.2, 0, -4.42);
    place('edge_gateway', -4.6, 1.5, -4.37);
    stat.textContent = '모델 ' + NAMES.length + '종 불러옴 · 장면 안 물체 ' + scene.children.length + '개';
    flyTo('all', true);
  })
  .catch((e) => { stat.textContent = '모델을 불러오지 못했습니다: ' + e.message; console.error(e); });

/* ---------- 카메라 이동 (GSAP) ---------- */
const VIEWS = {
  all: { label: '전체 보기', pos: [10.5, 7.5, 11], tgt: [0, 1.4, -1.2] },
  rack: { label: '랙과 팔레트', pos: [2.2, 3.2, 3.2], tgt: [0, 2.4, -3.0] },
  forklift: { label: '지게차', pos: [5.8, 2.4, 4.6], tgt: [2.2, 0.9, 1.0] },
  node: { label: '센서 노드 (LoRa)', pos: [-0.9, 3.55, -1.6], tgt: [-1.47, 3.33, -2.62] },
  gw: { label: 'Edge AI 게이트웨이', pos: [-4.15, 1.75, -3.45], tgt: [-4.6, 1.6, -4.37] },
  door: { label: '도크 셔터', pos: [9.4, 2.6, 2.6], tgt: [7.2, 1.6, -4.4] }
};
document.getElementById('views').innerHTML = Object.keys(VIEWS).map((k) => '<button data-view="' + k + '">' + VIEWS[k].label + '</button>').join('');
function flyTo(k, instant) {
  const v = VIEWS[k];
  document.querySelectorAll('[data-view]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.view === k)));
  if (instant || !gsap) { camera.position.set(...v.pos); controls.target.set(...v.tgt); controls.update(); return; }
  gsap.to(camera.position, { x: v.pos[0], y: v.pos[1], z: v.pos[2], duration: 1.6, ease: 'power2.inOut' });
  gsap.to(controls.target, { x: v.tgt[0], y: v.tgt[1], z: v.tgt[2], duration: 1.6, ease: 'power2.inOut', onUpdate: () => controls.update() });
}

/* ---------- 버튼 ---------- */
const STATUS = [0x35D6FF, 0xFFD23F, 0xFF5FA2]; let si = 0, doorOpen = false;
document.addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.view) flyTo(b.dataset.view);
  if (b.dataset.fx) {
    const on = b.getAttribute('aria-pressed') !== 'true'; b.setAttribute('aria-pressed', String(on));
    if (b.dataset.fx === 'ao') ao.enabled = on;
    if (b.dataset.fx === 'bloom') bloom.blendMode.opacity.value = on ? 1 : 0;
    if (b.dataset.fx === 'shadow') { sun.castShadow = on; renderer.shadowMap.needsUpdate = true; }
  }
  if (b.dataset.act === 'door' && door) {
    doorOpen = !doorOpen; b.textContent = doorOpen ? '도크 셔터 닫기' : '도크 셔터 열기';
    const shutter = door.getObjectByName('door_shutter');
    if (shutter) gsap.to(shutter.position, { y: doorOpen ? 2.9 : 0, duration: 2.2, ease: 'power1.inOut' });
  }
  if (b.dataset.act === 'status') {
    si = (si + 1) % 3; const c = new THREE.Color(STATUS[si]);
    statusMats.forEach((m) => { m.color.copy(c); m.emissive.copy(c); });
    b.textContent = '센서 상태 바꾸기 (지금: ' + ['정상', '주의', '경보'][si] + ')';
  }
});

/* ---------- 크기·움직임 ---------- */
function resize() {
  const w = host.clientWidth, h = host.clientHeight;
  renderer.setSize(w, h); composer.setSize(w, h);
  camera.aspect = w / h; camera.updateProjectionMatrix();
}
new ResizeObserver(resize).observe(host); resize();
const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const clock = new THREE.Clock();
const still = new URLSearchParams(location.search).has('still');
window.__draw = (k) => { if (k) flyTo(k, true); statusMats.forEach((m) => { m.emissiveIntensity = 6; }); controls.update(); composer.render(); return scene.children.length; };
if (!still) (function tick() {
  const t = clock.getElapsedTime();
  if (!reduce) statusMats.forEach((m, i) => { m.emissiveIntensity = ((t + i * 0.4) % 2.0) < 0.35 ? 0.6 : 6; });
  controls.update();
  composer.render();
  requestAnimationFrame(tick);
})();
