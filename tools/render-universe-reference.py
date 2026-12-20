import bpy, math, random
from mathutils import Vector
random.seed(1406)
# reset
bpy.ops.object.select_all(action='SELECT')
bpy.ops.object.delete(use_global=False)
for d in (bpy.data.materials, bpy.data.cameras, bpy.data.lights):
    pass
s=bpy.context.scene
s.render.engine='CYCLES'
s.cycles.samples=28
s.cycles.use_denoising=True
s.cycles.max_bounces=8
s.cycles.diffuse_bounces=2
s.cycles.glossy_bounces=4
s.cycles.transmission_bounces=8
s.render.resolution_x=720
s.render.resolution_y=1280
s.render.resolution_percentage=100
s.render.image_settings.file_format='PNG'
s.render.film_transparent=False
s.view_settings.view_transform='AgX'
s.view_settings.look='AgX - Medium High Contrast'
s.view_settings.exposure=-0.55
s.view_settings.gamma=1.0
# world, deep indigo haze
w=s.world or bpy.data.worlds.new('Crystal Universe World'); s.world=w; w.use_nodes=True
nt=w.node_tree; nt.nodes.clear()
out=nt.nodes.new('ShaderNodeOutputWorld'); bg=nt.nodes.new('ShaderNodeBackground'); bg.inputs['Color'].default_value=(0.0015,0.001,0.008,1); bg.inputs['Strength'].default_value=.06
vol=nt.nodes.new('ShaderNodeVolumePrincipled'); vol.inputs['Color'].default_value=(0.055,0.035,0.16,1); vol.inputs['Density'].default_value=.006; vol.inputs['Anisotropy'].default_value=.28
nt.links.new(bg.outputs['Background'],out.inputs['Surface']); nt.links.new(vol.outputs['Volume'],out.inputs['Volume'])
# helpers
def inp(node,key,val):
    if key in node.inputs: node.inputs[key].default_value=val

def nebula_mat(name,seed):
    m=bpy.data.materials.new(name); m.use_nodes=True; n=m.node_tree.nodes; l=m.node_tree.links; n.clear()
    o=n.new('ShaderNodeOutputMaterial'); em=n.new('ShaderNodeEmission'); tex=n.new('ShaderNodeTexNoise'); tex.inputs['Scale'].default_value=1.35; tex.inputs['Detail'].default_value=5.5; tex.inputs['Roughness'].default_value=.72; tex.inputs['Distortion'].default_value=.32
    ramp=n.new('ShaderNodeValToRGB'); ramp.color_ramp.elements.remove(ramp.color_ramp.elements[1]); e0=ramp.color_ramp.elements[0]; e0.position=.16; e0.color=(.001,.002,.018,1); e1=ramp.color_ramp.elements.new(.38); e1.color=(.012,.025,.11,1); e2=ramp.color_ramp.elements.new(.60); e2.color=(.055,.03,.20,1); e3=ramp.color_ramp.elements.new(.78); e3.color=(.16,.045,.30,1); e4=ramp.color_ramp.elements.new(.91); e4.color=(.035,.10,.26,1)
    coord=n.new('ShaderNodeTexCoord'); mapping=n.new('ShaderNodeMapping'); mapping.inputs['Scale'].default_value=(.48,1.8,1.0); l.new(coord.outputs['Generated'],mapping.inputs['Vector']); l.new(mapping.outputs['Vector'],tex.inputs['Vector']); l.new(tex.outputs['Fac'],ramp.inputs['Fac']); l.new(ramp.outputs['Color'],em.inputs['Color']); inp(em,'Strength',.75); l.new(em.outputs['Emission'],o.inputs['Surface']); return m
# large back plane with cloud-like nebula
bpy.ops.mesh.primitive_plane_add(size=2, location=(0,0,-5.5)); plane=bpy.context.object; plane.name='Reference nebula'; plane.scale=(6.2,10.8,1); plane.data.materials.append(nebula_mat('Blue violet star cloud',19))
# secondary diagonal nebula veil
m2=nebula_mat('Violet mist veil',31); bpy.ops.mesh.primitive_plane_add(size=2, location=(-2.0,1.5,-4.7), rotation=(0,0,math.radians(-18))); veil=bpy.context.object; veil.name='Soft violet fog'; veil.scale=(4.5,8.5,1); veil.data.materials.append(m2)
# planet material
def planet_mat(name,cols,scale=2.2):
    m=bpy.data.materials.new(name); m.use_nodes=True; n=m.node_tree.nodes; l=m.node_tree.links; n.clear(); o=n.new('ShaderNodeOutputMaterial'); p=n.new('ShaderNodeBsdfPrincipled'); tex=n.new('ShaderNodeTexNoise'); tex.inputs['Scale'].default_value=scale; tex.inputs['Detail'].default_value=5.4; tex.inputs['Roughness'].default_value=.68; tex.inputs['Distortion'].default_value=.25
    ramp=n.new('ShaderNodeValToRGB'); cr=ramp.color_ramp; cr.elements[0].color=(*cols[0],1); cr.elements[1].color=(*cols[-1],1)
    for i,c in enumerate(cols[1:-1]): e=cr.elements.new((i+1)/(len(cols)-1)); e.color=(*c,1)
    bump=n.new('ShaderNodeBump'); bump.inputs['Strength'].default_value=.12; bump.inputs['Distance'].default_value=.08
    l.new(tex.outputs['Fac'],ramp.inputs['Fac']); l.new(ramp.outputs['Color'],p.inputs['Base Color']); l.new(tex.outputs['Fac'],bump.inputs['Height']); l.new(bump.outputs['Normal'],p.inputs['Normal']); l.new(p.outputs['BSDF'],o.inputs['Surface'])
    inp(p,'Roughness',.18); inp(p,'IOR',1.54); inp(p,'Transmission Weight',.58); inp(p,'Coat Weight',.42); inp(p,'Coat Roughness',.05); inp(p,'Emission Color',(*cols[1],1)); inp(p,'Emission Strength',.035)
    return m
