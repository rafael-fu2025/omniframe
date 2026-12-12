"""
OmniFrame Blender EEVEE Roblox R6 Town Street Scene
Compatible with Blender 3.4+ (BLENDER_EEVEE) and Blender 4.2+ (BLENDER_EEVEE_NEXT).

Renders authentic "Roblox Future" daylight lighting (warm 2-deg sun penumbra,
cool blue-violet ambient fill, GTAO crease ambient occlusion, subtle bloom,
Standard color transform, auto depth-of-field) with beveled R6 rigs, crisp
Pillow-generated UV clothing/face textures, and a detailed suburban street set.
"""

import json
import math
import os
import sys
import tempfile

import bpy
import bmesh
from mathutils import Euler, Vector
from PIL import Image, ImageDraw, ImageFont


# ---------------------------------------------------------------------------
# 1. Parse OmniFrame CLI config
# ---------------------------------------------------------------------------
def load_omniframe_config():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    if "--omniframe-config" not in argv:
        raise RuntimeError("Missing --omniframe-config <path> argument")
    cfg_path = argv[argv.index("--omniframe-config") + 1]
    with open(cfg_path, "r", encoding="utf-8") as f:
        return json.load(f)


CFG = load_omniframe_config()
WIDTH = int(CFG.get("width", 720))
HEIGHT = int(CFG.get("height", 1280))
FPS = int(CFG.get("fps", 30))
TOTAL_FRAMES = max(1, int(CFG.get("totalFrames", 30)))
FRAME_DIR = CFG["frameDir"]
SAMPLES = int(CFG.get("samples", 24))
PROPS = CFG.get("props", {})

TEX_DIR = tempfile.mkdtemp(prefix="omniframe-rbx-tex-")


# ---------------------------------------------------------------------------
# 2. Color & Material Helpers (sRGB -> Linear for accurate Roblox vibrance)
# ---------------------------------------------------------------------------
def hex_to_linear(h, alpha=1.0):
    h = h.lstrip("#")
    r, g, b = (int(h[i:i + 2], 16) / 255.0 for i in (0, 2, 4))
    def s2l(c):
        return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4
    return (s2l(r), s2l(g), s2l(b), alpha)


def make_plastic_mat(name, color_hex, roughness=0.38, metallic=0.0, specular=0.45, emit=0.0):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = hex_to_linear(color_hex)
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    if "Specular" in bsdf.inputs:
        bsdf.inputs["Specular"].default_value = specular
    elif "Specular IOR Level" in bsdf.inputs:
        bsdf.inputs["Specular IOR Level"].default_value = specular
    if emit > 0:
        if "Emission" in bsdf.inputs:
            bsdf.inputs["Emission"].default_value = hex_to_linear(color_hex)
        elif "Emission Color" in bsdf.inputs:
            bsdf.inputs["Emission Color"].default_value = hex_to_linear(color_hex)
        if "Emission Strength" in bsdf.inputs:
            bsdf.inputs["Emission Strength"].default_value = emit
    return mat


def make_image_mat(name, img_path, roughness=0.42, specular=0.42):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    bsdf.inputs["Roughness"].default_value = roughness
    if "Specular" in bsdf.inputs:
        bsdf.inputs["Specular"].default_value = specular
    elif "Specular IOR Level" in bsdf.inputs:
        bsdf.inputs["Specular IOR Level"].default_value = specular
    tex = nt.nodes.new("ShaderNodeTexImage")
    tex.image = bpy.data.images.load(img_path, check_existing=True)
    tex.image.colorspace_settings.name = "sRGB"
    nt.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
    return mat


def get_font(size):
    for p in (
        "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
        "C:/Windows/Fonts/arialbd.ttf",
        "/System/Library/Fonts/Helvetica.ttc",
    ):
        if os.path.exists(p):
            try:
                return ImageFont.truetype(p, size)
            except Exception:
                pass
    return ImageFont.load_default()


