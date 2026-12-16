"""
창고 3D 화면용 모델 만들기 (Blender 5.x)

실제 치수(미터)로 창고 물품을 코드로 만들어 GLB 파일로 내보낸다.
웹 화면(three.js)은 이 GLB 를 불러와 배치·색칠만 한다.

실행 방법 (둘 중 하나)
  1) PC 의 Blender 로:   blender -b -P build_assets.py
  2) 파이썬 모듈로:       python build_assets.py      (pip install bpy 필요)

결과: ../../assets/models/*.glb  (저장소 기준 assets/models/)
"""
import math
import os

import bpy

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.normpath(os.path.join(HERE, "..", "..", "assets", "models"))
os.makedirs(OUT, exist_ok=True)


# ---------------------------------------------------------------- 기본 도구
def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    for block in (bpy.data.meshes, bpy.data.materials):
        for item in list(block):
            block.remove(item)


_MATS = {}


def mat(name, color, metallic=0.0, rough=0.6, emit=None, emit_strength=0.0, alpha=1.0):
    """Principled BSDF 재질. 이름은 웹 화면에서 찾아 바꿀 때 쓴다 (예: 'status' 는 상태 색으로 칠함)."""
    if name in _MATS and _MATS[name].name in bpy.data.materials:
        return _MATS[name]
    m = bpy.data.materials.new(name)
    if hasattr(m, "use_nodes") and not m.use_nodes:   # Blender 5 에서는 기본으로 켜져 있음
        m.use_nodes = True
    bsdf = m.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (*color, 1.0)
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = rough
    if emit is not None:
        bsdf.inputs["Emission Color"].default_value = (*emit, 1.0)
        bsdf.inputs["Emission Strength"].default_value = emit_strength
    if alpha < 1.0:                                   # 반투명 (랩 필름 등) → GLB 에서 BLEND 로 나감
        bsdf.inputs["Alpha"].default_value = alpha
        if hasattr(m, "surface_render_method"):
            m.surface_render_method = "BLENDED"
    _MATS[name] = m
    return m


def srgb(hexstr):
    """'#RRGGBB' → Blender 선형 색"""
    h = hexstr.lstrip("#")
    out = []
    for i in (0, 2, 4):
        c = int(h[i:i + 2], 16) / 255.0
        out.append(c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4)
    return tuple(out)


def box(name, size, loc, material, bevel=0.0):
    """size=(가로 x, 깊이 y, 높이 z) 미터, loc=중심 위치. Blender 는 z 가 위."""
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc)
    o = bpy.context.active_object
    o.name = name
    o.scale = size
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    o.data.materials.append(material)
    if bevel > 0:
        b = o.modifiers.new("bevel", "BEVEL")
        b.width = bevel
        b.segments = 2
        b.limit_method = "ANGLE"
    return o


def cyl(name, r, depth, loc, material, rot=(0, 0, 0), verts=20):
    bpy.ops.mesh.primitive_cylinder_add(radius=r, depth=depth, location=loc, rotation=rot, vertices=verts)
    o = bpy.context.active_object
    o.name = name
    o.data.materials.append(material)
    return o


def finish(name, objs, groups=None):
    """한 물품을 한 덩어리로 합쳐 GLB 로 내보낸다.
    groups={'부품이름': [객체…]} 를 주면 부품별로 따로 합쳐 내보낸다 (웹에서 부품만 움직일 때)."""
    if groups:
        parts = [_join(part, items) for part, items in groups.items()]
        bpy.ops.object.select_all(action="DESELECT")
        for o in parts:
            o.select_set(True)
        return _export(name, parts)
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    for o in objs:
        bpy.context.view_layer.objects.active = o
        for m in list(o.modifiers):
            bpy.ops.object.modifier_apply(modifier=m.name)
    bpy.context.view_layer.objects.active = objs[0]
    if len(objs) > 1:
        bpy.ops.object.join()
    o = bpy.context.active_object
    o.name = name
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    return _export(name, [o])


def _join(part, items):
    bpy.ops.object.select_all(action="DESELECT")
    for o in items:
        bpy.context.view_layer.objects.active = o
        for m in list(o.modifiers):
            bpy.ops.object.modifier_apply(modifier=m.name)
        o.select_set(True)
    bpy.context.view_layer.objects.active = items[0]
    if len(items) > 1:
        bpy.ops.object.join()
    o = bpy.context.active_object
    o.name = part
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    return o


