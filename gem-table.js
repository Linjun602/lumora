// The studio on the other side of the geode. All measurements are in table space.
import { THREE as T } from './scene-kit.js?v=5';

// The shader palette describes the reference under soft, high-key light.
// Convert to linear before letting the renderer handle its output colour space.
const output = `
  gl_FragColor=sRGBTransferEOTF(vec4(clamp(col,0.,1.),alpha));
  #include <colorspace_fragment>
`;

const glassVertex = `
  varying vec3 localN, viewN, toEye;
  void main(){
    vec4 p=modelViewMatrix*vec4(position,1.);
    localN=normal;
    viewN=normalMatrix*normal;
    toEye=-p.xyz;
    gl_Position=projectionMatrix*p;
  }
`;
const glassFragment = `
  uniform float opacity;
  uniform vec3 absorption;
  uniform vec3 bore;
  uniform sampler2D inclusion;
  varying vec3 localN, viewN, toEye;

  float bell(float v){return exp(-v*v);}
  float strip(vec2 uv,vec2 a,vec2 b,float w){
    vec2 l=b-a;
    vec2 d=uv-a-l*clamp(dot(uv-a,l)/dot(l,l),0.,1.);
    return bell(length(d)/w);
  }
  void main(){
    vec3 n=normalize(viewN), v=normalize(toEye);
    float facing=clamp(dot(n,v),0.,1.);
    // Snell at entry and exit of a unit sphere, quartz IOR 1.54.
    vec3 inside=refract(-v,n,1./1.54);
    float chord=-2.*dot(inside,n);
    vec3 farN=normalize(n+inside*chord);
    vec3 transmitted=refract(inside,-farN,1.54);
    vec3 reflection=reflect(-v,n);
    float fr=.045+.955*pow(1.-facing,5.);
    vec3 local=normalize(localN);
    vec3 mid=n+inside*chord*.55;
    vec2 uv=vec2(dot(local,vec3(.71,.7,0.)),local.z)*.35+.5;
    float cloud=texture2D(inclusion,uv+mid.xy*.16).r;
    float facet=texture2D(inclusion,uv*1.41+farN.yz*.30).r;
    float amethyst=smoothstep(.22,.47,absorption.x);
    float haze=clamp((cloud*.75+facet*.5)*(1.+amethyst),.0,1.);
    float opticalLength=chord*(.9+.08*transmitted.y-.24*haze);
    vec3 col=exp(-absorption*opticalLength)*vec3(.94,.91,.995);
    col+=.037*reflection.y+(.16*haze+.06)*(1.-col);
    float rim=1.-facing;
    col=mix(col,vec3(.95,.83,1.),rim*rim*.48+fr*.36);
    col+=vec3(.11,.076,.085)*bell((n.y+.78)/.2);
    // Opposite opening of the drill, and the faint thread visible through clear beads.
    vec3 ax=normalize(bore);
    vec3 ortho=cross(inside,ax);
    float thickness=abs(dot(n,normalize(ortho)));
    float hole=length(n-ax*dot(n,ax));
    col*=1.-.13*bell(thickness/.093)*smoothstep(.42,.90,col.r);
    col*=1.-.23*(1.-smoothstep(.18,.24,hole));
    col+=vec3(.05,.12,.17)*bell((hole-.265)/.043);
    // Internal fractures refract with the view and rotate with each bead.
    vec2 q=local.xy*5.+local.z*1.6+mid.xy*1.2;
    float branches=texture2D(inclusion,uv*2.71-mid.zx*.22).g;
    float fissure=sin(q.x*1.7+sin(q.y*1.16)+2.4*facet)+sin(q.y+cloud*.98+branches*1.12);
    float glint=bell(fissure/.12)*smoothstep(.2,.8,facet+.12+amethyst*.38);
    glint+=amethyst*.67*bell((cloud-.38)/.05);
    col+=.14*(cloud-facet)*vec3(.88,1.,.76);
    col+=glint*vec3(.17,.18,.17);
    // Two area lights and a curved strip in the reflection.
    vec2 p=n.xy-(v.xy*.63);
    float key=length((p-vec2(-.26,.39))*vec2(.85,1.));
    float tintFactor=.46+.44*amethyst;
    float bounce=length(p-vec2(-.29,-.15));
    col+=vec3(.99,.97,1.)*tintFactor*(.60*bell(key/.119)+.14*bell(key/.25)+.38*bell(bounce/.103));
    float softbox=strip(p,vec2(-.31,-.14),vec2(.04,-.42),.064)+strip(p,vec2(.05,-.42),vec2(.42,.49),.032);
    softbox+=.8*strip(p,vec2(-.81,.20),vec2(-.25,.17),.033);
    float arc=bell((length(p-vec2(.06,.08))-.63)/.026)*smoothstep(.25,.55,-p.x);
    col+=vec3(.225,.235,.215)*tintFactor*min(softbox+.55*arc,1.);
    float alpha=opacity;
    ${output}
  }
`;

