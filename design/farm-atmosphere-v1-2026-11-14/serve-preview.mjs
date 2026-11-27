// Local visual QA only; never mounted by the application.
import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const dir=path.dirname(fileURLToPath(import.meta.url)),publicDir=path.resolve(dir,'../../public');
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.png':'image/png','.webp':'image/webp'};
http.createServer(async(req,res)=>{try{
 const url=new URL(req.url,'http://localhost'),file=url.pathname==='/'?path.join(dir,'preview.html'):url.pathname==='/preview.js'?path.join(dir,'preview.js'):url.pathname.startsWith('/assets/')?path.resolve(publicDir,'.'+decodeURIComponent(url.pathname.slice(7))):null;
 if(!file||(!file.startsWith(publicDir+path.sep)&&file!==path.join(dir,'preview.html')&&file!==path.join(dir,'preview.js'))){res.writeHead(404);res.end();return;}
 res.setHeader('Content-Type',mime[path.extname(file)]||'application/octet-stream');res.end(await fs.readFile(file));
 }catch{res.writeHead(404);res.end();}
}).listen(4178,'127.0.0.1',()=>console.log('Visual preview http://127.0.0.1:4178'));