# ---------------------------------------------------------------------------
# 3. High-Res Pillow Textures (Faces, Shirts, Sleeves, Pants, Siding, Road)
# ---------------------------------------------------------------------------
def gen_face_texture(name, skin_hex, style="classic"):
    path = os.path.join(TEX_DIR, f"face_{name}.png")
    img = Image.new("RGB", (512, 512), skin_hex)
    d = ImageDraw.Draw(img)
    cx, cy = 256, 260

    if style == "shades":
        # Rounded dark frames + glossy blue lenses + confident grin
        d.rounded_rectangle([cx - 98, cy - 42, cx - 10, cy + 12], radius=14, fill="#111827")
        d.rounded_rectangle([cx + 10, cy - 42, cx + 98, cy + 12], radius=14, fill="#111827")
        d.rectangle([cx - 14, cy - 26, cx + 14, cy - 12], fill="#111827")
        d.rounded_rectangle([cx - 90, cy - 34, cx - 18, cy + 4], radius=10, fill="#2563EB")
        d.rounded_rectangle([cx + 18, cy - 34, cx + 90, cy + 4], radius=10, fill="#2563EB")
        # Gloss highlights
        d.polygon([(cx - 80, cy - 30), (cx - 60, cy - 30), (cx - 72, cy), (cx - 88, cy)], fill="#93C5FD")
        d.polygon([(cx + 28, cy - 30), (cx + 48, cy - 30), (cx + 36, cy), (cx + 20, cy)], fill="#93C5FD")
        # Bright toothy grin
        d.pieslice([cx - 42, cy + 18, cx + 42, cy + 78], 10, 170, fill="#FFFFFF", outline="#111827", width=7)
    elif style == "cute":
        # Expressive anime-Roblox eyes + specular dots + blush + smile
        d.ellipse([cx - 66, cy - 42, cx - 30, cy + 8], fill="#111827")
        d.ellipse([cx + 30, cy - 42, cx + 66, cy + 8], fill="#111827")
        d.ellipse([cx - 58, cy - 34, cx - 44, cy - 18], fill="#FFFFFF")
        d.ellipse([cx + 38, cy - 34, cx + 52, cy - 18], fill="#FFFFFF")
        d.ellipse([cx - 44, cy - 10, cx - 36, cy - 2], fill="#FFFFFF")
        d.ellipse([cx + 52, cy - 10, cx + 60, cy - 2], fill="#FFFFFF")
        # Eyelashes
        d.line([(cx - 74, cy - 36), (cx - 60, cy - 30)], fill="#111827", width=7)
        d.line([(cx + 74, cy - 36), (cx + 60, cy - 30)], fill="#111827", width=7)
        # Soft blush
        d.ellipse([cx - 92, cy + 12, cx - 54, cy + 32], fill="#F9A8D4")
        d.ellipse([cx + 54, cy + 12, cx + 92, cy + 32], fill="#F9A8D4")
        # Cute smile
        d.arc([cx - 24, cy + 14, cx + 24, cy + 48], 15, 165, fill="#111827", width=7)
    elif style == "smirk":
        d.ellipse([cx - 60, cy - 38, cx - 32, cy + 4], fill="#111827")
        d.ellipse([cx + 32, cy - 38, cx + 60, cy + 4], fill="#111827")
        d.ellipse([cx - 54, cy - 30, cx - 44, cy - 18], fill="#FFFFFF")
        d.ellipse([cx + 38, cy - 30, cx + 48, cy - 18], fill="#FFFFFF")
        d.line([(cx - 72, cy - 54), (cx - 28, cy - 48)], fill="#111827", width=8)
        d.line([(cx + 28, cy - 52), (cx + 72, cy - 60)], fill="#111827", width=8)
        d.arc([cx - 32, cy + 14, cx + 40, cy + 56], 15, 145, fill="#111827", width=8)
    else:
        # Classic cheerful Roblox smile
        d.ellipse([cx - 60, cy - 38, cx - 30, cy + 4], fill="#111827")
        d.ellipse([cx + 30, cy - 38, cx + 60, cy + 4], fill="#111827")
        d.ellipse([cx - 54, cy - 30, cx - 44, cy - 18], fill="#FFFFFF")
        d.ellipse([cx + 36, cy - 30, cx + 46, cy - 18], fill="#FFFFFF")
        d.line([(cx - 72, cy - 54), (cx - 28, cy - 58)], fill="#111827", width=8)
        d.line([(cx + 28, cy - 58), (cx + 72, cy - 54)], fill="#111827", width=8)
        d.arc([cx - 36, cy + 14, cx + 36, cy + 62], 15, 165, fill="#111827", width=9)

    img.save(path)
    return path


def gen_shirt_texture(name, base_hex, pattern):
    path = os.path.join(TEX_DIR, f"shirt_{name}.png")
    img = Image.new("RGB", (512, 512), base_hex)
    d = ImageDraw.Draw(img)

    if pattern == "jersey":
        d.rectangle([0, 44, 512, 62], fill="#FFFFFF")
        d.rectangle([0, 74, 512, 84], fill="#FFFFFF")
        d.polygon([(185, 0), (256, 86), (327, 0)], fill="#FFFFFF")
        d.polygon([(205, 0), (256, 62), (307, 0)], fill=base_hex)
        font = get_font(180)
        d.text((256, 290), "88", fill="#FFFFFF", font=font, anchor="mm", stroke_width=6, stroke_fill="#0B2918")
    elif pattern == "hoodie":
        d.rectangle([244, 0, 268, 512], fill="#FFFFFF")
        d.rectangle([232, 0, 244, 512], fill="#DC2626")
        d.rectangle([268, 0, 280, 512], fill="#DC2626")
        d.rectangle([208, 18, 220, 155], fill="#F8FAFC")
        d.rectangle([292, 18, 304, 155], fill="#F8FAFC")
        d.rounded_rectangle([86, 175, 214, 232], radius=8, fill="#DC2626")
        font = get_font(34)
        d.text((150, 204), "BLOX", fill="#FFFFFF", font=font, anchor="mm")
    elif pattern == "stripes":
        for y in range(0, 512, 56):
            d.rectangle([0, y, 512, y + 26], fill="#111827")
        d.rectangle([92, 138, 420, 512], fill="#0F172A")
        d.rectangle([120, 0, 162, 148], fill="#0F172A")
        d.rectangle([350, 0, 392, 148], fill="#0F172A")
        d.rectangle([186, 215, 326, 325], outline="#E2E8F0", width=6)
    elif pattern == "jacket":
        d.rectangle([50, 0, 462, 512], fill="#1E293B")
        d.rectangle([222, 0, 290, 512], fill="#F97316")
        d.rectangle([252, 0, 260, 512], fill="#E2E8F0")
        d.rounded_rectangle([84, 290, 196, 392], radius=10, fill="#334155")
        d.rounded_rectangle([316, 290, 428, 392], radius=10, fill="#334155")

    img.save(path)
    return path


def gen_sleeve_texture(name, sleeve_hex, skin_hex, pattern):
    path = os.path.join(TEX_DIR, f"sleeve_{name}.png")
    img = Image.new("RGB", (256, 512), sleeve_hex)
    d = ImageDraw.Draw(img)

    if pattern == "jersey":
        d.rectangle([0, 195, 256, 222], fill="#FFFFFF")
        d.rectangle([0, 226, 256, 512], fill=skin_hex)
    elif pattern == "stripes":
        for y in range(0, 412, 56):
            d.rectangle([0, y, 256, y + 26], fill="#111827")
        d.rectangle([0, 424, 256, 512], fill=skin_hex)
    elif pattern == "hoodie":
        d.rectangle([0, 320, 256, 392], fill="#FFFFFF")
        d.rectangle([0, 392, 256, 416], fill="#DC2626")
        d.rectangle([0, 424, 256, 512], fill=skin_hex)
    elif pattern == "jacket":
        d.rectangle([0, 386, 256, 422], fill="#1E293B")
        d.rectangle([0, 422, 256, 512], fill=skin_hex)

    img.save(path)
    return path


