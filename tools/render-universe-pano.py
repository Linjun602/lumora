# 360 degree nebula for the Crystal Universe, a real volume in Cycles: lit clouds, dark dust lanes, glowing cores.
# No stars in the picture (universe.js draws them as sharp points), so the soft clouds compress well.
#   blender -b -P tools/render-universe-pano.py -- <out.png> <width> <samples>
import bpy, sys, math
from mathutils import Vector
A = sys.argv[sys.argv.index('--') + 1:]; out, width, spp = A[0], int(A[1]), int(A[2])
bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene; sc.render.engine = 'CYCLES'; cy = sc.cycles
pr = bpy.context.preferences.addons['cycles'].preferences; pr.compute_device_type = 'OPTIX'; pr.get_devices()
for d in pr.devices: d.use = d.type == 'OPTIX'
cy.device = 'GPU'; cy.samples = spp; cy.use_adaptive_sampling = True; cy.adaptive_threshold = .02; cy.use_denoising = True; cy.denoiser = 'OPENIMAGEDENOISE'; cy.volume_bounces = 1; cy.max_bounces = 3; cy.sample_clamp_indirect = 3
sc.render.resolution_x, sc.render.resolution_y = width, width // 2; sc.render.image_settings.file_format = 'PNG'; sc.render.image_settings.color_depth = '16'
sc.view_settings.view_transform = 'AgX'; sc.view_settings.look = 'AgX - Medium High Contrast'; sc.view_settings.exposure = .10
wo = bpy.data.worlds.new('w'); sc.world = wo; wo.use_nodes = True; b = wo.node_tree.nodes['Background']; b.inputs[0].default_value = (.0075, .0045, .026, 1); b.inputs[1].default_value = 1
ca = bpy.data.cameras.new('c'); ca.type = 'PANO'; ca.panorama_type = 'EQUIRECTANGULAR'; cam = bpy.data.objects.new('c', ca); sc.collection.objects.link(cam); sc.camera = cam; cam.rotation_euler = (math.pi / 2, 0, 0)
bpy.ops.mesh.primitive_uv_sphere_add(segments=64, ring_count=32, radius=12); dom = bpy.context.object
m = bpy.data.materials.new('nebula'); m.use_nodes = True; n = m.node_tree.nodes; l = m.node_tree.links; n.clear(); o = n.new('ShaderNodeOutputMaterial'); dom.data.materials.append(m)
def val(x): return x.outputs[0] if hasattr(x, 'outputs') else x
def math_(op, a, b=None, c=None, clamp=False):
    q = n.new('ShaderNodeMath'); q.operation = op; q.use_clamp = clamp
    for i, v in enumerate((a, b, c)):
        if v is None: continue
        if isinstance(v, (int, float)): q.inputs[i].default_value = v
        else: l.new(val(v), q.inputs[i])
    return q
def ss(x, a, b):
    q = n.new('ShaderNodeMapRange'); q.interpolation_type = 'SMOOTHSTEP'; q.inputs['From Min'].default_value = a; q.inputs['From Max'].default_value = b; l.new(val(x), q.inputs['Value']); return q
def vec(op, a, b):
    q = n.new('ShaderNodeVectorMath'); q.operation = op; l.new(val(a), q.inputs[0])
    if isinstance(b, tuple): q.inputs[1].default_value = b
    elif b is not None: l.new(val(b), q.inputs[1])
    return q
def noise(p, scale, detail, rough=.55, dist=0, w=0):
    q = n.new('ShaderNodeTexNoise'); q.noise_dimensions = '4D'; q.inputs['Scale'].default_value = scale; q.inputs['Detail'].default_value = detail; q.inputs['Roughness'].default_value = rough; q.inputs['Distortion'].default_value = dist; q.inputs['W'].default_value = w; l.new(val(p), q.inputs['Vector']); return q
