// Local, read-only seasonal visual QA using the public storefront's HTML.
import express from 'express';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..');
const source=await (await fetch('http://localhost:3000/?view=3d')).text();
const app=express();
app.use('/assets',express.static(path.join(root,'public')));
app.get('/api/cart',(_req,res)=>res.json({count:0,items:[],total:0}));
app.get('/api/scene-info',(_req,res)=>res.json({}));
app.get('/api/weather',(_req,res)=>res.json({status:'unavailable'}));
for(const [season,month] of [['spring',4],['summer',7],['autumn',10],['winter',1]]){
 app.get('/'+season,(_req,res)=>res.type('html').send(source
  .replace(/data-season="[^"]+"/,`data-season="${season}"`)
  .replace(/data-season-month="[^"]+"/,`data-season-month="${month}"`)
  .replace(/data-season-now="[^"]+"/,`data-season-now="${Date.UTC(2026,month-1,15,3)}"`)
  .replace(/shop-autumn\.webp/g,`shop-${season}.webp`)));
}
app.use((_req,res)=>res.status(404).json({status:'unavailable'}));
app.listen(3140,'127.0.0.1',()=>console.log('Read-only seasonal preview on http://127.0.0.1:3140/spring'));