def gen_leg_texture(name, pants_hex, shoe_hex):
    path = os.path.join(TEX_DIR, f"leg_{name}.png")
    img = Image.new("RGB", (256, 512), pants_hex)
    d = ImageDraw.Draw(img)
    d.rectangle([124, 0, 132, 395], fill="#334155")
    d.rectangle([0, 398, 256, 476], fill=shoe_hex)
    d.rectangle([0, 476, 256, 512], fill="#FFFFFF")
    img.save(path)
    return path


def gen_siding_texture(name, base_hex):
    path = os.path.join(TEX_DIR, f"siding_{name}.png")
    img = Image.new("RGB", (512, 512), base_hex)
    d = ImageDraw.Draw(img)
    r, g, b = tuple(int(base_hex.lstrip("#")[i:i + 2], 16) for i in (0, 2, 4))
    dark = (max(0, int(r * 0.72)), max(0, int(g * 0.72)), max(0, int(b * 0.72)))
    light = (min(255, int(r * 1.12)), min(255, int(g * 1.12)), min(255, int(b * 1.12)))
    for y in range(0, 512, 32):
        d.rectangle([0, y, 512, y + 3], fill=light)
        d.rectangle([0, y + 27, 512, y + 32], fill=dark)
    img.save(path)
    return path


# ---------------------------------------------------------------------------
# 4. Geometry Builders (Beveled R6 Limbs, Rounded R6 Head, Houses, Props)
# ---------------------------------------------------------------------------
def add_bevel_and_smooth(obj, width=0.05, segments=3):
    bev = obj.modifiers.new("Bevel", "BEVEL")
    bev.width = width
    bev.segments = segments
    bev.limit_method = "ANGLE"
    bev.angle_limit = math.radians(30)
    for p in obj.data.polygons:
        p.use_smooth = True
    if hasattr(obj.data, "use_auto_smooth"):
        obj.data.use_auto_smooth = True
        obj.data.auto_smooth_angle = math.radians(38)


def create_uv_box(name, size_xyz, side_mat, top_mat, bot_mat, front_only_uv=False, bevel=0.05):
    sx, sy, sz = size_xyz
    mesh = bpy.data.meshes.new(name)
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)

    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=(sx, sy, sz), verts=bm.verts)
    uv_layer = bm.loops.layers.uv.new("UVMap")

    # Materials: 0 = side/UV, 1 = top/solid, 2 = bottom/solid
    obj.data.materials.append(side_mat)
    obj.data.materials.append(top_mat)
    obj.data.materials.append(bot_mat)

    for f in bm.faces:
        n = f.normal
        if n.z > 0.5:
            f.material_index = 1
        elif n.z < -0.5:
            f.material_index = 2
        else:
            if front_only_uv and abs(n.x) > 0.5:
                f.material_index = 1
            else:
                f.material_index = 0
        for loop in f.loops:
            co = loop.vert.co
            v = (co.z / sz) + 0.5
            if abs(n.y) > 0.5:
                u = (co.x / sx) + 0.5 if n.y < 0 else 0.5 - (co.x / sx)
            else:
                u = (co.y / sy) + 0.5
            loop[uv_layer].uv = (u, v)

    bm.to_mesh(mesh)
    bm.free()
    if bevel > 0:
        add_bevel_and_smooth(obj, width=bevel, segments=3)
    return obj


def create_r6_head(name, radius, height, face_mat):
    mesh = bpy.data.meshes.new(name)
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)

    bm = bmesh.new()
    bmesh.ops.create_cone(
        bm, cap_ends=True, cap_tris=False, segments=32,
        radius1=radius, radius2=radius, depth=height
    )
    # Bevel top and bottom rims for the unmistakable rounded Roblox head silhouette
    rim_edges = [e for e in bm.edges if abs(e.verts[0].co.z - e.verts[1].co.z) < 0.01 and abs(e.verts[0].co.z) > height * 0.4]
    bmesh.ops.bevel(bm, geom=rim_edges, offset=0.22, segments=5, affect="EDGES", clamp_overlap=True)

    uv_layer = bm.loops.layers.uv.new("UVMap")
    half_h = height / 2.0
    for f in bm.faces:
        # Check if face is on the front (-Y) hemisphere
        fc = f.calc_center_median()
        is_front = (fc.y < -0.05) and (abs(f.normal.z) < 0.65)
        for loop in f.loops:
            co = loop.vert.co
            if is_front:
                ang = math.atan2(co.x, -co.y)  # 0 at dead-front (-Y)
                u = 0.5 + (ang / (math.pi * 0.92))
                v = (co.z + half_h) / height
                loop[uv_layer].uv = (max(0.02, min(0.98, u)), max(0.02, min(0.98, v)))
            else:
                # Sample pure skin corner of face texture
                loop[uv_layer].uv = (0.02, 0.02)

    bm.to_mesh(mesh)
    bm.free()

    obj.data.materials.append(face_mat)
    for p in obj.data.polygons:
        p.use_smooth = True
    if hasattr(obj.data, "use_auto_smooth"):
        obj.data.use_auto_smooth = True
        obj.data.auto_smooth_angle = math.radians(45)
    return obj


def create_simple_box(name, size_xyz, loc_xyz, mat, rot_xyz=(0, 0, 0), bevel=0.0):
    mesh = bpy.data.meshes.new(name)
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=size_xyz, verts=bm.verts)
    uv_layer = bm.loops.layers.uv.new("UVMap")
    sx, sy, sz = size_xyz
    for f in bm.faces:
        n = f.normal
        for loop in f.loops:
            co = loop.vert.co
            if abs(n.z) > 0.5:
                loop[uv_layer].uv = (co.x * 0.35, co.y * 0.35)
            elif abs(n.y) > 0.5:
                loop[uv_layer].uv = (co.x * 0.35, co.z * 0.35)
            else:
                loop[uv_layer].uv = (co.y * 0.35, co.z * 0.35)
    bm.to_mesh(mesh)
    bm.free()
    obj.data.materials.append(mat)
    obj.location = loc_xyz
    obj.rotation_euler = rot_xyz
    if bevel > 0:
        add_bevel_and_smooth(obj, width=bevel, segments=2)
    return obj


