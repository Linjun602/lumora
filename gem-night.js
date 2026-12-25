// The night lake and the crystal corridor share a mirrored camera and a single colour pass.
// Shaders author display-referred colours; only the texture passed to the porcelain scene
// is converted back to linear light.
import { THREE as T, seeded, seg, lerp, disposeTree } from './scene-kit.js?v=4';

function grainMap() {
  const rand = seeded(5201), data = new Uint8Array(256 * 256 * 4);
  for (let i=0; i<data.length; ++i) data[i] = rand()*256;
  const t = new T.DataTexture(data,256,256);
  t.wrapS = t.wrapT = T.RepeatWrapping;
  t.minFilter = t.magFilter = T.LinearFilter;
  t.needsUpdate = true;
  return t;
}

const common = `
uniform sampler2D seedTex;
uniform float time, inside, focus, strike, theme;
uniform vec3 toneA, toneB, toneC;
float sat(float v){return clamp(v,0.,1.);}
float sq(float v){return v*v;}
float noise3(vec3 p){
  vec3 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
  vec2 q=i.xy+f.xy+vec2(37.,17.)*i.z;
  return mix(texture2D(seedTex,(q+.5)/256.).r,texture2D(seedTex,(q+vec2(37.5,17.5))/256.).r,f.z);
}
float silk(vec3 p){
  return .52*noise3(p)+.26*noise3(p*2.15+1.4)+.14*noise3(p*4.6)+.08*noise3(p*11.);
}
vec3 sky(vec3 d){
  float lilac=exp(-10.*sq(d.x+.13)-17.*sq(d.y-.068));
  float rose=exp(-10.*sq(d.x-.24)-22.*sq(d.y));
  vec3 lake=vec3(.035,.014,.078)+vec3(.49,.34,.7)*lilac+vec3(.25,.07,.155)*rose;
  float day=exp(-1.3*sq(d.x)-4.5*sq(d.y-.13));
  vec3 vault=vec3(.08,.049,.18)+vec3(.485,.37,.57)*day;
  vec3 base=mix(lake,vault,inside);
  if(theme>2.5) return vec3(.018,.009,.002)+toneB*(.28+.32*inside)+toneC*exp(-16.*sq(d.x+.12)-8.*sq(d.y-.08));
  if(theme>1.5) return vec3(.16,.018,.10)+toneB*(.28+.35*inside)+toneC*exp(-12.*sq(d.x-.18)-12.*sq(d.y+.03));
  if(theme>.5) return vec3(.002,.025,.05)+toneB*(.22+.42*inside)+toneC*exp(-18.*sq(d.x+.08)-5.*sq(d.y-.2));
  return base;
}
`;

// Planes of a hexagonal quartz prism with two pyramidal terminations.
// The outer mesh and the exit-ray intersections use the same vertices.
function cutQuartz(){
  const coords=[], planes=[], edge=[];
  const point=(i,y)=>new T.Vector3(Math.sin(i*Math.PI/3),y,Math.cos(i*Math.PI/3));
  function face(corners){
    let [a,b,c]=corners;
    let n=new T.Triangle(a,b,c).getNormal(new T.Vector3());
    if(n.dot(a)<0) { corners.reverse(); n.negate(); }
    planes.push(new T.Vector4(n.x,n.y,n.z,n.dot(a)));
    for(let i=0;i<corners.length;i++){
      coords.push(...corners[i].toArray(),...corners[(i+1)%corners.length].toArray(),
        ...corners.reduce((sum,v)=>sum.add(v),new T.Vector3()).divideScalar(corners.length).toArray());
      edge.push(0,0,1);
    }
  }
  for(let i=0;i<6;i++){
    const a=point(i,-1.34), b=point(i+1,-1.34), c=point(i+1,1.22), d=point(i,1.22);
    face([a,b,c,d]);
    face([d,c,new T.Vector3(.13,2.18,.05)]);
    face([a,b,new T.Vector3(-.12,-2.14,-.07)]);
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(coords,3));
  geo.setAttribute('edge',new T.Float32BufferAttribute(edge,1));
  geo.computeVertexNormals();
  return {geo,planes};
}

