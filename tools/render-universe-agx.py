import bpy
from mathutils import Vector
from math import radians
s=bpy.context.scene
s.render.engine='CYCLES'; s.cycles.samples=48; s.cycles.use_denoising=True; s.cycles.max_bounces=8; s.cycles.diffuse_bounces=2; s.cycles.glossy_bounces=4; s.cycles.transmission_bounces=8
s.render.resolution_x=768; s.render.resolution_y=768; s.render.resolution_percentage=100; s.render.image_settings.file_format='PNG'; s.render.film_transparent=False
s.view_settings.view_transform='AgX'; s.view_settings.look='AgX - Medium High Contrast'; s.view_settings.exposure=-0.35; s.view_settings.gamma=1.0
w=s.world; w.use_nodes=True; nt=w.node_tree
for n in list(nt.nodes): nt.nodes.remove(n)
out=nt.nodes.new('ShaderNodeOutputWorld'); bg=nt.nodes.new('ShaderNodeBackground'); bg.inputs['Color'].default_value=(0.003,0.001,0.012,1); bg.inputs['Strength'].default_value=0.08
vol=nt.nodes.new('ShaderNodeVolumePrincipled'); vol.inputs['Color'].default_value=(0.25,0.16,0.48,1); vol.inputs['Density'].default_value=0.008; vol.inputs['Anisotropy'].default_value=0.2
nt.links.new(bg.outputs['Background'],out.inputs['Surface']); nt.links.new(vol.outputs['Volume'],out.inputs['Volume'])
params={'Amethyst Wall':((0.16,0.035,0.33,1),(0.32,0.055,0.58,1)),'Blue Quartz':((0.018,0.085,0.32,1),(0.025,0.10,0.45,1)),'Rose Vein':((0.28,0.035,0.19,1),(0.52,0.055,0.30,1))}
for name,(base,em) in params.items():
 m=bpy.data.materials.get(name)
 if not m or not m.use_nodes: continue
 p=next((n for n in m.node_tree.nodes if n.bl_idname=='ShaderNodeBsdfPrincipled'),None)
 if not p: continue
 for key,val in [('Base Color',base),('Roughness',.10),('IOR',1.54),('Transmission Weight',.72),('Coat Weight',.26),('Coat Roughness',.08),('Emission Color',em),('Emission Strength',.025)]:
  if key in p.inputs:p.inputs[key].default_value=val
 nodes=m.node_tree.nodes; links=m.node_tree.links; tex=nodes.get('Crystal Noise') or nodes.new('ShaderNodeTexNoise'); tex.name='Crystal Noise'; tex.inputs['Scale'].default_value=4.5; tex.inputs['Detail'].default_value=5.; tex.inputs['Roughness'].default_value=.68; bump=nodes.get('Crystal Bump') or nodes.new('ShaderNodeBump'); bump.name='Crystal Bump'; bump.inputs['Strength'].default_value=.16; bump.inputs['Distance'].default_value=.055
 try: links.new(tex.outputs['Fac'],bump.inputs['Height']); links.new(bump.outputs['Normal'],p.inputs['Normal'])
 except: pass
m=bpy.data.materials.get('Obsidian Water')
if m and m.use_nodes:
 p=next((n for n in m.node_tree.nodes if n.bl_idname=='ShaderNodeBsdfPrincipled'),None)
 if p:
  for key,val in [('Base Color',(0.006,0.002,0.026,1)),('Roughness',.17),('Metallic',.14),('Coat Weight',.28)]:
   if key in p.inputs:p.inputs[key].default_value=val
for o in s.objects:
 if o.type!='MESH' or not o.name.startswith('Cone'): continue
 for poly in o.data.polygons: poly.use_smooth=True
 if not any(mod.type=='BEVEL' for mod in o.modifiers):
  mod=o.modifiers.new('Natural edge bevel','BEVEL'); mod.width=.035 if o.dimensions.z>3 else .018; mod.segments=2; mod.limit_method='ANGLE'; mod.angle_limit=radians(25)
cam=s.camera; cam.data.lens=47; cam.data.dof.use_dof=True; cam.data.dof.focus_distance=14.; cam.data.dof.aperture_fstop=4.8; cam.data.dof.aperture_blades=7
lights=[x for x in s.objects if x.type=='LIGHT']
if len(lights)>=3:
 lights[0].data.color=(0.60,0.36,1.0); lights[0].data.energy=1350; lights[1].data.color=(0.18,0.38,1.0); lights[1].data.energy=900; lights[2].data.color=(1.0,0.22,0.55); lights[2].data.energy=600
s.render.filepath='C:/Users/Admin/饰品图片/水晶手串独立站/bg/universe-cycles-agx.png'; bpy.ops.wm.save_as_mainfile(filepath='C:/Users/Admin/饰品图片/水晶手串独立站/tools/blender-universe-cycles-agx.blend'); bpy.ops.render.render(write_still=True)

