const http = require('node:http'), fs = require('node:fs'), path = require('node:path');
const types = {'.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css','.json':'application/json; charset=utf-8','.md':'text/markdown; charset=utf-8','.woff2':'font/woff2','.png':'image/png','.webp':'image/webp','.jpg':'image/jpeg','.svg':'image/svg+xml','.mp3':'audio/mpeg'};
http.createServer((req,res)=>{
  let file;
  try { file=decodeURIComponent(new URL(req.url,'http://localhost').pathname.slice(1))||'index.html' } catch {res.writeHead(400).end();return}
  if(!/^(?:(?:audio|beads|bg|deco|fonts|lang|tools|图片)\/)?[^\/:\\]+$/u.test(file)||!Object.hasOwn(types,path.extname(file))||file==='admin.html'){res.writeHead(404).end();return}
  fs.readFile(path.join(__dirname,file),(err,data)=>{
    if(err){res.writeHead(404).end();return}
    res.writeHead(200,{'Content-Type':types[path.extname(file)]});res.end(data)
  })
}).listen(4186,'127.0.0.1')