const prismVert=`
attribute float edge;
varying vec3 P,N,V;
varying float E;
void main(){
  E=edge; P=position; N=normal;
  vec3 wp=(modelMatrix*vec4(position,1.)).xyz;
  V=(wp-cameraPosition)*mat3(modelMatrix);
  gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.);
}`;

const prismFrag=common+`
uniform vec4 planes[18];
uniform mat3 orientation;
varying vec3 P,N,V;
varying float E;
float exitFace(vec3 p,vec3 ray,out vec3 outward){
  float l=100.; outward=vec3(0.,0.,1.);
  for(int i=0;i<18;i++){
    vec4 F=planes[i];
    float slope=dot(F.xyz,ray);
    if(slope>.0001){
      float t=(F.w-dot(p,F.xyz))/slope;
      if(t<l && t>.0001){l=t;outward=F.xyz;}
    }
  }
  return min(l,5.);
}
vec3 lamps(vec3 dir){
  vec3 r=orientation*dir;
  float band=exp(-32.*sq(r.y+.04));
  float side=exp(-110.*sq(abs(r.x)-.89));
  float box=exp(-26.*sq(r.y-.6)-6.*sq(r.x+.28));
  return .46*sky(r)+vec3(.96,.61,1.)*band+vec3(.91,.78,1.)*(side+box);
}
void main(){
  vec3 n=normalize(N), eye=normalize(V);
  vec3 ray=refract(eye,n,1./1.55), back;
  float l=exitFace(P,ray,back);
  vec3 end=P+l*ray, next=refract(ray,-back,1.55);
  float tir=1.-step(.01,length(next));
  vec3 bounce=reflect(ray,back), second;
  float l2=exitFace(end,bounce,second);
  vec3 twice=refract(bounce,-second,1.55);
  vec3 transmitted=mix(lamps(next),lamps(twice)*.62,tir);
  float thickness=l+tir*l2;
  vec3 absorption=exp(-thickness*vec3(.26,.65,.105));
  vec3 mid=P+ray*l*.57;
  float clouds=silk(mid*3.1)+.32*silk(end*5.);
  float bands=.5+.5*cos(8.*mid.y+1.6*mid.x+clouds*4.);
  vec3 core=mix(theme<.5?vec3(.41,.026,.81):toneB,theme<.5?vec3(1.,.67,1.):toneC,sat(.42*bands+clouds-.27));
  vec3 col=transmitted*absorption*.39+core*(.52+.22*bands)*(1.-.78*tir);
  col+=(theme<.5?vec3(.127,.023,.077):toneA*.34)*smoothstep(.15,.82,clouds)*(1.-tir);
  // Fine internal veils are sampled at different points on the refracted path.
  float fissure=abs(silk((P+.22*l*ray)*vec3(5.,3.,5.))-.48);
  float vein=(1.-smoothstep(.001,.018,fissure))*smoothstep(.50,.75,silk(mid*8.));
  col+=vec3(.64,.42,.67)*(vein+.5*smoothstep(.72,.88,silk(end*31.)));
  float fr=.055+.945*pow(1.-sat(dot(-eye,n)),5.);
  vec3 spec=lamps(reflect(eye,n));
  col=mix(col,spec,fr)+spec*.115;
  float crown=step(.16,abs(n.y));
  col+=crown*(.32+.52*abs(n.x))*vec3(.39,.27,.54)*(.5+.5*clouds);
  float e=1.-smoothstep(0.,.016+fwidth(E)*1.3,E);
  col+=vec3(1.,.8,.99)*e*(.21+.28*spec.r);
  gl_FragColor=vec4(col*vec3(.90,.98,.89),1.);
}`;

