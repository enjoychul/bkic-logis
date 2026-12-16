/* 창고 3D 그림 (three.js). app.js 가 window.Wh3D.update(창고, 고른 구역) 을 부르면 그 창고를 다시 그린다. */
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { CSS2DRenderer, CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

const ZX = 12, ZY = 10, HW = 8, HR = 5;          // 구역 가로·세로, 벽 높이, 랙 높이 (v3 와 같은 크기)
const W0 = 4 * ZX, D0 = 2 * ZY;                   // 가장 큰 창고 기준: 창고끼리 같은 축척
const COL = { ok: 0x35D6FF, warn: 0xFFD23F, alarm: 0xFF5FA2 };
const CSS = { ok: '#35D6FF', warn: '#FFD23F', alarm: '#FF5FA2' };
const LOAD = { ok: 0x3D63C8, warn: 0xD6A51F, alarm: 0xE0508F };
const GREEN = 0x39E58C, RACK = 0x9FB8FF, DOOR = 0x7E90C2;
const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const host = document.getElementById('gl');

let renderer;
try { renderer = new THREE.WebGLRenderer({ antialias: true }); } catch (e) { renderer = null; }
if (!renderer) {
  host.innerHTML = '<div class="nogl">이 브라우저에서는 3D 그림을 그릴 수 없습니다.<br><a href="../v3/">기본 화면으로 보기</a></div>';
} else start();

function start() {
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setClearColor(0x060A16, 1);
  host.appendChild(renderer.domElement);
  const labels = new CSS2DRenderer();
  labels.domElement.className = 'l2d';
  host.appendChild(labels.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x060A16);
  scene.fog = new THREE.Fog(0x060A16, 130, 260);
  const camera = new THREE.PerspectiveCamera(30, 1, 1, 800);
  const HOME = new THREE.Vector3(57, 52, 64);       // 처음 시점: v3 그림과 같은 방향(오른쪽 앞 위)
  camera.position.copy(HOME);

  const controls = new OrbitControls(camera, labels.domElement);
  controls.enableDamping = true; controls.dampingFactor = 0.08;
  controls.minDistance = 45; controls.maxDistance = 190;
  controls.minPolarAngle = 0.25; controls.maxPolarAngle = 1.38;
  controls.enablePan = false;
  controls.autoRotate = !reduce; controls.autoRotateSpeed = 0.45;
  controls.addEventListener('start', () => setSpin(false));

  scene.add(new THREE.AmbientLight(0x8EA2FF, 0.55));
  scene.add(new THREE.HemisphereLight(0xBFD4FF, 0x0A1022, 0.7));
  const sun = new THREE.DirectionalLight(0xFFFFFF, 1.3); sun.position.set(30, 70, 45); scene.add(sun);

  const grid = new THREE.GridHelper(170, 85, 0x1E2F62, 0x121D40);
  grid.position.y = -0.95; scene.add(grid);

  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.55, 0.35, 0.62);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());

  const world = new THREE.Group(); scene.add(world);
  let anims = [], tiles = [];

  /* ---------- 만들기 도구 ---------- */
  const lineMat = (c, o) => new THREE.LineBasicMaterial({ color: c, transparent: o < 1, opacity: o });
  function edges(geo, c, o) { return new THREE.LineSegments(new THREE.EdgesGeometry(geo), lineMat(c, o)); }
  function wireBox(w, h, d, c, o, fill) {
    const g = new THREE.Group(), geo = new THREE.BoxGeometry(w, h, d);
    if (fill) g.add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: fill, depthWrite: false })));
    g.add(edges(geo, c, o));
    return g;
  }
  function solid(w, h, d, c, glow) {
    const g = new THREE.Group(), geo = new THREE.BoxGeometry(w, h, d);
    g.add(new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: glow == null ? 0.22 : glow, roughness: 0.55, metalness: 0.15 })));
    g.add(edges(geo, c, 0.9));
    return g;
  }
  function label(text, color, cls, z) {
    const el = document.createElement('div');
    el.className = 'lbl3 ' + (cls || ''); el.textContent = text; el.style.color = color;
    if (z != null) el.setAttribute('data-z', z);
    return new CSS2DObject(el);
  }
  function hex(c) { return '#' + c.toString(16).padStart(6, '0'); }

  /* ---------- 창고 그리기 ---------- */
  function build(w, sel) {
    // 이전 그림 치우기: 이름표(HTML 글자)는 화면에서 직접 지우고, 도형은 메모리에서 비운다
    world.traverse((o) => {
      if (o.isCSS2DObject && o.element) o.element.remove();
      if (o.geometry) o.geometry.dispose();
      if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => m.dispose());
    });
    world.clear(); anims = []; tiles = [];
    const n = w.zones.length, cols = n > 4 ? 4 : 2, rows = Math.ceil(n / cols), W = cols * ZX, D = rows * ZY;
    const g = new THREE.Group(); g.position.set(-W / 2, 0, -D / 2); world.add(g);
    const at = (o, x, y, z) => { o.position.set(x, y, z); g.add(o); return o; };

    // 바닥 받침 (솔리드)
    const base = new THREE.BoxGeometry(W + 0.4, 0.9, D + 0.4);
    at(new THREE.Mesh(base, new THREE.MeshStandardMaterial({ color: 0x0B2B2A, emissive: GREEN, emissiveIntensity: 0.06, roughness: 0.8 })), W / 2, -0.45, D / 2);
    at(edges(base, GREEN, 0.9), W / 2, -0.45, D / 2);

    // 벽: 옅은 유리 + 빛나는 모서리
    const wallMat = new THREE.MeshBasicMaterial({ color: GREEN, transparent: true, opacity: 0.045, side: THREE.DoubleSide, depthWrite: false });
    [[W, 0, W / 2, 0], [W, 0, W / 2, D], [D, Math.PI / 2, 0, D / 2], [D, Math.PI / 2, W, D / 2]].forEach((p) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(p[0], HW), wallMat); m.rotation.y = p[1]; at(m, p[2], HW / 2, p[3]);
    });
    at(edges(new THREE.BoxGeometry(W, HW, D), GREEN, 0.75), W / 2, HW / 2, D / 2);

    w.zones.forEach((z, k) => {
      const x0 = (k % cols) * ZX, z0 = Math.floor(k / cols) * ZY, on = k === sel, c = COL[z.level];
      // 구역 바닥: 습도에 따라 색
      const op = z.level === 'alarm' ? 0.34 : z.level === 'warn' ? 0.26 : Math.max(0.08, Math.min(0.22, 0.08 + (z.h - 40) / 25 * 0.14));
      const pg = new THREE.PlaneGeometry(ZX - 0.25, ZY - 0.25); pg.rotateX(-Math.PI / 2);
      const tile = at(new THREE.Mesh(pg, new THREE.MeshBasicMaterial({ color: on ? 0xFFFFFF : c, transparent: true, opacity: on ? 0.2 : op, depthWrite: false })), x0 + ZX / 2, 0.03, z0 + ZY / 2);
      tile.userData.k = k; tiles.push(tile);
      at(edges(pg, on ? 0xFFFFFF : c, on ? 1 : 0.85), x0 + ZX / 2, 0.05, z0 + ZY / 2);
      if (z.level === 'alarm') anims.push({ t: 'tile', m: tile.material, base: op });

      // 랙 두 줄과 짐
      const rk = z.level === 'ok' ? RACK : c, lc = LOAD[z.level], seed = w.id.charCodeAt(0) + w.id.charCodeAt(1) + k * 3;
      [[1.6, 3.4, seed % 4], [6.6, 8.4, (seed + 2 + k) % 4]].forEach((r) => {
        const rx = x0 + 1.5, rw = ZX - 3, rz = z0 + (r[0] + r[1]) / 2, rd = r[1] - r[0], load = r[2];
        at(wireBox(rw, HR, rd, rk, 0.8, load ? 0.03 : 0.07), rx + rw / 2, HR / 2, rz);
        at(edges(new THREE.BoxGeometry(rw, 0.02, rd), rk, 0.55), rx + rw / 2, HR / 2, rz);
        if (load === 1) at(solid(rw - 0.36, HR / 2 - 0.2, rd - 0.36, lc), rx + rw / 2, (HR / 2 - 0.2) / 2, rz);
        if (load === 2) at(solid(rw * 0.58 - 0.18, HR - 0.3, rd - 0.36, lc), rx + rw * 0.29, (HR - 0.3) / 2, rz);
        if (load === 3) at(solid(rw - 0.36, HR - 0.3, rd - 0.36, lc), rx + rw / 2, (HR - 0.3) / 2, rz);
      });

      // 센서: 기둥 + 빛나는 머리 + 퍼지는 물결
      const cx = x0 + ZX / 2, cz = z0 + ZY / 2, top = HR + 1.6, fast = z.level !== 'ok';
      at(new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, top, 6), new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.8 })), cx, top / 2, cz);
      const head = at(new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 0.55, 24), new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 2.2 })), cx, top + 0.25, cz);
      const rg = new THREE.RingGeometry(0.7, 0.86, 40); rg.rotateX(-Math.PI / 2);
      const ring = at(new THREE.Mesh(rg, new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false })), cx, top + 0.3, cz);
      anims.push({ t: 'sensor', head: head, ring: ring, ph: (k * 0.37) % 2.4, per: fast ? 0.9 : 2.4 });

      // 이름표 (상자 없이 글자만)
      const lb = label(on ? z.name + ' ' + z.h + '% · ' + z.t.toFixed(1) + '℃' : z.name + ' ' + z.h + '%', on ? '#FFFFFF' : CSS[z.level], 'zone' + (on ? ' on' : ''), k);
      at(lb, cx, top + 1.9, cz);
    });

    // 문: 도크는 앞쪽 긴 벽, 출입문은 오른쪽 짧은 벽
    const docks = w.doors.filter((x) => x.id !== 'en');
    w.doors.forEach((x) => {
      const c = x.long ? COL.warn : x.open ? COL.ok : DOOR, cs = x.long ? CSS.warn : x.open ? CSS.ok : '#9AAAD6';
      const txt = x.name + (x.open ? ' 열림 ' + x.openMin + '분' : ' 닫힘'), op = x.open ? 0.5 : 0.14;
      if (x.id === 'en') {
        const pg = new THREE.PlaneGeometry(3.4, 3.6); pg.rotateY(Math.PI / 2);
        at(new THREE.Mesh(pg, new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: op, side: THREE.DoubleSide, depthWrite: false })), W + 0.03, 1.8, D / 2);
        at(edges(pg, c, 1), W + 0.05, 1.8, D / 2);
        at(label(txt, cs, 'door'), W + 3.2, 0.3, D / 2 + 1.5);
      } else {
        const i = docks.indexOf(x), xm = W * (i + 1) / (docks.length + 1), pg = new THREE.PlaneGeometry(5, 4.4);
        at(new THREE.Mesh(pg, new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: op, side: THREE.DoubleSide, depthWrite: false })), xm, 2.2, D + 0.03);
        at(edges(pg, c, 1), xm, 2.2, D + 0.05);
        if (x.open) at(solid(4.2, 3.6, 8.3, c, 0.35), xm, 1.8, D + 5.05);   // 열린 도크에 대 놓은 차량
        at(label(txt, cs, 'door'), xm, 0.2, D + (x.open ? 10.6 : 2.6));
      }
    });
  }

  /* ---------- 움직임 ---------- */
  const clock = new THREE.Clock();
  function tick() {
    const t = clock.getElapsedTime();
    controls.update();
    if (!reduce) anims.forEach((a) => {
      if (a.t === 'sensor') {
        const p = ((t + a.ph) % a.per) / a.per;
        a.head.material.emissiveIntensity = p > 0.45 && p < 0.65 ? 0.3 : 2.2;
        const s = 1 + p * 3.2; a.ring.scale.set(s, 1, s); a.ring.material.opacity = 0.9 * (1 - p);
      } else if (a.t === 'tile') {
        a.m.opacity = a.base * (0.65 + 0.35 * Math.sin(t * 4));
      }
    });
    composer.render();
    labels.render(scene, camera);
    requestAnimationFrame(tick);
  }

  /* ---------- 크기 맞추기: 그림을 조금 왼쪽 아래로 두어 오른쪽 위 LCD 자리를 비운다 ---------- */
  function resize() {
    const w = host.clientWidth || 800, h = host.clientHeight || 600;
    renderer.setSize(w, h); composer.setSize(w, h); labels.setSize(w, h);
    camera.aspect = w / h;
    if (w > 900) camera.setViewOffset(w, h, w * 0.07, -h * 0.09, w, h); else camera.clearViewOffset();
    camera.updateProjectionMatrix();
  }
  new ResizeObserver(resize).observe(host); resize();

  /* ---------- 누르기: 구역 바닥을 누르면 그 구역 선택 ---------- */
  const ray = new THREE.Raycaster(), mouse = new THREE.Vector2(); let down = null;
  labels.domElement.addEventListener('pointerdown', (e) => { down = [e.clientX, e.clientY]; });
  labels.domElement.addEventListener('pointerup', (e) => {
    if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 5) return;
    // 이름표를 눌렀으면 그 구역 (돌리기 기능이 누름을 가로채므로 손가락 아래 요소를 직접 찾는다)
    const el = document.elementFromPoint(e.clientX, e.clientY), lb = el && el.closest ? el.closest('[data-z]') : null;
    if (lb) { if (window.Wh3DPick) window.Wh3DPick(Number(lb.getAttribute('data-z'))); return; }
    const r = labels.domElement.getBoundingClientRect();
    mouse.set((e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1);
    ray.setFromCamera(mouse, camera);
    const hit = ray.intersectObjects(tiles, false)[0];
    if (hit && window.Wh3DPick) window.Wh3DPick(hit.object.userData.k);
  });

  function setSpin(on) { controls.autoRotate = on && !reduce; document.querySelectorAll('[data-spin]').forEach((b) => b.setAttribute('aria-pressed', String(controls.autoRotate))); }
  window.Wh3D = {
    update: build,
    spin: () => setSpin(!controls.autoRotate),
    reset: () => { camera.position.copy(HOME); controls.target.set(0, 0, 0); controls.update(); },
    spinning: () => controls.autoRotate
  };
  if (window.Wh3DPending) { build(window.Wh3DPending[0], window.Wh3DPending[1]); window.Wh3DPending = null; }
  tick();
}
