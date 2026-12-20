# Original OMGem "crystal universe" backdrop: nebula + starfield, no planets
# (the live 3D planets are drawn on top). Square output so universe.js fitSky()
# crops it without distortion on both phone and desktop.
# Run: blender -b -P tools/render-universe-crystal-sky.py -- bg/universe-crystal-sky.webp
import bpy, sys

out = sys.argv[sys.argv.index('--') + 1] if '--' in sys.argv else '//universe-crystal-sky.webp'
SIZE = int(sys.argv[sys.argv.index('--') + 2]) if '--' in sys.argv and len(sys.argv) > sys.argv.index('--') + 2 else 2048

bpy.ops.wm.read_factory_settings(use_empty=True)
s = bpy.context.scene
s.render.engine = 'CYCLES'
s.cycles.samples = 24
s.cycles.use_denoising = False
s.render.resolution_x = s.render.resolution_y = SIZE
s.render.resolution_percentage = 100
s.view_settings.view_transform = 'Standard'
s.render.image_settings.file_format = 'WEBP'
s.render.image_settings.quality = 76
s.render.filepath = out

w = bpy.data.worlds.new('w'); s.world = w
try: w.use_nodes = True
except Exception: pass
w.node_tree.nodes['Background'].inputs[0].default_value = (0, 0, 0, 1)

bpy.ops.mesh.primitive_plane_add(size=2)
plane = bpy.context.object
cd = bpy.data.cameras.new('cam'); cd.type = 'ORTHO'; cd.ortho_scale = 2
cam = bpy.data.objects.new('cam', cd); s.collection.objects.link(cam)
cam.location = (0, 0, 5); s.camera = cam

mat = bpy.data.materials.new('sky')
try: mat.use_nodes = True
except Exception: pass
nt = mat.node_tree; N = nt.nodes; L = nt.links; N.clear()
plane.data.materials.append(mat)

def inp(n, ident):
    for i in n.inputs:
        if i.identifier == ident or i.name == ident: return i
    raise KeyError(ident)
def outp(n, ident):
    for o in n.outputs:
        if o.identifier == ident or o.name == ident: return o
    raise KeyError(ident)

tc = N.new('ShaderNodeTexCoord')
obj = outp(tc, 'Object')

def noise(scale, detail, rough, distort, wv):
    n = N.new('ShaderNodeTexNoise'); n.noise_dimensions = '4D'
    inp(n, 'Scale').default_value = scale; inp(n, 'Detail').default_value = detail
    inp(n, 'Roughness').default_value = rough; inp(n, 'Distortion').default_value = distort
    inp(n, 'W').default_value = wv
    L.new(obj, inp(n, 'Vector')); return outp(n, 'Fac')

def ramp(src, a, b, power=None):
    m = N.new('ShaderNodeMapRange'); m.clamp = True; m.interpolation_type = 'SMOOTHSTEP'
    L.new(src, inp(m, 'Value')); inp(m, 'From Min').default_value = a; inp(m, 'From Max').default_value = b
    return outp(m, 'Result')

def mul(a, b):
    m = N.new('ShaderNodeMath'); m.operation = 'MULTIPLY'
    (L.new(a, m.inputs[0]) if not isinstance(a, float) else None)
    if isinstance(a, float): m.inputs[0].default_value = a
    if isinstance(b, float): m.inputs[1].default_value = b
    else: L.new(b, m.inputs[1])
    return m.outputs[0]

def mix(fac, a, b, blend='MIX'):
    m = N.new('ShaderNodeMix'); m.data_type = 'RGBA'; m.blend_type = blend; m.clamp_result = False
    if isinstance(fac, float): inp(m, 'Factor_Float').default_value = fac
    else: L.new(fac, inp(m, 'Factor_Float'))
    for ident, v in (('A_Color', a), ('B_Color', b)):
        if isinstance(v, tuple): inp(m, ident).default_value = v
        else: L.new(v, inp(m, ident))
    return outp(m, 'Result_Color')

# --- nebula: three soft colour clouds + dark dust lanes -------------------
base   = (0.006, 0.004, 0.026, 1)
violet = (0.105, 0.035, 0.255, 1)
blue   = (0.020, 0.070, 0.230, 1)
rose   = (0.190, 0.030, 0.130, 1)
teal   = (0.015, 0.120, 0.140, 1)

