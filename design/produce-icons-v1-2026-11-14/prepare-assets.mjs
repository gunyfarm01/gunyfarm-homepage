import {readFile,writeFile,mkdir,copyFile,stat} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import sharp from 'sharp';

const design=fileURLToPath(new URL('.',import.meta.url));
const output=path.resolve(design,'../../public/images/produce-v1');
const originals=path.join(design,'originals');
await mkdir(originals,{recursive:true});await mkdir(output,{recursive:true});
const sources=JSON.parse(await readFile(path.join(design,'sources.json'),'utf8'));
const report=[];
for(const {id,path:source} of sources){
 if(!/^[a-z_]+$/.test(id))throw new Error('Invalid illustration name');
 const original=path.join(originals,id+'.png'),target=path.join(output,id+'.webp');
 await copyFile(source,original);
 const meta=await sharp(original).metadata();
 if(!meta.hasAlpha)throw new Error(id+' needs a transparent background');
 // Web encoding only: preserve the generated composition, dimensions and alpha.
 const exists=await stat(target).then(()=>true,()=>false);
 if(!exists)await sharp(original).webp({quality:86,alphaQuality:100,effort:4}).toFile(target);
 report.push({id,width:meta.width,height:meta.height,alpha:true,originalBytes:(await stat(original)).size,webBytes:(await stat(target)).size});
}
await writeFile(path.join(design,'asset-report.json'),JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify({assets:report.length,originalBytes:report.reduce((n,a)=>n+a.originalBytes,0),webBytes:report.reduce((n,a)=>n+a.webBytes,0)}));