function mineral(id) {
  // Optical attenuation per unit of path in the three preview materials.
  return id === 'amu' ? new T.Vector3(.565,1.21,.214)
    : id === 'lv' ? new T.Vector3(.158,.278,.141)
    : new T.Vector3(.184,.158,.149);
}

function glass(mesh, id) {
  const prior=mesh.material;
  const mat=new T.ShaderMaterial({
    uniforms: { opacity: {value:prior.opacity}, absorption:{value:mineral(id)},
      inclusion:{value:prior.map}, bore:{value:new T.Vector3()} },
    vertexShader:glassVertex, fragmentShader:glassFragment,
    transparent:prior.transparent, opacity:prior.opacity
  });
  mat.map=prior.map;
  mesh.material=mat;
  prior.dispose();
}

// Full-screen silk, with folds foreshortening as the camera rises.
function silk(table) {
  const mat=new T.ShaderMaterial({
    uniforms:{ overhead:{value:0} },depthWrite:false,depthTest:false,
    vertexShader:`
      varying vec2 st;
      void main(){st=uv; gl_Position=vec4(position.xy,1.,1.);}
    `,
    fragmentShader:`
      varying vec2 st;
      uniform float overhead;
      void main(){
        float x=st.x,y=1.-st.y;
        float u=mix(y*1.65-.38*x,.68*y-.74*x,overhead);
        u+=.018*sin(6.*x-4.*y)+.04*cos(3.2*y+x);
        float folds=sin(17.*u)+.67*sin(29.*u-1.6)+.42*cos(62.*u);
        float softness=exp(-pow(abs(y-.19)*4.5,2.));
        vec3 col=mix(vec3(.728,.635,.835),vec3(.889,.823,.859),y+.22*x);
        col+=vec3(.045,.037,.021)*(folds*softness*(1.-overhead*.79)+.7*sin(u*8.46));
        col+=.016*cos(8.*y+4.*x-1.2);
        col+=.007*(fract(sin(dot(gl_FragCoord.xy,vec2(34.15,81.29)))*1129.12)-.5);
        float alpha=1.;
        ${output}
      }
    `
  });
  const sky=new T.Mesh(new T.PlaneGeometry(2,2),mat);
  sky.frustumCulled=false; sky.renderOrder=-10; table.add(sky);
  return mat.uniforms.overhead;
}

function porcelain(plate,rimGold,mark) {
  const prior=plate.material;
  const mat=new T.ShaderMaterial({
    side:T.DoubleSide,transparent:true,opacity:prior.opacity,
    uniforms:{opacity:{value:prior.opacity},flecks:{value:prior.map}},
    vertexShader:`
      varying vec2 coord;
      void main(){
        coord=position.xz/3.;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }
    `,
    fragmentShader:`
      varying vec2 coord;
      uniform sampler2D flecks;
      uniform float opacity;
      float bell(float v){return exp(-v*v);}
      void main(){
        float r=length(coord);
        vec3 col=vec3(.906,.892,.873);
        float dust=1.-texture2D(flecks,coord*.5+.5).g;
        col-=dust*.35;
        col+=.017*coord.y;
        col-=.033*bell((r-.895)/.038);
        col+=.061*bell((r-.966)/.027);
        col-=.127*smoothstep(.988,1.005,r);
        float alpha=opacity;
        ${output}
      }
    `
  });
  mat.map=prior.map;
  plate.material=mat; prior.dispose(); plate.receiveShadow=false;
  rimGold.material.color.set('#ae936e'); rimGold.material.roughness=.46;
  rimGold.material.metalness=.26;
  mark.material.toneMapped=false;
  mark.scale.set(.69,.69,1);
  mark.rotation.z=0;
  const c=mark.material.map.image,x=c.getContext('2d');
  x.clearRect(0,0,c.width,c.height);
  x.font='italic 116px Georgia, serif'; x.textBaseline='middle'; x.textAlign='center';
  x.fillStyle='#885d46'; x.fillText('OMGem!',c.width/2,c.height/2+8);
  mark.material.map.needsUpdate=true;
}