// Reuse a single low polygon mesh for the slanting columns, roof and shore.
const rockVert=`
varying vec3 localPos, world, norm;
varying float tint;
void main(){
  localPos=position;
  vec4 wp=instanceMatrix*vec4(position,1.);
  world=wp.xyz;
  mat3 m=mat3(instanceMatrix);
  norm=normalize(m*(normal/vec3(dot(m[0],m[0]),dot(m[1],m[1]),dot(m[2],m[2]))));
  tint=fract(12.74*instanceMatrix[3].x+6.127*instanceMatrix[3].z);
  gl_Position=projectionMatrix*viewMatrix*wp;
}`;

const rockFrag=common+`
varying vec3 localPos,world,norm;
varying float tint;
void main(){
  vec3 v=world-cameraPosition;
  float z=length(v);
  v/=z;
  vec3 n=normalize(norm),r=reflect(v,n),f=refract(v,n,.645);
  float up=sat(n.y*.8+.28);
  float path=abs(dot(v,n));
  float internal=abs(sin(dot(f.xz,localPos.zx)*2.1+.36*localPos.y+6.*tint));
  float sheen=pow(max(0.,1.-path),4.);
  float facet=.5+.5*sin(dot(n,vec3(21.3,17.8,14.2))+tint*2.);
  vec3 base=mix(theme<.5?vec3(.067,.029,.142):toneA*.3,theme<.5?vec3(.22,.088,.43):toneB,facet);
  base+=mix(vec3(.12,.01,.09),vec3(.005,.04,.22),tint)*internal;
  float cap=smoothstep(.04,.48,n.y);
  float lamp=exp(-15.*sq(r.y-.38)-4.*sq(r.x+.15));
  float stripe=exp(-165.*sq(r.x+.45))*smoothstep(-.8,.3,r.y);
  vec3 a=base*(.53+.66*up)+vec3(.67,.58,.91)*(lamp*.48+stripe*.29+sheen*.25);
  a+=vec3(.49,.46,.69)*cap*facet*facet;
  a+=vec3(.35,.05,.33)*smoothstep(.72,.95,tint)*internal*facet;
  a+=vec3(.36,.34,.6)*pow(internal,24.)*(.06+.19*facet);
  // Reflect the termination plane in the side facets of each column.
  float ax=localPos.y + (.21-abs(dot(localPos.xz,vec2(.73,.68)))) * (1.7+f.y) + dot(localPos.xz,f.xz);
  float vein=smoothstep(.02,.07,abs(ax-1.98));
  float tip=smoothstep(1.9,1.94,ax)*(1.-smoothstep(2.16,2.52,ax));
  a=mix(a,a.bgr*vec3(.55,.74,.98),.22*tip);
  a+=vec3(.39,.38,.54)*((1.-vein)*.20+tip*facet*.52);
  a+=vec3(.18,.22,.33)*(1.-smoothstep(.0,.015,abs(localPos.y-2.1)))*facet;
  a+=vec3(.08,.02,.025)*sin(tint*67.)+vec3(.025,.055,.12)*cos(tint*102.);
  // The reference passage carries a lavender veil through the whole corridor.
  // Keep the near facets readable while layering a softer, distance-dependent
  // haze over the mid-depth crystals.
  float fog=1.-exp(-.00235*z*z);
  float veil=(1.-smoothstep(5.,30.,z))*.16 + smoothstep(18.,58.,z)*.12;
  vec3 air=sky(v)+vec3(.03,.04,.05)*exp(-6.*sq(v.x))+vec3(.11,.065,.19)*veil;
  a*=.78+.22*smoothstep(-.1,2.1,world.y);
  a=mix(a*.76,air,clamp(fog+veil*.72,0.,.94));
  a=mix(a,vec3(.30,.22,.47),.10*(1.-smoothstep(4.,24.,z)));
  a+=(theme<.5?vec3(.14,.08,.18):toneC*.18)*smoothstep(.2,.8,sin(23.*tint+14.*n.x))*smoothstep(.6,.9,localPos.y/2.7)*(1.-fog);
  gl_FragColor=vec4(a,1.);
}`;

