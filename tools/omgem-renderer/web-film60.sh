#!/usr/bin/env bash
# 60 fps web films (v5): textless, silent, 2560x1440 / 1080x1920 masters straight from build/render60
# (studio60 = studio + plate_film.h, story time q/60), sound as its own file.
#   web-film60.sh hero ID | hold ID K (holdw / holdt: one shape) | film ID (filmw / filmt: one shape) | sound     out: $D
# film and hold 1/2 need the Blender frames in $FR/<id>-wide and $FR/<id>-tall
set -euo pipefail
cd "$(dirname "$0")"; D=${D:-/o}; FR=${FR:-/fr}; mkdir -p "$D"; export OMP_NUM_THREADS=${OMP_NUM_THREADS:-10} NOUI=1
C='-an -c:v libx264 -preset slow -profile:v high -color_primaries bt709 -colorspace bt709 -color_trc bt709 -movflags +faststart'
Y='out_color_matrix=bt709:out_range=tv:flags=lanczos+accurate_rnd+full_chroma_int,format=yuv420p'
raw(){ echo "-f rawvideo -framerate 60 -pixel_format bgra -s $1 -i -"; }
# levels that phones decode in hardware: 1080p60 High 4.2 (needs 4 reference frames), 1440p60 High 5.1; bitrate peaks capped
L2='-refs 4 -level 5.1 -maxrate 26M -bufsize 26M'; L1='-refs 4 -level 4.2 -maxrate 18M -bufsize 18M'; L0='-refs 4 -level 4.1 -maxrate 9M -bufsize 9M'
# A key frame every second shows as a faint pulse on quiet pictures. Loops get one at their start, films only where
# playback starts or stops (2.13, 10.88, 14.72 s) and at a few moments with a lot of movement.
case $1 in film*) C="$C -x264-params keyint=600:scenecut=0:ipratio=1.2 -force_key_frames 2.12,4,6.5,8.6,10.86,12.2,14.71,17";; *) C="$C -x264-params keyint=1000:scenecut=0:ipratio=1.1";; esac
# $1 render args  $2 filter before scaling  $3 name; q = crf offset
wide(){ local pre=$2 n=$3; IW=2560 build/render60 $1 2>/dev/null | ffmpeg -y -v error $(raw 2560x1440) -filter_complex "[0]${pre}split=3[a][b][c];[a]scale=2560:1440:$Y[x];[b]scale=1920:1080:$Y[y];[c]scale=1280:720:$Y[z]" \
  -map '[x]' $C $L2 -crf $((23+Q)) "$D/w$n-1440.mp4" -map '[y]' $C $L1 -crf $((22+Q)) "$D/w$n-1080.mp4" -map '[z]' $C $L0 -crf $((23+Q)) "$D/w$n-720.mp4"; }
tall(){ local pre=$2 n=$3; build/render60 $1 2>/dev/null | ffmpeg -y -v error $(raw 1080x1920) -filter_complex "[0]${pre}split=2[a][b];[a]scale=1080:1920:$Y[x];[b]scale=720:1280:$Y[y]" \
  -map '[x]' $C $L1 -crf $((22+Q)) "$D/$n-1080.mp4" -map '[y]' $C $L0 -crf $((23+Q)) "$D/$n-720.mp4"; }
frames(){ local d=/tmp/plate-$1; mkdir -p $d; (cd $FR/$1; ls | grep -E "^(${2:-0...|10..|11[0-3].})\.png\$" | sed "s|^|$FR/$1/|") | xargs -P 8 -I{} sh -c 'o='$d'/$(basename {} .png).ppm; [ -s $o ] || ffmpeg -y -v error -i {} -pix_fmt rgb48be $o'; cp $FR/$1/pos.txt $FR/$1/mask-*.pgm $FR/$1/crop-*.txt $d/; export PLATE=$d; }
id=${2:-0}; Q=0; [ "$id" = 2 ] && [[ "$1" != hold* ]] && Q=4   # thousands of gold threads: a little more compression, but not in the loops (their seam would show)
LOOP(){ echo "split[p][q];[p]trim=start_frame=60,setpts=PTS-STARTPTS[r];[q]trim=end_frame=60,setpts=PTS-STARTPTS[s];[r][s]xfade=transition=fade:duration=1:offset=$1,"; }
case $1 in
hero) L=$(LOOP 5.9); wide "$id 810 -346 130" "$L" hero-$id; tall "$id 1080 -346 130" "$L" hero-$id
  ffmpeg -y -v error -i "$D/whero-$id-1440.mp4" -frames:v 1 -vf scale=1600:-2:flags=lanczos -c:v libwebp -quality 80 "$D/whero-$id.webp"
  ffmpeg -y -v error -i "$D/hero-$id-1080.mp4" -frames:v 1 -vf scale=810:-2:flags=lanczos -c:v libwebp -quality 80 "$D/hero-$id.webp";;
hold) $0 holdw $id $3; $0 holdt $id $3;;
holdw|holdt) k=$3; H=$(python3 -c "print([652,883,1139][$k]/60)"); L=$(LOOP 7); export HOLD=$H; P=(- '0870|2...|30..' '1020|10[789].|1[1-6]..|31..')
  if [ $1 = holdw ]; then [ $k = 0 ] || frames $id-wide "${P[$k]}"; wide "$id 810 -60 480" "$L" hold-$id-$k
  else [ $k = 0 ] || frames $id-tall "${P[$k]}"; tall "$id 1080 -60 480" "$L" hold-$id-$k; fi;;
film) $0 filmw $id; $0 filmt $id;;
filmw) frames $id-wide; wide "$id 810 0 1140" "" film-$id;;
filmt) frames $id-tall; tall "$id 1080 0 1140" "" film-$id;;
sound) for i in 0 1 2 3; do ffmpeg -y -v error -i build/sound$i.wav -t 19 -c:a aac -b:a 128k -ac 2 -movflags +faststart "$D/film-$i.m4a"; done;;
esac
