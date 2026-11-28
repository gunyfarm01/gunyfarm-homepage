import 'dotenv/config';
import path from 'node:path';
import os from 'node:os';
import { randomBytes } from 'node:crypto';
export class ConfigurationError extends Error{constructor(message){super(message);this.name='ConfigurationError';}}
export function config(overrides={}) {
 const c={production:process.env.NODE_ENV==='production', mode:process.env.APP_MODE||'live',
 dataDir:path.resolve(process.env.DATA_DIR||'data'), secret:process.env.SESSION_SECRET||randomBytes(48).toString('hex'),
 databaseProvider:process.env.DATABASE_PROVIDER||'sqlite',mongodbUri:process.env.MONGODB_URI||'',mongodbDatabase:process.env.MONGODB_DATABASE||'gunyfarm',credentialsKey:process.env.CREDENTIALS_ENCRYPTION_KEY||'',
 url:process.env.PUBLIC_URL||process.env.RENDER_EXTERNAL_URL||'http://localhost:3000', ai:process.env.AI_MODE||'mock', sms:process.env.SMS_MODE||'mock',
 epostEnabled:process.env.EPOST_TRACKING_ENABLED==='true',epostKey:process.env.EPOST_SERVICE_KEY||'',epostAllowHttp:process.env.EPOST_ALLOW_HTTP==='true',
 external:process.env.ALLOW_EXTERNAL_CALLS==='true', kmaAuthKey:process.env.KMA_AUTH_KEY||'', ...overrides};
 c.preview=c.mode==='preview';
 if(c.preview){
  // Preview stays opt-in and isolates test records from the production DB name.
  if(c.ai!=='mock'||c.sms!=='mock'||c.external||c.epostEnabled)throw new ConfigurationError('테스트 모드는 mock AI·문자, ALLOW_EXTERNAL_CALLS=false, EPOST_TRACKING_ENABLED=false가 필요합니다.');
  if(c.databaseProvider==='mongodb'&&!/^[A-Za-z0-9_-]+_preview$/.test(c.mongodbDatabase))throw new ConfigurationError('Atlas 테스트 모드는 MONGODB_DATABASE를 gunyfarm_preview처럼 _preview로 끝나는 별도 DB 이름으로 지정해주세요.');
  c.mode='demo';c.dataDir=path.resolve(overrides.previewDataDir||path.join(os.tmpdir(),'gunyfarm-preview'));
  c.kmaAuthKey='';c.epostKey='';c.credentialsKey='';
 }
 if(!['demo','live'].includes(c.mode)||!['mock','openai'].includes(c.ai)||!['mock','solapi'].includes(c.sms)) throw new ConfigurationError('잘못된 실행 모드');
 if(!['sqlite','mongodb'].includes(c.databaseProvider))throw new ConfigurationError('DATABASE_PROVIDER는 sqlite 또는 mongodb여야 합니다.');
 if(c.databaseProvider==='mongodb'&&(!/^mongodb(?:\+srv)?:\/\//.test(c.mongodbUri)||! /^[A-Za-z0-9_-]{1,63}$/.test(c.mongodbDatabase)))throw new ConfigurationError('MongoDB 연결 환경설정이 필요합니다: MONGODB_URI, MONGODB_DATABASE를 확인해주세요.');
 if(c.credentialsKey&&Buffer.from(c.credentialsKey,'base64').length!==32)throw new ConfigurationError('CREDENTIALS_ENCRYPTION_KEY는 32바이트 base64 값이어야 합니다.');
 if(c.mode==='demo'&&(c.ai!=='mock'||c.sms!=='mock'))throw new ConfigurationError('데모 모드는 mock AI·문자만 허용합니다.');
 if(c.production&&c.preview&&(c.secret.length<48||!c.url.startsWith('https://')))throw new ConfigurationError('테스트 배포 설정: HTTPS PUBLIC_URL과 48자 이상의 SESSION_SECRET이 필요합니다. SESSION_SECRET 생략 시 임시 키를 자동 생성합니다.');
 if(c.production&&!c.preview&&(c.mode!=='live'||!process.env.SESSION_SECRET||c.secret.length<48||!c.url.startsWith('https://')||process.env.PERSISTENT_STORAGE_CONFIRMED!=='true'||c.sms!=='solapi'||!c.external)) throw new ConfigurationError('운영 설정 불완전: live, HTTPS, 고유 48자 세션 비밀값, 영속 저장소 확인, 실제 문자 설정이 필요합니다. 사이트 시험만 하려면 APP_MODE=preview를 지정해주세요.');
 if(c.sms==='solapi' && (!c.external||!process.env.SOLAPI_API_KEY||!process.env.SOLAPI_API_SECRET||!process.env.SOLAPI_FROM||!/^01[016789]\d{7,8}$/.test(process.env.ADMIN_NOTIFY_PHONE||''))) throw new ConfigurationError('SOLAPI 설정 불완전');
 if(c.ai==='openai' && (!c.external||!process.env.OPENAI_API_KEY)) throw new ConfigurationError('OpenAI 설정 불완전');
 return c;
}
