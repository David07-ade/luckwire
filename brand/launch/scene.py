# Luckwire launch graphic: faceless clay figures on entrant tiles, one winner.
# Run: blender -b -P scene.py -- <out.png> [width height]
import bpy, math, sys, random
from mathutils import Vector, Euler

argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
OUT = argv[0] if argv else '//render.png'
W = int(argv[1]) if len(argv) > 1 else 1600
H = int(argv[2]) if len(argv) > 2 else 900

def lin(h):
    h = h.lstrip('#'); c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple((x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4) for x in c) + (1,)

bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene

def mat(name, hexc, rough=0.55, sheen=0.0):
    m = bpy.data.materials.new(name); m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = lin(hexc); b.inputs['Roughness'].default_value = rough
    try: b.inputs['Coat Weight'].default_value = 0.08
    except KeyError: pass
    return m

INK, WHITE, ORANGE = mat('ink', '#2A2150', .6), mat('white', '#CFC7EC', .55), mat('orange', '#FF6A1F', .45)
TILE, TILE_INK = mat('tile', '#FFFFFF', .5), mat('tile_ink', '#E7E3F2', .6)

def smooth(o):
    for p in o.data.polygons: p.use_smooth = True

def sphere(loc, scale, m):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=48, ring_count=24, location=loc); o = bpy.context.object
    o.scale = scale; smooth(o); o.data.materials.append(m); return o

def capsule(a, b, r, m):
    a, b = Vector(a), Vector(b); d = b - a
    bpy.ops.mesh.primitive_cylinder_add(vertices=32, radius=r, depth=d.length, location=(a + b) / 2)
    c = bpy.context.object; c.rotation_euler = d.to_track_quat('Z', 'Y').to_euler(); smooth(c); c.data.materials.append(m)
    return [c, sphere(a, (r, r, r), m), sphere(b, (r, r, r), m)]

def figure(m, pose='stand', h=1.0):
    """A faceless figure, feet at the origin, facing -Y. pose: stand | wave | cheer | point"""
    parts = []
    parts += capsule((-.085, 0, .07), (-.085, 0, .42), .072, m)
    parts += capsule((.085, 0, .07), (.085, 0, .42), .072, m)
    parts.append(sphere((0, 0, .66), (.21, .16, .29), m))          # torso
    parts.append(sphere((0, 0, 1.08), (.175, .175, .175), m))      # head, no face
    sh = {'L': Vector((-.2, 0, .84)), 'R': Vector((.2, 0, .84))}
    ang = {'stand': (12, 12), 'wave': (12, 150), 'cheer': (155, 155), 'point': (12, 95)}[pose]
    for side, a in zip('LR', ang):
        s = -1 if side == 'L' else 1; t = math.radians(a)
        hand = sh[side] + Vector((s * math.sin(t) * .4, -.03 if a > 90 else 0, -math.cos(t) * .4))
        parts += capsule(sh[side], hand, .058, m)
    bpy.ops.object.select_all(action='DESELECT')
    for p in parts: p.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]; bpy.ops.object.join()
    o = bpy.context.object
    bpy.ops.object.origin_set(type='ORIGIN_CURSOR', center='MEDIAN') if False else None
    o.scale = (h, h, h); return o

def tile(x, y, m, size=.78, hgt=.14):
    bpy.ops.mesh.primitive_cube_add(location=(x, y, hgt / 2)); t = bpy.context.object
    t.scale = (size / 2, size / 2, hgt / 2); t.data.materials.append(m)
    bv = t.modifiers.new('bevel', 'BEVEL'); bv.width = .09; bv.segments = 6; bv.limit_method = 'NONE'
    smooth(t); return t

def place(o, x, y, z, face=None):
    o.location = (x, y, z)
    if face is not None:
        d = Vector((face[0] - x, face[1] - y)); o.rotation_euler = (0, 0, math.atan2(d.x, -d.y) + math.pi)
    return o

