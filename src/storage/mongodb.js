import {MongoClient,GridFSBucket} from 'mongodb';
import {AsyncLocalStorage} from 'node:async_hooks';
import {Readable} from 'node:stream';
import {pipeline} from 'node:stream/promises';
import session from 'express-session';
import {Repository} from './repository.js';
import {definition,normalize,record,withDefaults,autoIds,tables} from './schema.js';

export class MongoRepository extends Repository{
 constructor(client,db){super();this.client=client;this.db=db;this.kind='mongodb';this.context=new AsyncLocalStorage();this.bucket=new GridFSBucket(db,{bucketName:'product_photos'});}
 options(){const session=this.context.getStore();return session?{session}:{};}
 collection(table){definition(table);return this.db.collection(table);}
 async initialize(){
  for(const [table,schema] of Object.entries(tables))await this.collection(table).createIndex({[schema.key]:1},{unique:true});
  await this.collection('users').createIndex({phone:1},{unique:true});
  await this.collection('account_recoveries').createIndex({recipient_key:1,created:-1});
  await this.collection('shipment_events').createIndex({order_id:1,event_key:1},{unique:true});
  await this.collection('shipment_events').createIndex({order_id:1,at:1,id:1});
  await this.collection('board_posts').createIndex({hidden:1,id:-1});
  await this.collection('board_posts').createIndex({hidden:1,category:1,id:-1});
  await this.collection('products').createIndex({display_page:1,display_slot:1},{unique:true,partialFilterExpression:{display_page:{$type:'number'},display_slot:{$type:'number'}}});
  await this.collection('options').createIndex({product_id:1,active:1});
  await this.collection('orders').createIndex({token:1},{unique:true});
  await this.collection('orders').createIndex({user_id:1,created:-1});
  await this.collection('notifications').createIndex({order_id:1,audience:1,event:1},{unique:true});
  await this.collection('notifications').createIndex({status:1,id:1});
  await this.db.collection('sessions').createIndex({expiresAt:1},{expireAfterSeconds:0});
  await this.db.collection('sessions').createIndex({userId:1});
  // Seed counters ahead of transactions. Imported IDs are advanced by migration.
  for(const table of autoIds)await this.db.collection('_counters').updateOne({_id:table},{$setOnInsert:{value:0}},{upsert:true});
 }
 async find(table,filter={},options={}){const cursor=this.collection(table).find(normalize(table,filter),{...this.options(),projection:{_id:0}});if(options.sort)cursor.sort(options.sort);if(options.limit)cursor.limit(options.limit);return cursor.toArray();}
 async one(table,filter={}){return this.collection(table).findOne(normalize(table,filter),{...this.options(),projection:{_id:0}});}
 async count(table,filter={}){return this.collection(table).countDocuments(normalize(table,filter),this.options());}
 async insert(table,value){const data=withDefaults(table,value),key=definition(table).key;if(autoIds.includes(table)&&data.id===undefined){const counter=await this.db.collection('_counters').findOneAndUpdate({_id:table},{$inc:{value:1}},{...this.options(),returnDocument:'after'});data.id=counter.value;}await this.collection(table).insertOne({...data},this.options());return {id:data[key]};}
 async update(table,filter,values={},inc={}){const set=record(table,values),increments=record(table,inc),update={...(Object.keys(set).length?{$set:set}:{}),...(Object.keys(increments).length?{$inc:increments}:{})};const result=await this.collection(table).updateMany(normalize(table,filter),update,this.options());return {changes:result.matchedCount};}
 async upsert(table,filter,values){if(table==='settings'){await this.collection(table).updateOne(normalize(table,filter),{$set:record(table,values)},{...this.options(),upsert:true});return {id:filter.key};}return this.transaction(async()=>{const old=await this.one(table,filter);if(old)return {id:old[definition(table).key]};return this.insert(table,{...filter,...values});});}
 async remove(table,filter){return {changes:(await this.collection(table).deleteMany(normalize(table,filter),this.options())).deletedCount};}
 async transaction(fn){if(this.context.getStore())return fn();const session=this.client.startSession();try{return await session.withTransaction(()=>this.context.run(session,fn),{readConcern:{level:'snapshot'},writeConcern:{w:'majority'},readPreference:'primary'});}finally{await session.endSession();}}
 async invalidateSessions(userId){await this.db.collection('sessions').deleteMany({userId},this.options());}
 async ping(){await this.db.command({ping:1});return true;}
 async close(){await this.client.close();}
 async savePhoto(filename,buffer){await pipeline(Readable.from(buffer),this.bucket.openUploadStream(filename,{metadata:{contentType:'image/webp'}}));}
 async readPhoto(filename){const file=await this.db.collection('product_photos.files').findOne({filename});if(!file)return null;return {length:file.length,stream:this.bucket.openDownloadStream(file._id)};}
}
export async function connectMongo(c){
 const client=new MongoClient(c.mongodbUri,{maxPoolSize:10,serverSelectionTimeoutMS:10000,connectTimeoutMS:10000});
 try{await client.connect();const db=client.db(c.mongodbDatabase),hello=await db.admin().command({hello:1});if(!hello.setName&&hello.msg!=='isdbgrid')throw Error('MongoDB transactions require a replica set');const store=new MongoRepository(client,db);await store.initialize();return store;}catch(error){await client.close();throw error;}
}
export class MongoSessionStore extends session.Store{
 constructor(store){super();this.collection=store.db.collection('sessions');}
 get(sid,cb){this.collection.findOne({_id:sid,expiresAt:{$gt:new Date()}}).then(row=>cb(null,row?JSON.parse(row.data):null),cb);}
 set(sid,value,cb){const expiresAt=value.cookie?.expires?new Date(value.cookie.expires):new Date(Date.now()+86400000);this.collection.updateOne({_id:sid},{$set:{data:JSON.stringify(value),userId:value.userId??null,expiresAt}},{upsert:true}).then(()=>cb?.(),cb);}
 touch(sid,value,cb){const expiresAt=value.cookie?.expires?new Date(value.cookie.expires):new Date(Date.now()+86400000);this.collection.updateOne({_id:sid},{$set:{expiresAt}}).then(()=>cb?.(),cb);}
 destroy(sid,cb){this.collection.deleteOne({_id:sid}).then(()=>cb?.(),cb);}
}
