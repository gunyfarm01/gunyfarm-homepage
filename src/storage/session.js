import session from 'express-session';
// Session writes use the same SQLite gate as business transactions.
export class LockedSQLiteStore extends session.Store{
 constructor(repository){super();this.store=repository;this.db=repository.db;}
 get(sid,cb){this.store.locked(()=>{const row=this.db.prepare('SELECT data FROM sessions WHERE sid=? AND expires>?').get(sid,Date.now());return row?JSON.parse(row.data):null;}).then(value=>cb(null,value),cb);}
 set(sid,value,cb){this.store.locked(()=>{this.db.prepare('INSERT OR REPLACE INTO sessions VALUES(?,?,?)').run(sid,JSON.stringify(value),Date.now()+86400000);this.db.prepare('DELETE FROM sessions WHERE expires<?').run(Date.now());}).then(()=>cb?.(),cb);}
 destroy(sid,cb){this.store.locked(()=>this.db.prepare('DELETE FROM sessions WHERE sid=?').run(sid)).then(()=>cb?.(),cb);}
}
