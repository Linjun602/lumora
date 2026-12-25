"""Landscape films: the crystal overlay ended in a vertical cut at 3.63-3.80 s. Continues it along its slanted side, re-encodes only the
group 2.133-4.0 s with the original x264 settings (same SPS/PPS) so it can be joined with -c copy. /e = entry folder, /w = work folder. python3 edge-fix.py <gem 0-3> <720|1080|1440>"""
import subprocess,numpy as np,sys,os,hashlib
g,H=sys.argv[1],int(sys.argv[2]);W=H*16//9;src=f'/e/wfilm-{g}-{H}.mp4';o=f'/w/o{g}-{H}'
CRF,VB={720:(23,9000),1080:(22,18000),1440:(23,26000)}[H]
if g=='2':CRF+=4
A,B=128,240                                    # frames 2.1333 .. 4.0 (one closed group of pictures)
run=lambda c,**k:subprocess.run(c,check=True,capture_output=True,**k)
raw=run(['ffmpeg','-v','error','-i',src,'-vf',f'trim=start_frame={A}:end_frame={B},setpts=PTS-STARTPTS','-fps_mode','passthrough','-f','rawvideo','-pix_fmt','yuv420p','-']).stdout
fs=W*H*3//2;a=np.frombuffer(raw,np.uint8).reshape(-1,fs).copy();assert len(a)==B-A,len(a)
sc=W/1280;rng=np.random.default_rng(1);log=[]
def smooth(v,r):
    k=np.exp(-np.arange(-3*r,3*r+1)**2/(2*r*r));k/=k.sum();return np.convolve(np.pad(v,3*r,mode='edge'),k,'valid')
for n in range(218,230):                        # 3.633 .. 3.817 s
    f=a[n-A];Y=f[:W*H].reshape(H,W);t=n/60
    guess=99.5+max(0,(3.7167-t)*60*8)
    x=Y.astype(np.float32);d=x[:,2:]-x[:,:-2];lo,hi=int((guess-4)*sc),int((guess+5)*sc)
    s=np.percentile(d[:,lo:hi],92 if t<3.675 else 60,axis=0);x0=lo+int(s.argmax())+1;log.append((round(t,3),x0,round(float(s.max()),1)))
    if s.max()<2:continue
    for pw,ph,off,c in((W,H,0,1),(W//2,H//2,W*H,2),(W//2,H//2,W*H*5//4,2)):
        P=f[off:off+pw*ph].reshape(ph,pw);q=P.astype(np.float32);e=x0/c;m=max(2,round(2*sc/c));i=int(np.ceil(e))
        D=q[:,i+1:i+1+m].mean(1)-q[:,i-2-m:i-2+1].mean(1)
        if c==1:D=np.maximum(D,0)
        D=smooth(D,max(1,round(2*sc/c)))
        xs=np.arange(i+1);u=np.clip((e-1-xs)/(e-1),0,1);fall=(1-u)**2*(1+2*u)*(1-u*.35)      # 1 at the cut, 0 at the picture's edge
        rows=np.arange(ph)[:,None]-np.maximum(e-1-xs,0)[None]*4.08;r0=np.floor(rows).astype(int);w=rows-r0   # follow the slanted side of the crystal
        add=(D[np.clip(r0,0,ph-1)]*(1-w)+D[np.clip(r0+1,0,ph-1)]*w)*fall[None]
        base=q[:,:i+1].copy();base[:,i-2:i+1]=q[:,i-3:i-2]                         # the soft pixels of the cut itself
        P[:,:i+1]=np.clip(base+add+rng.uniform(-.5,.5,base.shape),16,240).round().astype(np.uint8)
print(g,H,log)
x264=f'ref=4:me=hex:subme=8:trellis=2:direct=auto:rc-lookahead=50:bframes=3:b-pyramid=normal:b-adapt=1:keyint=600:min-keyint=60:scenecut=0:ipratio=1.2:vbv-maxrate={VB}:vbv-bufsize={VB}:threads=18:lookahead-threads=3'
subprocess.run(['ffmpeg','-y','-v','error','-f','rawvideo','-pix_fmt','yuv420p','-s',f'{W}x{H}','-framerate','60','-color_range','tv','-colorspace','bt709','-color_trc','bt709','-color_primaries','bt709','-i','-','-c:v','libx264','-profile:v','high','-level',{720:'4.1',1080:'4.2',1440:'5.1'}[H],'-crf',str(CRF),'-x264-params',x264,'-video_track_timescale','15360',o+'-b.mp4'],input=a.tobytes(),check=True)
ex=lambda f:run(['ffprobe','-v','error','-show_entries','stream=extradata_hash,level','-show_data_hash','md5','-of','csv=p=0',f]).stdout.decode().strip()
print(ex(src),ex(o+'-b.mp4'))
