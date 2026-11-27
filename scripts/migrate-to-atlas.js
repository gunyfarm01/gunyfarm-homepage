import path from 'node:path';
import {config} from '../src/config.js';
import {connectMongo} from '../src/storage/mongodb.js';
import {migrationPlan,applyMigration,verifyMigration} from '../src/storage/migrate.js';
const args=process.argv.slice(2),value=key=>{const i=args.indexOf(key);return i<0?null:args[i+1];};
let store;
try{
 const c=config(),source=path.resolve(value('--source')||path.join(c.dataDir,'farm.sqlite'));
 const plan=await migrationPlan(source,value('--uploads')||path.join(path.dirname(source),'uploads'));
 console.log(JSON.stringify({mode:'read-only plan',...plan.summary},null,2));
 if(args.includes('--apply')||args.includes('--verify')){
  if(!value('--source'))throw Error('Specify an offline backup with --source');
  if(!c.mongodbUri||value('--target-db')!==c.mongodbDatabase)throw Error('Set MONGODB_URI and explicitly match --target-db to MONGODB_DATABASE');
  store=await connectMongo(c);
  const result=args.includes('--apply')?await applyMigration(plan,store):await verifyMigration(plan,store);
  console.log(JSON.stringify({mode:args.includes('--apply')?'import verified':'verified',...result},null,2));
 }else console.log('검토만 완료했습니다. 원본 DB와 외부 데이터베이스를 변경하지 않았습니다.');
}catch(error){console.error('데이터 이전 중단:',error.name,error.code||'check-source-and-target');process.exitCode=1;}finally{await store?.close();}
