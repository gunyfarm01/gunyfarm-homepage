import {config} from './config.js';
import {connectMongo} from './storage/mongodb.js';
import {createApp} from './app.js';
import {seedPreview,seedPreviewAdmin} from './preview.js';
export async function createRuntime(overrides={}){
 const c=config(overrides);
 const initializePreview=async data=>{
  if(!c.preview)return;
  await seedPreview(data);
  await seedPreviewAdmin(data,overrides.previewAdminPassword??process.env.PREVIEW_ADMIN_PASSWORD);
 };
 if(c.databaseProvider==='sqlite'){
  const runtime=createApp(overrides);
  try{await initializePreview(runtime.data);return runtime;}catch(error){await runtime.data.close();throw error;}
 }
 const database=await connectMongo(c);
 try{const migration=await database.db.collection('_migration').findOne({_id:'sqlite-import'});if(migration&&migration.status!=='complete')throw Error('Database import is incomplete');await initializePreview(database);return createApp({...overrides,database});}catch(error){await database.close();throw error;}
}
