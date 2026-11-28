import 'dotenv/config';
import path from 'node:path';
import { randomBytes } from 'node:crypto';
export class ConfigurationError extends Error{constructor(message){super(message);this.name='ConfigurationError';}}
export function config(overrides={}) {
 const c={production:process.env.NODE_ENV==='production',
 dataDir:path.resolve(process.env.DATA_DIR||'data'), secret:process.env.SESSION_SECRET||randomBytes(48).toString('hex'),
 databaseProvider:process.env.DATABASE_PROVIDER||'sqlite',mongodbUri:process.env.MONGODB_URI||'',mongodbDatabase:process.env.MONGODB_DATABASE||'gunyfarm',credentialsKey:process.env.CREDENTIALS_ENCRYPTION_KEY||'',
 url:process.env.PUBLIC_URL||process.env.RENDER_EXTERNAL_URL||'http://localhost:3000', ai:process.env.AI_MODE||'mock', sms:process.env.SMS_MODE||'mock',
 epostEnabled:process.env.EPOST_TRACKING_ENABLED==='true',epostKey:process.env.EPOST_SERVICE_KEY||'',epostAllowHttp:process.env.EPOST_ALLOW_HTTP==='true',
 external:process.env.ALLOW_EXTERNAL_CALLS==='true', kmaAuthKey:process.env.KMA_AUTH_KEY||'', ...overrides};
 // There is one storefront. Legacy APP_MODE values cannot bypass live rules.
 c.mode='live';delete c.preview;delete c.previewDataDir;delete c.previewAdminPassword;
 if(!['mock','openai'].includes(c.ai)||!['mock','solapi'].includes(c.sms)) throw new ConfigurationError('잘못된 외부 서비스 설정');
 if(!['sqlite','mongodb'].includes(c.databaseProvider))throw new ConfigurationError('DATABASE_PROVIDER는 sqlite 또는 mongodb여야 합니다.');
 if(c.databaseProvider==='mongodb'&&(!/^mongodb(?:\+srv)?:\/\//.test(c.mongodbUri)||! /^[A-Za-z0-9_-]{1,63}$/.test(c.mongodbDatabase)))throw new ConfigurationError('MongoDB 연결 환경설정이 필요합니다: MONGODB_URI, MONGODB_DATABASE를 확인해주세요.');
 if(c.databaseProvider==='mongodb'&&['admin','config','local'].includes(c.mongodbDatabase.toLowerCase()))throw new ConfigurationError('MongoDB 시스템 DB는 사용할 수 없습니다. 홈페이지용 DB 이름을 지정해주세요.');
 if(c.credentialsKey&&Buffer.from(c.credentialsKey,'base64').length!==32)throw new ConfigurationError('CREDENTIALS_ENCRYPTION_KEY는 32바이트 base64 값이어야 합니다.');
 if(c.production&&(!process.env.SESSION_SECRET||c.secret.length<48||!c.url.startsWith('https://')||process.env.PERSISTENT_STORAGE_CONFIRMED!=='true')) throw new ConfigurationError('운영 설정 불완전: HTTPS, 고유 48자 이상의 SESSION_SECRET, PERSISTENT_STORAGE_CONFIRMED=true가 필요합니다. 문자를 사용하지 않으면 SMS_MODE=mock으로 지정해주세요.');
 if(c.sms==='solapi' && (!c.external||!process.env.SOLAPI_API_KEY||!process.env.SOLAPI_API_SECRET||!process.env.SOLAPI_FROM||!/^01[016789]\d{7,8}$/.test(process.env.ADMIN_NOTIFY_PHONE||''))) throw new ConfigurationError('SOLAPI 설정 불완전');
 if(c.ai==='openai' && (!c.external||!process.env.OPENAI_API_KEY)) throw new ConfigurationError('OpenAI 설정 불완전');
 return c;
}
