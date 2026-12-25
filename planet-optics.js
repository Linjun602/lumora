// Spherical Voronoi shell. Each side is the same great-circle arc in both adjacent cells.
// Radial strips connect the outer shell to an inset cap. Their matching polar coordinates
// on a sphere let the stone round off continuously, preserving its place in the strand.
import { THREE as T, seeded, hash, lerp, clamp } from './scene-kit.js?v=5';
const V = T.Vector3, TAU = 2 * Math.PI;
function cellGeometry(seeds, i, r) {
  const axis = seeds[i], up = new V(0,1,0);
  const x = up.cross(axis).normalize(), y = axis.clone().cross(x);
  const site = (a,b) => axis.clone().addScaledVector(x,a).addScaledVector(y,b);
  let poly = [site(-8,-8),site(8,-8),site(8,8),site(-8,8)];
  for (const n of seeds) {
    if (n === axis) continue;
    const plane = axis.clone().sub(n), next = [];
    for (let j=0; j<poly.length; j++) {
      const a=poly[j], b=poly[(j+1)%poly.length], da=a.dot(plane), db=b.dot(plane);
      if (da>=0) next.push(a);
      if ((da>=0)!==(db>=0)) next.push(a.clone().lerp(b,da/(da-db)));
    }
    poly = next;
  }
  poly.forEach(p => p.normalize());
  const boundary = [];
  poly.forEach((v,j) => {
    const b = poly[(j+1)%poly.length];
    const count = Math.max(2,Math.ceil(v.angleTo(b)*12));
    for (let k=0;k<count;k++) boundary.push(v.clone().lerp(b,k/count).normalize());
  });
  const aPos=[],aNormal=[],aRound=[],aEdge=[],indices=[],n=boundary.length;
  const depth=clamp(1.7/Math.sqrt(seeds.length),.17,.48), center=axis.clone().multiplyScalar(1-depth*.5);
  // round target uses increasing polar angle. Duplicate boundary vertices at the creases
  // so light rolls over the crown but breaks sharply across the crystalline walls.
  function row(rad, thickness, theta, rim, side) {
    const base=aEdge.length/2;
    boundary.forEach((edge,j) => {
      const dir=axis.clone().lerp(edge,rad).normalize();
      const p=dir.clone().multiplyScalar(1-depth*thickness);
      const tangent=edge.clone().addScaledVector(axis,-axis.dot(edge)).normalize();
      const sphere=axis.clone().multiplyScalar(Math.cos(theta)).addScaledVector(tangent,Math.sin(theta));
      const normal=side ? boundary[(j+1)%n].clone().cross(boundary[(j+n-1)%n]).normalize() : dir.clone().multiplyScalar(thickness===1?-1:1);
      aPos.push(...p.sub(center).multiplyScalar(r).toArray()); aNormal.push(...normal.toArray());
      aRound.push(...sphere.toArray()); aEdge.push(rim,side ? 1:0);
      if(base) {
        const a=base+j,b=base+(j+1)%n;
        indices.push(a-n,a,b,b,b-n,a-n);
      }
    });
  }
  for(let k=0;k<=8;k++) row(k/8,0,k/8*1.1,1-k/8,false);
  for(let k=0;k<=6;k++) row(1,k/6,1.1+k/6*1.06,Math.min(k,6-k)/6,true);
  for(let k=8;k>=0;k--) row(k/8,1,Math.PI-(Math.PI-2.16)*k/8,1-k/8,false);
  const g = new T.BufferGeometry();
  for(const [key,arr,m] of [['position',aPos,3],['normal',aNormal,3],['gem',aRound,3],['edge',aEdge,2]]) g.setAttribute(key,new T.Float32BufferAttribute(arr,m));
  g.setIndex(indices); g.computeBoundingSphere();
  return {g, center:center.multiplyScalar(r)};
}

export function shellParts(n,r,id) {
  const rand=seeded(hash(id)),angle=rand()*TAU;
  const seeds=Array.from({length:n},(_,i)=>{
    const y=1-2*(i+.5+(rand()-.5)*.32)/n,a=angle+i*2.39996323+(rand()-.5)*.34/Math.sqrt(n);
    const q=Math.sqrt(1-y*y);
    return new V(q*Math.cos(a),y,q*Math.sin(a));
  });
  return seeds.map((axis,i)=>({...cellGeometry(seeds,i,r),axis}));
}

