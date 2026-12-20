import bpy, math, random
from mathutils import Vector
# Clean scene
bpy.ops.object.select_all(action='SELECT'); bpy.ops.object.delete(use_global=False)
scene=bpy.context.scene
scene.render.engine='CYCLES'; scene.cycles.samples=48; scene.cycles.use_denoising=True; scene.cycles.max_bounces=7; scene.cycles.diffuse_bounces=2; scene.cycles.glossy_bounces=4; scene.cycles.transmission_bounces=8
scene.render.resolution_x=720; scene.render.resolution_y=1280; scene.render.resolution_percentage=100; scene.render.image_settings.file_format='PNG'; scene.render.film_transparent=False
scene.view_settings.view_transform='AgX'; scene.view_settings.look='AgX - Medium High Contrast'; scene.view_settings.exposure=-.45; scene.view_settings.gamma=1.0
# deep navy world
world=bpy.data.worlds.new('Deep Blue Nebula World'); scene.world=world; world.use_nodes=True; wn=world.node_tree.nodes; wl=world.node_tree.links; wn.clear(); wo=wn.new('ShaderNodeOutputWorld'); wb=wn.new('ShaderNodeBackground'); wb.inputs['Color'].default_value=(.0007,.0015,.012,1); wb.inputs['Strength'].default_value=.035; wl.new(wb.outputs['Background'],wo.inputs['Surface'])
# camera portrait composition
cd=bpy.data.cameras.new('Nebula Portrait Camera'); cam=bpy.data.objects.new('Nebula Portrait Camera',cd); scene.collection.objects.link(cam); scene.camera=cam; cam.location=(0,0,8.5); cam.rotation_euler=(0,0,0); cd.lens=52; cd.dof.use_dof=True; cd.dof.focus_distance=9.; cd.dof.aperture_fstop=6.3
# layered procedural nebula emission plane
def nebula_mat(name,scale,detail,color_stops,emission_strength):
 m=bpy.data.materials.new(name); m.use_nodes=True; n=m.node_tree.nodes; l=m.node_tree.links; n.clear(); out=n.new('ShaderNodeOutputMaterial'); p=n.new('ShaderNodeBsdfPrincipled'); p.inputs['Roughness'].default_value=1; p.inputs['Emission Strength'].default_value=emission_strength
 tex=n.new('ShaderNodeTexNoise'); tex.inputs['Scale'].default_value=scale; tex.inputs['Detail'].default_value=detail; tex.inputs['Roughness'].default_value=.76; tex.inputs['Distortion'].default_value=1.15
 ramp=n.new('ShaderNodeValToRGB'); cr=ramp.color_ramp; cr.elements.remove(cr.elements[1]); cr.elements[0].position=color_stops[0][0]; cr.elements[0].color=(*color_stops[0][1],1)
 for pos,col in color_stops[1:]: e=cr.elements.new(pos); e.color=(*col,1)
 l.new(tex.outputs['Fac'],ramp.inputs['Fac']); l.new(ramp.outputs['Color'],p.inputs['Base Color']); l.new(ramp.outputs['Color'],p.inputs['Emission Color']); l.new(p.outputs['BSDF'],out.inputs['Surface']); return m
stops=[(.0,(.0005,.001,.012)),(.25,(.002,.007,.045)),(.42,(.005,.025,.13)),(.57,(.02,.04,.22)),(.70,(.08,.025,.30)),(.84,(.23,.035,.40)),(1.,(.30,.08,.54))]
backmat=nebula_mat('Deep Blue Star Cloud',1.45,7.,stops,.82)
bpy.ops.mesh.primitive_plane_add(size=26,location=(0,0,-4.8)); back=bpy.context.object; back.name='Deep Blue Nebula Backdrop'; back.data.materials.append(backmat)
# a second low-contrast violet wisp layer
wispstops=[(.0,(.0002,.001,.008)),(.32,(.008,.012,.055)),(.53,(.045,.018,.18)),(.70,(.18,.025,.34)),(1.,(.48,.06,.58))]
wisp=nebula_mat('Violet Nebula Wisps',2.8,5.,wispstops,.52)
bpy.ops.mesh.primitive_plane_add(size=25,location=(.0,.0,-4.72)); wp=bpy.context.object; wp.name='Violet Wisps'; wp.scale=(1.04,.82,1); wp.data.materials.append(wisp)
# radial blue and violet lights for subtle volumetric depth
for name,loc,energy,color,size in [('Blue Nebula Key',(-2.5,2.4,2.6),120,(.08,.26,1),4.4),('Violet Nebula Fill',(2.4,-1.7,1.8),80,(.38,.05,1),3.6),('Blue Rim',(0,4,-.8),65,(.05,.35,1),3.2)]:
 ld=bpy.data.lights.new(name,'AREA'); ld.energy=energy; ld.color=color; ld.shape='DISK'; ld.size=size; o=bpy.data.objects.new(name,ld); scene.collection.objects.link(o); o.location=loc; o.rotation_euler=(Vector((0,0,-1))-o.location).to_track_quat('-Z','Y').to_euler()
# instanced star/dust particles
bpy.ops.mesh.primitive_uv_sphere_add(segments=16,ring_count=8,radius=1,location=(0,0,-20)); particle_mesh=bpy.context.object.data; bpy.data.objects.remove(bpy.context.object,do_unlink=True)
def emat(name,col,strength):
 m=bpy.data.materials.new(name); m.use_nodes=True; n=m.node_tree.nodes; n.clear(); o=n.new('ShaderNodeOutputMaterial'); e=n.new('ShaderNodeEmission'); e.inputs['Color'].default_value=(*col,1); e.inputs['Strength'].default_value=strength; m.node_tree.links.new(e.outputs['Emission'],o.inputs['Surface']); return m
