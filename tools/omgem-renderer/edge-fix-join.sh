# joins the group made by edge-fix.py with the untouched rest of the film and checks every frame: bash edge-fix-join.sh <gem> <height>
set -e; g=$1; h=$2; cd /w; s=/e/wfilm-$g-$h.mp4; o=o$g-$h
python3 edge-fix.py $g $h | tail -1 > $o.log
ffmpeg -y -v error -i $s -c copy -map 0:v -t 2.1 -video_track_timescale 15360 $o-a.mp4   # packets by dts: the group before 2.133
ffmpeg -y -v error -ss 4.0 -i $s -c copy -map 0:v -video_track_timescale 15360 $o-c.mp4
printf "file $o-a.mp4\nduration 2.133333\nfile $o-b.mp4\nduration 1.866667\nfile $o-c.mp4\n" > $o.txt
ffmpeg -y -v error -f concat -safe 0 -i $o.txt -c copy -video_track_timescale 15360 -color_primaries bt709 -color_trc bt709 -colorspace bt709 -movflags +faststart n$g-$h.mp4
for x in $s n$g-$h.mp4; do ffmpeg -v error -i $x -map 0:v -fps_mode passthrough -copyts -f framemd5 - | grep -v '^#' | awk -F, '{print $3","$6}' > $o-$(basename $x | cut -c1).md5; done
python3 - <<P >> $o.log
a=[l.strip() for l in open('$o-w.md5')];b=[l.strip() for l in open('$o-n.md5')]
d=[i for i,(x,y) in enumerate(zip(a,b)) if x!=y];t=[i for i,(x,y) in enumerate(zip(a,b)) if x.split(',')[0]!=y.split(',')[0]]
print(len(a),len(b),'changed',(d[0],d[-1],len(d)) if d else None,'times differ',t[:5])
P