// Textures here store display-referred pigment colours. All the lighting in the
// shader uses the same range, including the screen-space glow and dust passes.
export function mineral(s,bead,w,noise,seed) {
  const rnd=seeded(hash(seed)), nz=noise(rnd), count=new Map();
  for(const id of s) count.set(id,(count.get(id)||0)+1);
  const bands=[...count].sort((a,b)=>b[1]-a[1]).map(([id,n])=>({
    weight:n/s.length,colors:bead(id).c.map(col=>new T.Color(col).convertLinearToSRGB().toArray())
  }));
  const c=document.createElement('canvas'), h=w/2;
  c.width=w;c.height=h;
  const ctx=c.getContext('2d'), pixels=ctx.createImageData(w,h);
  const fb=(x,y)=>nz(x,y)*.55+nz(x*2.1,y*2.1)*.26+nz(x*4.3,y*4.3)*.14+nz(x*9,y*9)*.09+nz(x*20,y*20)*.048;
  for(let j=0;j<h;j++) for(let i=0;i<w;i++){
    const u=i/w,v=j/h;
    const wv=fb(u*12,v*6), f=(v*2.2+wv*.25+2+Math.sin(u*TAU)*.08)%1;
    let k=0, total=bands[0].weight;
    while(total<f && k<bands.length-1) total+=bands[++k].weight;
    const swirl=fb(u*20+wv,v*10+wv*.4);
    const light=clamp(.48 + 1.18*swirl + .41*wv + (rnd()-.5)*.13);
    const a=light<.5?2:1, b=a-1, col=bands[k].colors;
    const spec=Math.pow(rnd(),52)*.62+Math.max(0,swirl-.15)*.6;
    for(let m=0;m<3;m++) {
      let val=lerp(col[a][m],col[b][m],light*2%1+(light===1?1:0));
      pixels.data[4*(j*w+i)+m]=255*(val*(.44+.67*light)+spec);
    }
    pixels.data[4*(j*w+i)+3]=255;
  }
  // Fade the UV seam over a narrow, noisy strip.
  for(let j=0;j<h;j++)for(let i=0;i<w*.055;i++)for(let m=0;m<3;m++){
    const a=4*(j*w+i)+m,b=4*((j+1)*w-1-i)+m;
    const mean=(pixels.data[a]+pixels.data[b])*.5;
    for(const ix of [a,b]) pixels.data[ix]=lerp(mean,pixels.data[ix],i/(w*.055));
  }
  ctx.putImageData(pixels,0,0);
  const tex=new T.CanvasTexture(c);tex.wrapS=T.RepeatWrapping;
  return tex;
}

const vert=`
  varying vec3 vNorm,vEye,vDir,vLocal;
  varying vec2 vEdge;
  uniform vec3 center;
  uniform float morph;
  #ifdef SHARD
    attribute vec3 gem;
    attribute vec2 edge;
  #endif
  void main() {
    vec3 n=normal, p=position;
    vLocal=position; vDir=normalize(position+center); vEdge=vec2(1.,0.);
    #ifdef SHARD
      p=mix(position,gem*.5,morph);
      n=normalize(mix(normal,gem,morph));
      vEdge=edge;
    #endif
    vNorm=normalMatrix*n;
    vec4 mv=modelViewMatrix*vec4(p,1.);
    vEye=-mv.xyz;
    gl_Position=projectionMatrix*mv;
  }`;
