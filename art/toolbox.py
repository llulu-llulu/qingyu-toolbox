import bpy as b, math as m
from mathutils import Vector
from math import sin, cos, pi, radians as rad
import os
b.ops.object.select_all(action='SELECT')
b.ops.object.delete(use_global=False)
scene=b.context.scene
scene.render.engine='CYCLES'
scene.cycles.samples=int(os.getenv('SAMPLES','72'))
scene.cycles.use_denoising=False
scene.cycles.max_bounces=6
scene.cycles.transparent_max_bounces=8
scene.cycles.use_adaptive_sampling=True
scene.render.resolution_x=1560
scene.render.resolution_y=850
scene.render.resolution_percentage=int(os.getenv('SIZE','70'))
scene.render.film_transparent=True
scene.render.image_settings.file_format='WEBP'
scene.render.image_settings.quality=95
scene.render.image_settings.color_mode='RGBA'
scene.render.filepath=os.getenv('OUT',os.path.abspath('public/toolbox.webp'))
scene.view_settings.view_transform='AgX'
scene.view_settings.look='AgX - Medium High Contrast'
scene.world.use_nodes=True
world=scene.world.node_tree.nodes['Background']
world.inputs[0].default_value=(.67,.78,1,1)
world.inputs[1].default_value=.86

def mat(name,color,metal=0,rough=.32,coat=.18):
    color=tuple((int(color[k:k+2],16)/255)**2.2 for k in [0,2,4])
    material=b.data.materials.new(name)
    material.use_nodes=True
    bs=material.node_tree.nodes.get('Principled BSDF')
    bs.inputs['Base Color'].default_value=(*color,1)
    bs.inputs['Roughness'].default_value=rough
    bs.inputs['Metallic'].default_value=metal
    bs.inputs['Coat Weight'].default_value=coat
    bs.inputs['Coat Roughness'].default_value=.29
    return material
blue=mat('cornflower','0547F7',.14,.27)
edge=mat('rim','125AF9',.14,.24)
cobalt=mat('cobalt','0434BB',.12,.3)
ink=mat('ink','1E368C')
paper=mat('white','FFFFFF',.12,.25)
silver=mat('silver','E3EEFF',.55,.26)
lilac=mat('lavender','8640FF',.1,.25)
pink=mat('rose','FF5887',0,.26)
gold=mat('gold','FF9A02',.16,.31)
syrup=mat('orange','D2580B')
sky=mat('sky','459AFF',.15,.25)
aqua=mat('aqua','25D7D9')
def obj(o,loc,material=None,width=0,parent=None,rot=(0,0,0)):
    o.parent=parent
    o.location=loc
    o.rotation_euler=tuple(map(rad,rot))
    if material: o.data.materials.append(material)
    if width>0:
        mod=o.modifiers.new('edge','BEVEL')
        mod.width=width
        mod.segments=6
        mod.harden_normals=True
        mod=o.modifiers.new('normals','WEIGHTED_NORMAL')
        mod.keep_sharp=True
    return o
def group(loc,rot):
    ob=b.data.objects.new('tool',None)
    b.context.collection.objects.link(ob)
    return obj(ob,loc,rot=rot)
def box(loc,dims,material,width=0,parent=None,rot=(0,0,0)):
    b.ops.mesh.primitive_cube_add()
    o=b.context.object
    o.dimensions=dims
    b.ops.object.transform_apply(location=False,rotation=False,scale=True)
    return obj(o,loc,material,width,parent,rot)
def ball(loc,r,material,parent=None):
    b.ops.mesh.primitive_uv_sphere_add(radius=r,segments=64,ring_count=32)
    b.ops.object.shade_smooth()
    return obj(b.context.object,loc,material,0,parent)
def extrude(shape,d,loc,material,width,parent=None):
    n=len(shape)
    verts=[(x,y,z) for y in [-d/2,d/2] for (x,z) in shape]
    faces=[list(range(n)),list(range(2*n-1,n-1,-1))]+[((i+1)%n,i,i+n,(i+1)%n+n) for i in range(n)]
    mesh=b.data.meshes.new('mesh')
    mesh.from_pydata(verts,[],faces)
    ob=b.data.objects.new('mesh',mesh)
    b.context.collection.objects.link(ob)
    return obj(ob,loc,material,width,parent)
def roundrect(w,d,r,z):
    return [(x+(cos(t*pi/2+j*pi/16)*r),y+(sin(t*pi/2+j*pi/16)*r),z) for t,(x,y) in enumerate([(w/2-r,d/2-r),(-w/2+r,d/2-r),(-w/2+r,-d/2+r),(w/2-r,-d/2+r)]) for j in range(9)]
