#!/usr/bin/env bash
# Builds the renderer and produces textless masters for the website.
#   films:  out/film-<id>.mp4   (0 aquamarine, 1 rose quartz, 2 golden rutilated) 1080x1920, 19 s, with sound
#   heroes: out/hero-<id>.mp4   (0..2 + 3 amethyst) t = -5.77 .. 2.13 s, the slowly turning crystal over water
# Usage: bash web-render.sh [build|film N|hero N|frame ID T W]
set -euo pipefail
cd "$(dirname "$0")"
mkdir -p build out
export OMP_NUM_THREADS=${OMP_NUM_THREADS:-12}
cmd=${1:-build}
case "$cmd" in
build)
  g++ -std=c++17 -march=native -ffast-math -O3 -fopenmp studio/gen.cpp -o build/gen
  g++ -std=c++17 -march=native -ffast-math -O3 -fopenmp studio/main.cpp -o build/render -l:libcairo.so.2 -l:libfreetype.so.6
  ffmpeg -loglevel error -y -i assets/score.flac -c:a pcm_s16le build/base.wav
  python3 studio/sound.py
  [[ -f build/field ]] || build/gen
  ;;
frame) # quick still: frame ID T W  -> out/still-ID-T.png
  id=$2; f=$(python3 -c "print(round($3*30))"); W=${4:-540}; H=$(python3 -c "print(round($W*16/9))")
  NOUI=1 build/render "$id" "$W" "$f" "$((f+1))" | ffmpeg -y -v error -f rawvideo -pix_fmt bgra -s ${W}x${H} -i - -frames:v 1 "out/still-$id-$3.png"
  ;;
film)
  id=$2
  NOUI=1 build/render "$id" 1080 0 570 2>build/film$id.log | ffmpeg -y -v error -f rawvideo -framerate 30 -pixel_format bgra -s 1080x1920 -i - -i build/sound$id.wav \
    -map 0:v:0 -map 1:a:0 -vf 'scale=out_color_matrix=bt709:out_range=tv:flags=accurate_rnd+full_chroma_int,format=yuv420p' \
    -c:v libx264 -preset slow -crf 14 -g 30 -color_primaries bt709 -colorspace bt709 -color_trc bt709 -c:a aac -b:a 192k -ar 48000 -t 19 out/film-$id.mp4
  ;;
hero)
  id=$2
  NOUI=1 build/render "$id" 1080 -173 65 2>build/hero$id.log | ffmpeg -y -v error -f rawvideo -framerate 30 -pixel_format bgra -s 1080x1920 -i - \
    -vf 'scale=out_color_matrix=bt709:out_range=tv:flags=accurate_rnd+full_chroma_int,format=yuv420p' \
    -c:v libx264 -preset slow -crf 14 -g 30 -color_primaries bt709 -colorspace bt709 -color_trc bt709 -an out/hero-$id.mp4
  ;;
esac