def create_cap_mesh(name, parent, color_hex):
    mat = make_plastic_mat(f"cap_{name}", color_hex, roughness=0.45)
    white = make_plastic_mat(f"cap_logo_{name}", "#F8FAFC", roughness=0.35)

    # Crown hemisphere sitting cleanly ABOVE head top (head radius=0.58, top=0.58 -> cap radius=0.65, base z=+0.18)
    bpy.ops.mesh.primitive_uv_sphere_add(segments=28, ring_count=16, radius=0.65, location=(0, 0, 0.22))
    crown = bpy.context.active_object
    crown.name = f"cap_crown_{name}"
    bm = bmesh.new()
    bm.from_mesh(crown.data)
    to_del = [v for v in bm.verts if v.co.z < -0.02]
    bmesh.ops.delete(bm, geom=to_del, context="VERTS")
    bm.to_mesh(crown.data)
    bm.free()
    crown.scale = (1.0, 1.04, 0.78)
    crown.data.materials.append(mat)
    for p in crown.data.polygons:
        p.use_smooth = True
    crown.parent = parent

    # Visor pointing forward (-Y)
    visor = create_simple_box(f"cap_visor_{name}", (0.98, 0.68, 0.08), (0, -0.58, 0.24), mat, rot_xyz=(0.10, 0, 0), bevel=0.03)
    visor.parent = parent

    # Subtle front emblem patch
    emblem = create_simple_box(f"cap_emblem_{name}", (0.24, 0.06, 0.16), (0, -0.65, 0.44), white, bevel=0.015)
    emblem.parent = parent


def create_hair_mesh(name, parent, color_hex, style="blonde"):
    mat = make_plastic_mat(f"hair_{name}", color_hex, roughness=0.46)

    # Top volume cleanly clearing head (radius 0.66 > 0.58)
    bpy.ops.mesh.primitive_uv_sphere_add(segments=28, ring_count=16, radius=0.66, location=(0, 0.03, 0.18))
    crown = bpy.context.active_object
    crown.name = f"hair_crown_{name}"
    bm = bmesh.new()
    bm.from_mesh(crown.data)
    to_del = [v for v in bm.verts if v.co.z < -0.08]
    bmesh.ops.delete(bm, geom=to_del, context="VERTS")
    bm.to_mesh(crown.data)
    bm.free()
    crown.scale = (1.04, 1.06, 0.86)
    crown.data.materials.append(mat)
    for p in crown.data.polygons:
        p.use_smooth = True
    crown.parent = parent

    # Back hair curtain (well behind +Y side)
    back = create_simple_box(f"hair_back_{name}", (1.32, 0.44, 1.12), (0, 0.44, -0.06), mat, bevel=0.14)
    back.parent = parent

    # Swept side locks framing the face without covering eyes
    for sx in (-0.61, 0.61):
        side = create_simple_box(f"hair_side_{name}_{sx}", (0.24, 0.56, 0.84), (sx, 0.06, -0.02), mat, bevel=0.08)
        side.parent = parent

    if style == "pink_hat":
        # Stylized tilted green bucket/top hat sitting cleanly above crown
        hat_mat = make_plastic_mat(f"tilthat_{name}", "#16A34A", roughness=0.35)
        band_mat = make_plastic_mat(f"tiltband_{name}", "#FACC15", roughness=0.3)
        bpy.ops.mesh.primitive_cylinder_add(vertices=24, radius=0.38, depth=0.52, location=(0.24, 0.02, 0.86))
        hat = bpy.context.active_object
        hat.rotation_euler = (0.08, 0.32, 0)
        hat.data.materials.append(hat_mat)
        add_bevel_and_smooth(hat, width=0.04, segments=2)
        hat.parent = parent
        bpy.ops.mesh.primitive_cylinder_add(vertices=24, radius=0.52, depth=0.07, location=(0.18, 0.02, 0.64))
        brim = bpy.context.active_object
        brim.rotation_euler = (0.08, 0.32, 0)
        brim.data.materials.append(band_mat)
        brim.parent = parent


def create_beanie_headphones(name, parent, beanie_hex="#1F2937", accent_hex="#DC2626"):
    bmat = make_plastic_mat(f"beanie_{name}", beanie_hex, roughness=0.62)
    hmat = make_plastic_mat(f"hp_{name}", accent_hex, roughness=0.30, metallic=0.15)

    # Beanie dome above head
    bpy.ops.mesh.primitive_uv_sphere_add(segments=28, ring_count=16, radius=0.65, location=(0, 0, 0.22))
    dome = bpy.context.active_object
    bm = bmesh.new()
    bm.from_mesh(dome.data)
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.co.z < -0.02], context="VERTS")
    bm.to_mesh(dome.data)
    bm.free()
    dome.scale = (1.01, 1.01, 0.88)
    dome.data.materials.append(bmat)
    for p in dome.data.polygons:
        p.use_smooth = True
    dome.parent = parent

    # Rolled beanie cuff
    bpy.ops.mesh.primitive_torus_add(major_radius=0.61, minor_radius=0.085, location=(0, 0, 0.24))
    cuff = bpy.context.active_object
    cuff.data.materials.append(bmat)
    for p in cuff.data.polygons:
        p.use_smooth = True
    cuff.parent = parent

    # Over-ear headphones
    for sx in (-0.67, 0.67):
        bpy.ops.mesh.primitive_cylinder_add(vertices=20, radius=0.22, depth=0.16, location=(sx, 0, 0.02), rotation=(0, math.pi / 2, 0))
        ear = bpy.context.active_object
        ear.data.materials.append(hmat)
        add_bevel_and_smooth(ear, width=0.03, segments=2)
        ear.parent = parent