// A wide penumbra under the dish and separate soft contact shadows and
// coloured caustics beneath the rolling beads, in a single instanced draw.
function contactShadows(table,count) {
  const geo=new T.PlaneGeometry(2,2);
  const material=new T.ShaderMaterial({
    uniforms:{opacity:{value:0}},transparent:true,depthWrite:false,
    vertexShader:`
      varying vec2 p;
      varying vec3 tint;
      void main(){
        p=position.xy; tint=instanceColor;
        gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);
      }
    `,
    fragmentShader:`
      varying vec2 p;
      varying vec3 tint;
      uniform float opacity;
      void main(){
        float r=length(p);
        vec3 col=vec3(.36,.15,.34);
        float alpha;
        if(tint.r<.01){
          alpha=.41*(1.-smoothstep(.51,.96,r));
        }else{
          float s=dot(p,p);
          float caustic=exp(-24.*dot(p-vec2(.19,-.12),p-vec2(.19,-.12)));
          alpha=.32*exp(-6.2*s)+.33*exp(-31.*s)+.19*caustic;
          col=mix(col,tint,caustic*.93);
        }
        alpha*=opacity;
        ${output}
      }
    `
  });
  const mesh=new T.InstancedMesh(geo,material,count+1);
  mesh.renderOrder=1; mesh.frustumCulled=false;
  const dummy=new T.Object3D();
  const amethyst=new T.Color(.49,.08,.91),lavender=new T.Color(.62,.44,.77),quartz=new T.Color(.65,.66,.72);
  dummy.rotation.x=-Math.PI/2;
  dummy.position.set(-.04,-.084,.25);
  dummy.scale.set(2.73,2.73,1);dummy.updateMatrix();
  mesh.setMatrixAt(0,dummy.matrix); mesh.setColorAt(0,new T.Color(0,0,0));
  table.add(mesh);
  return (tray,opacity)=>{
    material.uniforms.opacity.value=opacity;
    tray.forEach(({mesh:bead},i)=>{
      const h=Math.max(0,bead.position.y-.21), s=bead.visible ? .46+h*.32 : 0;
      dummy.position.set(bead.position.x+.028,.003,bead.position.z+.055);
      dummy.scale.set(s,s,1); dummy.updateMatrix();
      mesh.setMatrixAt(i+1,dummy.matrix);
      const filter=bead.material.uniforms.absorption.value;
      mesh.setColorAt(i+1,filter.x>.3 ? amethyst : filter.y>.2 ? lavender : quartz);
    });
    mesh.instanceMatrix.needsUpdate=true; mesh.instanceColor.needsUpdate=true;
  };
}

export function finishTable({table,plate,rimGold,mark,tray,heroSkin,om}) {
  const overhead=silk(table), contact=contactShadows(table,tray.length);
  porcelain(plate,rimGold,mark);
  // Match regenerated beads (e.g. after changing diameter) on first appearance.
  function prepare(mesh,id) {
    mesh.castShadow=false;
    glass(mesh,id);
  }
  prepare(heroSkin,'amu');
  // The porous shell and the cave sphere have different tessellation.
  // Composite back to front without letting their near-coplanar facets clip.
  heroSkin.parent.material.depthWrite=false;
  heroSkin.renderOrder=2;
  for(const light of table.children) if(light.isLight) light.castShadow=false;
  const axis=new T.Vector3();
  function update(mesh,cam) {
    const m=mesh.material, u=m.uniforms;
    u.opacity.value=m.opacity; u.inclusion.value=m.map;
    axis.set(-mesh.position.z,0,mesh.position.x);
    if(axis.lengthSq()<.001)axis.set(1,0,.2);
    u.bore.value.copy(axis).normalize().transformDirection(cam.matrixWorldInverse);
  }
  return (phase,t,cam)=>{
    cam.updateMatrixWorld();
    overhead.value=T.MathUtils.smoothstep(cam.matrixWorld.elements[9],.46,1);
    plate.material.uniforms.opacity.value=plate.material.opacity;
    heroSkin.parent.material.visible=heroSkin.material.opacity<1;
    update(heroSkin,cam);
    for(const {mesh,id} of tray) {
      if(!mesh.material.uniforms?.bore) prepare(mesh,om.bead(id).m);
      update(mesh,cam);
    }
    contact(tray,plate.material.opacity);
  };
}
