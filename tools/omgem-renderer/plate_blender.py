# The plate scene of the opening films, path traced in Blender Cycles: real glass beads (drilled, with
# veils and rutile needles like the shop photos), porcelain plate with a gold rim, satin cloth.
#   blender -b -P plate_blender.py -- <gem 0..3> <wide|tall> <outdir> <frames> [scale%] [samples] [variant]
#   frames: "712-870,887-1020" at 60 fps (t = frame / 60 s of the film's story clock)
#   frames 1021-1618: the finished bracelet turns on the plate (the film ends at 1139, the end loop goes on to 1618)
#   frames 2000-2479: the collected beads turn where they lie, one turn in 8 s (loop while waiting for "string")
#   both write only the inside of the plate (<frame>.png, cropped) for plate_film.h to lay over the cloth pictures
#   frames 3000-3012 / 3100-3112: 13 stages of the satin moving, for those two loops, and mask-1/-2.png
#   variant 1/2: the same frame under slightly shifted window light, mixed into the living hold loops
# Next to the frames it writes pos.txt: per frame, screen x y r (pixels) of every bead, for the overlay step.
import bpy, sys, math, os, random
import numpy as np
from mathutils import Vector, Quaternion, Matrix, noise
A = sys.argv[sys.argv.index('--') + 1:]
gem, shape, out = int(A[0]), A[1], A[2]
frames = []
for p in A[3].split(','):
    a, _, b = p.partition('-'); frames += range(int(a), int(b or a) + 1)
scale = int(A[4]) if len(A) > 4 else 100; spp = int(A[5]) if len(A) > 5 else 128; variant = int(A[6]) if len(A) > 6 else 0
FONT = os.environ.get('OMG_FONT', '')
wide = shape == 'wide'; W, H = (2560, 1440) if wide else (1080, 1920)
tau = 2 * math.pi
def sm(a, b, x): u = min(1, max(0, (x - a) / (b - a))); return u * u * (3 - 2 * u)
def lerp(a, b, u): return a + (b - a) * u
def srgb(h): return tuple(((c / 255 + .055) / 1.055) ** 2.4 if c > 10 else c / 255 / 12.92 for c in ((h >> 16) & 255, (h >> 8) & 255, h & 255)) + (1,)

# ---------- motion ----------
N, BR = 20, .1026
KIND = [4, 2, 1, 1, 0, 2, 0, 1, 1, 2, 0, 2, 1, 1, 0, 2, 0, 1, 1, 2]
TIGHT = BR * 1.004 / math.sin(math.pi / N)
def scatter():
    r = random.Random(41); P = []
    for i in range(N):
        a = -math.pi * .487 - .22 + tau * i / N + (r.uniform(-.13, .13) if i else 0)
        rad = r.uniform(.34, .48) if i % 3 == 1 else r.uniform(.56, .78)
        if i == 9: rad = .30
        if i == 14: rad = .36
        P.append([rad * math.cos(a), rad * math.sin(a)])
    P[0] = [0, -.06]
    return relax(np.array(P), .014, fixed=True)
def relax(P, gap, fixed=False, it=40):
    P = P.copy()
    for _ in range(it):
        for i in range(N):
            for k in range(i + 1, N):
                d = P[k] - P[i]; l = math.hypot(*d) + 1e-9; m = max(0, 2 * BR + gap - l)
                if m:
                    f = 0 if i == 0 and fixed else .5; P[i] -= d / l * m * f; P[k] += d / l * m * (1 - f)
        for i in range(N):
            l = math.hypot(*P[i])
            if l > .80: P[i] *= .80 / l
    return P
