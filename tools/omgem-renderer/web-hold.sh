#!/usr/bin/env bash
# Hold loops: where the film waits for the customer (collect, string, end), the story clock stops and
# the ambient clock runs on (HOLD=<story s>, frame q = ambient q/30 s past it). 8 s loop that starts on
# the film's own frame; its last second crossfades into ambient -1..0 s, so it wraps seamlessly.
#   out: $D/hold-<id>-<k>-{720,1080}.mp4 (portrait) and $D/whold-<id>-<k>-{720,1080}.mp4 (landscape)
set -euo pipefail
cd "$(dirname "$0")"; D=${D:-/site/entry}; mkdir -p out
export OMP_NUM_THREADS=${OMP_NUM_THREADS:-12}
g++ -std=c++17 -march=native -ffast-math -O3 -fopenmp studio/main.cpp -o build/render -l:libcairo.so.2 -l:libfreetype.so.6
X='-c:v libx264 -preset slow -profile:v high -pix_fmt yuv420p -color_primaries bt709 -colorspace bt709 -color_trc bt709 -movflags +faststart -an'
LOOP='[0]split[x][y];[x]trim=start_frame=30,setpts=PTS-STARTPTS[a];[y]trim=end_frame=30,setpts=PTS-STARTPTS[b];[a][b]xfade=transition=fade:duration=1:offset=7'
holds=(326 441 569)
for id in ${IDS:-0 1 2}; do for k in 0 1 2; do
  H=$(python3 -c "print(${holds[$k]}/30)")
  HOLD=$H NOUI=1 build/render $id 1080 -30 240 2>/dev/null | ffmpeg -y -v error -f rawvideo -framerate 30 -pixel_format bgra -s 1080x1920 -i - -filter_complex "$LOOP,scale=out_color_matrix=bt709:out_range=tv,format=yuv420p" -c:v libx264 -preset slow -crf 14 -an out/hold-$id-$k.mp4
  HOLD=$H IW=1920 NOUI=1 build/render $id 608 -30 240 2>/dev/null | ffmpeg -y -v error -f rawvideo -framerate 30 -pixel_format bgra -s 1920x1081 -i - -filter_complex "$LOOP,scale=1920:1080:out_color_matrix=bt709:out_range=tv,format=yuv420p" -c:v libx264 -preset slow -crf 14 -an out/whold-$id-$k.mp4
  for r in 1080 720; do
    ffmpeg -y -v error -i out/hold-$id-$k.mp4 -vf "scale=-2:$((r*16/9)):flags=lanczos" $X -crf 25 -g 30 "$D/hold-$id-$k-$r.mp4"
    ffmpeg -y -v error -i out/whold-$id-$k.mp4 -vf "scale=-2:$r:flags=lanczos" $X -crf 25 -g 30 "$D/whold-$id-$k-$r.mp4"
  done
  echo "done $id $k"
done; done
ls -l "$D"/*hold-*
