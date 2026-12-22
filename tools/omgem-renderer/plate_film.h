// The plate part of the film: path-traced frames from plate_blender.py (PLATE=<dir> with <frame>.ppm, 16 bit,
// and pos.txt), with the shrinking crystal world laid over the bead until it has turned to stone.
#include <map>
struct PlateFrames{
 string dir;map<int,vector<float>> pos;
 void load(){if(auto d=getenv("PLATE")){dir=d;ifstream in(dir+"/pos.txt");string l;while(getline(in,l)){istringstream s(l);int f;s>>f;vector<float> v;float x;while(s>>x)v.push_back(x);if(v.size()==60)pos[f]=v;}prepare();}}
 Im read(string name){
 FILE*f=fopen((dir+"/"+name+".ppm").c_str(),"rb");if(!f){fprintf(stderr,"missing %s\n",name.c_str());exit(3);}
 int w,h,m;if(fscanf(f,"P6 %d %d %d",&w,&h,&m)!=3)exit(3);fgetc(f);Im o(w,h);vector<unsigned char> b((size_t)w*h*6);if(fread(b.data(),1,b.size(),f)!=b.size())exit(3);fclose(f);
 for(int i=0;i<w*h;i++){auto p=&b[i*6];o.px[i]=V((p[0]*256+p[1])/65535.f,(p[2]*256+p[3])/65535.f,(p[4]*256+p[5])/65535.f);}return o;}
 // m: how much of the inner picture shows; crop-<k>.txt: where its corner lies (inner_crop.py)
 vector<unsigned char> m[3];int cx[3],cy[3];
 void prepare(){for(int k=1;k<3;k++){FILE*f=fopen((dir+"/mask-"+to_string(k)+".pgm").c_str(),"rb");if(!f)continue;int w,h,x;if(fscanf(f,"P5 %d %d %d",&w,&h,&x)!=3)exit(3);fgetc(f);m[k].resize((size_t)w*h);if(fread(m[k].data(),1,m[k].size(),f)!=m[k].size())exit(3);fclose(f);
 ifstream c(dir+"/crop-"+to_string(k)+".txt");if(!(c>>cx[k]>>cy[k]))exit(3);}}
 void inner(Im&o,const Im&p,int k){if(m[k].size()!=o.px.size()){fprintf(stderr,"mask %d\n",k);exit(3);}
 for(int j=0;j<p.h;j++)for(int i=0;i<p.w;i++){int X=i+cx[k],Y=j+cy[k];if(X<0||Y<0||X>=o.w||Y>=o.h)continue;float a=m[k][(size_t)Y*o.w+X]/255.f;if(a>0){V&c=o.px[(size_t)Y*o.w+X];c=c*(1-a)+p.px[(size_t)j*p.w+i]*a;}}}
};
inline PlateFrames plateFrames;
inline float tone(float x){return x<.842f?max(x,0.f):1.f-.158f/(1+(x-.842f)*6.33f);}
void Scene::plate(){
 // q: the cloth and plate; in: the turning beads, laid over the inside of the plate (see plate_blender.py)
 bool loop=getenv("HOLD");int q=lround(t*60),in=-1,k=0,a=lround(A*60);
 if(loop&&q>870&&q<890){k=1;in=2000+(a+480)%480;}else if(q>1020){k=2;in=q+(loop?a:0);}
 if(q>870&&q<887)q=870;if(q>1020)q=1020;if(iw==w)q=max(q,718); // portrait: the orb still covers the whole picture before that
 char nm[8];snprintf(nm,8,"%04d",q);Im world=move(im);for(auto&c:world.px)c=V(tone(c.x),tone(c.y),tone(c.z));
 im=plateFrames.read(nm);
 if(loop&&k){ // the satin breathes: 13 rendered stages, there and back once in the 8 s
 float s=6+6*powf(sinf(2*pi*A/8),3),f=floorf(s);int u=min(11,(int)f);f=s-u;Im b;char e[8];
 snprintf(e,8,"%04d",2900+100*k+u);im=plateFrames.read(e);snprintf(e,8,"%04d",2901+100*k+u);b=plateFrames.read(e);
 for(size_t i=0;i<im.px.size();i++)im.px[i]=im.px[i]*(1-f)+b.px[i]*f;}
 if(in>=0){char e[8];snprintf(e,8,"%04d",in);plateFrames.inner(im,plateFrames.read(e),k);}
 if(im.w!=iw||im.h!=h)im=im.resized(iw,h);
 float worldMix=sm(12.86f,12.37f,t);
 if(worldMix>0){
 float R=w*(.056f+.118f*(1-sm(12.77f,13.48f,t))+.129f*(1-sm(12.33f,12.82f,t))+.137f*(1-sm(12.13f,12.50f,t))+1.64f*sq(1-sm(11.87f,12.35f,t)));
 float X=ox+.5f*w,Y=h*(.47f-.043f*sm(12.54f,13.14f,t));
 // settle exactly onto the path-traced bead, so its edge never shows behind the world: a sphere this close to the
 // lens is seen as an ellipse, stretched away from the camera's axis (camera() in plate_blender.py)
 float Ry=R;auto b0=plateFrames.pos.find(q);
 if(b0!=plateFrames.pos.end()){bool wd=iw>w;float k=h/(wd?1440.f:1920.f),pp=sm(12.f,13.62f,t),fo=h*.5f/(wd?.24f:1.05f*16/9/5),ax=h*((wd?.475f:.55f)+.60f*sq(1-pp));
 float r=b0->second[2]*k/fo,tb=(b0->second[1]*k-ax)/fo,b=atanf(tb),sa=min(.95f,r*cosf(b)),a=asinf(sa),lo=tanf(max(-1.4f,b-a)),hi=tanf(min(1.4f,b+a)),e=sm(12.08f,12.17f,t);
 X=lerp(X,ox+.5f*w,e);Y=lerp(Y,ax+fo*(lo+hi)*.5f,e);Ry=lerp(R,fo*(hi-lo)*.507f,e);R=lerp(R,fo*sa/root(max(.02f,sq(cosf(b))-sa*sa))*1.014f,e);}
 im.region(X,Y,R+1,Ry+1,[&](V&o,float u,float v){
 float x=u/R,y=v/Ry,d2=x*x+y*y;if(d2>=1)return;float z=root(1-d2),d=root(d2);
 float f=sm(11.936f,12.296f,t),distort=.834f+.164f*(1-z);
 V c=world.sample(lerp(X+u,ox+.50f*w+x*w*.493f*distort,f),lerp(Y+v,.494f*h+y*h*.495f*distort,f));
 c=mix(c,P.light,(.085f+.36f*(1-z))*f);c=mix(c,glass(c,P.flash,x,y,z,R,ta,1.f),sm(11.895f,12.26f,t));c+=P.flash*(.055f*ga((d-.97f)*36));
 o=mix(o,V(min(1.f,c.x),min(1.f,c.y),min(1.f,c.z)),worldMix*sat((1.f-d)*R));});
 }
 auto it=plateFrames.pos.find(in>=0?in:q);if(it!=plateFrames.pos.end())for(int i=0;i<20;i++){
 float x=it->second[i*3]*iw/(iw>w?2560.f:1080.f),y=it->second[i*3+1]*h/(iw>w?1440.f:1920.f),r=it->second[i*3+2]*h/(iw>w?1440.f:1920.f),flash=0;
 if(i==0)flash=.8f*ga((t-13.70f)*7.f)+.6f*ga((t-12.47f)*8.f);
 if(i==17)flash=.85f*ga((t-17.05f)*6.81f);if(i==4)flash=.85f*ga((t-17.40f)*6.8f);if(i==11)flash=.85f*ga((t-17.80f)*6.91f);if(i==1)flash=ga((t-18.45f)*6.82f)*.6f;
 if(A>0&&i%4==1)flash=max(flash,.7f*ga((fmodf(A+i*1.07f,5.3f)-2.65f)*6.8f)*sm(0.f,.7f,A)*sm(8.f,7.3f,A));
 if(flash>.007f)im.star(x-r*.27f,y-r*.45f,w*.060f*flash,cream*flash,.34f);}
}