star_mat=emat('White Blue Star Dust',(0.55,.76,1),4.2); warm_mat=emat('Violet Star Dust',(.52,.20,1),2.6); dust_mat=emat('Fine Blue Dust',(.08,.26,1),.8)
rng=random.Random(9261)
for i in range(520):
    z=rng.uniform(-3.2,2.8); x=rng.uniform(-5.3,5.3); y=rng.uniform(-8.2,8.2); o=bpy.data.objects.new('Star_%03d'%i,particle_mesh); scene.collection.objects.link(o); o.location=(x,y,z); s=rng.uniform(.004,.023)*(1.8 if rng.random()<.035 else 1); o.scale=(s,s,s); o.data.materials.append(warm_mat if i%19==0 else star_mat)
for i in range(250):
    z=rng.uniform(-4.0,1.2); x=rng.uniform(-5.,5.); y=rng.uniform(-8.,8.); o=bpy.data.objects.new('Dust_%03d'%i,particle_mesh); scene.collection.objects.link(o); o.location=(x,y,z); s=rng.uniform(.002,.009); o.scale=(s,s,s); o.data.materials.append(dust_mat)
# translucent glowing planets, kept small for the portrait background
def planet(name,loc,radius,base,glow):
 m=bpy.data.materials.new(name+' Crystal'); m.use_nodes=True; n=m.node_tree.nodes; l=m.node_tree.links; n.clear(); out=n.new('ShaderNodeOutputMaterial'); p=n.new('ShaderNodeBsdfPrincipled'); p.inputs['Base Color'].default_value=(*base,1); p.inputs['Roughness'].default_value=.09; p.inputs['IOR'].default_value=1.34; p.inputs['Transmission Weight'].default_value=.82; p.inputs['Coat Weight'].default_value=.35; p.inputs['Coat Roughness'].default_value=.06; p.inputs['Emission Color'].default_value=(*glow,1); p.inputs['Emission Strength'].default_value=.035
 noise=n.new('ShaderNodeTexNoise'); noise.inputs['Scale'].default_value=3.2; noise.inputs['Detail'].default_value=4.5; noise.inputs['Roughness'].default_value=.72; bump=n.new('ShaderNodeBump'); bump.inputs['Strength'].default_value=.10; bump.inputs['Distance'].default_value=.05; l.new(noise.outputs['Fac'],bump.inputs['Height']); l.new(bump.outputs['Normal'],p.inputs['Normal']); l.new(p.outputs['BSDF'],out.inputs['Surface'])
 bpy.ops.mesh.primitive_uv_sphere_add(segments=48,ring_count=28,radius=radius,location=loc); o=bpy.context.object; o.name=name; o.data.materials.append(m)
 for f in o.data.polygons:f.use_smooth=True
 # atmospheric shell, physically transparent
 sm=bpy.data.materials.new(name+' Halo'); sm.use_nodes=True; sn=sm.node_tree.nodes; sn.clear(); so=sn.new('ShaderNodeOutputMaterial'); sp=sn.new('ShaderNodeBsdfPrincipled'); sp.inputs['Base Color'].default_value=(*glow,1); sp.inputs['Roughness'].default_value=.03; sp.inputs['IOR'].default_value=1.25; sp.inputs['Transmission Weight'].default_value=.92; sp.inputs['Coat Weight'].default_value=.5; sp.inputs['Emission Color'].default_value=(*glow,1); sp.inputs['Emission Strength'].default_value=.045; sm.node_tree.links.new(sp.outputs['BSDF'],so.inputs['Surface'])
 bpy.ops.mesh.primitive_uv_sphere_add(segments=40,ring_count=24,radius=radius*1.04,location=loc); h=bpy.context.object; h.name=name+' Halo'; h.data.materials.append(sm)
 ld=bpy.data.lights.new(name+' Core','POINT'); ld.energy=6+radius*8; ld.color=glow; ld.shadow_soft_size=radius; lo=bpy.data.objects.new(name+' Core',ld); scene.collection.objects.link(lo); lo.location=loc
 return o
planet('Azure Crystal',(-.60,2.25,-1.05),.26,(.012,.07,.34),(.12,.48,1)); planet('Violet Crystal',(.70,.20,-1.25),.22,(.10,.012,.28),(.54,.18,1)); planet('Pearl Crystal',(-.42,-2.45,-1.75),.17,(.26,.14,.56),(.42,.70,1))
# delicate glowing orbital rings
ringmat=emat('Delicate Blue Orbit',(.20,.62,1),3.8)
for name,loc,r,rot in [('Azure Ring',(-.60,2.25,-1.05),.35,(math.radians(68),math.radians(-18),math.radians(12))),('Violet Ring',(.70,.20,-1.25),.29,(math.radians(66),math.radians(14),math.radians(-20)))]:
 bpy.ops.mesh.primitive_torus_add(major_radius=r,minor_radius=.0045,major_segments=128,minor_segments=6,location=loc,rotation=rot); o=bpy.context.object; o.name=name; o.data.materials.append(ringmat)
# Save and render both formats
scene.render.filepath='C:/Users/Admin/饰品图片/水晶手串独立站/bg/universe-nebula-portrait-cycles-agx.png'; bpy.ops.wm.save_as_mainfile(filepath='C:/Users/Admin/饰品图片/水晶手串独立站/tools/blender-universe-nebula-portrait-cycles-agx.blend'); bpy.ops.render.render(write_still=True)
scene.render.image_settings.file_format='WEBP'; scene.render.image_settings.color_mode='RGB'; scene.render.image_settings.quality=84; scene.render.filepath='C:/Users/Admin/饰品图片/水晶手串独立站/bg/universe-nebula-portrait-cycles-agx.webp'; bpy.ops.render.render(write_still=True)