function corridor(uniforms, low){
  const profile=[[0,0],[.47,.05],[.45,1.8],[.405,2.1],[0,2.78]];
  const geo=new T.LatheGeometry(profile.map(x=>new T.Vector2(...x)),6).toNonIndexed();
  geo.computeVertexNormals();
  const mat=new T.ShaderMaterial({uniforms,vertexShader:rockVert,fragmentShader:rockFrag});
  const rand=seeded(16771), transforms=[];
  const add=(x,y,z,rx,rz,r,h)=>{
    const q=new T.Quaternion().setFromEuler(new T.Euler(rx,rand()*6.28,rz,'ZXY'));
    transforms.push(new T.Matrix4().compose(new T.Vector3(x,y,z),q,new T.Vector3(r,h,r*(.75+rand()*.45))));
  };
  for (let i=0;i<92;i++) for(const side of [-1,1]){
    const z=5-i*.92-rand()*.8, drift=.4*Math.sin(z*.29);
    const x=side*(5.65+rand()*2.8)+drift;
    add(x,-1,z,rand()*.7-.35,side*(rand()*.48-.17),2+rand()*2.5,2.6+rand()*3.8);
    if(i%2===0) add(side*(6.3+rand()*2)+drift,5.7+rand()*5.5,z,rand()*.65-.32,
      side*(1.72+rand()*.8),1.4+rand()*1.95,1.22+rand()*.89);
    for(let j=0;j<3;j++){
      const sc=rand();
      add(side*(1.9+rand()*1.5)+drift,-.13,z+rand(),rand()*1.2-.6,
        side*(rand()*.76-.26),.23+sc*.72,.16+sc*sc*.85);
    }
    for(let j=0;j<(low?2:3);j++){
      const sc=rand()**2;
      add(side*(3.15+rand()*2.55)+drift,-.35,z+rand(),rand()*.8-.4,
        side*(rand()*.52-.05),.45+sc*1.29,.35+sc*1.96);
    }
  }
  // Deep fissures and inverted, interlocking points on the ceiling break the central skyline.
  for(let i=0;i<100;i++){
    const side=i%2?1:-1;
    add(side*(3.25+rand()*2.9),6.2+rand()*4.6,5-i*.84,.55-rand(),
      side*(2.15+.88*rand()),.8+rand()*2.6,.68+rand()*1.04);
  }
  for(let j=0;j<35;j++) add((rand()-.5)*8,-.4,-74-rand()*5,rand()*.45,rand()-.5,.8+rand()*2,1.6+rand()*2);
  const mesh=new T.InstancedMesh(geo,mat,transforms.length);
  transforms.forEach((m,i)=>mesh.setMatrixAt(i,m));
  return mesh;
}

// In reflection space the mirrored camera reverses screen X. Ripples displace
// that projection in world coordinates, so the water stays put while we move.
const waterVert=`
varying vec3 wp;
varying vec4 clip;
void main(){
  wp=(modelMatrix*vec4(position,1.)).xyz;
  gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.); clip=gl_Position;
}`;
const waterFrag=common+`
uniform sampler2D reflection;
varying vec3 wp;
varying vec4 clip;
void main(){
  vec2 uv=clip.xy/clip.w*.5+.5;
  float z=length(wp-cameraPosition);
  vec2 p=wp.xz*vec2(1.4,8.5);
  vec2 a=texture2D(seedTex,(p+vec2(time*.31,time*.91))/256.).rg-.5;
  vec2 b=texture2D(seedTex,(p*3.2+vec2(time*1.35,-time*1.21))/256.).ba-.5;
  vec2 c=texture2D(seedTex,(p*7.+vec2(-time*.4,time*1.51))/256.).rg-.5;
  vec2 wave=(a+.78*b+.5*c)*min(1.,9./z);
  vec2 lookup=vec2(1.-uv.x,uv.y)+wave*vec2(.052,.136);
  vec3 reflected=texture2D(reflection,lookup).rgb;
  float glint=pow(sat(.45+wave.y*.69),6.);
  vec3 waterTint=theme<.5?vec3(.54,.48,.66):theme<1.5?toneB*.72:theme<2.5?toneB*.58:toneB*.52;
  vec3 col=reflected*mix(vec3(.278,.25,.36),waterTint,inside);
  col+=(theme<.5?vec3(.046,.016,.105):toneA*.18)+vec3(.28,.2,.39)*glint*reflected;
  col+=inside*(theme<.5?vec3(.18,.06,.22):toneC*.18)*exp(-sq((uv.x-.5+wave.x*.1)*7.))*(.4+glint);
  col*=mix(.4,1.,smoothstep(.0,.5,uv.y));
  float mid=exp(-sq((uv.x-.5)*5.));
  col+=vec3(.19,.11,.26)*mid*(.13+glint)*(.8+inside);
  col+=.065*reflected*glint;
  col=mix(col,sky(normalize(wp-cameraPosition)),inside*smoothstep(11.,31.,z));
  gl_FragColor=vec4(col,1.);
}`;

