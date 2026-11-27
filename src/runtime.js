import {config} from './config.js';
import {connectMongo} from './storage/mongodb.js';
import {createApp} from './app.js';
import {seedPreview} from './preview.js';
export async function createRuntime(overrides={}){
 const c=config(overrides);
 if(c.databaseProvider==='sqlite'){
  const runtime=createApp(overrides);
  try{if(c.preview)await seedPreview(runtime.data);return runtime;}catch(error){await runtime.data.close();throw error;}
 }
 const database=await connectMongo(c);
 try{const migration=await database.db.collection('_migration').findOne({_id:'sqlite-import'});if(migration&&migration.status!=='complete')throw Error('Database import is incomplete');return createApp({...overrides,database});}catch(error){await database.close();throw error;}
}
