import {config,ConfigurationError} from '../src/config.js';
import {createRuntime} from '../src/runtime.js';
let runtime;
try{const c=config();runtime=await createRuntime();await runtime.data.ping();console.log(JSON.stringify({ok:true,provider:c.databaseProvider,database:c.databaseProvider==='mongodb'?c.mongodbDatabase:'local SQLite'}));}
catch(error){console.error('저장소 연결 실패:',error instanceof ConfigurationError?error.message:error.name,error.code||'configuration-or-network');process.exitCode=1;}finally{await runtime?.data.close();}