const beadVert=`
varying vec3 pos,nrm,eye;
void main(){
  pos=position;
  nrm=normalMatrix*normal;
  vec4 mv=modelViewMatrix*vec4(position,1.);
  eye=-mv.xyz;
  gl_Position=projectionMatrix*mv;
}`;
const beadFrag=common+`
varying vec3 pos,nrm,eye;
void main(){
  vec3 n=normalize(nrm), v=normalize(eye);
  float k=sat(dot(n,v)),f=pow(1.-k,2.);
  vec3 path=refract(-v,n,.645);
  vec3 p=pos*6.+path*1.5;
  float a=silk(p), b=silk(p*2.35+a);
  float thread=abs(silk(p*1.3+b*.28)-.53);
  float ice=(1.-smoothstep(.0,.027,thread))*smoothstep(.35,.76,a);
  vec3 col=mix(theme<.5?vec3(.235,.084,.43):toneB*.55,theme<.5?vec3(.706,.478,.83):toneC,sat(.83*a+1.37*b-.64));
  col+=(theme<.5?vec3(.39,.26,.4):toneC*.48)*ice;
  col+=vec3(.21,.19,.19)*pow(sat(1.-k),1.25);
  vec3 r=reflect(-v,n);
  float box=exp(-22.*sq(r.x+.5)-53.*sq(r.y-.57));
  float rim=exp(-280.*sq(r.y-.5))*smoothstep(.2,.8,-r.x);
  float arc=exp(-230.*sq(length(n.xy+vec2(-.06,.08))-.83))*smoothstep(.05,.4,n.y);
  col+=vec3(.95,.83,.98)*(box*.60+rim*.26+arc*.19+f*.27);
  gl_FragColor=vec4(col,1.);
}`;

function sprinkle(uniforms, tunnel) {
  const rand=seeded(tunnel?155:89);
  const count=tunnel?3450:1350, pts=[], phase=[];
  for(let i=0;i<count;i++){
    pts.push((rand()-.5)*(tunnel?9:24), rand()*(tunnel?8:13)+.03, tunnel?5-rand()*80:4-rand()*22);
    phase.push(rand());
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(pts,3));
  geo.setAttribute('phase',new T.Float32BufferAttribute(phase,1));
  const mat=new T.ShaderMaterial({uniforms,transparent:true,blending:T.AdditiveBlending,depthWrite:false,
    vertexShader:`
    uniform float time,height;
    attribute float phase;
    varying float alpha,star,heat;
    void main(){
      vec3 p=position;
      float osc=time*.56+phase*66.;
      p+=vec3(.18*sin(osc),.12*cos(osc),.28*sin(osc*.64));
      vec4 mv=modelViewMatrix*vec4(p,1.);
      gl_Position=projectionMatrix*mv;
      float d=max(.1,-mv.z);
      star=step(.93,phase);
      gl_PointSize=clamp(height*(.024+.12*phase*phase+.25*star)/d,2.,90.);
      heat=fract(phase*77.);
      alpha=smoothstep(.65,2.3,d)*(1.-smoothstep(8.,28.,d))*(.37+.21*sin(osc*2.)+.31*phase);
    }`,
    fragmentShader:`
    uniform float theme;
    uniform vec3 toneC;
    varying float alpha,star,heat;
    void main(){
      vec2 p=gl_PointCoord*2.-1.;
      float r=length(p);
      float shine=exp(-5.*r*r)*.34+exp(-58.*r*r);
      p=mat2(.96,-.28,.28,.96)*p;
      shine=mix(shine,exp(-r*7.)+exp(-min(abs(p.x),abs(p.y))*46.)*(1.-smoothstep(.0,1.,r)),star);
      if(theme>1.5 && theme<2.5){
        vec2 petal=p*vec2(.62,1.08);
        shine=exp(-4.2*dot(petal,petal))*(1.-smoothstep(.68,1.,r));
      }
      vec3 ink=theme<.5?mix(vec3(1.,.71,.42),vec3(.8,.76,1.),heat):theme<1.5?mix(toneC,vec3(.72,.93,1.),heat):theme<2.5?mix(toneC,vec3(1.,.54,.78),heat):mix(toneC,vec3(1.,.62,.12),heat);
      gl_FragColor=vec4(ink,shine*alpha);
    }`});
  return new T.Points(geo,mat);
}

