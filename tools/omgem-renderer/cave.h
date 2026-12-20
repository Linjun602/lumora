// Amethyst: the camera glides through a geode cave over still water. Clusters of hexagonal
// crystals grow from both walls, the vault and the waterline; light falls through an opening
// above, in shafts; loose shards drift and turn; the water mirrors all of it.
// World: +y is down, the water plane is y=WATER, the camera travels along +z.
const float WATER=1.05f;
struct Facet{V q[4];int n;V col;float depth,alpha,edge;};
// Convex polygon in screen space, antialiased, with a soft bright rim along its edges.
static void facet(Im& im,const Facet& f,V edgeCol,float ew){
 float x0=1e9,x1=-1e9,y0=1e9,y1=-1e9,area=0;
 for(int a=0;a<f.n;a++){const V&p=f.q[a],&q=f.q[(a+1)%f.n];x0=min(x0,p.x);x1=max(x1,p.x);y0=min(y0,p.y);y1=max(y1,p.y);area+=p.x*q.y-q.x*p.y;}
 if(fabsf(area)<.3f)return;float sg=area>0?1:-1;
 float ex[4],ey[4],el[4];
 for(int a=0;a<f.n;a++){const V&p=f.q[a],&q=f.q[(a+1)%f.n];ex[a]=q.x-p.x;ey[a]=q.y-p.y;el[a]=sg/max(1e-4f,root(ex[a]*ex[a]+ey[a]*ey[a]));}
 int i0=max(0,(int)floorf(x0)),i1=min(im.w-1,(int)ceilf(x1)),j0=max(0,(int)floorf(y0)),j1=min(im.h-1,(int)ceilf(y1));
 for(int j=j0;j<=j1;j++)for(int i=i0;i<=i1;i++){
 float px=i+.5f,py=j+.5f,d=1e9;
 for(int a=0;a<f.n;a++){float c=(ex[a]*(py-f.q[a].y)-ey[a]*(px-f.q[a].x))*el[a];d=min(d,c);}
 if(d<-.5f)continue;
 float cov=sat(d+.5f);V c=f.col+edgeCol*(f.edge*ga(d/ew));
 V&o=im.at(i,j);o=mix(o,c,f.alpha*cov);
 }
}
struct Prism{V b,d;float L,r,tw,tint,gl;};
void Scene::cave(){
 float tm=cam.time,z=cam.travel;
 V eye(cam.sway,cam.tilt,cam.travel);
 V Ld=unit(V(.18f,-1.f,.5f)),fogCol=mix(P.deep,P.glow,.42f)*.62f;
 float lx=.035f+.04f*sinf(.31f*tm),ly=.055f;
 // ---- vault, haze and light shafts (half resolution) ----
 int W2=iw/2,H2=h/2;Im sky(W2,H2),shaft(W2,H2);
 for(int j=0;j<H2;j++)for(int i=0;i<W2;i++){
 float x=((i+.5f)/W2*iw-ox)/w-.5f,Y=(j+.5f)/H2,y=(Y-.48f)*ar;rot(x,y,cam.cs,-cam.sn);Y=y/ar+.48f;
 float X=x-lx,D=(Y-ly)*ar,r=len(X,D);
 float cone=X/max(.16f,D+.42f);float m=tm*.16f;
 float d1=noise(cone*15-.6f*m,2.3f*m)+.45f*noise(cone*47+.8f*m,4+.7f*m)+.2f*noise(cone*131+m,1.3f*m);
 float beam=(.06f+.62f*sq(d1)*(.35f+.8f*noise(cone*9+3,1.2f*m)))*ga(cone*1.15f);
 beam+=.42f*ga((cone+.19f-.025f*sinf(m*2))*15)+.3f*ga((cone-.14f+.02f*sinf(m*1.7f))*19)+.18f*ga((cone-.33f)*12);
 beam*=sm(.02f,.2f,Y)*sm(.95f,.35f,Y);
 V col=mix(P.night*.8f,P.deep*.85f,.85f*sm(1.1f,.05f,r));
 col+=P.glow*(.14f*ga(r*2.8f))+P.flash*(.55f*ga(r*6.5f))+white*(.5f*ga(r*13));
 // the far end of the cave, where the passage opens into light
 float r2=len(x+.01f,(Y-.455f)*ar*1.6f);
 col+=P.glow*(.32f*ga(r2*2.6f))+mix(P.glow,P.flash,.6f)*(.4f*ga(r2*7.f))+P.flash*(.35f*ga(r2*16.f));
 // rough geode wall far away: dim violet noise
 float rock=fb(6*x+.2f*z,6*Y,4);
 col=mix(col,P.night*1.1f+P.deep*(.3f*rock),.55f*sm(.25f,.62f,fabsf(x))*sm(.5f,.2f,r));
 col*=1-.5f*sm(.3f,.8f,fabsf(x))*sm(2.2f,.9f,fabsf(x));
 col+=P.deep*(.22f*sm(.7f,1.6f,fabsf(x))*rock);
 sky.at(i,j)=col;shaft.at(i,j)=V(beam,0,0);
 }
 Im base=sky.resized(iw,h),beams=shaft.resized(iw,h);
 // ---- crystals ----
 vector<Prism> prisms;
 auto cluster=[&](V at,V nrm,int count,float size,unsigned seed,float tint){
 Rng R(seed);
 for(int c=0;c<count;c++){
 V d=unit(nrm+V(R(-.62f,.62f),R(-.62f,.62f),R(-.45f,.55f)));
 float L=size*R(.38f,1.f)*(c==0?1.45f:1);
 prisms.push_back({at+V(R(-.14f,.14f),R(-.12f,.12f),R(-.16f,.16f))*size*1.6f,d,L,L*R(.13f,.2f),R(0,tau),tint+R(-.12f,.12f),R()});
 }};
 int n0=(int)floorf((z-1)/.58f),n1=n0+32;
 for(int n=n0;n<n1;n++){
 float z0=n*.58f;
 for(int s=0;s<(span>1.2f?11:7);s++){
 Rng R(2654435761u*(unsigned)(n+4096)+97u*s+11u);
 if(s>=3&&R()<.45f)continue;
 float tint=R(-1,1);
 if(s>=7){float sg=s%2?1:-1;cluster(V(sg*(3.f+R(0,2.6f)+(s>=9?2.2f:0)),R(-2.4f,.95f),z0+R(0,.58f)),V(-sg,R(-.4f,.4f),R(-.2f,.2f)),3+(int)R(0,4),R(.8f,1.6f),R.i*31u,tint);}
 else if(s>=5){float sg=s==6?1:-1;cluster(V(sg*(2.2f+R(0,.8f)),R(-1.2f,.9f),z0+R(0,.58f)),V(-sg,R(-.3f,.3f),0),3+(int)R(0,4),R(.5f,1.1f),R.i*31u,tint);}
 else if(s<2){float sg=s?1:-1;cluster(V(sg*(1.95f+R(0,.95f)),R(-1.7f,.75f),z0+R(0,.58f)),V(-sg,R(-.4f,.25f),0),3+(int)R(0,4),R(.6f,1.35f),R.i*31u,tint);}
 else if(s==2)cluster(V(R(-1.9f,1.9f),-2.25f-R(0,.55f),z0+R(0,.58f)),V(R(-.3f,.3f),1,0),2+(int)R(0,4),R(.45f,1.f),R.i*31u,tint);
 else {float sg=s==3?-1:1;cluster(V(sg*R(.95f,2.f),WATER+.02f,z0+R(0,.58f)),V(sg*.25f,-1,0),2+(int)R(0,3),R(.4f,.95f),R.i*31u,tint);}
 }
 }
 // loose shards drifting through the cave
 Rng F(90731);
 for(int i=0;i<64;i++){
 V p(F(-2.f,2.f),F(-1.9f,.75f),F(1.f,26.f));float sp=F(.15f,.5f),ph=F(0,tau);
 p+=V(.12f*sinf(.4f*tm+ph),.09f*sinf(.53f*tm+2*ph)-.03f*tm,0);
 V d=unit(V(sinf(sp*tm+ph),cosf(.8f*sp*tm+2*ph),sinf(.6f*sp*tm+ph*3)));
 float L=F(.07f,.2f);prisms.push_back({p-d*(L*.5f),d,L,L*F(.16f,.24f),F(0,tau),F(-1,1),F()});
 }
 vector<Facet> faces,mirror;
 auto build=[&](const Prism& p,bool refl,vector<Facet>& out){
 V b=p.b,d=p.d;
 if(refl){b.y=2*WATER-b.y;d.y=-d.y;}
 V e1=unit(cross(d,fabsf(d.y)<.9f?V(0,1,0):V(1,0,0))),e2=cross(d,e1);
 V B[6],T[6],tip=b+d*p.L,S[6],ST[6],sTip;
 float near=1e9,far=0;
 for(int k=0;k<6;k++){float a=p.tw+k*1.0471976f;V o=(e1*cosf(a)+e2*sinf(a))*p.r;B[k]=b+o;T[k]=b+d*(p.L*.76f)+o;}
 auto pr=[&](V q){V s=cam.project(q,w,h);near=min(near,s.z);far=max(far,s.z);return s;};
 for(int k=0;k<6;k++){S[k]=pr(B[k]);ST[k]=pr(T[k]);}sTip=pr(tip);
 if(near<.32f||far>19.f)return;
 float cx=0;for(int k=0;k<6;k++)cx+=ST[k].x;cx/=6;
 if(cx<-w*.6f||cx>iw+w*.6f)return;
 V hue=p.tint<0?mix(P.base,rgb(0x5b4ad0),-p.tint*.7f):mix(P.base,rgb(0xb34fd0),p.tint*.45f);
 int fi=0;Rng FV(p.tw*7919.f);
 auto shade=[&](V nrm,V centre,float depth,bool tipFace,V* q,int nq){
 float vary=FV(.72f,1.25f);fi++;
 V v=unit(eye-centre);float nv=dot(nrm,v);if(nv<=0)return;
 float dif=sat(dot(nrm,Ld)*.62f+.38f),spec=powf(sat(dot(nrm,unit(Ld+v))),22),fres=powf(1-nv,2.6f);
 V c=mix(mix(P.deep,hue,.25f)*.55f,(hue*1.12f+P.glow*.18f),dif)*vary;
 c+=P.flash*(.9f*spec)+P.glow*(.34f*fres)+P.light*(.1f*sq(sinf(1.3f*tm+p.tw+fi)))+P.light*(tipFace?.12f:0)+P.glow*(.1f*p.gl);
 float fd=sm(4.5f,19.f,depth);c=mix(c,fogCol,.8f*fd);
 if(refl)c=c*.62f;
 Facet f;f.n=nq;for(int a=0;a<nq;a++)f.q[a]=q[a];f.col=c;f.depth=depth;f.alpha=.86f-.18f*fres;f.edge=(.42f+.9f*spec)*(1-fd)*(refl?.5f:1);
 out.push_back(f);
 };
 for(int k=0;k<6;k++){
 int l=(k+1)%6;float a=p.tw+(k+.5f)*1.0471976f;V nrm=unit(e1*cosf(a)+e2*sinf(a));
 V cen=(B[k]+B[l]+T[k]+T[l])*.25f;V q[4]={S[k],S[l],ST[l],ST[k]};
 shade(nrm,cen,(S[k].z+S[l].z+ST[k].z+ST[l].z)*.25f,false,q,4);
 V tn=unit(cross(T[l]-T[k],tip-T[k]));if(dot(tn,nrm)<0)tn=tn*-1.f;
 V q3[3]={ST[k],ST[l],sTip};
 shade(tn,(T[k]+T[l]+tip)/3.f,(ST[k].z+ST[l].z+sTip.z)/3.f,true,q3,3);
 }
 };
 for(auto&p:prisms){build(p,false,faces);if(p.b.y>-.4f)build(p,true,mirror);}
 auto byDepth=[](const Facet&a,const Facet&b){return a.depth>b.depth;};
 sort(faces.begin(),faces.end(),byDepth);sort(mirror.begin(),mirror.end(),byDepth);
 V edgeCol=mix(P.light,P.flash,.5f);float ew=max(.7f,1.5f*k);
 // ---- the water: sky and crystals mirrored, broken by slow ripples ----
 int hr=lround(h*.48f);
 Im rf(iw,h);
 for(int j=0;j<h;j++){int m=min(h-1,max(0,2*hr-j));for(int i=0;i<iw;i++)rf.at(i,j)=base.at(i,m)*(.3f+.45f*sm(hr+.25f*h,hr+.0f,(float)j))+P.glow*(.08f*beams.at(i,m).x);}
 for(auto&f:mirror)facet(rf,f,edgeCol,ew);
 im=move(base);
 float a=sm(6.08f,8.57f,t),approach=sm(6.24f,9.96f,t);
 for(int j=hr;j<h;j++){
 float Y=(j+.5f)/h,dd=.9f/max(.012f,Y-.48f);
 for(int i=0;i<iw;i++){
 float x=sx(i);
 float u=(x*dd+.5f*cam.sway)*255.f,v=(dd*.54f+z*.51f)*243.f;
 V g=waves.get(.6f*u+tm*9,.55f*v-tm*7)+waves.get(u*.9f-tm*5,v*.93f+tm*8)*.5f;
 float amp=k*(2.2f+9.f*sm(.5f,1.f,Y));
 V r=rf.sample(i+g.x*amp,j+g.y*amp*.6f);
 float fres=.28f+.7f*sm(.86f,.49f,Y);
 V c=r*fres+P.night*(.5f*(1-fres));
 float glint=sm(.9f,1.6f,g.x*.6f+g.y*.8f)*ga((x-lx)*2.2f)*sm(1.f,.55f,Y);
 c+=P.flash*(.22f*glint);
 // the orb's light trailing on the water
 c+=P.glow*(a*(.12f+.25f*approach)*ga((x+.02f*g.x)*(9-4*approach))*ga((Y-.6f)*3.2f));
 c+=mix(P.glow,P.flash,.4f)*(.22f*ga((Y-.48f)*55.f)*ga(x*2.4f));
 im.at(i,j)=mix(im.at(i,j),c,sm(hr-.5f,hr+2.f,j+.5f));
 }
 }
 for(int j=max(0,hr-(int)(.03f*h));j<min(h,hr+(int)(.03f*h));j++)for(int i=0;i<iw;i++){float Y=(j+.5f)/h-.48f;im.at(i,j)+=mix(P.glow,P.flash,.3f)*(.1f*ga(Y*70.f)*ga(sx(i)*1.6f));}
 for(auto&f:faces)facet(im,f,edgeCol,ew);
 // shafts over everything, glints on crystal tips
 for(int j=0;j<h;j++)for(int i=0;i<iw;i++)im.at(i,j)+=mix(P.light,P.flash,.5f)*(.13f*beams.at(i,j).x*(j<hr?1.f:.2f));
 Rng G(5521);
 for(int i=0;i<(int)prisms.size();i+=3){
 auto&p=prisms[i];V s=cam.project(p.b+p.d*p.L,w,h);if(s.z<.5f||s.z>13)continue;
 float tw=sq(max(0.f,sinf(1.7f*tm+G(0,tau))));if(tw<.35f)continue;
 im.star(s.x,s.y,w*.045f*tw/(.6f+.25f*s.z),cream*(tw*sm(13,4,s.z)),.3f+G(0,1));
 }
}