def _export(name, objs):
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs:
        o.select_set(True)
    path = os.path.join(OUT, name + ".glb")
    bpy.ops.export_scene.gltf(filepath=path, export_format="GLB", use_selection=True, export_apply=True, export_yup=True)
    tris = sum(len(p.vertices) - 2 for o in objs for p in o.data.polygons)
    print(f"  {name}.glb  삼각형 {tris}개  {os.path.getsize(path) / 1024:.1f} KB")
    return objs[0]


# ---------------------------------------------------------------- 재질
def materials():
    return {
        "wood": mat("wood", srgb("#B88A55"), rough=0.85),
        "wood_dark": mat("wood_dark", srgb("#8E6638"), rough=0.9),
        "carton": mat("carton", srgb("#C9A06A"), rough=0.8),
        "tape": mat("tape", srgb("#E8DCC4"), rough=0.5),
        "wrap": mat("wrap", srgb("#E6F0F7"), rough=0.12, alpha=0.28),
        "steel_blue": mat("rack_upright", srgb("#2F5FA8"), metallic=0.6, rough=0.4),
        "steel_orange": mat("rack_beam", srgb("#F07A1A"), metallic=0.5, rough=0.45),
        "wire": mat("rack_deck", srgb("#9AA3AD"), metallic=0.8, rough=0.35),
        "yellow": mat("forklift_body", srgb("#F2B705"), metallic=0.2, rough=0.45),
        "black": mat("rubber", srgb("#1A1A1C"), rough=0.9),
        "dark_steel": mat("dark_steel", srgb("#3A3F46"), metallic=0.7, rough=0.4),
        "glass": mat("glass", srgb("#6FA8C8"), rough=0.05, metallic=0.0),
        "white_case": mat("node_case", srgb("#ECEFF3"), rough=0.5),
        "status": mat("status", srgb("#35D6FF"), emit=srgb("#35D6FF"), emit_strength=4.0),
        "gw_case": mat("gw_case", srgb("#1E2430"), metallic=0.3, rough=0.5),
        "screen": mat("screen", srgb("#17163C"), emit=srgb("#3A3880"), emit_strength=1.5),
        "door": mat("door_panel", srgb("#C8CDD3"), metallic=0.4, rough=0.45),
        "frame": mat("door_frame", srgb("#5B6470"), metallic=0.5, rough=0.5),
    }


# ---------------------------------------------------------------- 물품
def pallet(M, name="pallet_t11", with_load=False):
    """한국 표준 T11 팔레트 1100×1100×150 mm"""
    o = []
    W, D = 1.1, 1.1
    for i in range(7):                                # 윗판 7장
        x = -W / 2 + 0.06 + i * (W - 0.12) / 6
        o.append(box(f"top{i}", (0.10, D, 0.022), (x, 0, 0.139), M["wood"], bevel=0.003))
    for j in range(3):                                # 가로대 3줄
        y = -D / 2 + 0.05 + j * (D - 0.1) / 2
        o.append(box(f"str{j}", (W, 0.10, 0.022), (0, y, 0.117), M["wood_dark"]))
        for i in range(3):                            # 받침 블록 9개
            x = -W / 2 + 0.05 + i * (W - 0.1) / 2
            o.append(box(f"blk{i}{j}", (0.10, 0.10, 0.084), (x, y, 0.064), M["wood_dark"], bevel=0.004))
    for i in range(3):                                # 밑판 3장
        x = -W / 2 + 0.05 + i * (W - 0.1) / 2
        o.append(box(f"bot{i}", (0.10, D, 0.022), (x, 0, 0.011), M["wood"]))
    if with_load:                                     # 박스 4단 적재 + 랩
        cw, cd, ch = 0.36, 0.27, 0.25
        for lv in range(4):
            for ix in range(3):
                for iy in range(4):
                    x = -W / 2 + 0.01 + cw / 2 + ix * (cw + 0.003)
                    y = -D / 2 + 0.01 + cd / 2 + iy * (cd + 0.003)
                    z = 0.15 + ch / 2 + lv * (ch + 0.002)
                    o.append(box(f"c{lv}{ix}{iy}", (cw, cd, ch), (x, y, z), M["carton"]))
            o.append(box(f"tape{lv}", (W - 0.02, 0.05, 0.004), (0, 0, 0.15 + (lv + 1) * (ch + 0.002) + 0.001), M["tape"]))
        o.append(box("wrap", (W + 0.004, D + 0.004, 0.55), (0, 0, 0.15 + 0.3), M["wrap"]))
    return finish(name, o)


