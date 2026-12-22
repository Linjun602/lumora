# OMGem! · 噢！我的水晶！

Crystal bead bracelet shop: design on a physics bead plate, community designs and AR try-on, in EN / DE / ZH.

- `index.html`: the whole shop (catalogue, DIY plate, community, cart, account)
- `tryon.js`: AR try-on (camera + MediaPipe hand tracking, or a wrist photo)
- `bead3d.js`: Three.js renders for beads that have no photo yet
- `beads/`: bead photos
- `catalog.csv` + `tools/build_catalog.ps1`: the material list and the script that writes it into `index.html`

Every push to `main` is published automatically by GitHub Pages (Settings → Pages → Deploy from branch: main /root).  
Live: https://linjun602.github.io/lumora/


## Crystal, design and community pages

`crystals/`, `design/`, `community/`, `de/`, `zh/`, `guide.html` and `sitemap.xml` are generated: run `python tools/pages/build_pages.py` after changing a price, a bead or a text, and commit the result. Texts live in `tools/pages/guide-source.html` and `tools/pages/stones.py`; prices and photos come from `index.html`.