const frag=`
  varying vec3 vNorm,vEye,vDir,vLocal;
  varying vec2 vEdge;
  uniform float morph,alpha,heat,wave,glow,spin;
  uniform sampler2D mineralTex, beadTex;
  uniform vec3 origin,center;
  uniform vec2 tangent;
  uniform float hasPhoto,clarity,piece;
  vec2 sphereUV(vec3 d){
    return vec2(atan(d.x,d.z)*.15915494+.5,asin(clamp(d.y,-1.,1.))*.31830989+.5);
  }
  void main(){
    vec3 n=normalize(vNorm),v=normalize(vEye);
    vec3 d=normalize(vDir),l=normalize(vec3(-.55,.76,.65));
    float ndv=clamp(dot(n,v),0.,1.);
    float border=pow(1.-ndv,2.4);
    vec2 uv=sphereUV(d);
    vec3 col=texture2D(mineralTex,uv).rgb;
    float edgeLight=0.,pool=0.,wall=0.,flat_=0.; vec4 whole=vec4(0.);
    #ifdef SHARD
      float travel=1.-dot(origin,d);
      float on=smoothstep(travel-.26,travel+.1,wave)*(1.-morph);
      edgeLight=(exp(-vEdge.x*28.)+.28*exp(-vEdge.x*7.))*on;
      pool=on*.038;
      // Trace into the cut wall and sample the mineral at two different
      // depths. Wall colour is independent of the distance-to-rim field.
      wall=vEdge.y*(1.-smoothstep(.10,.82,morph));
      vec3 glassRay=refract(-v,n,1./1.53);
      vec3 through=vLocal+center*.45+glassRay*.32;
      vec2 grainUV=.5+through.xy*.32+through.z*vec2(.13,-.17);
      vec3 front=texture2D(mineralTex,grainUV,1.25).rgb;
      vec3 behind=texture2D(mineralTex,grainUV+glassRay.xy*.21,2.1).rgb;
      vec3 cut=mix(vec3(.44,.30,.68),mix(front,behind,.36),.53);
      col=mix(col,cut,vEdge.y);
      edgeLight+=.10*on*exp(-vEdge.x*4.);
      // Project the catalogue photo onto the visible spherical cap. The
      // drill axis follows the two neighbouring beads, including after a swap.
      vec2 q=n.xy-v.xy*ndv;
      // spin turns the bead about its drill axis (the cord): the cap coordinate across the cord rolls over the sphere
      float across=dot(vec2(-tangent.y,tangent.x),q),toward=sqrt(max(0.,1.-dot(q,q)));
      vec2 cap=vec2(dot(tangent,q),across*cos(spin)+toward*sin(spin));
      vec2 photoUV=.5+cap*(.474-.012*ndv);
      vec4 photo=texture2D(beadTex,photoUV);
      // tubes, hearts, metal caps: not a ball, so the finished part shows its photo as it is, with its own outline
      flat_=piece*hasPhoto*smoothstep(.55,.95,morph);
      if(piece>.5) whole=texture2D(beadTex,.5+vec2(dot(tangent,q),across)*.49);
      float depth=1.-ndv;
      vec3 transmitted=texture2D(beadTex,.5+cap*(.32-.09*depth),.65).rgb;
      vec3 body=mix(photo.rgb,transmitted,.1+.19*depth);
      body*=body/(body+.022)*1.02; // no veil in the dark parts
      // the stone keeps its own colour: nothing of the violet sky goes into it, so a white bead stays white
      // clear stones were photographed on grey card: more contrast (same hue) turns that grey into bright glass
      float lum=dot(body,vec3(.30,.59,.11));
      body*=mix(1.,max(.94,(.04+1.02*smoothstep(.20,.90,lum))/max(lum,.05)),clarity);
      col=mix(col,body,smoothstep(.02,.85,morph)*hasPhoto);
      // Keep the catalogue pigment readable. A restrained glass lift gives
      // the render its translucent edge without turning every recipe cyan.
      float pastelGrade=.10*(1.-morph);
      vec3 pastel=col*vec3(.92,1.02,1.06)+vec3(.018,.028,.04);
      vec3 opalHue=mix(vec3(.60,.84,.96),vec3(.85,.70,1.0),
        .5+.5*sin(vLocal.x*3.2+vLocal.y*1.7+vLocal.z*2.6));
      col=mix(col,pastel,clamp(pastelGrade,0.,.60));
      col=mix(col,opalHue,.025*(1.-morph));
    #endif
    col=mix(vec3(dot(col,vec3(.30,.59,.11))),col,mix(1.35,1.13,morph));
    float scatter=mix(.74+.21*dot(n,l)+.08*pow(ndv,3.),.88+.09*dot(n,l),morph);
    vec3 h=normalize(l+v);
    float spec=pow(max(0.,dot(n,h)),130.);
    float flare=pow(max(0.,dot(n,h)),18.);
    float caustic=pow(max(0.,dot(n,normalize(vec3(.4,-.78,.40)))),12.);
    vec3 lit=col*scatter+vec3(.055,.025,.115)*(1.-ndv)*(1.-morph);
    lit+=mix(vec3(.96,.91,1.),vec3(.97),morph)*(spec*.54*(1.-morph)+flare*mix(.16,.025,morph)+border*mix(.38,.07,morph));
    lit*=1.-.34*morph*pow(1.-ndv,3.); // the edge of a glass ball bends the dark sky in
    lit+=col*(.20*caustic+.15*pow(1.-abs(ndv-.44),12.));
    lit+=pool+vec3(1.,.78,.42)*glow;
    lit=mix(lit,lit*.82+vec3(.11,.08,.19)+.13*border,wall);
    lit+=vec3(1.,.74,1.)*heat;
    vec3 excess=max(vec3(0.),lit-.76);
    lit=min(lit,vec3(.76))+.24*(1.-exp(-4.2*excess));
    lit=mix(lit,vec3(1.,.94,.84),clamp(edgeLight,0.,1.));
    // Broad soft box above the gemstone and a pair of white reflector pinlights.
    vec3 shine=reflect(-v,n);
    float key=pow(max(0.,dot(shine,normalize(vec3(-.69,.75,.23)))),58.);
    float pin=pow(max(0.,dot(shine,normalize(vec3(-.54,.87,.23)))),230.);
    float kicker=pow(max(0.,dot(shine,normalize(vec3(.61,-.87,-.10)))),88.);
    lit=mix(lit,vec3(1.,.992,1.),clamp(.36*(1.-morph)*(key+.92*pin+.84*kicker),0.,1.));
    #ifdef SHARD
      vec2 uvEye=n.xy-.65*v.xy;
      // a window with four panes and its faint counter-light: they stay put while the stone turns under them
      vec2 win=(uvEye-vec2(-.30,.36))*mat2(.94,-.34,.34,.94);
      vec2 pane=abs(abs(win)-vec2(.062,.078));
      vec2 ew=fwidth(win)*1.3+.012;
      float panes=smoothstep(.050+ew.x,.050-ew.x,pane.x)*smoothstep(.066+ew.y,.066-ew.y,pane.y);
      float low=smoothstep(.10,.0,abs(length(uvEye)-.70))*smoothstep(.25,.95,dot(normalize(uvEye+1e-4),vec2(.62,-.78)));
      lit+=morph*(vec3(1.,.985,.96)*panes*.80+col*low*.55+vec3(.10)*low);
    #endif
    float a=alpha*mix(1.,whole.a,flat_);
    if(a<.01) discard;
    gl_FragColor=vec4(mix(lit,whole.rgb,flat_),a);
  }`;