def rack_bay(M, name="rack_bay", width=2.7, depth=1.1, height=6.0, levels=(1.5, 3.0, 4.5)):
    """선반 랙 한 칸: 기둥 프레임 2개 + 단마다 빔 2개와 철망 선반"""
    o = []
    post = (0.09, 0.07)
    for sx in (-1, 1):
        x = sx * (width / 2 + post[0] / 2)
        for sy in (-1, 1):
            y = sy * (depth / 2 - post[1] / 2)
            o.append(box(f"post{sx}{sy}", (post[0], post[1], height), (x, y, height / 2), M["steel_blue"]))
        # 프레임 가새: 가로대 + 대각
        for k in range(6):
            z = 0.25 + k * (height - 0.5) / 5
            o.append(box(f"h{sx}{k}", (0.03, depth - post[1] * 2, 0.03), (x, 0, z), M["steel_blue"]))
            if k < 5:
                z2 = 0.25 + (k + 1) * (height - 0.5) / 5
                y1, y2 = (-depth / 2 + post[1], depth / 2 - post[1]) if k % 2 == 0 else (depth / 2 - post[1], -depth / 2 + post[1])
                dy, dz = y2 - y1, z2 - z
                ln = math.hypot(dy, dz)
                b = box(f"d{sx}{k}", (0.025, 0.025, ln), (x, (y1 + y2) / 2, (z + z2) / 2), M["steel_blue"])
                b.rotation_euler = (-math.atan2(dy, dz), 0, 0)
                o.append(b)
        o.append(box(f"foot{sx}", (0.16, depth + 0.04, 0.012), (x, 0, 0.006), M["dark_steel"]))
    for i, z in enumerate(levels):
        for sy in (-1, 1):
            o.append(box(f"beam{i}{sy}", (width, 0.05, 0.12), (0, sy * (depth / 2 - 0.025), z), M["steel_orange"], bevel=0.004))
        o.append(box(f"deck{i}", (width - 0.02, depth - 0.06, 0.03), (0, 0, z + 0.075), M["wire"]))
    return finish(name, o)


def forklift(M, name="forklift"):
    """전동 지게차 (길이 약 2.3 m, 폭 1.1 m, 높이 2.1 m). 포크는 +x 방향."""
    o = []
    o.append(box("body", (1.5, 1.05, 0.75), (-0.2, 0, 0.55), M["yellow"], bevel=0.05))
    o.append(box("counterweight", (0.4, 1.05, 0.7), (-1.05, 0, 0.6), M["dark_steel"], bevel=0.06))
    o.append(box("seat", (0.45, 0.5, 0.12), (-0.35, 0, 1.0), M["black"], bevel=0.03))
    o.append(box("seatback", (0.1, 0.5, 0.45), (-0.58, 0, 1.22), M["black"], bevel=0.03))
    for sx in (-1, 1):                                # 운전석 지붕 기둥
        for sy in (-1, 1):
            o.append(box(f"g{sx}{sy}", (0.05, 0.05, 1.15), (-0.2 + sx * 0.45, sy * 0.47, 1.5), M["dark_steel"]))
    o.append(box("roof", (1.0, 1.0, 0.05), (-0.2, 0, 2.08), M["dark_steel"]))
    for k in range(5):
        o.append(box(f"roofbar{k}", (0.03, 0.96, 0.03), (-0.6 + k * 0.2, 0, 2.11), M["dark_steel"]))
    o.append(box("dash", (0.25, 0.8, 0.35), (0.35, 0, 1.05), M["yellow"], bevel=0.03))
    o.append(cyl("wheel_ring", 0.17, 0.04, (0.2, 0, 1.3), M["black"], rot=(0, math.pi / 2.6, 0)))
    for sy in (-1, 1):                                # 마스트
        o.append(box(f"mast{sy}", (0.1, 0.08, 2.2), (0.68, sy * 0.33, 1.15), M["dark_steel"]))
    o.append(box("carriage", (0.08, 0.85, 0.45), (0.76, 0, 0.35), M["dark_steel"]))
    for sy in (-1, 1):                                # 포크
        o.append(box(f"fork{sy}", (1.1, 0.12, 0.05), (1.3, sy * 0.25, 0.1), M["dark_steel"]))
        o.append(box(f"forkup{sy}", (0.05, 0.12, 0.45), (0.78, sy * 0.25, 0.32), M["dark_steel"]))
    for x, r in ((0.45, 0.27), (-0.85, 0.22)):        # 바퀴
        for sy in (-1, 1):
            o.append(cyl(f"w{x}{sy}", r, 0.2, (x, sy * 0.45, r), M["black"], rot=(math.pi / 2, 0, 0), verts=24))
    o.append(box("beacon_base", (0.08, 0.08, 0.04), (-0.55, 0, 2.15), M["dark_steel"]))
    o.append(cyl("beacon", 0.05, 0.08, (-0.55, 0, 2.21), M["status"]))
    return finish(name, o)


