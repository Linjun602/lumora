# The shop's bead plate seen from straight above (design table, home page, cards), lit like the opening film:
#   blender -b -P plate_top.py -- <out.png> [pixels] [samples]
# 400 units = the picture's width: outer edge 194, flat floor to 176. Transparent around the plate, with its shadow.
import bpy, sys, math
import numpy as np
from mathutils import Vector
A = sys.argv[sys.argv.index('--') + 1:]; out = A[0]; px = int(A[1]) if len(A) > 1 else 1600; spp = int(A[2]) if len(A) > 2 else 256
tau = 2 * math.pi
bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene; sc.render.engine = 'CYCLES'; cy = sc.cycles
pr = bpy.context.preferences.addons['cycles'].preferences; pr.compute_device_type = 'OPTIX'; pr.get_devices()
for d in pr.devices: d.use = d.type == 'OPTIX'
cy.device = 'GPU'; cy.samples = spp; cy.use_denoising = True; cy.denoiser = 'OPENIMAGEDENOISE'
sc.render.resolution_x = sc.render.resolution_y = px; sc.render.film_transparent = True
sc.view_settings.view_transform = 'Khronos PBR Neutral'; sc.render.image_settings.file_format = 'PNG'; sc.render.image_settings.color_mode = 'RGBA'; sc.render.image_settings.color_depth = '16'
def put(name, me): o = bpy.data.objects.new(name, me); sc.collection.objects.link(o); return o
def lathe(name, prof, seg, m):
    n = len(prof); v = [(r * math.cos(tau * s / seg), r * math.sin(tau * s / seg), z) for s in range(seg) for r, z in prof]
    f = [(s * n + j, (s + 1) % seg * n + j, (s + 1) % seg * n + j + 1, s * n + j + 1) for s in range(seg) for j in range(n - 1)]
    me = bpy.data.meshes.new(name); me.from_pydata(v, [], f); me.update(); me.polygons.foreach_set('use_smooth', [True] * len(me.polygons)); me.materials.append(m)
    o = put(name, me); s = o.modifiers.new('s', 'SUBSURF'); s.levels = s.render_levels = 2; return o
def mat(name): m = bpy.data.materials.new(name); m.use_nodes = True; return m, m.node_tree.nodes, m.node_tree.links
m, n, l = mat('porcelain'); b = n['Principled BSDF']; b.inputs['Roughness'].default_value = .20; b.inputs['Coat Weight'].default_value = .5; b.inputs['Coat Roughness'].default_value = .05
tc = n.new('ShaderNodeTexCoord'); nz = n.new('ShaderNodeTexNoise'); nz.inputs['Scale'].default_value = 62; nz.inputs['Detail'].default_value = 1; cr = n.new('ShaderNodeValToRGB')
cr.color_ramp.elements[0].position = .735; cr.color_ramp.elements[0].color = (.86, .84, .80, 1); cr.color_ramp.elements[1].position = .775; cr.color_ramp.elements[1].color = (.52, .45, .37, 1)
l.new(tc.outputs['Object'], nz.inputs['Vector']); l.new(nz.outputs['Fac'], cr.inputs['Fac']); l.new(cr.outputs['Color'], b.inputs['Base Color'])
lathe('plate', [(1e-4, 0), (.4, 0), (.80, 0), (.895, 0), (.908, .003), (.924, .016), (.940, .042), (.954, .066), (.966, .078), (.978, .080), (.986, .074), (.984, .06), (.95, .01), (.87, -.03), (.75, -.05), (1e-4, -.05)], 256, m)
g, n, l = mat('gold'); b = n['Principled BSDF']; b.inputs['Base Color'].default_value = (.83, .56, .24, 1); b.inputs['Metallic'].default_value = 1; b.inputs['Roughness'].default_value = .22
bpy.ops.mesh.primitive_torus_add(major_radius=.976, minor_radius=.0062, major_segments=256, minor_segments=12, location=(0, 0, .079)); bpy.context.object.data.materials.append(g); bpy.ops.object.shade_smooth()
bpy.ops.mesh.primitive_plane_add(size=8, location=(0, 0, -.05)); bpy.context.object.is_shadow_catcher = True
def area(size, sizey, e, col, loc):
    L = bpy.data.lights.new('a', 'AREA'); L.shape = 'RECTANGLE'; L.size, L.size_y = size, sizey; L.energy = e; L.color = col; o = put('a', L); o.location = loc; o.rotation_mode = 'QUATERNION'; o.rotation_quaternion = (-Vector(loc)).to_track_quat('-Z', 'Y')
area(2.6, 2.6, 330, (1, .965, .92), (-3.6, 3.4, 3.4)); area(.6, 3.2, 40, (.93, .95, 1), (4.2, -1.4, 2.6))
wo = bpy.data.worlds.new('w'); sc.world = wo; wo.use_nodes = True; bg = wo.node_tree.nodes['Background']; bg.inputs[0].default_value = (.95, .93, .90, 1); bg.inputs[1].default_value = .62
ca = bpy.data.cameras.new('c'); ca.type = 'ORTHO'; ca.ortho_scale = 2 * 200 / 197; cam = put('cam', ca); cam.location = (0, 0, 6); sc.camera = cam
sc.render.filepath = out; bpy.ops.render.render(write_still=True)
