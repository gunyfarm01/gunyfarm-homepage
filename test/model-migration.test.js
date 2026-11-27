
import {test} from 'node:test';import assert from 'node:assert/strict';import {DatabaseSync} from 'node:sqlite';import {openDb} from '../src/db.js';import fs from 'node:fs';import os from 'node:os';import path from 'node:path';
test('legacy product model migration preserves data and explicit model across reopen',()=>{const dir=fs.mkdtempSync(path.join(os.tmpdir(),'guny-model-'));let db;try{
 db=new DatabaseSync(path.join(dir,'farm.sqlite'));db.exec("CREATE TABLE products(id INTEGER PRIMARY KEY,name TEXT,category TEXT,origin TEXT,facts TEXT); INSERT INTO products VALUES(1,'예시 배','과일','원산지','사실');");db.close();
 db=openDb(dir);const p=db.prepare('SELECT * FROM products').get();assert.equal(p.model_type,'pear');assert.equal(p.origin,'원산지');assert.equal(p.facts,'사실');db.prepare("UPDATE products SET model_type='jar' WHERE id=1").run();db.close();
 db=openDb(dir);assert.equal(db.prepare('SELECT model_type FROM products WHERE id=1').get().model_type,'jar');
 }finally{db?.close();if(path.dirname(dir)===os.tmpdir()&&path.basename(dir).startsWith('guny-model-'))fs.rmSync(dir,{recursive:true,force:true});}});
