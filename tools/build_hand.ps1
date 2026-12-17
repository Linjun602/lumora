param($in, $outDir)
# Builds the try-on hand image (photo: Pixabay 357335, Pixabay Content License):
#  - a smooth wall gradient fitted to the photo's wall, the photo laid on it with feathered edges
#  - the forearm continued past the photo along its own direction (skin only), so it never ends in a cut
#  - an alpha mask of the skin, used in the page to hide the back half of the bracelet
Add-Type -AssemblyName System.Drawing
$src = @'
using System;using System.Drawing;using System.Drawing.Imaging;using System.Runtime.InteropServices;
public static class HM4{
 static byte[] a;static int W,H,S;
 static double Skin(int B,int R){return Math.Max(0,Math.Min(1,(R-B-30)/20.0));}
 static void Px(double x,double y,out double r,out double g,out double b){int ix=(int)Math.Max(0,Math.Min(W-1,Math.Round(x))),iy=(int)Math.Max(0,Math.Min(H-1,Math.Round(y)));int i=iy*S+ix*3;b=a[i];g=a[i+1];r=a[i+2];}
 static double SS(double e0,double e1,double x){double t=Math.Max(0,Math.Min(1,(x-e0)/(e1-e0)));return t*t*(3-2*t);}
 public static void Build(string inp,string outJpg,string outMask,int P,double p0x,double p0y,double ux,double uy,int maskDiv,double feather){
  var bm=new Bitmap(inp);W=bm.Width;H=bm.Height;var d=bm.LockBits(new Rectangle(0,0,W,H),ImageLockMode.ReadOnly,PixelFormat.Format24bppRgb);S=d.Stride;a=new byte[S*H];Marshal.Copy(d.Scan0,a,0,a.Length);bm.UnlockBits(d);bm.Dispose();
  int OW=W+2*P,OH=H+2*P;var o=new Bitmap(OW,OH,PixelFormat.Format24bppRgb);var od=o.LockBits(new Rectangle(0,0,OW,OH),ImageLockMode.WriteOnly,PixelFormat.Format24bppRgb);int OS=od.Stride;var ob=new byte[OS*OH];
  for(int y=0;y<OH;y++)for(int x=0;x<OW;x++){double px=x-P,py=y-P;
   // wall: light at the top left, darker towards the bottom right (fitted to the photo)
   double f=Math.Max(0,Math.Min(1,((px-300)*.7+(py-300)*.7)/1300.0));f=Math.Pow(f,1.4);
   double r=205-80*f,g=197-89*f,b=186-88*f;
   // forearm continued beyond the line through p0 (perpendicular to u)
   double t=(px-p0x)*ux+(py-p0y)*uy;
   double sv=Math.Abs((px-p0x)*(-uy)+(py-p0y)*ux);if(t<220&&sv<190){double sr,sg,sb;Px(px-ux*t,py-uy*t,out sr,out sg,out sb);double k=Skin((int)sb,(int)sr)*(1-SS(120,220,t));double sh=1+Math.Max(-.12,Math.Min(0,t)/2500.0);r+=(sr*sh-r)*k;g+=(sg*sh-g)*k;b+=(sb*sh-b)*k;}
   // the photo, faded out near its edges
   if(px>=0&&py>=0&&px<W&&py<H){double e=Math.Min(Math.Min(px,py),Math.Min(W-1-px,H-1-py));double sr,sg,sb;Px(px,py,out sr,out sg,out sb);double al=Math.Max(SS(0,feather,e),Skin((int)sb,(int)sr)*SS(0,220,e));r+=(sr-r)*al;g+=(sg-g)*al;b+=(sb-b)*al;}
   int di=y*OS+x*3;ob[di]=(byte)Math.Max(0,Math.Min(255,b));ob[di+1]=(byte)Math.Max(0,Math.Min(255,g));ob[di+2]=(byte)Math.Max(0,Math.Min(255,r));}
  Marshal.Copy(ob,0,od.Scan0,ob.Length);o.UnlockBits(od);
  var enc=Array.Find(ImageCodecInfo.GetImageEncoders(),e=>e.MimeType=="image/jpeg");var ep=new EncoderParameters(1);ep.Param[0]=new EncoderParameter(Encoder.Quality,84L);o.Save(outJpg,enc,ep);o.Dispose();
  int MW=OW/maskDiv,MH=OH/maskDiv;var m=new Bitmap(MW,MH,PixelFormat.Format32bppArgb);
  for(int y=0;y<MH;y++)for(int x=0;x<MW;x++){double s=0;int n=0;for(int j=0;j<maskDiv;j+=2)for(int i=0;i<maskDiv;i+=2){int di=(y*maskDiv+j)*OS+(x*maskDiv+i)*3;s+=Skin(ob[di],ob[di+2]);n++;}
   m.SetPixel(x,y,Color.FromArgb((int)(s/n*255),0,0,0));}
  m.Save(outMask,ImageFormat.Png);m.Dispose();}
}
'@
Add-Type -TypeDefinition $src -ReferencedAssemblies System.Drawing
# p0: a line across the forearm well inside the photo; u: the arm's direction, towards the hand
[HM4]::Build($in, (Join-Path $outDir 'hand-f.jpg'), (Join-Path $outDir 'hand-f-mask.png'), 480, 283, 1161, 0.76, -0.65, 4, 300)
Get-ChildItem $outDir | Select-Object Name, Length
