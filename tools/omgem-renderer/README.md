# Opening films (entry/)

The opening (crystal-entry.js) plays textless films rendered from the OMGem-Renderer project
(C++, kept outside this public repo). All words and buttons are HTML on top of the video.

## Two small patches to the renderer

- `studio/main.cpp`: `scene.drawUI(buf);` becomes `if(!getenv("NOUI"))scene.drawUI(buf);`
  so `NOUI=1` renders without the baked-in menu, titles and buttons (the plate's logo stays).
- `studio/core.h`: a fourth palette (amethyst) after the golden one, used only for the amethyst hero loop:
  `{rgb(0x0c0518),rgb(0x3b1466),rgb(0x8c4fd6),rgb(0xc9a4ff),rgb(0xf0e2ff),rgb(0xe2d6f2),rgb(0x8e74ab),rgb(0x2e1747),rgb(0xb57dff)}`

## Render (Docker Desktop, about 4 minutes on a 6-core CPU)

Copy `web-render.sh` and `web-encode.sh` into the renderer folder, then:

```
docker build -t omgem-render tools/omgem-renderer
docker run --rm -v <renderer>:/work omgem-render bash web-render.sh build
docker run --rm -v <renderer>:/work omgem-render bash -c "for i in 0 1 2; do bash web-render.sh film $i; done; for i in 0 1 2 3; do bash web-render.sh hero $i; done"
docker run --rm -v <renderer>:/work -v <this repo>:/site omgem-render bash web-encode.sh /site/entry
```

Ids: 0 aquamarine, 1 rose quartz, 2 golden rutilated quartz, 3 amethyst (hero only, entering opens gem.js).
The golden film is re-encoded at CRF 28 (720) and 27 (1080) to keep it near 7 MB on phones.
After new renders bump `V` in crystal-entry.js so browsers fetch the new files.

## Timeline used by crystal-entry.js

- hero loop: t = -5.77 to 2.13 s, last second cross-faded into the first, the film starts at 2.13 s
- holds at 10.88 s (Collect) and 14.72 s (String it), just before the taps of the reference (10.93, 14.76)
- end line from 16.37 s, buttons Start designing and Home after it, the film ends on the plate at 19 s

Fonts in entry/fonts are Cormorant Garamond, Jost and Manrope from the renderer, SIL Open Font License (OFL-*.txt).

## Landscape (desktop) renders

The scenes take an image width `IW` larger than the composition width `w` (env var `IW`):
the middle `w` columns are the portrait shot, the sides extend the same world
(`Scene::iw`, `ox=(iw-w)/2`, `sx(i)`; `Lens::ox` shifts projections). `IW=w` gives the
portrait output unchanged (PSNR ~70 dB vs before, float rounding only).
`web-render.sh wfilm N` / `whero N` render 1920x1080 masters (w=608); `web-encode.sh`
writes `entry/wfilm-*`, `entry/whero-*`. The page picks them when the window is wider than tall.

## Amethyst (scene 3)

The live amethyst film is the "amethyst canyon" from the OMGem-Amethyst source package
(`studio/canyon.h`, not in this repo). It is dropped into `studio/` with three changes so it
follows the other gems: projections take `ox` and buffers are `iw` wide (landscape), and its
water, light shafts, glints and motes run on `T = elapsed + A` (hold loops). Hooked in with
`if(id==3){canyon();orb();}`, the canyon window `t<12.88` for id 3, `grotto::form()` at start,
palette 3 from the package's `core.h`, no id-3 bloom override in `optics.h`; sound is the
package's `sound.py` (its `mix.wav` becomes `build/sound3.wav`). Portrait frames match the
package's clean film at 39-43 dB PSNR (its H.264 encode). `cave.h` here is the earlier geode
cave, kept for reference only.

## Hold loops

`HOLD=<story s>` stops the story clock (camera pose, layout) and runs the ambient clock
(`Scene::A`, `ta`, `Lens::time`). `web-hold.sh` renders 8 s loops for the three waits
(frames 326, 441, 569), starting on the film's own frame and crossfading the last second into
ambient -1..0 s: `entry/hold-<id>-<k>-*.mp4`, landscape `whold-*`.

## v5 films (60 fps, path-traced plate)

- `plate_blender.py`: the plate part (11.87 s to the end) in Blender Cycles: drilled glass beads, porcelain plate, satin, gold cord. Resumable; writes 16-bit frames and `pos.txt` (screen position of every bead).
- `plate_film.h`: lays the shrinking crystal world over the bead and adds the glints; included by the `studio60` copy of the renderer (story time `q/60`).
- `web-film60.sh`: encodes everything: 2560x1440 / 1080 / 720 wide and 1080x1920 / 720x1280 tall, silent, with the sound as `film-<id>.m4a`.
- `crystal-entry.js` picks the size, plays the sound as its own track and holds on the loops `hold-<id>-<k>`. Raise `V` there (and the posters in index.html) when films change.
