"""Small WebP copies of the bead pictures (beads/*.png, deco/*.png). The shop shows the .webp files; the .png stay as originals.
Run after adding or changing a bead picture:  python tools/webp_beads.py
Uses the browser that is on every Windows computer (Edge) as the encoder, so nothing has to be installed."""
import http.server, json, pathlib, subprocess, sys, tempfile, threading, urllib.parse
ROOT = pathlib.Path(__file__).resolve().parent.parent
EDGE = r'C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe'
todo = [p.relative_to(ROOT).as_posix() for d in ('beads', 'deco') for p in sorted((ROOT / d).glob('*.png'))
        if not p.with_suffix('.webp').exists() or p.with_suffix('.webp').stat().st_mtime < p.stat().st_mtime]
if not todo: sys.exit('nothing to do')
PAGE = '''<script>(async()=>{for(const f of %s){try{const i=new Image();i.src='/'+f;await i.decode();const c=document.createElement('canvas');c.width=i.naturalWidth;c.height=i.naturalHeight;c.getContext('2d').drawImage(i,0,0);
const b=await new Promise(r=>c.toBlob(r,'image/webp',.86));if(b.type!=='image/webp')throw 0;await fetch('/'+f,{method:'POST',body:b})}catch(e){await fetch('/fail/'+f,{method:'POST'})}}fetch('/done',{method:'POST'})})()</script>''' % json.dumps(todo)
done, bad = threading.Event(), []
class H(http.server.SimpleHTTPRequestHandler):
    def __init__(s, *a): super().__init__(*a, directory=str(ROOT))
    def log_message(s, *a): pass
    def do_GET(s):
        if s.path != '/': return super().do_GET()
        s.send_response(200); s.send_header('Content-Type', 'text/html'); s.end_headers(); s.wfile.write(PAGE.encode())
    def do_POST(s):
        f = urllib.parse.unquote(s.path[1:]); body = s.rfile.read(int(s.headers.get('Content-Length') or 0))
        if f in todo: (ROOT / f).with_suffix('.webp').write_bytes(body)
        elif f == 'done': done.set()
        else: bad.append(f)
        s.send_response(204); s.end_headers()
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), H); threading.Thread(target=srv.serve_forever, daemon=True).start()
with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as t:
    p = subprocess.Popen([EDGE, '--headless=new', '--disable-gpu', '--user-data-dir=' + t, f'http://127.0.0.1:{srv.server_port}/'], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    ok = done.wait(90); p.terminate(); p.wait(10)
size = lambda e: sum((ROOT / f).with_suffix(e).stat().st_size for f in todo if (ROOT / f).with_suffix(e).exists()) // 1024
print('finished' if ok else 'TIMED OUT', len(todo), 'pictures,', size('.png'), 'KB ->', size('.webp'), 'KB', 'failed:', bad)