# ---------------------------------------------------------------------------
# 5. Build Complete R6 Character Rig
# ---------------------------------------------------------------------------
def build_r6_character(cfg):
    name = cfg["name"]
    root = bpy.data.objects.new(f"rig_{name}", None)
    bpy.context.scene.collection.objects.link(root)

    skin_mat = make_plastic_mat(f"skin_{name}", cfg["skin"], roughness=0.40)
    shirt_solid = make_plastic_mat(f"shirt_solid_{name}", cfg["base"], roughness=0.46)
    sleeve_solid = make_plastic_mat(f"sleeve_solid_{name}", cfg["sleeve"], roughness=0.46)
    pants_solid = make_plastic_mat(f"pants_solid_{name}", cfg["pants"], roughness=0.52)
    sole_mat = make_plastic_mat(f"sole_{name}", "#F8FAFC", roughness=0.55)

    face_mat = make_image_mat(f"face_mat_{name}", gen_face_texture(name, cfg["skin"], cfg["face"]), roughness=0.38)
    shirt_mat = make_image_mat(f"shirt_mat_{name}", gen_shirt_texture(name, cfg["base"], cfg["pattern"]), roughness=0.46)
    sleeve_mat = make_image_mat(f"sleeve_mat_{name}", gen_sleeve_texture(name, cfg["sleeve"], cfg["skin"], cfg["pattern"]), roughness=0.44)
    leg_mat = make_image_mat(f"leg_mat_{name}", gen_leg_texture(name, cfg["pants"], cfg["shoes"]), roughness=0.50)

    # Legs (pivoted at hip z=2.0)
    l_leg_piv = bpy.data.objects.new(f"l_leg_piv_{name}", None)
    l_leg_piv.location = (-0.51, 0, 2.0)
    l_leg_piv.parent = root
    bpy.context.scene.collection.objects.link(l_leg_piv)
    l_leg = create_uv_box(f"l_leg_{name}", (0.98, 0.98, 2.0), leg_mat, pants_solid, sole_mat, bevel=0.05)
    l_leg.location = (0, 0, -1.0)
    l_leg.parent = l_leg_piv

    r_leg_piv = bpy.data.objects.new(f"r_leg_piv_{name}", None)
    r_leg_piv.location = (0.51, 0, 2.0)
    r_leg_piv.parent = root
    bpy.context.scene.collection.objects.link(r_leg_piv)
    r_leg = create_uv_box(f"r_leg_{name}", (0.98, 0.98, 2.0), leg_mat, pants_solid, sole_mat, bevel=0.05)
    r_leg.location = (0, 0, -1.0)
    r_leg.parent = r_leg_piv

    # Upper body pivot (for subtle walk bounce)
    upper = bpy.data.objects.new(f"upper_{name}", None)
    upper.location = (0, 0, 2.0)
    upper.parent = root
    bpy.context.scene.collection.objects.link(upper)

    torso = create_uv_box(f"torso_{name}", (2.0, 1.0, 2.0), shirt_mat, shirt_solid, shirt_solid, front_only_uv=True, bevel=0.055)
    torso.location = (0, 0, 1.0)
    torso.parent = upper

    # Arms (pivoted at shoulder z=1.85 relative to upper)
    l_arm_piv = bpy.data.objects.new(f"l_arm_piv_{name}", None)
    l_arm_piv.location = (-1.52, 0, 1.85)
    l_arm_piv.parent = upper
    bpy.context.scene.collection.objects.link(l_arm_piv)
    l_arm = create_uv_box(f"l_arm_{name}", (0.98, 0.98, 2.0), sleeve_mat, sleeve_solid, skin_mat, bevel=0.05)
    l_arm.location = (0, 0, -0.85)
    l_arm.parent = l_arm_piv

    r_arm_piv = bpy.data.objects.new(f"r_arm_piv_{name}", None)
    r_arm_piv.location = (1.52, 0, 1.85)
    r_arm_piv.parent = upper
    bpy.context.scene.collection.objects.link(r_arm_piv)
    r_arm = create_uv_box(f"r_arm_{name}", (0.98, 0.98, 2.0), sleeve_mat, sleeve_solid, skin_mat, bevel=0.05)
    r_arm.location = (0, 0, -0.85)
    r_arm.parent = r_arm_piv

    # Head (pivoted at neck z=2.04 relative to upper)
    head_piv = bpy.data.objects.new(f"head_piv_{name}", None)
    head_piv.location = (0, 0, 2.60)
    head_piv.parent = upper
    bpy.context.scene.collection.objects.link(head_piv)
    head = create_r6_head(f"head_{name}", radius=0.58, height=1.16, face_mat=face_mat)
    head.parent = head_piv

    if cfg["hat"] == "cap":
        create_cap_mesh(name, head_piv, cfg.get("hatColor", "#111827"))
    elif cfg["hat"] == "blonde_hair":
        create_hair_mesh(name, head_piv, "#FDE047", style="blonde")
    elif cfg["hat"] == "beanie_headphones":
        create_beanie_headphones(name, head_piv)
    elif cfg["hat"] == "pink_hair":
        create_hair_mesh(name, head_piv, "#F9A8D4", style="pink_hat")

    root.scale = (0.55, 0.55, 0.55)
    root.location = cfg["pos"]
    root.rotation_euler = (0, 0, cfg["yaw"])

    return {
        "root": root,
        "upper": upper,
        "l_leg": l_leg_piv,
        "r_leg": r_leg_piv,
        "l_arm": l_arm_piv,
        "r_arm": r_arm_piv,
        "head": head_piv,
        "cfg": cfg,
    }