mA = mul(ramp(noise(1.25, 9, .62, .55, 0.3), .50, .80), .78)
mB = mul(ramp(noise(1.7, 8, .60, .35, 4.1), .50, .80), .75)
mC = mul(ramp(noise(2.3, 8, .58, .70, 7.7), .55, .82), .55)
mD = mul(ramp(noise(3.1, 6, .55, .20, 11.2), .58, .84), .35)
dust = mul(ramp(noise(3.6, 10, .68, .90, 2.6), .48, .74), .78)

c = mix(mB, base, blue)
c = mix(mA, c, violet)
c = mix(mC, c, rose)
c = mix(mD, c, teal)
# dark dust lanes: multiply by a colour that is white outside the lanes
dustcol = mix(dust, (1, 1, 1, 1), (0.18, 0.14, 0.26, 1))
nebula = mix(1.0, c, dustcol, 'MULTIPLY')

# soft core glow along a diagonal band, so the centre (where planets sit) has depth
band = mul(ramp(noise(.55, 2, .5, 0, 9.0), .42, .72), .55)
nebula = mix(band, nebula, (0.14, 0.07, 0.30, 1), 'SCREEN')

em = N.new('ShaderNodeEmission'); L.new(nebula, inp(em, 'Color')); inp(em, 'Strength').default_value = 1

# --- stars: voronoi cells, per-cell random brightness and tint -----------
def stars(scale, radius, keep, gain, tint, warm=None):
    v = N.new('ShaderNodeTexVoronoi'); v.feature = 'F1'; L.new(obj, inp(v, 'Vector'))
    inp(v, 'Scale').default_value = scale; inp(v, 'Randomness').default_value = 1
    shape = N.new('ShaderNodeMapRange'); shape.clamp = True; shape.interpolation_type = 'SMOOTHSTEP'
    L.new(outp(v, 'Distance'), inp(shape, 'Value'))
    inp(shape, 'From Min').default_value = 0; inp(shape, 'From Max').default_value = radius
    inp(shape, 'To Min').default_value = 1; inp(shape, 'To Max').default_value = 0
    sep = N.new('ShaderNodeSeparateColor'); L.new(outp(v, 'Color'), sep.inputs[0])
    pick = N.new('ShaderNodeMapRange'); pick.clamp = True
    L.new(sep.outputs[0], inp(pick, 'Value')); inp(pick, 'From Min').default_value = keep
    p2 = N.new('ShaderNodeMath'); p2.operation = 'POWER'; L.new(outp(pick, 'Result'), p2.inputs[0]); p2.inputs[1].default_value = 2.2
    amt = mul(mul(outp(shape, 'Result'), p2.outputs[0]), gain)
    col = mix(sep.outputs[1], tint, warm or (0.75, 0.85, 1.0, 1))
    e = N.new('ShaderNodeEmission'); L.new(col, inp(e, 'Color')); L.new(amt, inp(e, 'Strength'))
    return e.outputs[0]

layers = [
    stars(230, .20, .35, 1.1, (0.85, 0.80, 1.0, 1)),              # dense faint dust of stars
    stars(95,  .11, .62, 3.0, (1.0, 0.95, 0.90, 1)),              # mid stars
    stars(32,  .055, .90, 9.0, (1.0, 1.0, 1.0, 1), (0.70, 0.82, 1.0, 1)),  # few bright
    stars(32,  .20, .90, .55, (0.75, 0.62, 1.0, 1)),              # halos around the bright ones
    stars(140, .16, .965, 2.2, (1.0, 0.80, 0.38, 1), (1.0, 0.70, 0.30, 1)),  # gold flecks
]
acc = em.outputs[0]
for sh in layers:
    a = N.new('ShaderNodeAddShader'); L.new(acc, a.inputs[0]); L.new(sh, a.inputs[1]); acc = a.outputs[0]

o = N.new('ShaderNodeOutputMaterial'); L.new(acc, inp(o, 'Surface'))

bpy.ops.render.render(write_still=True)
print('RENDERED', out)