random.seed(7)
WIN = (0.0, 0.0)
# winner on a raised orange tile
ped = tile(*WIN, ORANGE, size=1.0, hgt=.46)
place(figure(ORANGE, 'cheer', 1.12), WIN[0], WIN[1], .46)
# the crowd: 13 entrants on tiles in a loose ring, facing the winner
spots = [(-2.0, .2), (-1.25, 1.25), (0, 1.75), (1.3, 1.3), (2.05, .25), (1.6, -1.05), (-1.55, -1.1),
         (-.95, 2.75), (1.0, 2.8), (2.95, 1.45), (2.95, -.65)]
poses = ['wave', 'stand', 'point', 'stand', 'wave', 'stand', 'stand', 'wave', 'stand', 'stand', 'point']
spots = [(x * .82, y * .82) for x, y in spots]
for i, ((x, y), p) in enumerate(zip(spots, poses)):
    tile(x, y, TILE if i % 3 else TILE_INK, size=.7)
    m = INK if i in (1, 4, 8, 11) else WHITE
    place(figure(m, p, random.uniform(.92, 1.0)), x, y, .14, face=WIN)

# confetti over the winner: orange, ink and white
for i in range(34):
    a = random.uniform(0, 2 * math.pi); r = random.uniform(.3, 1.6)
    bpy.ops.mesh.primitive_plane_add(size=.11, location=(math.cos(a) * r, math.sin(a) * r * .8, random.uniform(1.8, 3.1)))
    c = bpy.context.object; c.scale = (1, .55, 1)
    c.rotation_euler = Euler((random.uniform(0, 3), random.uniform(0, 3), random.uniform(0, 3)))
    c.data.materials.append([ORANGE, ORANGE, INK, WHITE][i % 4])
    s = c.modifiers.new('s', 'SOLIDIFY'); s.thickness = .012

# ground: shadow catcher so the PNG is transparent with soft contact shadows
bpy.ops.mesh.primitive_plane_add(size=40); g = bpy.context.object; g.is_shadow_catcher = True

# camera: orthographic, three-quarter view from the front
bpy.ops.object.camera_add(location=(7.2, -9.6, 8.4)); cam = bpy.context.object
cam.data.type = 'ORTHO'; cam.data.ortho_scale = 6.3
d = Vector((0, .45, .75)) - cam.location; cam.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()
sc.camera = cam

# light: big soft key + sky fill
bpy.ops.object.light_add(type='AREA', location=(-4, -5, 9)); k = bpy.context.object
k.data.energy = 2600; k.data.size = 7; k.rotation_euler = (Vector((0, 0, 0)) - k.location).to_track_quat('-Z', 'Y').to_euler()
bpy.ops.object.light_add(type='AREA', location=(6, 3, 5)); f = bpy.context.object
f.data.energy = 500; f.data.size = 6; f.rotation_euler = (Vector((0, 0, 0)) - f.location).to_track_quat('-Z', 'Y').to_euler()
w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True
w.node_tree.nodes['Background'].inputs['Color'].default_value = lin('#F5F3FA'); w.node_tree.nodes['Background'].inputs['Strength'].default_value = .9

r = sc.render; r.engine = 'CYCLES'; sc.cycles.samples = 96; sc.cycles.use_denoising = True
try:
    prefs = bpy.context.preferences.addons['cycles'].preferences; prefs.get_devices()
    for t in ('OPTIX', 'CUDA', 'HIP', 'ONEAPI'):
        try: prefs.compute_device_type = t; break
        except TypeError: pass
    if any(dv.type != 'CPU' for dv in prefs.devices):
        for dv in prefs.devices: dv.use = True
        sc.cycles.device = 'GPU'
except Exception: pass
r.film_transparent = True; r.resolution_x = W; r.resolution_y = H; r.resolution_percentage = 100
r.image_settings.file_format = 'PNG'; r.image_settings.color_mode = 'RGBA'
sc.view_settings.view_transform = 'Standard'
r.filepath = OUT
bpy.ops.render.render(write_still=True)
print('RENDERED', OUT)