# ---------------------------------------------------------------------------
# 6. Build Suburban Roblox Town Street Set
# ---------------------------------------------------------------------------
def build_house(name, x_offset, siding_hex, roof_hex, shutter_hex):
    root = bpy.data.objects.new(f"house_{name}", None)
    root.location = (x_offset, 5.2, 0)
    bpy.context.scene.collection.objects.link(root)

    wall_mat = make_image_mat(f"wall_{name}", gen_siding_texture(name, siding_hex), roughness=0.58)
    white_mat = make_plastic_mat(f"white_{name}", "#F8FAFC", roughness=0.40)
    roof_mat = make_plastic_mat(f"roof_{name}", roof_hex, roughness=0.65)
    glass_mat = make_plastic_mat(f"glass_{name}", "#1E3A5F", roughness=0.10, metallic=0.25, specular=0.85)
    shutter_mat = make_plastic_mat(f"shutter_{name}", shutter_hex, roughness=0.52)
    porch_wood = make_plastic_mat(f"porch_{name}", "#9A4A18", roughness=0.60)
    door_mat = make_plastic_mat(f"door_{name}", "#EAB308", roughness=0.42)

    def box(n, sz, loc, mat, rot=(0, 0, 0), bev=0.0):
        o = create_simple_box(f"{name}_{n}", sz, loc, mat, rot_xyz=rot, bevel=bev)
        o.parent = root
        return o

    # Main 2-story body
    box("body", (7.4, 5.6, 5.8), (0, 0, 2.9), wall_mat, bev=0.04)

    # White corner pilasters + fascia
    for sx in (-3.65, 3.65):
        for sy in (-2.75, 2.75):
            box(f"trim_{sx}_{sy}", (0.24, 0.24, 5.82), (sx, sy, 2.91), white_mat)
    box("fascia", (7.8, 6.0, 0.22), (0, 0, 5.85), white_mat)

    # Gable roof prism
    mesh = bpy.data.meshes.new(f"{name}_roof_m")
    roof_obj = bpy.data.objects.new(f"{name}_roof", mesh)
    bpy.context.scene.collection.objects.link(roof_obj)
    bm = bmesh.new()
    v1 = bm.verts.new((-4.0, -3.1, 0.0))
    v2 = bm.verts.new((4.0, -3.1, 0.0))
    v3 = bm.verts.new((0.0, -3.1, 2.3))
    v4 = bm.verts.new((-4.0, 3.1, 0.0))
    v5 = bm.verts.new((4.0, 3.1, 0.0))
    v6 = bm.verts.new((0.0, 3.1, 2.3))
    bm.faces.new((v1, v2, v3))
    bm.faces.new((v5, v4, v6))
    bm.faces.new((v1, v3, v6, v4))
    bm.faces.new((v2, v5, v6, v3))
    bm.faces.new((v1, v4, v5, v2))
    bm.to_mesh(mesh)
    bm.free()
    roof_obj.data.materials.append(roof_mat)
    roof_obj.location = (0, 0, 5.95)
    roof_obj.parent = root

    def add_window(wn, wx, wz, w=1.08, h=1.32, shutters=True):
        wy = -2.82
        box(f"{wn}_fr", (w + 0.18, 0.16, h + 0.18), (wx, wy, wz), white_mat)
        box(f"{wn}_gl", (w, 0.19, h), (wx, wy, wz), glass_mat)
        box(f"{wn}_mv", (0.09, 0.22, h), (wx, wy, wz), white_mat)
        box(f"{wn}_mh", (w, 0.22, 0.09), (wx, wy, wz), white_mat)
        if shutters:
            box(f"{wn}_sl", (0.38, 0.10, h + 0.14), (wx - w / 2 - 0.30, wy, wz), shutter_mat)
            box(f"{wn}_sr", (0.38, 0.10, h + 0.14), (wx + w / 2 + 0.30, wy, wz), shutter_mat)

    # 3 Upper windows + ground door + picture window
    add_window("u1", -2.2, 4.25)
    add_window("u2", 0.0, 4.25)
    add_window("u3", 2.2, 4.25)
    box("door_fr", (1.36, 0.16, 2.38), (-1.5, -2.82, 1.38), white_mat)
    box("door", (1.12, 0.20, 2.22), (-1.5, -2.83, 1.34), door_mat)
    add_window("g1", 1.45, 1.65, w=1.55, h=1.45, shutters=False)

    # Covered Front Porch
    box("pdeck", (7.5, 2.1, 0.34), (0, -3.85, 0.17), porch_wood)
    box("proof", (7.8, 2.4, 0.24), (0, -3.92, 2.86), roof_mat, rot=(-0.08, 0, 0))
    box("ptrim", (7.86, 0.14, 0.18), (0, -5.08, 2.75), white_mat)
    for px in (-3.45, -0.45, 0.45, 3.45):
        box(f"col_{px}", (0.24, 0.24, 2.48), (px, -4.82, 1.54), white_mat)
    box("rail_top", (3.0, 0.12, 0.10), (1.95, -4.82, 1.15), white_mat)
    box("rail_bot", (3.0, 0.12, 0.10), (1.95, -4.82, 0.48), white_mat)
    for i in range(9):
        box(f"bal_{i}", (0.07, 0.07, 0.66), (0.72 + i * 0.30, -4.82, 0.82), white_mat)

    # Flower box
    box("fbox", (1.6, 0.42, 0.34), (2.25, -5.12, 0.17), make_plastic_mat(f"fbox_{name}", "#451A03", 0.7))
    for i, fc in enumerate(("#EC4899", "#A855F7", "#F97316", "#EF4444")):
        box(f"fl_{i}", (0.32, 0.30, 0.24), (1.72 + i * 0.35, -5.12, 0.44), make_plastic_mat(f"fl_{name}_{i}", fc, 0.4), bev=0.04)


