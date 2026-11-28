import {config} from './config.js';
import {connectMongo} from './storage/mongodb.js';
import {createApp} from './app.js';
import {initializeAdmin} from './admin-bootstrap.js';
export async function createRuntime(overrides={}){
 const c=config(overrides);
 const initialize=data=>initializeAdmin(data,overrides.initialAdminPassword??process.env.INITIAL_ADMIN_PASSWORD);
 if(c.databaseProvider==='sqlite'){
  const runtime=createApp(overrides);
  try{await initialize(runtime.data);return runtime;}catch(error){await runtime.data.close();throw error;}
 }
 const database=await connectMongo(c);
 try{const migration=await database.db.collection('_migration').findOne({_id:'sqlite-import'});if(migration&&migration.status!=='complete')throw Error('Database import is incomplete');await initialize(database);return createApp({...overrides,database});}catch(error){await database.close();throw error;}
}