mats=[planet_mat('Aurora glass',[(.02,.16,.25),(.07,.55,.58),(.32,.08,.42)]),planet_mat('Lilac glass',[(.08,.03,.22),(.40,.16,.55),(.78,.68,.95)]),planet_mat('Honey glass',[(.18,.06,.015),(.75,.35,.08),(.98,.75,.30)]),planet_mat('Rose glass',[(.17,.02,.15),(.72,.18,.42),(.95,.60,.78)])]
# ring material
ringm=bpy.data.materials.new('Pearl dust ring'); ringm.use_nodes=True; rp=next(n for n in ringm.node_tree.nodes if n.bl_idname=='ShaderNodeBsdfPrincipled'); inp(rp,'Base Color',(0.55,.45,.75,1)); inp(rp,'Emission Color',(0.62,.45,1,1)); inp(rp,'Emission Strength',1.3); inp(rp,'Roughness',.24); inp(rp,'Metallic',.12)
# main translucent planets positioned like reference
planets=[(-2.8,2.4,1.45,0), (2.1,2.75,1.20,1), (-.2,.25,1.60,0), (2.8,-1.0,.62,3), (-2.4,-1.5,.78,1), (.8,-3.0,.72,2), (-3.0,-3.65,.42,0),(2.8,-4.2,1.05,1),(-.6,4.0,.45,3)]
for i,(x,y,r,mi) in enumerate(planets):
    z=-.6+(i%3)*.65
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=4,radius=r,location=(x,y,z)); o=bpy.context.object; o.name='Crystal planet %02d'%i; o.data.materials.append(mats[mi])
    for poly in o.data.polygons: poly.use_smooth=True
    if i in (0,2,7):
        bpy.ops.mesh.primitive_torus_add(major_radius=r*1.35,minor_radius=.018,major_segments=96,minor_segments=8,location=(x,y,z),rotation=(math.radians(68+i*4),math.radians(8),math.radians(18)))
        tor=bpy.context.object; tor.name='Dust ring %02d'%i; tor.data.materials.append(ringm)
# stars shared material
sm=bpy.data.materials.new('Star glint'); sm.use_nodes=True; sp=next(n for n in sm.node_tree.nodes if n.bl_idname=='ShaderNodeBsdfPrincipled'); inp(sp,'Base Color',(1,.90,.98,1)); inp(sp,'Emission Color',(1,.72,.95,1)); inp(sp,'Emission Strength',8.0); inp(sp,'Roughness',.2)
for i in range(260):
    x=random.uniform(-5.3,5.3); y=random.uniform(-7.3,7.3); z=random.uniform(-2.8,-.4); r=random.choice([.006,.008,.012,.018,.028])
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1,radius=r,location=(x,y,z)); bpy.context.object.name='Star %03d'%i; bpy.context.object.data.materials.append(sm)
# a few stronger cross glints
for x,y in [(-3.9,3.8),(3.8,3.3),(-4.1,-.4),(3.9,-2.5),(.1,5.2)]:
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2,radius=.035,location=(x,y,-.15)); bpy.context.object.data.materials.append(sm)
# area lights to create real glass highlights
for name,loc,color,energy,size in [('Blue key',(-4,5,5),(.24,.42,1.0),900,5.0),('Violet fill',(4,1,4),(.68,.25,1.0),700,4.0),('Rose rim',(-3,-4,2),(1.0,.16,.42),500,3.0)]:
    data=bpy.data.lights.new(name,'AREA'); data.energy=energy; data.color=color; data.shape='DISK'; data.size=size; ob=bpy.data.objects.new(name,data); s.collection.objects.link(ob); ob.location=loc; direction=Vector((0,0,0))-ob.location; ob.rotation_euler=direction.to_track_quat('-Z','Y').to_euler()
# camera
camd=bpy.data.cameras.new('Reference camera'); cam=bpy.data.objects.new('Reference camera',camd); s.collection.objects.link(cam); s.camera=cam; cam.location=(0,0,15); camd.lens=48; camd.sensor_width=36; camd.dof.use_dof=True; camd.dof.focus_distance=15; camd.dof.aperture_fstop=3.8; camd.dof.aperture_blades=7
# camera looks down -Z by default
# compositing glow omitted for Blender 5 headless compatibility
s.render.filepath='C:/Users/Admin/饰品图片/水晶手串独立站/bg/universe-reference-cycles.png'
bpy.ops.wm.save_as_mainfile(filepath='C:/Users/Admin/饰品图片/水晶手串独立站/tools/blender-universe-reference-cycles.blend')
bpy.ops.render.render(write_still=True)

