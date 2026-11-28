import {layoutProducts} from '../public/placement.js';
import {DatabaseSync} from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import session from 'express-session';
export function openDb(dir){
 fs.mkdirSync(dir,{recursive:true}); fs.mkdirSync(path.join(dir,'uploads'),{recursive:true});
 const db=new DatabaseSync(path.join(dir,'farm.sqlite'));
 db.exec(`PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000;
 CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY,phone TEXT NOT NULL UNIQUE,name TEXT NOT NULL,hash TEXT NOT NULL,role TEXT NOT NULL DEFAULT 'customer' CHECK(role IN ('customer','admin')),created TEXT DEFAULT CURRENT_TIMESTAMP);
 CREATE TABLE IF NOT EXISTS account_recoveries(token TEXT PRIMARY KEY,session_key TEXT NOT NULL,recipient_key TEXT NOT NULL,purpose TEXT NOT NULL,user_id INTEGER REFERENCES users(id),auth_version INTEGER NOT NULL,code_hash TEXT NOT NULL,created INTEGER NOT NULL,expires INTEGER NOT NULL,attempts INTEGER NOT NULL DEFAULT 0,used INTEGER NOT NULL DEFAULT 0);
 CREATE INDEX IF NOT EXISTS account_recovery_recipient ON account_recoveries(recipient_key,created);
 CREATE TABLE IF NOT EXISTS products(id INTEGER PRIMARY KEY,name TEXT NOT NULL,category TEXT NOT NULL,origin TEXT NOT NULL,facts TEXT NOT NULL,description TEXT NOT NULL DEFAULT '',draft TEXT NOT NULL DEFAULT '',draft_source TEXT NOT NULL DEFAULT '',published INTEGER NOT NULL DEFAULT 0,photo TEXT,shipping INTEGER NOT NULL DEFAULT 0 CHECK(shipping>=0),version INTEGER NOT NULL DEFAULT 1);
 CREATE TABLE IF NOT EXISTS options(id INTEGER PRIMARY KEY,product_id INTEGER NOT NULL REFERENCES products(id),label TEXT NOT NULL,price INTEGER NOT NULL CHECK(price>=0),stock INTEGER NOT NULL CHECK(stock>=0),active INTEGER NOT NULL DEFAULT 1);
 CREATE TABLE IF NOT EXISTS orders(id TEXT PRIMARY KEY,user_id INTEGER NOT NULL REFERENCES users(id),token TEXT NOT NULL UNIQUE,request TEXT NOT NULL,snapshot TEXT NOT NULL,total INTEGER NOT NULL,shipping INTEGER NOT NULL,recipient TEXT NOT NULL,phone TEXT NOT NULL,postcode TEXT NOT NULL,address TEXT NOT NULL,address_detail TEXT NOT NULL,memo TEXT NOT NULL,payment TEXT NOT NULL DEFAULT 'bank_transfer',payment_status TEXT NOT NULL DEFAULT 'pending',fulfillment TEXT NOT NULL DEFAULT 'new',tracking TEXT NOT NULL DEFAULT '',created TEXT DEFAULT CURRENT_TIMESTAMP);
 CREATE TABLE IF NOT EXISTS notifications(id INTEGER PRIMARY KEY,order_id TEXT NOT NULL REFERENCES orders(id),audience TEXT NOT NULL,event TEXT NOT NULL,status TEXT NOT NULL DEFAULT 'pending',attempts INTEGER NOT NULL DEFAULT 0,detail TEXT NOT NULL DEFAULT '',provider_id TEXT NOT NULL DEFAULT '',updated TEXT DEFAULT CURRENT_TIMESTAMP,UNIQUE(order_id,audience,event));
 CREATE TABLE IF NOT EXISTS npc_events(id INTEGER PRIMARY KEY,actor INTEGER NOT NULL,action TEXT NOT NULL,starts TEXT NOT NULL,ends TEXT NOT NULL,duration_minutes INTEGER NOT NULL,repeat_minutes INTEGER NOT NULL DEFAULT 0,priority INTEGER NOT NULL DEFAULT 0,speech TEXT NOT NULL DEFAULT '',enabled INTEGER NOT NULL DEFAULT 0);
 CREATE TABLE IF NOT EXISTS promotions(id INTEGER PRIMARY KEY,text TEXT NOT NULL,enabled INTEGER NOT NULL DEFAULT 1,starts TEXT NOT NULL DEFAULT '',ends TEXT NOT NULL DEFAULT '');
 CREATE TABLE IF NOT EXISTS settings(key TEXT PRIMARY KEY,value TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS policy_versions(version TEXT PRIMARY KEY,kind TEXT NOT NULL,content TEXT NOT NULL,created TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS sessions(sid TEXT PRIMARY KEY,data TEXT NOT NULL,expires INTEGER NOT NULL);
 CREATE TABLE IF NOT EXISTS board_posts(id INTEGER PRIMARY KEY,user_id INTEGER NOT NULL REFERENCES users(id),author_name TEXT NOT NULL,category TEXT NOT NULL CHECK(category IN ('문의','후기','이야기')),title TEXT NOT NULL,body TEXT NOT NULL,reply TEXT NOT NULL DEFAULT '',reply_updated TEXT NOT NULL DEFAULT '',reply_user_id INTEGER REFERENCES users(id),version INTEGER NOT NULL DEFAULT 1,hidden INTEGER NOT NULL DEFAULT 0,created TEXT NOT NULL);
 CREATE INDEX IF NOT EXISTS board_posts_listing ON board_posts(hidden,category,id DESC);
 CREATE TABLE IF NOT EXISTS shipments(order_id TEXT PRIMARY KEY REFERENCES orders(id),carrier TEXT NOT NULL DEFAULT 'epost',tracking_number TEXT NOT NULL DEFAULT '',stage TEXT NOT NULL DEFAULT 'preparing',source TEXT NOT NULL DEFAULT 'admin',checked TEXT NOT NULL DEFAULT '',attempted TEXT NOT NULL DEFAULT '',error TEXT NOT NULL DEFAULT '',updated TEXT NOT NULL DEFAULT '',revision INTEGER NOT NULL DEFAULT 1);
 CREATE TABLE IF NOT EXISTS shipment_events(id INTEGER PRIMARY KEY,order_id TEXT NOT NULL REFERENCES orders(id),event_key TEXT NOT NULL,tracking_number TEXT NOT NULL DEFAULT '',at TEXT NOT NULL,location TEXT NOT NULL DEFAULT '',status TEXT NOT NULL,stage TEXT NOT NULL,source TEXT NOT NULL DEFAULT 'admin',UNIQUE(order_id,event_key));
 CREATE INDEX IF NOT EXISTS shipment_history ON shipment_events(order_id,at,id);
 `);
 if(!db.prepare('PRAGMA table_info(users)').all().some(c=>c.name==='auth_version'))db.exec('ALTER TABLE users ADD COLUMN auth_version INTEGER NOT NULL DEFAULT 0');
 for(const field of ['postcode','address','address_detail','privacy_version','terms_version','consented_at','age_confirmed_at','address_consent_at','address_consent_version'])if(!db.prepare('PRAGMA table_info(users)').all().some(c=>c.name===field))db.exec('ALTER TABLE users ADD COLUMN '+field+" TEXT NOT NULL DEFAULT ''");
 if(!db.prepare('PRAGMA table_info(products)').all().some(c=>c.name==='sort_order'))db.exec('ALTER TABLE products ADD COLUMN sort_order INTEGER NOT NULL DEFAULT 0');
 for(const field of ['short_intro','sales_message','season_months','detail_template'])if(!db.prepare('PRAGMA table_info(products)').all().some(c=>c.name===field))db.exec('ALTER TABLE products ADD COLUMN '+field+" TEXT NOT NULL DEFAULT ''");
 if(!db.prepare('PRAGMA table_info(products)').all().some(c=>c.name==='detail_content'))db.exec("ALTER TABLE products ADD COLUMN detail_content TEXT NOT NULL DEFAULT '{}'");
 if(!db.prepare('PRAGMA table_info(products)').all().some(c=>c.name==='detail_photos'))db.exec("ALTER TABLE products ADD COLUMN detail_photos TEXT NOT NULL DEFAULT '[]'");
 if(!db.prepare('PRAGMA table_info(products)').all().some(c=>c.name==='model_type'))db.exec("ALTER TABLE products ADD COLUMN model_type TEXT NOT NULL DEFAULT 'apple'; UPDATE products SET model_type=CASE WHEN name LIKE '%배%' THEN 'pear' WHEN name LIKE '%고구마%' THEN 'sweet_potato' WHEN category='과일' THEN 'apple' ELSE 'leafy' END;");
 if(!db.prepare('PRAGMA table_info(npc_events)').all().some(c=>c.name==='weekdays'))db.exec("ALTER TABLE npc_events ADD COLUMN weekdays TEXT NOT NULL DEFAULT '0,1,2,3,4,5,6'");
 for(const field of ['display_page','display_slot'])if(!db.prepare('PRAGMA table_info(products)').all().some(c=>c.name===field))db.exec('ALTER TABLE products ADD COLUMN '+field+' INTEGER');
 const unplaced=db.prepare('SELECT * FROM products ORDER BY sort_order,id').all();for(const p of layoutProducts(unplaced))if(unplaced.find(x=>x.id===p.id).display_slot==null)db.prepare('UPDATE products SET display_page=?,display_slot=? WHERE id=?').run(p.display_page,p.display_slot,p.id);
 db.exec('CREATE UNIQUE INDEX IF NOT EXISTS product_placement_unique ON products(display_page,display_slot) WHERE display_page IS NOT NULL AND display_slot IS NOT NULL');
 return db;
}
export function transaction(db,fn){db.exec('BEGIN IMMEDIATE');try{const r=fn();db.exec('COMMIT');return r;}catch(e){db.exec('ROLLBACK');throw e;}}
export function settings(db){return Object.fromEntries(db.prepare('SELECT * FROM settings').all().map(r=>[r.key,r.value]));}
export function product(db,id){const p=db.prepare('SELECT * FROM products WHERE id=?').get(id);if(p)p.options=db.prepare('SELECT * FROM options WHERE product_id=? AND active=1 ORDER BY id').all(id);return p;}
export class SQLiteStore extends session.Store{
 constructor(db){super();this.db=db;}
 get(sid,cb){try{const r=this.db.prepare('SELECT data FROM sessions WHERE sid=? AND expires>?').get(sid,Date.now());cb(null,r?JSON.parse(r.data):null);}catch(e){cb(e);}}
 set(sid,s,cb){try{this.db.prepare('INSERT OR REPLACE INTO sessions VALUES(?,?,?)').run(sid,JSON.stringify(s),Date.now()+86400000);this.db.prepare('DELETE FROM sessions WHERE expires<?').run(Date.now());cb?.();}catch(e){cb?.(e);}}
 destroy(sid,cb){try{this.db.prepare('DELETE FROM sessions WHERE sid=?').run(sid);cb?.();}catch(e){cb?.(e);}}
}