geo = n.new('ShaderNodeNewGeometry'); P = geo.outputs['Position']
# swirl the space first, so clouds curl instead of looking like plain noise
w1 = noise(P, .16, 2, w=3); warp = vec('ADD', P, vec('MULTIPLY', vec('SUBTRACT', w1.outputs['Color'], (.5, .5, .5)), (7, 7, 7)))
w2 = noise(warp, .55, 3, w=8); warp2 = vec('ADD', warp, vec('MULTIPLY', vec('SUBTRACT', w2.outputs['Color'], (.5, .5, .5)), (1.5, 1.5, 1.5)))
base = noise(warp2, .34, 11, .66, 0, 1.4)
rid = math_('SUBTRACT', 1, math_('ABSOLUTE', math_('MULTIPLY', math_('SUBTRACT', noise(warp2, .62, 9, .62, 0, 5), .5), 6.5)))       # thin bright filaments
r = n.new('ShaderNodeVectorMath'); r.operation = 'LENGTH'; l.new(P, r.inputs[0]); R = r.outputs['Value']
dirv = n.new('ShaderNodeVectorMath'); dirv.operation = 'NORMALIZE'; l.new(P, dirv.inputs[0])
dt = n.new('ShaderNodeVectorMath'); dt.operation = 'DOT_PRODUCT'; l.new(dirv.outputs[0], dt.inputs[0]); dt.inputs[1].default_value = Vector((.34, .22, .91)).normalized(); lat = math_('ABSOLUTE', dt.outputs['Value'])
band = math_('SUBTRACT', 1, ss(lat, .10, .85))                                  # a tilted river of cloud round the whole sky
shell = math_('MULTIPLY', ss(R, 3.0, 5.2), math_('SUBTRACT', 1, ss(R, 9.5, 11.8)))
thr = math_('ADD', base, math_('MULTIPLY', band, .13))
cloud = math_('MULTIPLY', ss(thr, .56, .76), shell)
fil = math_('MULTIPLY', math_('MULTIPLY', ss(rid, .62, 1.0), ss(thr, .50, .66)), shell)
dens = math_('ADD', math_('MULTIPLY', cloud, .62), math_('MULTIPLY', fil, .55))
dust = math_('MULTIPLY', math_('MULTIPLY', ss(noise(warp2, .62, 8, .62, 0, 11), .56, .70), ss(thr, .50, .62)), shell)
hue = noise(warp, .17, 3, .5, 0, 21)
cr = n.new('ShaderNodeValToRGB'); l.new(val(hue), cr.inputs[0]); e = cr.color_ramp; e.elements[0].position = .30; e.elements[0].color = (.035, .16, .42, 1); e.elements[1].position = .72; e.elements[1].color = (.80, .20, .34, 1)
for p_, c_ in ((.43, (.10, .09, .55, 1)), (.53, (.30, .08, .62, 1)), (.62, (.62, .10, .52, 1))): q = e.elements.new(p_); q.color = c_
sca = n.new('ShaderNodeVolumeScatter'); sca.inputs['Anisotropy'].default_value = .35; l.new(cr.outputs[0], sca.inputs['Color']); l.new(val(math_('MULTIPLY', dens, 1.25)), sca.inputs['Density'])
ab = n.new('ShaderNodeVolumeAbsorption'); ab.inputs['Color'].default_value = (.10, .05, .07, 1); l.new(val(math_('MULTIPLY', dust, 3.4)), ab.inputs['Density'])
em = n.new('ShaderNodeEmission'); l.new(cr.outputs[0], em.inputs[0]); l.new(val(math_('ADD', math_('MULTIPLY', math_('POWER', cloud, 2.2), .115), math_('MULTIPLY', fil, .10))), em.inputs[1])
a1 = n.new('ShaderNodeAddShader'); a2 = n.new('ShaderNodeAddShader'); l.new(sca.outputs[0], a1.inputs[0]); l.new(ab.outputs[0], a1.inputs[1]); l.new(a1.outputs[0], a2.inputs[0]); l.new(em.outputs[0], a2.inputs[1]); l.new(a2.outputs[0], o.inputs['Volume'])
# young stars inside the clouds light them from within
for x, y, z, W, c in ((5.2, 5.0, -.4, 1500, (.75, .55, 1)), (-6.2, 4.2, 1.4, 1100, (1, .50, .66)), (-3.6, -6.4, 2.2, 1200, (.45, .70, 1)), (6.6, -4.0, -1.6, 1200, (1, .72, .48)), (.4, 7.6, -2.6, 900, (.50, .60, 1)), (.6, -7.8, -.8, 800, (.9, .5, 1)), (-7.8, -1.2, -.6, 800, (.55, .8, 1))):
    L = bpy.data.lights.new('s', 'POINT'); L.energy = W * .20; L.color = c; L.shadow_soft_size = .35; q = bpy.data.objects.new('s', L); sc.collection.objects.link(q); q.location = Vector((x, y, z)) * 1.12; q.visible_camera = False
sc.render.filepath = out; bpy.ops.render.render(write_still=True)