function shafts(uniforms){
  const g=new T.Group();
  const mat=new T.ShaderMaterial({uniforms,depthWrite:false,transparent:true,side:T.DoubleSide,blending:T.AdditiveBlending,
    vertexShader:`varying vec2 v;varying float z;
    void main(){v=uv;vec4 p=modelViewMatrix*vec4(position,1.);z=-p.z;gl_Position=projectionMatrix*p;}`,
    fragmentShader:common+`
    varying vec2 v;varying float z;
    void main(){
      float a=(v.x-.5)/(.92-.53*v.y);
      float fan=exp(-6.*a*a)*(.42+.23*sin(a*22.+time*.13)+.2*cos(a*45.));
      float lim=smoothstep(0.,.36,v.y)*smoothstep(0.,3.4,z)*(1.-smoothstep(9.,19.,z));
    vec3 beam=theme<.5?vec3(.76,.67,1.):theme<1.5?vec3(.65,.92,1.):theme<2.5?vec3(1.,.62,.83):vec3(1.,.76,.28);
    gl_FragColor=vec4(beam,lim*fan*.11);
    }`});
  const geo=new T.PlaneGeometry(6.6,15);
  for(let i=0;i<13;i++){
    const beam=new T.Mesh(geo,mat);
    beam.position.set(0,5.3,-4-i*5.9); beam.rotation.z=(i%3===0?-.38:.36)+.11*Math.sin(i);g.add(beam);
  }
  return g;
}

function goldThreads(uniforms, low){
  const rand=seeded(7207), count=low?90:220, pts=[], phase=[];
  for(let i=0;i<count;i++){
    const x=(rand()-.5)*7.2, y=-.2+rand()*9.2, z=4-rand()*76, len=.8+rand()*3.8;
    const x2=x+(rand()-.5)*1.5, z2=z+(rand()-.5)*1.2;
    pts.push(x,y,z,x2,y+len,z2); phase.push(rand(),rand());
  }
  const geo=new T.BufferGeometry(); geo.setAttribute('position',new T.Float32BufferAttribute(pts,3)); geo.setAttribute('phase',new T.Float32BufferAttribute(phase,1));
  const mat=new T.ShaderMaterial({uniforms,transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    vertexShader:`uniform float time;attribute float phase;varying float alpha;void main(){vec3 p=position;p.x+=sin(time*.35+phase*6.28)*.12;p.y+=cos(time*.27+phase*5.1)*.08;vec4 mv=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*mv;alpha=.35+.45*fract(phase*17.);}`,
    fragmentShader:`uniform vec3 toneC;varying float alpha;void main(){gl_FragColor=vec4(toneC,alpha);}`});
  return new T.LineSegments(geo,mat);
}

