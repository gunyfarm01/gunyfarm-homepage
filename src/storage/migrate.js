import {DatabaseSync} from 'node:sqlite';
import fs from 'node:fs/promises';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {tables,autoIds,withDefaults} from './schema.js';
import {detailSettings,productPhotos} from '../../public/detail-design.js';
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const digest=rows=>hash(JSON.stringify(rows.map(row=>Object.fromEntries(Object.entries(row).sort(([a],[b])=>a.localeCompare(b))))));
export async function migrationPlan(sqliteFile,uploadsDir){
 const db=new DatabaseSync(sqliteFile,{readOnly:true}),rows={};
 try{
  db.exec('BEGIN');
  if(db.prepare('PRAGMA integrity_check').get().integrity_check!=='ok'||db.prepare('PRAGMA foreign_key_check').all().length)throw Error('SQLite integrity check failed');
  for(const [table,schema] of Object.entries(tables)){
   // Backups made before the customer board existed have no board table.
   if(['board_posts','shipments','shipment_events','policy_versions'].includes(table)&&!db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name=?").get(table)){rows[table]=[];continue;}
   rows[table]=db.prepare('SELECT * FROM '+table+' ORDER BY '+schema.key).all().map(row=>withDefaults(table,{...row}));
  }
  db.exec('COMMIT');
 }finally{db.close();}
 const photos=[];
 const detail=detailSettings(rows.settings.find(s=>s.key==='farm_detail_v1')?.value);
 for(const filename of new Set([...rows.products.flatMap(p=>[p.photo,...productPhotos(p).map(photo=>photo.filename)]),...detail.photos.map(photo=>photo.filename),detail.banner.filename].filter(Boolean))){
  if(!/^[a-zA-Z0-9-]+\.webp$/.test(filename))throw Error('Unsafe photo filename in source');
  const bytes=await fs.readFile(path.join(uploadsDir,filename));photos.push({filename,bytes,sha256:hash(bytes)});
 }
 const counts=Object.fromEntries(Object.entries(rows).map(([table,values])=>[table,values.length]));
 const checksum=hash(JSON.stringify({rows:Object.fromEntries(Object.entries(rows).map(([table,values])=>[table,digest(values)])),photos:photos.map(({filename,sha256})=>({filename,sha256}))}));
 return {rows,photos,summary:{counts,photos:photos.length,checksum,sessions:'excluded',credentials:'configure separately'}};
}
export async function verifyMigration(plan,store){
 for(const [table,schema] of Object.entries(tables)){
  const actual=await store.find(table,{},{sort:{[schema.key]:1}});
  if(digest(actual)!==digest(plan.rows[table]))throw Error('Migration verification failed: '+table);
 }
 for(const photo of plan.photos){const actual=await store.readPhoto(photo.filename);if(!actual)throw Error('Missing migrated photo');const chunks=[];for await(const chunk of actual.stream)chunks.push(chunk);if(hash(Buffer.concat(chunks))!==photo.sha256)throw Error('Photo checksum mismatch');}
 return plan.summary;
}
export async function applyMigration(plan,store){
 const metadata=store.db.collection('_migration');
 const prior=await metadata.findOne({_id:'sqlite-import'});
 if(prior){if(prior.checksum!==plan.summary.checksum||prior.status!=='complete')throw Error('A different or incomplete import exists. Use a new empty target database.');return verifyMigration(plan,store);}
 // A non-empty target is never merged, overwritten or cleared by this tool.
 for(const table of Object.keys(tables))if(await store.count(table))throw Error('Target database is not empty: '+table);
 for(const collection of ['sessions','secrets','product_photos.files','product_photos.chunks'])if(await store.db.collection(collection).countDocuments())throw Error('Target database is not empty');
 await metadata.insertOne({_id:'sqlite-import',status:'importing',checksum:plan.summary.checksum,started:new Date()});
 try{
  for(const photo of plan.photos)await store.savePhoto(photo.filename,photo.bytes);
  await store.transaction(async()=>{
   for(const table of Object.keys(tables)){
    if(plan.rows[table].length)await store.collection(table).insertMany(plan.rows[table].map(row=>({...row})),store.options());
    if(autoIds.includes(table))await store.db.collection('_counters').updateOne({_id:table},{$max:{value:Math.max(0,...plan.rows[table].map(r=>r.id))}},store.options());
   }
  });
  await verifyMigration(plan,store);
  await metadata.updateOne({_id:'sqlite-import'},{$set:{status:'complete',completed:new Date()}});
  return plan.summary;
 }catch(error){await metadata.updateOne({_id:'sqlite-import'},{$set:{status:'failed'}});throw error;}
}
