import {AsyncLocalStorage} from 'node:async_hooks';
import {definition,field,normalize,record} from './schema.js';

// Business operations use this small asynchronous interface in either backend.
// SQLite is retained for local development; Atlas never mirrors into a local DB.
export class Repository{
 async settings(){return Object.fromEntries((await this.find('settings')).map(r=>[r.key,r.value]));}
 async product(id){const p=await this.one('products',{id});if(p)p.options=await this.find('options',{product_id:p.id,active:1},{sort:{id:1}});return p;}
 async catalog(){
  const products=await this.find('products',{published:1},{sort:{sort_order:1,id:-1}}),options=await this.find('options',{active:1},{sort:{price:1,id:1}}),byProduct=new Map();
  for(const o of options){if(!byProduct.has(o.product_id))byProduct.set(o.product_id,[]);byProduct.get(o.product_id).push(o);}
  return products.filter(p=>byProduct.has(p.id)).map(p=>{const opts=byProduct.get(p.id);return {...p,price:opts[0].price,option_label:opts[0].label,stock:opts.reduce((n,o)=>n+o.stock,0),options:opts.map(({id,label,price,stock})=>({id,label,price,stock}))};});
 }
 async cartOption(id){const o=await this.one('options',{id});if(!o)return null;const p=await this.one('products',{id:o.product_id});return p?{...o,...Object.fromEntries(['name','photo','shipping','published'].map(k=>[k,p[k]])),optionId:o.id,productId:p.id}:null;}
 async orderWithCustomer(id){const order=await this.one('orders',{id});if(!order)return null;const customer=await this.one('users',{id:order.user_id});return {...order,customer_phone:customer?.phone};}
 async orderCounts(userId){const filter={fulfillment:{$ne:'cancelled'},...(userId===undefined?{}:{user_id:userId})};return {pending:await this.count('orders',{...filter,payment_status:'pending',fulfillment:'new'}),preparing:await this.count('orders',{...filter,payment_status:'paid',fulfillment:'new'}),shipped:await this.count('orders',{...filter,fulfillment:'shipped'})};}
}

export class SqliteRepository extends Repository{
 constructor(db){super();this.db=db;this.kind='sqlite';this.context=new AsyncLocalStorage();this.tail=Promise.resolve();}
 async locked(fn){if(this.context.getStore())return fn();const prior=this.tail;let release;this.tail=new Promise(resolve=>release=resolve);await prior;try{return await this.context.run(true,fn);}finally{release();}}
 where(table,filter){const values=[],parts=[];for(const [key,v] of Object.entries(normalize(table,filter))){const column='"'+key+'"';if(v===null){parts.push(column+' IS NULL');continue;}if(v&&typeof v==='object'){for(const [op,operand] of Object.entries(v)){if(op==='$in'){parts.push(operand.length?column+' IN ('+operand.map(()=>'?').join(',')+')':'0');values.push(...operand);}else if(operand===null&&op==='$ne')parts.push(column+' IS NOT NULL');else{parts.push(column+' '+({$ne:'!=',$gte:'>=',$gt:'>',$lte:'<=',$lt:'<'})[op]+' ?');values.push(operand);}}}else{parts.push(column+' = ?');values.push(v);}}return {sql:parts.length?' WHERE '+parts.join(' AND '):'',values};}
 async find(table,filter={},options={}){definition(table);const w=this.where(table,filter),sort=options.sort?' ORDER BY '+Object.entries(options.sort).map(([key,direction])=>'"'+field(table,key)+'" '+(direction<0?'DESC':'ASC')).join(','):'';return this.locked(()=>this.db.prepare('SELECT * FROM '+table+w.sql+sort+(options.limit?' LIMIT '+Math.max(1,Math.trunc(options.limit)):'' )).all(...w.values).map(r=>({...r})));}
 async one(table,filter={}){return (await this.find(table,filter,{limit:1}))[0]||null;}
 async count(table,filter={}){definition(table);const w=this.where(table,filter);return this.locked(()=>this.db.prepare('SELECT COUNT(*) n FROM '+table+w.sql).get(...w.values).n);}
 async insert(table,value){const data=record(table,value),keys=Object.keys(data);return this.locked(()=>{const result=this.db.prepare('INSERT INTO '+table+' ('+keys.map(k=>'"'+k+'"').join(',')+') VALUES('+keys.map(()=>'?').join(',')+')').run(...Object.values(data));return {id:data[definition(table).key]??Number(result.lastInsertRowid)};});}
 async update(table,filter,values={},inc={}){const data=record(table,values),increments=record(table,inc),w=this.where(table,filter),set=[...Object.keys(data).map(k=>'"'+k+'"=?'),...Object.keys(increments).map(k=>'"'+k+'"="'+k+'"+?')];return this.locked(()=>({changes:Number(this.db.prepare('UPDATE '+table+' SET '+set.join(',')+w.sql).run(...Object.values(data),...Object.values(increments),...w.values).changes)}));}
 async upsert(table,filter,values){return this.transaction(async()=>{const old=await this.one(table,filter);if(old){if(Object.keys(values).length)await this.update(table,filter,values);return {id:old[definition(table).key]};}return this.insert(table,{...filter,...values});});}
 async remove(table,filter){definition(table);const w=this.where(table,filter);return this.locked(()=>({changes:Number(this.db.prepare('DELETE FROM '+table+w.sql).run(...w.values).changes)}));}
 async transaction(fn){if(this.context.getStore())return fn();return this.locked(async()=>{this.db.exec('BEGIN IMMEDIATE');try{const value=await fn();this.db.exec('COMMIT');return value;}catch(error){this.db.exec('ROLLBACK');throw error;}});}
 async invalidateSessions(userId){return this.locked(()=>this.db.prepare("DELETE FROM sessions WHERE json_extract(data,'$.userId')=?").run(userId));}
 async ping(){return this.locked(()=>this.db.prepare('SELECT 1').get());}
 async close(){await this.tail;this.db.close();}
}
const stores=new WeakMap();
export function repository(db){if(db instanceof Repository)return db;if(!stores.has(db))stores.set(db,new SqliteRepository(db));return stores.get(db);}