REST0 = scatter()
LAND, HIT2, HIT3 = 13.63, 14.04, 14.21
def simulate():
    # after the first touch the collected bead rolls on and nudges its neighbours
    P = REST0.copy(); V = np.zeros_like(P); to = P[14] - P[0]; V[0] = to / np.hypot(*to) * .62 + np.array([.10, 0]); S = {}; dt = 1 / 240
    for s in range(int(1.0 / dt) + 1):
        if s % 4 == 0: S[s // 4] = P.copy()
        P = P + V * dt; sp = np.hypot(V[:, 0], V[:, 1]); V *= (np.maximum(0, sp - .85 * dt) / np.maximum(sp, 1e-9))[:, None]
        for i in range(N):
            for k in range(i + 1, N):
                d = P[k] - P[i]; l = math.hypot(*d)
                if l < 2 * BR:
                    n = d / l; P[i] -= n * (2 * BR - l) / 2; P[k] += n * (2 * BR - l) / 2
                    u = (V[i] - V[k]) @ n
                    if u > 0: V[i] -= n * u * .85; V[k] += n * u * .85
            l = math.hypot(*P[i])
            if l > .82: P[i] *= .82 / l; V[i] *= -.3
    return S
SIM = simulate(); REST = SIM[max(SIM)]
def spring(t):   # loose ring, then the cord pulls it together with one soft overshoot
    s = t - 16.42
    if s < 0: return 1.
    return math.exp(-s * 9) * math.cos(s * 13)
def flat(t):
    """positions on the plate, image-style axes (y towards the viewer)"""
    if t < LAND: return REST0
    if t < 14.77: return SIM[min(max(SIM), int(round((t - LAND) * 60)))]
    chain = sm(14.77, 16.9, t); start = -math.pi * .487 - .30 * (1 - chain); rad = TIGHT * (1 + .062 * spring(t)); P = np.zeros((N, 2)); far = 0
    for i in range(N):
        o = .30 * (1 - math.cos(i * 1.72)) * .5; d = sm(14.77 + o, 16.02 + o, t); far = max(far, 1 - d)
        a = start + tau * i / N; p = REST[i] * (1 - d) + np.array([math.cos(a), math.sin(a)]) * rad * d
        q = .30 * math.sin(math.pi * d); P[i] = [p[0] * math.cos(q) - p[1] * math.sin(q), p[0] * math.sin(q) + p[1] * math.cos(q)]
    return relax(P, .001) if far > 0 else P
def arc(t, a, b): k = (t - a) / (b - a); return 4 * k * (1 - k) if 0 < k < 1 else 0

# ---------- camera ----------
half = 1.20 if wide else 1.05 * 16 / 9       # half the picture height at the plate, from 5 units away
TANV = half / 5
def camera(t):
    p = sm(12.0, 13.62, t); tilt = sm(14.77, 16.95, t); q = (1 - p) ** 2
    el = math.radians(lerp(44, 55, tilt)); dist = (5 / (1 + 1.5 * q)) * (1 + (.16 if wide else .0) * tilt); az = lerp(-.10, .05, tilt)
    eye = Vector((math.sin(az) * math.cos(el), -math.cos(az) * math.cos(el), math.sin(el))) * dist
    cy = lerp(.475 if wide else .55, .505, tilt) + .60 * q     # screen height of the plate's middle
    rot = (-eye).to_track_quat('-Z', 'Y'); return eye, rot, cy
def project(P, t):
    eye, rot, cy = camera(t); v = rot.inverted() @ (Vector(P) - eye); z = -v.z
    return .5 * W + v.x / z / TANV * H / 2, cy * H - v.y / z / TANV * H / 2, z
def unproject(x, y, z, t):
    eye, rot, cy = camera(t); return eye + rot @ Vector(((x - .5 * W) / (H / 2) * TANV * z, (cy * H - y) / (H / 2) * TANV * z, -z))
FALL = 13.05
def hover(t):
    # the collected world shrinks into a bead: same apparent size as the overlay's sphere
    w = H * 9 / 16
    rr = w * (.056 + .118 * (1 - sm(12.77, 13.48, t)) + .129 * (1 - sm(12.33, 12.82, t)) + .137 * (1 - sm(12.13, 12.50, t)) + 1.64 * (1 - sm(11.87, 12.35, t)) ** 2)
    z = BR * H / 2 / TANV / rr
    return unproject(.5 * W, H * (.47 - .043 * sm(12.54, 13.14, t)), max(z, .25), t)
def bead0(t):
    x, y = flat(t)[0]
    if t >= LAND: return Vector((x, -y, BR + .20 * arc(t, LAND, HIT2) + .05 * arc(t, HIT2, HIT3)))
    p = hover(t)
    if t > FALL:
        k = (t - FALL) / (LAND - FALL); p = Vector((lerp(p.x, x, sm(0, 1, k)), lerp(p.y, -y, sm(0, 1, k)), lerp(p.z, BR, k * k)))
    return p
def beads(t):
    P = flat(t); L = [Vector((p[0], -p[1], BR)) for p in P]; L[0] = bead0(t); return L
rr = random.Random(5); SPIN0 = [Quaternion((rr.gauss(0, 1), rr.gauss(0, 1), rr.gauss(0, 1), rr.gauss(0, 1))).normalized() for _ in range(N)]
SPIN1 = [rr.uniform(0, tau) for _ in range(N)]
def orientations():
    """rolling without slipping; while the ring forms each bead turns its drill hole onto the cord"""
    Q = [q.copy() for q in SPIN0]; prev = None; T = {}
    for f in range(760, 1022):
        t = f / 60; P = flat(t)
        for i in range(N):
            if prev is not None:
                d = P[i] - prev[i]; l = math.hypot(*d)
                if l > 1e-7: Q[i] = (Quaternion(Vector((d[1], d[0], 0)).normalized(), l / BR) @ Q[i]).normalized()
            q = Q[i]
            if t > 14.77:
                o = .30 * (1 - math.cos(i * 1.72)) * .5; k = sm(15.1 + o, 16.05 + o, t); a = math.atan2(-P[i][1], P[i][0]) + math.pi / 2
                g = Quaternion((0, 0, 1), a) @ Quaternion((1, 0, 0), SPIN1[i]); g = -g if g.dot(q) < 0 else g; q = q.slerp(g, k)
            T.setdefault(f, []).append(q.copy())
        prev = P
    return T
TURN = orientations()
OMEGA = math.pi / 8     # the bracelet's pattern repeats after half a turn: 8 s
def ring_turn(f):       # rest at 17.05 s, full speed from 17.95 s
    s = f / 60 - 17.05; u = min(1, max(0, s / .9)); return OMEGA * (.9 * (u ** 3 - u ** 4 / 2) + max(0, s - .9))
def bead_turn(n): a = n / 480; return tau * (a - .55 * math.sin(tau * a) / tau)     # starts gently, whole turn

# ---------- scene ----------
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene; sc.render.engine = 'CYCLES'; cy = sc.cycles
pr = bpy.context.preferences.addons['cycles'].preferences; pr.compute_device_type = 'OPTIX'; pr.get_devices()
for d in pr.devices: d.use = d.type == 'OPTIX'
cy.device = 'GPU'; cy.samples = spp; cy.use_adaptive_sampling = True; cy.adaptive_threshold = .04 if spp < 100 else .012; cy.use_denoising = True; cy.denoiser = 'OPENIMAGEDENOISE'; cy.denoising_use_gpu = True; cy.denoising_input_passes = 'RGB_ALBEDO_NORMAL'
cy.max_bounces = 16; cy.transmission_bounces = 14; cy.transparent_max_bounces = 24; cy.diffuse_bounces = 3; cy.glossy_bounces = 5; cy.sample_clamp_indirect = 6; cy.caustics_refractive = False; cy.caustics_reflective = False; cy.blur_glossy = .3
sc.render.use_persistent_data = True
sc.render.resolution_x, sc.render.resolution_y, sc.render.resolution_percentage = W, H, scale
sc.view_settings.view_transform = 'Khronos PBR Neutral'; sc.view_settings.look = 'None'; sc.view_settings.exposure = 0
sc.render.image_settings.file_format = 'PNG'; sc.render.image_settings.color_mode = 'RGB'; sc.render.image_settings.color_depth = '16'; sc.render.image_settings.compression = 5

def mat(name): m = bpy.data.materials.new(name); m.use_nodes = True; return m, m.node_tree.nodes, m.node_tree.links
def mesh(name, v, f, m=None, smooth=True):
    me = bpy.data.meshes.new(name); me.from_pydata(v, [], f); me.update()
    if smooth: me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
    if m: me.materials.append(m)
    return me
def put(me, name, parent=None): o = bpy.data.objects.new(name, me); sc.collection.objects.link(o); o.parent = parent; return o
def lathe(prof, seg, axis='z', close=False):
    v, f, n = [], [], len(prof)
    for s in range(seg):
        c, q = math.cos(tau * s / seg), math.sin(tau * s / seg)
        v += [(r * c, r * q, z) if axis == 'z' else (z, r * c, r * q) for r, z in prof]
    for s in range(seg):
        for j in range(n if close else n - 1): a, b = s * n + j, s * n + (j + 1) % n; c = (s + 1) % seg * n; f.append((a, c + j, c + (j + 1) % n, b))
    return v, f

CLOTH = [0xb9dbe8, 0xeec6cd, 0xe2c79c, 0xc9b2dd][gem]
# plate
m, n, l = mat('porcelain'); b = n['Principled BSDF']; b.inputs['Base Color'].default_value = (.86, .85, .825, 1); b.inputs['Roughness'].default_value = .16; b.inputs['Coat Weight'].default_value = .6; b.inputs['Coat Roughness'].default_value = .04; b.inputs['Subsurface Weight'].default_value = .0
tc = n.new('ShaderNodeTexCoord'); nz = n.new('ShaderNodeTexNoise'); nz.inputs['Scale'].default_value = 75; nz.inputs['Detail'].default_value = 1; cr = n.new('ShaderNodeValToRGB'); cr.color_ramp.elements[0].position = .735; cr.color_ramp.elements[0].color = (.86, .85, .825, 1); cr.color_ramp.elements[1].position = .775; cr.color_ramp.elements[1].color = (.55, .49, .42, 1)
l.new(tc.outputs['Object'], nz.inputs['Vector']); l.new(nz.outputs['Fac'], cr.inputs['Fac']); l.new(cr.outputs['Color'], b.inputs['Base Color'])
prof = [(1e-4, 0), (.4, 0), (.80, 0), (.845, .003), (.885, .014), (.925, .034), (.96, .055), (.985, .067), (1.0, .069), (1.008, .062), (1.004, .050), (.95, .012), (.87, -.022), (.78, -.040), (.70, -.045), (1e-4, -.045)]
pv, pf = lathe(prof, 256); plate = put(mesh('plate', pv, pf, m), 'plate'); s = plate.modifiers.new('s', 'SUBSURF'); s.levels = s.render_levels = 1
g, n, l = mat('gold'); b = n['Principled BSDF']; b.inputs['Base Color'].default_value = (.83, .56, .24, 1); b.inputs['Metallic'].default_value = 1; b.inputs['Roughness'].default_value = .2
bpy.ops.mesh.primitive_torus_add(major_radius=.997, minor_radius=.0065, major_segments=256, minor_segments=12, location=(0, 0, .067)); bpy.context.object.data.materials.append(g); bpy.ops.object.shade_smooth()
if FONT:   # white-on-black picture of the word, printed on the glaze
    mm, n, l = mat('logo'); b = n['Principled BSDF']; b.inputs['Base Color'].default_value = (.42, .20, .13, 1); b.inputs['Metallic'].default_value = .5; b.inputs['Roughness'].default_value = .36
    im = n.new('ShaderNodeTexImage'); im.image = bpy.data.images.load(FONT); im.image.colorspace_settings.name = 'Non-Color'; l.new(im.outputs['Color'], b.inputs['Alpha'])
    me = mesh('logo', [(-.32, -.1, 0), (.32, -.1, 0), (.32, .1, 0), (-.32, .1, 0)], [(0, 1, 2, 3)], mm); uv = me.uv_layers.new(); uv.data.foreach_set('uv', [0, 0, 1, 0, 1, 1, 0, 1]); lo = put(me, 'logo'); lo.location = (0, -.01, .0012); lo.rotation_euler.z = math.radians(4)
# satin: broad soft folds, flattened under the plate
S = 640; ex = 15.
def ridge(u): u = u % 1; u = abs(2 * u - 1); return (1 - u) ** 1.7
def satin(ph=0.):
    v = []
    for j in range(S + 1):
        for i in range(S + 1):
            x, y = (i / S - .5) * ex, (j / S - .5) * ex + 3.6
            wx = noise.noise(Vector((x * .42, y * .42, 3.1 + gem))) ; wy = noise.noise(Vector((x * .5 + 9, y * .36, 7.7)))
            c = .78 * y - .62 * x + 1.0 * wx + .5 * wy
            amp = .5 + .5 * noise.noise(Vector((x * .55 + 4, y * .55, 1.3)))
            z = .34 * amp * (.5 + .5 * math.sin(c * 3.3 + ph)) ** 1.8 + .10 * math.sin(c * 6.1 + 2.4 * wy + 1.5 * ph) * amp + .035 * math.sin(c * 12 + 3 * wx + 2 * ph) * amp * amp + .018 * noise.noise(Vector((x * 2, y * 2, 5)))
            d = math.hypot(x, y); v.append((x, y, -.047 - .10 * (1 - sm(.6, 1.1, d)) * 0 + (z - .02) * sm(.93, 1.55, d) - .004))
    return v
f = [(j * (S + 1) + i, j * (S + 1) + i + 1, (j + 1) * (S + 1) + i + 1, (j + 1) * (S + 1) + i) for j in range(S) for i in range(S)]
m, n, l = mat('satin'); b = n['Principled BSDF']; b.inputs['Base Color'].default_value = srgb(CLOTH); b.inputs['Roughness'].default_value = .40; b.inputs['Specular IOR Level'].default_value = .55; b.inputs['Sheen Weight'].default_value = .35; b.inputs['Sheen Roughness'].default_value = .35; b.inputs['Sheen Tint'].default_value = srgb(CLOTH); b.inputs['Anisotropic'].default_value = .6
cloth = put(mesh('cloth', satin(), f, m), 'cloth')

# beads. look: absorption colour + density, cloud (milky body), veils (healed cracks), needles (rutile)
LOOK = {
 0: {0: dict(c=0x3fb0dc, cloud=.30, veil=6), 1: dict(c=0xa0dcee, cloud=.30, veil=7)},
 1: {0: dict(c=0xf7a5ab, cloud=.60, veil=5), 1: dict(c=0xf9d3d3, cloud=.32, veil=7)},
 2: {0: dict(c=0xe2981c, cloud=.06, veil=6, needle=80), 1: dict(c=0xf6e3b4, cloud=.02, veil=5, needle=54)},
 3: {0: dict(c=0x641c9a, cloud=.10, veil=9), 1: dict(c=0xbf88da, cloud=.16, veil=11)}}[gem]
LOOK[2] = dict(c=0xeef1f5, cloud=.0, veil=3)
def glass(k, q):
    m, n, l = mat(f'glass{k}'); b = n['Principled BSDF']; o = n['Material Output']
    b.inputs['Base Color'].default_value = (1, 1, 1, 1); b.inputs['Transmission Weight'].default_value = 1; b.inputs['Roughness'].default_value = .012; b.inputs['IOR'].default_value = 1.52
    tr = n.new('ShaderNodeBsdfTransparent'); tr.inputs[0].default_value = (.93, .93, .93, 1); mx = n.new('ShaderNodeMixShader'); lp = n.new('ShaderNodeLightPath')
    l.new(lp.outputs['Is Shadow Ray'], mx.inputs[0]); l.new(b.outputs[0], mx.inputs[1]); l.new(tr.outputs[0], mx.inputs[2]); l.new(mx.outputs[0], o.inputs['Surface'])
    va = n.new('ShaderNodeVolumeAbsorption'); k_ = [-math.log(max(.004, x)) for x in srgb(q['c'])[:3]]; D = max(k_) * 1.001; va.inputs['Color'].default_value = tuple(1 - x / D for x in k_) + (1,); va.inputs['Density'].default_value = D / .30; l.new(va.outputs[0], o.inputs['Volume']); return m
def cloud(k, q):
    m, n, l = mat(f'cloud{k}'); o = n['Material Output']; n.remove(n['Principled BSDF']); tc = n.new('ShaderNodeTexCoord'); a = n.new('ShaderNodeTexNoise'); a.inputs['Scale'].default_value = 1.5; a.inputs['Detail'].default_value = 6; a.inputs['Distortion'].default_value = 1.6
    r = n.new('ShaderNodeMapRange'); r.inputs['From Min'].default_value = .40; r.inputs['From Max'].default_value = .74; r.inputs['To Max'].default_value = q['cloud']; r.inputs['To Min'].default_value = q['cloud'] * .22
    t = n.new('ShaderNodeBsdfTransparent'); s = n.new('ShaderNodeEmission'); s.inputs[1].default_value = .88; c = srgb(q['c']); s.inputs[0].default_value = tuple(min(1, .25 + 1.0 * x) for x in c[:3]) + (1,); d = n.new('ShaderNodeBsdfDiffuse'); d.inputs[0].default_value = s.inputs[0].default_value; w = n.new('ShaderNodeMixShader'); w.inputs[0].default_value = .25; x = n.new('ShaderNodeMixShader')
    l.new(tc.outputs['Object'], a.inputs['Vector']); l.new(a.outputs['Fac'], r.inputs['Value']); l.new(r.outputs['Result'], x.inputs[0]); l.new(s.outputs[0], w.inputs[1]); l.new(d.outputs[0], w.inputs[2]); l.new(t.outputs[0], x.inputs[1]); l.new(w.outputs[0], x.inputs[2]); l.new(x.outputs[0], o.inputs['Surface']); return m
def veilmat():
    m, n, l = mat('veil'); o = n['Material Output']; b = n['Principled BSDF']; b.inputs['Base Color'].default_value = (.6, .6, .6, 1); b.inputs['Emission Color'].default_value = (1, .98, 1, 1); b.inputs['Emission Strength'].default_value = .72; b.inputs['Roughness'].default_value = .22; b.inputs['Specular IOR Level'].default_value = 1
    tc = n.new('ShaderNodeTexCoord'); a = n.new('ShaderNodeTexNoise'); a.inputs['Scale'].default_value = 7; a.inputs['Detail'].default_value = 8; a.inputs['Roughness'].default_value = .72; a.inputs['Distortion'].default_value = 2.2
    r = n.new('ShaderNodeMapRange'); r.inputs['From Min'].default_value = .47; r.inputs['From Max'].default_value = .66; r.inputs['To Max'].default_value = .85
    ed = n.new('ShaderNodeAttribute'); ed.attribute_name = 'edge'; mu = n.new('ShaderNodeMath'); mu.operation = 'MULTIPLY'; t = n.new('ShaderNodeBsdfTransparent'); x = n.new('ShaderNodeMixShader')
    l.new(tc.outputs['Object'], a.inputs['Vector']); l.new(a.outputs['Fac'], r.inputs['Value']); l.new(r.outputs['Result'], mu.inputs[0]); l.new(ed.outputs['Fac'], mu.inputs[1]); l.new(mu.outputs[0], x.inputs[0]); l.new(t.outputs[0], x.inputs[1]); l.new(b.outputs[0], x.inputs[2]); l.new(x.outputs[0], o.inputs['Surface']); return m
hole = .075
a0 = math.asin(hole + .012); arcp = [(math.sin(a), math.cos(a)) for a in np.linspace(a0, math.pi - a0, 72)]
xe = math.cos(a0) - .012; body = arcp + [(hole, -xe)] + [(hole, x) for x in np.linspace(-xe * .9, xe * .9, 6)] + [(hole, xe)]
bv, bf = lathe(body, 96, 'x', True); bf = [q[::-1] for q in bf]; VEIL = veilmat()
nm, nn, nl = mat('rutile'); b = nn['Principled BSDF']; b.inputs['Base Color'].default_value = (.95, .60, .16, 1); b.inputs['Metallic'].default_value = .85; b.inputs['Roughness'].default_value = .25
def veils(seed, count):
    r = random.Random(seed); v, f, e = [], [], []; K = 14
    for _ in range(count):
        c = Vector((r.gauss(0, 1), r.gauss(0, 1), r.gauss(0, 1))).normalized() * r.uniform(.15, .62); q = Quaternion((r.gauss(0, 1), r.gauss(0, 1), r.gauss(0, 1), r.gauss(0, 1))).normalized(); s, asp = r.uniform(.22, .42), r.uniform(.45, 1); o = len(v); sd = r.uniform(0, 50)
        for j in range(K + 1):
            for i in range(K + 1):
                x, y = 2 * i / K - 1, 2 * j / K - 1; z = .30 * noise.noise(Vector((x * 1.4 + sd, y * 1.4, 0))) + .07 * noise.noise(Vector((x * 5 + sd, y * 5, 2)))
                p = c + q @ Vector((x * s, y * s * asp, z * s)); 
                if p.length > .95: p = p.normalized() * .95
                h = math.hypot(p.y, p.z)
                if h < .1: p.y, p.z = p.y / (h + 1e-6) * .1, p.z / (h + 1e-6) * .1
                v.append(p); e.append(max(0, 1 - (x * x + y * y) ** .75))
        f += [(o + j * (K + 1) + i, o + j * (K + 1) + i + 1, o + (j + 1) * (K + 1) + i + 1, o + (j + 1) * (K + 1) + i) for j in range(K) for i in range(K)]
    me = mesh(f'veil{seed}', v, f, VEIL); at = me.attributes.new('edge', 'FLOAT', 'POINT'); at.data.foreach_set('value', e); return me
def needles(seed, count):
    r = random.Random(seed); v, f = [], []; dirs = [Vector((r.gauss(0, 1), r.gauss(0, .7), r.gauss(0, .7))).normalized() for _ in range(4)]
    for k in range(count):
        d = (dirs[k % 4] + Vector((r.gauss(0, .16), r.gauss(0, .16), r.gauss(0, .16)))).normalized(); c = Vector((r.gauss(0, .32), r.gauss(0, .32), r.gauss(0, .32))); L = r.uniform(.35, 1.1); w = r.choice([.004, .005, .007, .011]); s = d.orthogonal().normalized(); u = d.cross(s); bend = s * r.uniform(-.05, .05); o = len(v)
        for g_ in range(6):
            p = c + d * L * (g_ / 5 - .5) * 2 + bend * (1 - (g_ / 2.5 - 1) ** 2)
            if p.length > .955: p = p.normalized() * .955
            h = math.hypot(p.y, p.z)
            if h < .095: p = Vector((p.x, p.y / (h + 1e-6) * .095, p.z / (h + 1e-6) * .095))
            v += [p + s * w, p + u * w * .6, p - s * w, p - u * w * .6]
        f += [(o + g_ * 4 + a, o + g_ * 4 + (a + 1) % 4, o + g_ * 4 + 4 + (a + 1) % 4, o + g_ * 4 + 4 + a) for g_ in range(5) for a in range(4)]
    return mesh(f'needle{seed}', v, f, nm)
SHELL = {}; OBJ = []
for i in range(N):
    k = 0 if KIND[i] == 4 else KIND[i]; q = LOOK[k]
    if k not in SHELL:
        cm = cloud(k, q) if q['cloud'] else None; ball = None
        if cm: sv, sf = lathe([(max(1e-4, .9 * math.sin(a)), .9 * math.cos(a)) for a in np.linspace(0, math.pi, 40)], 56, 'x'); ball = mesh(f'cloud{k}', sv, sf, cm)
        SHELL[k] = mesh(f'bead{k}', bv, bf, glass(k, q)), ball
    o = put(SHELL[k][0], f'bead{i}'); o.scale = (BR,) * 3; o.rotation_mode = 'QUATERNION'; OBJ.append(o)
    if SHELL[k][1]: c = put(SHELL[k][1], f'c{i}', o); c.rotation_euler = (i * 1.3, 0, 0)
    put(veils(i * 7 + 100 * k, q['veil']), f'v{i}', o)
    if q.get('needle'): put(needles(i * 11 + k, q['needle']), f'n{i}', o)
# the elastic cord, drawn round the ring once the beads stand in line
cu = bpy.data.curves.new('cord', 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = BR * .05; cu.bevel_resolution = 4; cu.use_fill_caps = True; sp = cu.splines.new('POLY'); sp.points.add(240); cord = put(cu, 'cord')
cm, n, l = mat('cord'); b = n['Principled BSDF']; b.inputs['Base Color'].default_value = (.93, .74, .42, 1); b.inputs['Metallic'].default_value = .7; b.inputs['Roughness'].default_value = .3; cu.materials.append(cm)
# light: a tall paned window at the left, a soft strip at the right, pale room
sh = {0: 0, 1: .22, 2: -.20}[variant]; wc = Vector((-4.2, 1.9, 4.3)); wc.rotate(Matrix.Rotation(sh, 3, 'Z')); q = (-wc).to_track_quat('-Z', 'Y')
for ix in range(2):
    for iy in range(3):
        L = bpy.data.lights.new('w', 'AREA'); L.shape = 'RECTANGLE'; L.size, L.size_y = 1.70, 1.34; L.energy = 64; L.color = (1, .965, .92); o = put(L, 'w'); o.rotation_mode = 'QUATERNION'; o.rotation_quaternion = q; o.location = wc + q @ Vector(((ix - .5) * 1.92, (iy - 1) * 1.54, 0))
L = bpy.data.lights.new('s', 'AREA'); L.shape = 'RECTANGLE'; L.size, L.size_y = .5, 3.4; L.energy = 55; L.color = (.93, .95, 1); o = put(L, 's'); o.location = (4.4, 1.6, 2.8); o.rotation_mode = 'QUATERNION'; o.rotation_quaternion = (-o.location).to_track_quat('-Z', 'Y')
wo = bpy.data.worlds.new('w'); sc.world = wo; wo.use_nodes = True; bg = wo.node_tree.nodes['Background']; c = srgb(CLOTH); bg.inputs[0].default_value = tuple(.72 + .28 * x for x in c[:3]) + (1,); bg.inputs[1].default_value = .50
ca = bpy.data.cameras.new('c'); cam = put(ca, 'cam'); sc.camera = cam; ca.sensor_fit = 'VERTICAL'; ca.sensor_height = 24; ca.lens = 12 / TANV; ca.dof.use_dof = True; cam.rotation_mode = 'QUATERNION'; ca.clip_start = .02

# ---------- render ----------
os.makedirs(out, exist_ok=True); log = open(os.path.join(out, 'pos.txt'), 'a')
for f in frames:
    if os.path.exists(os.path.join(out, f'{f:04d}{"abc"[variant] if variant else ""}.png')): continue   # resumable
    cy.samples = spp * 2 if f < 800 else spp
    inner = 1020 < f < 3000; stage = f - 3000 if f >= 3000 else -1; first = 2000 <= f < 3100      # which of the two moments
    t = f / 60 if f <= 1020 else 870 / 60 if first else 1020 / 60; P = beads(t); eye, rot, cyy = camera(t); cam.location = eye; cam.rotation_quaternion = rot; ca.shift_y = cyy - .5
    T = [q.copy() for q in TURN[min(1021, max(760, round(t * 60)))]]
    if 1020 < f < 2000:
        th = ring_turn(f); Z = Quaternion((0, 0, 1), th); P = [Z @ p for p in P]; T = [Z @ q @ Quaternion((1, 0, 0), 2 * th) for q in T]
    if 2000 <= f < 3000: T = [Quaternion((.25 * math.sin(i * 2.1), .25 * math.cos(i * 1.7), 1), bead_turn(f - 2000) * (1 if i % 3 else -1)) @ q for i, q in enumerate(T)]
    sc.render.use_border = sc.render.use_crop_to_border = inner
    if inner or stage >= 0:
        ring = [project((.955 * math.cos(a), .955 * math.sin(a), 0), t) for a in np.linspace(0, tau, 90)]; xs = [p[0] / W for p in ring]; ys = [1 - p[1] / H for p in ring]
        b_ = (max(0, min(xs)), min(1, max(xs)), max(0, min(ys)), min(1, max(ys)))
        sc.render.border_min_x, sc.render.border_max_x, sc.render.border_min_y, sc.render.border_max_y = b_
    if stage >= 0:
        ph = ((stage % 100) - 6) / 6 * .75; v_ = satin(ph); cloth.data.vertices.foreach_set('co', [c for p in v_ for c in p]); cloth.data.update()
        if stage % 100 == 0:       # how much of the inner picture shows, by distance from the middle of the plate
            gx, gy = np.meshgrid((np.arange(W) + .5), (np.arange(H) + .5)); R_ = np.array(rot.to_matrix()); d = R_ @ np.stack([(gx - .5 * W).ravel() / (H / 2) * TANV, (cyy * H - gy).ravel() / (H / 2) * TANV, -np.ones(W * H)])
            k_ = -eye.z / d[2]; rr_ = np.hypot(eye.x + k_ * d[0], eye.y + k_ * d[1]); u = np.clip((.945 - rr_) / .07, 0, 1); u = (u * u * (3 - 2 * u)).reshape(H, W)
            open(os.path.join(out, f'mask-{1 if first else 2}.pgm'), 'wb').write(b'P5 %d %d 255\n' % (W, H) + (u * 255 + .5).astype(np.uint8).tobytes())
    for i, o in enumerate(OBJ): o.location = P[i]; o.rotation_quaternion = T[i]
    if t < 14.2: OBJ[0].rotation_quaternion = Quaternion((.3, 1, .2), (t - 13.63) * 3.2 * (1 - sm(13.3, 14.2, t))) @ T[0]
    vis = t > 12.36
    for o in [OBJ[0], *OBJ[0].children]: o.hide_render = not vis
    zc = (P[0] - eye).dot(rot @ Vector((0, 0, -1))); k = sm(13.0, 13.6, t); ca.dof.focus_distance = lerp(max(.3, zc), (Vector((0, -.25, BR)) - eye).length, k); ca.dof.aperture_fstop = ca.lens / 2 / 1000 / lerp(.055, .012, sm(12.5, 13.6, t))
    e = sm(15.75, 16.45, t); cord.hide_render = e <= 0
    if e > 0:
        F = flat(t); rad = sum(math.hypot(*p) for p in F) / N; a0_ = -math.atan2(F[0][1], F[0][0])
        for j, p in enumerate(sp.points): a = a0_ - tau * e * j / 240; p.co = (rad * math.cos(a), rad * math.sin(a), BR, 1)
    row = []
    for p in P: x, y, z = project(p, t); row += [x, y, BR / z / TANV * H / 2]
    log.write(f'{f} ' + ' '.join(f'{x:.2f}' for x in row) + '\n'); log.flush()
    sc.render.filepath = os.path.join(out, f'{f:04d}{"abc"[variant] if variant else ""}.png'); bpy.ops.render.render(write_still=True)
