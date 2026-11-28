import {createRuntime} from './runtime.js';
import {ConfigurationError} from './config.js';
let runtime;try{runtime=await createRuntime();}catch(error){console.error(error instanceof ConfigurationError?'서버 환경설정 오류:':'데이터 저장소 초기화 실패:',error instanceof ConfigurationError?error.message:error.name);process.exit(1);}
const {app,db,c,data}=runtime;
if(c.preview)console.log(c.databaseProvider==='mongodb'?'테스트 모드: MongoDB 테스트 전용 DB · 가상 상품 20종 · 실제 문자/AI/배송 조회 없음':'테스트 모드: 임시 SQLite · 가상 상품 20종 · 실제 문자/AI/배송 조회 없음 · 재시작/재배포 시 테스트 데이터가 초기화될 수 있습니다.');
// Only stale claims are recovered, so a second instance cannot reset an active send.
await data.update('notifications',{status:'sending',updated:{$lt:new Date(Date.now()-5*60000).toISOString().replace('T',' ').slice(0,19)}},{status:'unknown',detail:'이전 발송 결과 확인 후 재시도'});
const server=app.listen(Number(process.env.PORT)||3000,'0.0.0.0',()=>console.log('GunyFarm: '+c.url+' ['+(c.preview?'preview':c.mode)+']'));
const {dispatch}=await import('./services.js');
let busy=false;
const timer=setInterval(async()=>{if(busy)return;busy=true;try{await dispatch(db,c);}catch(e){console.error('알림 작업 오류:',e.name);}finally{busy=false;}},10000);
timer.unref();
for(const signal of ['SIGTERM','SIGINT'])process.on(signal,()=>{clearInterval(timer);server.close(async()=>{await data.close();process.exit(0);});});