def shell(w,d,r,z1,z2,thick,material,bevel):
    loops=[roundrect(w,d,r,z1),roundrect(w,d,r,z2),roundrect(w-2*thick,d-2*thick,r-thick,z2),roundrect(w-2*thick,d-2*thick,r-thick,z1)]
    mesh=b.data.meshes.new('shell')
    n=len(loops[0])
    mesh.from_pydata(sum(loops,[]),[],[(t*n+j,t*n+(j+1)%n,(t+1)%4*n+(j+1)%n,(t+1)%4*n+j) for j in range(n) for t in range(4)])
    o=b.data.objects.new('case',mesh)
    b.context.collection.objects.link(o)
    obj(o,(0,0,0),material,bevel)
shell(3.72,1.96,.33,0,1.26,.22,blue,.085)
box((0,0,.14),(3.57,1.83,.24),cobalt,.11)
shell(3.81,2.06,.37,1.14,1.39,.23,edge,.075)
shell(3.69,1.95,.32,1.095,1.18,.16,cobalt,.02)
# Latches
for x in [-1.12,1.12]:
    box((x,-1.026,1.08),(.42,.13,.53),cobalt,.056)
    box((x,-1.09,1.115),(.34,.135,.45),silver,.06)
    box((x,-1.132,1.12),(.36,.12,.32),paper,.05)
# front inset handle
box((0,-.993,.67),(1.02,.10,.31),cobalt,.049)
box((0,-1.04,.68),(.84,.12,.18),paper,.055)
box((1.853,0,.747),(.06,.76,.22),cobalt,.029)
# wrench
wrench=group((-.86,.14,1.01),(-6,-30,8))
shape=[(-.21,-.55),(.21,-.55),(.21,1.22)]
shape+=[(.61*cos(rad(t)),1.82+.61*sin(rad(t))) for t in range(-66,62,4)]
shape += [(.288,1.78),(.16,1.66),(-.16,1.66),(-.288,1.78)]
shape += [(.61*cos(rad(t)),1.82+.61*sin(rad(t))) for t in range(120,248,4)]
shape += [(-.21,1.22)]
extrude(shape,.34,(0,0,0),silver,.055,wrench)
box((0,-.166,.64),(.18,.038,1.12),paper,.018,wrench)
# ruler
ruler=group((.77,.31,1),(-10,21,8))
box((0,0,1.08),(.78,.23,2.87),gold,.096,ruler)
for i in range(14):
    w=.26 if i%4==0 else .14
    box((.38-w/2,-.116,2.28-i*.155),(w,.018,.039),syrup,.008,ruler)
# code tile
tile=group((.038,-.34,1.94),(6,8,6))
box((0,0,0),(1.54,.38,1.32),lilac,.18,tile)
def chevron(sign):
    s=sign
    for z,t in [(.099,-49*s),(-.099,49*s)]:
        box((.396*s,-.21,z),(.127,.12,.368),paper,.055,tile,(0,t,0))
chevron(1)
chevron(-1)
box((0,-.21,0),(.128,.12,.67),paper,.054,tile,(0,17,0))
# pencil
pencil=group((-.96,-.50,1.15),(2,-24,15))
box((0,0,.34),(.29,.28,1.07),pink,.081,pencil)
box((0,0,.86),(.295,.29,.16),silver,.044,pencil)
box((0,0,1.0),(.278,.27,.2),pink,.058,pencil)
# decorative shapes
box((-3.23,.2,1.53),(.52,.52,.52),sky,.096,None,(14,18,-18))
ball((-2.67,-.52,.64),.17,gold)
ball((2.84,.35,2.96),.21,sky)
b.ops.mesh.primitive_torus_add(major_radius=.305,minor_radius=.123,major_segments=64,minor_segments=28)
b.ops.object.shade_smooth()
obj(b.context.object,(3.35,-.13,1.46),lilac,0,None,(61,4,-21))
def aim(o,to=(0,0,1.5)):
    o.rotation_euler=(Vector(to)-o.location).to_track_quat('-Z','Y').to_euler()
def light(loc,power,size,color=(1,1,1)):
    b.ops.object.light_add(type='AREA',location=loc)
    lamp=b.context.object
    lamp.data.energy=power
    lamp.data.shape='DISK'
    lamp.data.size=size
    lamp.data.color=color
    aim(lamp)
light((-4,-4,7),580,4.7,(1,.94,.90))
light((5,-4,4),285,5,(.67,.78,1))
light((.9,4.7,6),720,3)
b.ops.object.camera_add(location=(5.15,-11,6.62))
camera=b.context.object
aim(camera,(0,0,1.53))
camera.data.type='ORTHO'
camera.data.ortho_scale=8.25
scene.camera=camera
b.ops.render.render(write_still=True)