export function crystalMaterial(tex,center=null,beadTex=tex) {
  return new T.ShaderMaterial({
    defines:center?{SHARD:1}:{}, transparent:!center,
    uniforms:{center:{value:center||new V()},mineralTex:{value:tex},beadTex:{value:beadTex},
      tangent:{value:new T.Vector2(1,0)},hasPhoto:{value:0},origin:{value:new V(0,0,1)},alpha:{value:1},morph:{value:0},heat:{value:0},wave:{value:-1},glow:{value:0},spin:{value:0},clarity:{value:0},piece:{value:0}},
    vertexShader:vert,fragmentShader:frag
  });
}

// Is this catalogue picture a round bead, or something with an outline of its own (tube, heart, metal cap)?
// Read from the picture itself, so beads added later need no extra setting.
export function isPiece(img) {
  const n=48,c=document.createElement('canvas');c.width=c.height=n;
  const x=c.getContext('2d',{willReadFrequently:true});x.drawImage(img,0,0,n,n);
  const p=x.getImageData(0,0,n,n).data;let gap=0,all=0;
  for(let j=0;j<n;j++)for(let i=0;i<n;i++){
    if(Math.hypot(i+.5-n/2,j+.5-n/2)>n*.455)continue;
    all++;if(p[4*(j*n+i)+3]<128)gap++;
  }
  return gap/all>.02;
}