def build_tree(name, loc_xyz, scale=1.0):
    trunk_mat = make_plastic_mat(f"trunk_{name}", "#78350F", roughness=0.72)
    leaf1 = make_plastic_mat(f"leaf1_{name}", "#2E8B3C", roughness=0.55)
    leaf2 = make_plastic_mat(f"leaf2_{name}", "#3DA84D", roughness=0.52)

    root = bpy.data.objects.new(f"tree_{name}", None)
    root.location = loc_xyz
    root.scale = (scale, scale, scale)
    bpy.context.scene.collection.objects.link(root)

    bpy.ops.mesh.primitive_cylinder_add(vertices=10, radius=0.32, depth=1.9, location=(0, 0, 0.95))
    tr = bpy.context.active_object
    tr.data.materials.append(trunk_mat)
    tr.parent = root

    for idx, (x, y, z, r, mat) in enumerate([
        (0.0, 0.0, 2.45, 1.30, leaf1),
        (-0.8, -0.4, 2.0, 0.88, leaf2),
        (0.75, 0.3, 2.05, 0.92, leaf1),
        (0.1, -0.1, 3.25, 0.85, leaf2),
    ]):
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1, radius=r, location=(x, y, z))
        blob = bpy.context.active_object
        blob.data.materials.append(mat)
        blob.parent = root


def build_streetlamp(loc_xyz):
    pole_mat = make_plastic_mat("lamp_pole", "#1E293B", roughness=0.35, metallic=0.4)
    glow_mat = make_plastic_mat("lamp_glow", "#FEF9C3", roughness=0.2, emit=1.5)
    root = bpy.data.objects.new("streetlamp", None)
    root.location = loc_xyz
    bpy.context.scene.collection.objects.link(root)
    create_simple_box("lp_pole", (0.22, 0.22, 4.6), (0, 0, 2.3), pole_mat).parent = root
    create_simple_box("lp_arm", (0.18, 1.25, 0.18), (0, -0.55, 4.5), pole_mat).parent = root
    create_simple_box("lp_head", (0.48, 0.68, 0.18), (0, -1.05, 4.38), glow_mat, bevel=0.03).parent = root


# ---------------------------------------------------------------------------
# 7. Scene Setup: EEVEE Roblox "Future" Daylight Look
# ---------------------------------------------------------------------------
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene

available_engines = [e.identifier for e in bpy.types.RenderSettings.bl_rna.properties["engine"].enum_items]
req_engine = CFG.get("engine", "BLENDER_EEVEE_NEXT")
if req_engine in available_engines:
    scene.render.engine = req_engine
elif "BLENDER_EEVEE_NEXT" in available_engines:
    scene.render.engine = "BLENDER_EEVEE_NEXT"
else:
    scene.render.engine = "BLENDER_EEVEE"

scene.render.resolution_x = WIDTH
scene.render.resolution_y = HEIGHT
scene.render.resolution_percentage = 100
scene.render.fps = FPS
scene.render.image_settings.file_format = "PNG"
scene.render.film_transparent = False

# Exact Roblox vibrant color management ("Standard" transform)
scene.view_settings.view_transform = "Standard"
scene.view_settings.look = "None"
scene.view_settings.exposure = 0.0

# EEVEE AO + Bloom + Soft Shadows
ee = scene.eevee
ee.taa_render_samples = SAMPLES
for attr, val in (
    ("use_gtao", True),
    ("gtao_distance", 0.9),
    ("gtao_factor", 1.25),
    ("use_bloom", True),
    ("bloom_threshold", 0.92),
    ("bloom_intensity", 0.10),
    ("bloom_radius", 4.5),
    ("use_soft_shadows", True),
    ("shadow_cube_size", "2048"),
    ("shadow_cascade_size", "2048"),
    ("use_shadows", True),
    ("use_fast_gi", True),
):
    try:
        setattr(ee, attr, val)
    except Exception:
        pass

# World: Cool blue-violet ambient fill (#A7AEF0) for lighting, bright Roblox sky for camera rays
world = bpy.data.worlds.new("RobloxWorld")
scene.world = world
world.use_nodes = True
wn = world.node_tree.nodes
wl = world.node_tree.links
wn.clear()
out_w = wn.new("ShaderNodeOutputWorld")
mix_w = wn.new("ShaderNodeMixShader")
lp_w = wn.new("ShaderNodeLightPath")
bg_amb = wn.new("ShaderNodeBackground")
bg_amb.inputs["Color"].default_value = hex_to_linear("#A7AEF0")
bg_amb.inputs["Strength"].default_value = 0.68
bg_sky = wn.new("ShaderNodeBackground")
bg_sky.inputs["Color"].default_value = hex_to_linear("#7AC2FF")
bg_sky.inputs["Strength"].default_value = 1.1
wl.new(lp_w.outputs["Is Camera Ray"], mix_w.inputs["Fac"])
wl.new(bg_amb.outputs["Background"], mix_w.inputs[1])
wl.new(bg_sky.outputs["Background"], mix_w.inputs[2])
wl.new(mix_w.outputs["Shader"], out_w.inputs["Surface"])

# Warm Roblox "Future" Sun (2-deg penumbra, elev 52 deg, az -38 deg)
sun_data = bpy.data.lights.new("Sun", type="SUN")
sun_data.energy = 2.85
sun_data.color = hex_to_linear("#FFF2DC")[:3]
sun_data.angle = math.radians(2.0)
if hasattr(sun_data, "use_contact_shadow"):
    sun_data.use_contact_shadow = True
    sun_data.contact_shadow_distance = 0.45
sun_obj = bpy.data.objects.new("Sun", sun_data)
scene.collection.objects.link(sun_obj)
sun_obj.rotation_euler = (math.radians(90 - 52), 0.0, math.radians(-38))

# Subtle compositor grade (sat 1.08, contrast 0.04)
scene.use_nodes = True
cn = scene.node_tree.nodes
cl = scene.node_tree.links
cn.clear()
rl = cn.new("CompositorNodeRLayers")
hsv = cn.new("CompositorNodeHueSat")
hsv.inputs["Saturation"].default_value = 1.08
bc = cn.new("CompositorNodeBrightContrast")
bc.inputs["Contrast"].default_value = 4.0
comp = cn.new("CompositorNodeComposite")
cl.new(rl.outputs["Image"], hsv.inputs["Image"])
cl.new(hsv.outputs["Image"], bc.inputs["Image"])
cl.new(bc.outputs["Image"], comp.inputs["Image"])

