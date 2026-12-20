#!/usr/bin/env bash
# Web versions of the masters in out/ -> $1 (the site's entry/ folder)
set -euo pipefail
cd "$(dirname "$0")"
D=${1:-/site/entry}; mkdir -p "$D"
X='-c:v libx264 -preset slow -profile:v high -pix_fmt yuv420p -color_primaries bt709 -colorspace bt709 -color_trc bt709 -movflags +faststart'
for id in ${FILMS:-0 1 2}; do
  for r in 720 1080; do
    crf=$([ $r = 720 ] && echo 25 || echo 24)
    ffmpeg -y -v error -i out/film-$id.mp4 -vf "scale=$r:-2:flags=lanczos" $X -crf $crf -g 15 -c:a aac -b:a 96k -ac 2 "$D/film-$id-$r.mp4"
  done
done
for id in ${HEROES:-0 1 2 3}; do
  # 237 frames: crossfade the last second back into the first so the loop has no seam
  for r in 720 1080; do
    crf=$([ $r = 720 ] && echo 25 || echo 24)
    ffmpeg -y -v error -i out/hero-$id.mp4 -filter_complex "[0]split[x][y];[x]trim=start_frame=30,setpts=PTS-STARTPTS[a];[y]trim=end_frame=30,setpts=PTS-STARTPTS[b];[a][b]xfade=transition=fade:duration=1:offset=5.9,scale=$r:-2:flags=lanczos" $X -crf $crf -g 30 -an "$D/hero-$id-$r.mp4"
  done
  ffmpeg -y -v error -i "$D/hero-$id-1080.mp4" -frames:v 1 -vf "scale=540:-2:flags=lanczos" -c:v libwebp -quality 74 "$D/hero-$id.webp"
done
ls -l "$D"
# landscape (desktop): 1080p and 720p, same loop treatment
for id in ${FILMS:-0 1 2}; do
  for r in 1080 720; do
    crf=$([ $id = 2 ] && echo 28 || echo 24)
    ffmpeg -y -v error -i out/wfilm-$id.mp4 -vf "scale=-2:$r:flags=lanczos" $X -crf $crf -g 15 -c:a aac -b:a 96k -ac 2 "$D/wfilm-$id-$r.mp4"
  done
done
for id in ${HEROES:-0 1 2 3}; do
  for r in 1080 720; do
    ffmpeg -y -v error -i out/whero-$id.mp4 -filter_complex "[0]split[x][y];[x]trim=start_frame=30,setpts=PTS-STARTPTS[a];[y]trim=end_frame=30,setpts=PTS-STARTPTS[b];[a][b]xfade=transition=fade:duration=1:offset=5.9,scale=-2:$r:flags=lanczos" $X -crf 24 -g 30 -an "$D/whero-$id-$r.mp4"
  done
  ffmpeg -y -v error -i "$D/whero-$id-1080.mp4" -frames:v 1 -vf "scale=960:-2:flags=lanczos" -c:v libwebp -quality 74 "$D/whero-$id.webp"
done
ls -l "$D"/w*
