import 'dotenv/config';
import path from 'node:path';
import { randomBytes } from 'node:crypto';
export function config(overrides={}) {
 const c={production:process.env.NODE_ENV==='production', mode:process.env.APP_MODE||'live',
 dataDir:path.resolve(process.env.DATA_DIR||'data'), secret:process.env.SESSION_SECRET||randomBytes(48).toString('hex'),
 databaseProvider:process.env.DATABASE_PROVIDER||'sqlite',mongodbUri:process.env.MONGODB_URI||'',mongodbDatabase:process.env.MONGODB_DATABASE||'gunyfarm',credentialsKey:process.env.CREDENTIALS_ENCRYPTION_KEY||'',
 url:process.env.PUBLIC_URL||'http://localhost:3000', ai:process.env.AI_MODE||'mock', sms:process.env.SMS_MODE||'mock',
 epostEnabled:process.env.EPOST_TRACKING_ENABLED==='true',epostKey:process.env.EPOST_SERVICE_KEY||'',epostAllowHttp:process.env.EPOST_ALLOW_HTTP==='true',
 external:process.env.ALLOW_EXTERNAL_CALLS==='true', kmaAuthKey:process.env.KMA_AUTH_KEY||'', ...overrides};
 if(!['demo','live'].includes(c.mode)||!['mock','openai'].includes(c.ai)||!['mock','solapi'].includes(c.sms)) throw Error('잘못된 실행 모드');
 if(!['sqlite','mongodb'].includes(c.databaseProvider))throw Error('DATABASE_PROVIDER는 sqlite 또는 mongodb여야 합니다.');
 if(c.databaseProvider==='mongodb'&&(!/^mongodb(?:\+srv)?:\/\//.test(c.mongodbUri)||! /^[A-Za-z0-9_-]{1,63}$/.test(c.mongodbDatabase)))throw Error('MongoDB 연결 환경설정이 필요합니다.');
 if(c.credentialsKey&&Buffer.from(c.credentialsKey,'base64').length!==32)throw Error('CREDENTIALS_ENCRYPTION_KEY는 32바이트 base64 값이어야 합니다.');
 if(c.mode==='demo'&&(c.ai!=='mock'||c.sms!=='mock'))throw Error('데모 모드는 mock AI·문자만 허용합니다.');
 if(c.production && (c.mode!=='live'||!process.env.SESSION_SECRET||c.secret.length<48||!c.url.startsWith('https://')||process.env.PERSISTENT_STORAGE_CONFIRMED!=='true'||c.sms!=='solapi'||!c.external)) throw Error('운영 설정 불완전: live, HTTPS, 고유 48자 세션 비밀값, 영속 저장소 확인, 실제 문자 설정이 필요합니다.');
 if(c.sms==='solapi' && (!c.external||!process.env.SOLAPI_API_KEY||!process.env.SOLAPI_API_SECRET||!process.env.SOLAPI_FROM||!/^01[016789]\d{7,8}$/.test(process.env.ADMIN_NOTIFY_PHONE||''))) throw Error('SOLAPI 설정 불완전');
 if(c.ai==='openai' && (!c.external||!process.env.OPENAI_API_KEY)) throw Error('OpenAI 설정 불완전');
 return c;
}