def sensor_node(M, name="sensor_node"):
    """LoRa 습도 센서 노드 함체 (120×80×45 mm) + 안테나 + 상태 등. 'status' 재질은 웹에서 상태 색으로 칠한다."""
    o = []
    o.append(box("case", (0.12, 0.045, 0.08), (0, 0, 0.04), M["white_case"], bevel=0.006))
    o.append(box("vent", (0.03, 0.003, 0.05), (0.035, -0.0235, 0.04), M["dark_steel"]))
    o.append(cyl("antenna", 0.006, 0.17, (-0.045, 0, 0.165), M["black"], verts=10))
    o.append(cyl("led", 0.008, 0.004, (-0.03, -0.0235, 0.06), M["status"], rot=(math.pi / 2, 0, 0), verts=12))
    return finish(name, o)


def gateway(M, name="edge_gateway"):
    """Edge AI 게이트웨이 벽걸이 함체 (240×80×180 mm) + 2.8인치 화면"""
    o = []
    o.append(box("case", (0.24, 0.08, 0.18), (0, 0, 0.09), M["gw_case"], bevel=0.008))
    o.append(box("screen", (0.065, 0.004, 0.05), (-0.04, -0.041, 0.1), M["screen"]))
    o.append(box("led", (0.012, 0.004, 0.012), (0.08, -0.041, 0.14), M["status"]))
    for k in range(4):
        o.append(box(f"term{k}", (0.03, 0.03, 0.02), (-0.075 + k * 0.05, 0, -0.008), M["dark_steel"]))
    o.append(cyl("antenna", 0.007, 0.2, (0.1, 0, 0.28), M["black"], verts=10))
    return finish(name, o)


def dock_door(M, name="dock_door", w=3.0, h=3.2):
    """도크 셔터: 틀 + 가로 판 10장. 웹 화면에서 위아래로 움직여 열림을 표현한다."""
    o, sh = [], []
    o.append(box("frame_l", (0.15, 0.2, h + 0.15), (-w / 2 - 0.075, 0, (h + 0.15) / 2), M["frame"]))
    o.append(box("frame_r", (0.15, 0.2, h + 0.15), (w / 2 + 0.075, 0, (h + 0.15) / 2), M["frame"]))
    o.append(box("frame_t", (w + 0.3, 0.2, 0.15), (0, 0, h + 0.075), M["frame"]))
    for k in range(10):
        sh.append(box(f"panel{k}", (w, 0.05, h / 10 - 0.01), (0, 0, h / 20 + k * h / 10), M["door"], bevel=0.004))
    o.append(box("bumper_l", (0.25, 0.12, 0.35), (-w / 2 + 0.3, -0.16, 1.1), M["black"]))
    o.append(box("bumper_r", (0.25, 0.12, 0.35), (w / 2 - 0.3, -0.16, 1.1), M["black"]))
    return finish(name, None, groups={"door_frame": o, "door_shutter": sh})


# ---------------------------------------------------------------- 실행
def build(fn, *args, **kw):
    reset()
    _MATS.clear()
    return fn(materials(), *args, **kw)


if __name__ == "__main__":
    print("모델 만들기 →", OUT)
    build(pallet)
    build(pallet, name="pallet_load", with_load=True)
    build(rack_bay)
    build(forklift)
    build(sensor_node)
    build(gateway)
    build(dock_door)
    print("완료")