export function makeNight(renderer,cam,low,options={}){
  const themeName=options.theme||'amethyst';
  const theme=themeName==='aquamarine'?1:themeName==='rose'||themeName==='rose-quartz'?2:themeName==='rutile'||themeName==='golden-rutile'?3:0;
  const palette=options.palette||['#140b2e','#5b1c91','#dca6ff'];
  const world=new T.Scene(), skyCam=new T.PerspectiveCamera();
  const target=new T.WebGLRenderTarget(1,1,{minFilter:T.LinearMipmapLinearFilter,generateMipmaps:true});
  const reflection=new T.WebGLRenderTarget(1,1);
  const u={time:{value:0},inside:{value:0},focus:{value:0},strike:{value:0},theme:{value:theme},toneA:{value:new T.Color(palette[0])},toneB:{value:new T.Color(palette[1])},toneC:{value:new T.Color(palette[2])},seedTex:{value:grainMap()},
    height:{value:0},reflection:{value:reflection.texture},orientation:{value:new T.Matrix3()}};
  const lake=new T.Group(),cave=new T.Group();
  const skyBox=new T.Mesh(new T.SphereGeometry(130,24,16),new T.ShaderMaterial({uniforms:u,side:T.BackSide,depthWrite:false,
    vertexShader:`varying vec3 ray;
    void main(){ray=position;gl_Position=projectionMatrix*viewMatrix*vec4(position+cameraPosition,1.);}`,
    fragmentShader:common+`varying vec3 ray;
    void main(){gl_FragColor=vec4(sky(normalize(ray)),1.);}`}));
  skyBox.renderOrder=-5; skyBox.frustumCulled=false;
  const water=new T.Mesh(new T.PlaneGeometry(350,350),new T.ShaderMaterial({uniforms:u,vertexShader:waterVert,fragmentShader:waterFrag}));
  water.rotation.x=-Math.PI*.5;world.add(water,lake,cave,skyBox);
  const {geo,planes}=cutQuartz();
  const prism=new T.Mesh(geo,new T.ShaderMaterial({uniforms:{...u,planes:{value:planes}},vertexShader:prismVert,fragmentShader:prismFrag}));
  prism.position.set(0,2.64,0);
  lake.add(prism,sprinkle(u,false));
  const rocks=corridor(u,low);
  const bead=new T.Mesh(new T.SphereGeometry(.4,64,40),new T.ShaderMaterial({uniforms:u,vertexShader:beadVert,fragmentShader:beadFrag}));
  bead.position.set(0,1.64,-55.5);
  cave.add(rocks,shafts(u),sprinkle(u,true),bead);
  if(theme===3) cave.add(goldThreads(u,low));

  const out={...u,frame:{value:target.texture},aspect:{value:1},centre:{value:new T.Vector2()},linear:{value:0},pulse:{value:0}};
  const quad=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({uniforms:out,depthTest:false,depthWrite:false,
    vertexShader:`varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}`,
    fragmentShader:common+`
    uniform sampler2D frame;
    uniform vec2 centre;
    uniform float aspect,linear,pulse;
    varying vec2 v;
    void main(){
      vec2 p=(v-.5)*vec2(aspect,1.);
      vec2 offset=(v-centre)*vec2(aspect,1.);
      float d=length(offset);
      vec3 col=texture2D(frame,v).rgb;
      vec3 soft=textureLod(frame,v,2.55).rgb;
      vec3 wide=textureLod(frame,v,5.).rgb;
      col=mix(col,soft,.55*focus*smoothstep(.087,.15,d));
      col+=.16*soft*soft+.14*wide*wide;
      float corridorCenter=exp(-5.*sq(v.x-.5));
      float corridorMist=inside*(1.-focus)*(.16+.22*corridorCenter)*(.70+.30*smoothstep(0.,1.,v.y));
      col=mix(col,soft*.92+vec3(.07,.04,.12),corridorMist);
      col+=vec3(.30,.16,.33)*focus*(.33*exp(-19.*d*d)+.27*exp(-85.*d*d));
      col+=vec3(.99,.84,1.)*strike*exp(-13.*d*d);
      col*=1.-.53*smoothstep(.23,.69,length(p*vec2(min(1.,1./aspect),1.)));
      col=mix(col,vec3(.91,.67,1.),pulse*.84);
      col+=.022*(texture2D(seedTex,gl_FragCoord.xy/256.).b-.5);
      if(linear>.5)col=pow(max(vec3(.0),col),vec3(2.2));
      gl_FragColor=vec4(col,1.);
    }`}));
  quad.frustumCulled=false;
  const screenCam=new T.OrthographicCamera(-1,1,1,-1,0,1);
  const aim=new T.Vector3(),vp=new T.Vector3();
  const started=performance.now();
  function resize(w,h){
    const scale=Math.min(renderer.getPixelRatio(),Math.sqrt(1320000/(w*h)));
    const tw=Math.max(2,Math.round(w*scale)),th=Math.max(2,Math.round(h*scale));
    target.setSize(tw,th);reflection.setSize(Math.ceil(tw*.62),Math.ceil(th*.56));
    out.aspect.value=w/h;u.height.value=th;
  }
  function draw(pp,now,{empty=false,burst=0,to=null}={}){
    const t=low?0:(now-started)*.001;
    const enter=pp>=.30, approach=seg(pp,.3,1), stop=seg(pp,.79,1);
    const smooth=x=>x*x*(3-2*x);
    const narrow=Math.min(1,cam.aspect/.54);
    u.inside.value=+enter;u.time.value=t;
    out.pulse.value=1-smooth(seg(Math.abs(pp-.3),0,.049));
    u.strike.value=burst;
    const absorb=smooth(seg(burst,.0,1.));
    bead.scale.setScalar(1+absorb*.69);
    cave.visible=enter;lake.visible=!enter;
    bead.visible=!empty && pp>.58;
    u.focus.value=bead.visible?smooth(seg(pp,.62,.985)):0;
    if(!enter) {
      const dolly=seg(pp,0,.305), k=smooth(dolly);
      const z=lerp(9.25/narrow,1.08,Math.pow(dolly,1.64));
      prism.rotation.set(.04,-.11+.32*t,-.26*(1.-k)-.023,'ZXY');
      prism.position.y=2.64+.043*Math.sin(t*1.7);
      prism.updateMatrix(); u.orientation.value.setFromMatrix4(prism.matrix);
      cam.position.set(.19*Math.sin(Math.PI*k),lerp(2.5,2.64,k),z);
      aim.set(0,lerp(cam.aspect>.9 ? 1.99 : 2.40,2.64,k),0);
    }else{
      const k=1-Math.pow(1-approach,1.94);
      const z=lerp(1.5,-55.5+4.32/narrow,k);
      const x=Math.sin(approach*7.7)*-.86*(1.-smooth(stop));
      const tilt=lerp(.179,.105,smooth(stop));
      cam.position.set(x,1.04+.04*Math.sin(t*1.6),z);
      aim.set(x*.27,cam.position.y+tilt*6,z-6);
      bead.position.y=1.64+.025*Math.sin(t*1.75);
      bead.rotation.y=t*.26;
      if(empty){cam.position.set(0,1.05,-44);aim.set(-.1,1.66,-50);}
    }
    cam.lookAt(aim);cam.updateMatrixWorld();
    if(enter){
      vp.copy(bead.position).project(cam);out.centre.value.set(.5+.5*vp.x,.5+.5*vp.y);
    }
    // Mirror about y=0, keeping the camera basis right-handed.
    skyCam.projectionMatrix.copy(cam.projectionMatrix);
    skyCam.position.copy(cam.position);skyCam.position.y*=-1;
    skyCam.up.set(0,-1,0); skyCam.lookAt(aim.x,-aim.y,aim.z);
    water.visible=false;
    renderer.setRenderTarget(reflection);renderer.render(world,skyCam);
    water.visible=true;
    renderer.setRenderTarget(target); renderer.render(world,cam);
    out.linear.value=to?1:0;
    renderer.setRenderTarget(to);renderer.render(quad,screenCam);renderer.setRenderTarget(null);
  }
  function dispose(){
    disposeTree(world);rocks.dispose();u.seedTex.value.dispose();
    target.dispose();reflection.dispose();quad.geometry.dispose();quad.material.dispose();
  }
  return {draw,resize,dispose,bead,world};
}