// A fixed aspect-correct background plus the world-space point clouds in universe.js
// make the distant nebula move much less than the nearer stars.
export function makeSky(noise) {
  const rand=seeded(447), nz=noise(rand), c=document.createElement('canvas'), w=768;
  c.width=c.height=w;
  const x=c.getContext('2d'),im=x.createImageData(w,w);
  for(let j=0;j<w;j++)for(let i=0;i<w;i++){
    let u=i/w, v=j/w;
    const a=6*u,b=6*v,p=nz(a,b)*.16+nz(2*a,2*b)*.035;
    const swirl = u+v*.74-.92 + p;
    const lane=Math.exp(-21*swirl*swirl);
    const f=nz(a+p,b)*.4+nz(2*a,2*b)*.28+nz(4*a,4*b)*.19+nz(8*a,8*b)*.12+nz(16*a,16*b)*.075+nz(32*a,32*b)*.04;
    const amount=(lane*.88+.18)*Math.max(0,.52+f)*(1.08-Math.abs(v-.5));
    const blue=clamp(1.46-v*2.35);
    const off=(j*w+i)*4;
    im.data[off]=12+amount*(98-56*blue);
    im.data[off+1]=6+amount*(29+41*blue);
    im.data[off+2]=33+amount*136;
    im.data[off+3]=255;
  }
  x.putImageData(im,0,0);
  for(let i=0;i<8900;i++){
    const u=rand()*w,v=rand()*w,s=.17+.86*Math.pow(rand(),5);
    x.fillStyle=i%4?'#fff5ff':'#cddbff'; x.globalAlpha=.12+rand()*.65;
    x.fillRect(u,v,s,s);
  }
  for(let i=0;i<128;i++){
    const u=rand()*w,v=rand()*w,r=2+rand()*7;
    const g=x.createRadialGradient(u,v,0,u,v,r);
    g.addColorStop(0,'#fff');g.addColorStop(.14,i%3?'#aeccffa0':'#ffb96aaf');g.addColorStop(1,'#b592ff00');
    x.fillStyle=g;x.globalAlpha=.25+rand()*.42;x.fillRect(u-r,v-r,2*r,2*r);
    x.fillStyle='#fffb';x.beginPath();x.moveTo(u-r*.7,v);x.lineTo(u,v-.44);x.lineTo(u+r*.7,v);x.lineTo(u,v+.45);x.fill();
    x.beginPath();x.moveTo(u,v-r);x.lineTo(u-.42,v);x.lineTo(u,v+r);x.lineTo(u+.42,v);x.fill();
  }
  const tex=new T.CanvasTexture(c);tex.colorSpace=T.SRGBColorSpace;
  tex.center.set(.5,.5);
  return tex;
}

export function haloSprite(color,r,opacity) {
  const c=document.createElement('canvas');c.width=c.height=128;
  const x=c.getContext('2d'),g=x.createRadialGradient(64,64,0,64,64,64);
  for (const [t,a] of [[0,1],[.12,.96],[.30,.65],[.55,.27],[.8,.06],[1,0]]) g.addColorStop(t,'rgba(255,255,255,'+a+')');
  x.fillStyle=g;x.fillRect(0,0,128,128);
  const s=new T.Sprite(new T.SpriteMaterial({map:new T.CanvasTexture(c),color,transparent:true,opacity,depthWrite:false,blending:T.AdditiveBlending,toneMapped:false}));
  s.scale.setScalar(r);
  return s;
}

export function orbit(radius,seed){
  const rand=seeded(seed),group=new T.Group();
  for(let k=0;k<2;k++){
    const geom=new T.RingGeometry(radius*(1.63+k*.1),radius*(1.644+k*.1),160);
    group.add(new T.Mesh(geom,new T.MeshBasicMaterial({color:'#fff0cd',side:T.DoubleSide,transparent:true,depthWrite:false,opacity:k?.42:.78,blending:T.AdditiveBlending,toneMapped:false})));
  }
  const a=[];
  for(let i=0;i<1450;i++){
    const t=rand()*TAU,r=radius*(1.68+(rand()-.5)*(.08+.27*rand()));
    a.push(Math.cos(t)*r,Math.sin(t)*r,(rand()-.5)*.045*radius);
  }
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(a,3));
  const mat=new T.PointsMaterial({color:'#ffc993',size:.007*radius,transparent:true,depthWrite:false,blending:T.AdditiveBlending,opacity:.75,toneMapped:false});
  group.add(new T.Points(g,mat));return group;
}