# Ground: Lawn, Sidewalk, Asphalt Road, White Lane Dashes
grass_mat = make_plastic_mat("grass", "#7EC258", roughness=0.82)
sidewalk_mat = make_plastic_mat("sidewalk", "#D8DCE4", roughness=0.72)
road_mat = make_plastic_mat("road", "#323744", roughness=0.76)
dash_mat = make_plastic_mat("dash", "#F8FAFC", roughness=0.50)

create_simple_box("lawn", (90, 90, 0.2), (0, 0, -0.1), grass_mat)
create_simple_box("sidewalk_near", (70, 2.8, 0.18), (0, -0.8, 0.09), sidewalk_mat, bevel=0.02)
create_simple_box("sidewalk_far", (70, 2.8, 0.18), (0, -8.8, 0.09), sidewalk_mat, bevel=0.02)
create_simple_box("road", (70, 5.6, 0.06), (0, -4.8, 0.03), road_mat)
for x in range(-20, 24, 4):
    create_simple_box(f"dash_{x}", (2.0, 0.22, 0.02), (x, -4.8, 0.07), dash_mat)

# Suburban Houses, Streetlamp, Trees
build_house("blue", -0.8, "#4A8FE2", "#5C2C16", "#14532D")
build_house("sage", 7.6, "#8DB994", "#2B3A4A", "#1E293B")
build_house("yellow", -9.2, "#E9C46A", "#5C3A21", "#1E3A5F")
build_streetlamp((-2.4, -1.5, 0.18))
build_tree("t1", (-5.2, 0.2, 0.0), 0.95)
build_tree("t2", (3.7, 0.1, 0.0), 1.05)
build_tree("t3", (6.0, 1.4, 0.0), 0.85)

# 4 Distinct High-Craft R6 Characters
ACTOR_CONFIGS = [
    {
        "name": "jersey",
        "pos": (0.25, -3.7, 0.06),
        "yaw": math.radians(-10),
        "phase": 0.0,
        "skin": "#F7B97E",
        "base": "#14532D",
        "sleeve": "#14532D",
        "pants": "#1E293B",
        "shoes": "#16A34A",
        "pattern": "jersey",
        "face": "shades",
        "hat": "cap",
        "hatColor": "#111827",
    },
    {
        "name": "hoodie",
        "pos": (-1.55, -4.6, 0.06),
        "yaw": math.radians(-18),
        "phase": 1.3,
        "skin": "#F4C69D",
        "base": "#111827",
        "sleeve": "#111827",
        "pants": "#0F172A",
        "shoes": "#DC2626",
        "pattern": "hoodie",
        "face": "smirk",
        "hat": "beanie_headphones",
    },
    {
        "name": "stripes",
        "pos": (2.15, -4.3, 0.06),
        "yaw": math.radians(14),
        "phase": 2.6,
        "skin": "#FDE7D7",
        "base": "#F8FAFC",
        "sleeve": "#F8FAFC",
        "pants": "#F8FAFC",
        "shoes": "#111827",
        "pattern": "stripes",
        "face": "cute",
        "hat": "blonde_hair",
    },
    {
        "name": "explorer",
        "pos": (-3.25, -3.9, 0.06),
        "yaw": math.radians(-22),
        "phase": 3.9,
        "skin": "#E2A168",
        "base": "#1E293B",
        "sleeve": "#EA580C",
        "pants": "#334155",
        "shoes": "#F97316",
        "pattern": "jacket",
        "face": "classic",
        "hat": "pink_hair",
    },
]

ACTORS = [build_r6_character(c) for c in ACTOR_CONFIGS]

# Camera with gentle DOF focused on the hero character
cam_data = bpy.data.cameras.new("Cam")
cam_data.lens = 28.0
cam_data.sensor_fit = "VERTICAL"
cam_data.sensor_height = 24.0
cam_data.dof.use_dof = True
cam_data.dof.focus_object = ACTORS[0]["head"]
cam_data.dof.aperture_fstop = 4.5
cam_obj = bpy.data.objects.new("Cam", cam_data)
scene.collection.objects.link(cam_obj)
scene.camera = cam_obj


def look_at(obj, target_vec):
    direction = target_vec - obj.location
    obj.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()


# ---------------------------------------------------------------------------
# 8. Deterministic Frame Render Loop
# ---------------------------------------------------------------------------
os.makedirs(FRAME_DIR, exist_ok=True)
for i in range(TOTAL_FRAMES):
    t = i / float(FPS)
    progress = i / float(max(1, TOTAL_FRAMES - 1))
    ease = progress * progress * (3.0 - 2.0 * progress)

    # Smooth 3/4 street dolly keeping faces well-framed and houses tall behind
    cam_obj.location = Vector((-0.7 + ease * 1.1, -15.4 + ease * 1.6, 6.4 - ease * 0.55))
    look_at(cam_obj, Vector((-0.1, -1.2, 2.45)))

    for a in ACTORS:
        cfg = a["cfg"]
        phase = t * 5.2 + cfg["phase"]
        swing = math.sin(phase) * 0.40
        a["l_leg"].rotation_euler = (swing, 0, 0)
        a["r_leg"].rotation_euler = (-swing, 0, 0)
        a["l_arm"].rotation_euler = (-swing * 0.78, 0, 0)
        a["r_arm"].rotation_euler = (swing * 0.78, 0, 0)
        a["upper"].location.z = 2.0 + abs(math.sin(phase)) * 0.08
        a["head"].rotation_euler = (0, 0, math.sin(t * 2.2 + cfg["phase"]) * 0.14)
        a["root"].location.x = cfg["pos"][0] + t * 0.18

    scene.frame_set(i + 1)
    scene.render.filepath = os.path.join(FRAME_DIR, f"frame_{i + 1:04d}.png")
    bpy.ops.render.render(write_still=True)
