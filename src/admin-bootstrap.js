import {ConfigurationError} from './config.js';
import {hashPassword,password} from './security.js';

export async function initializeAdmin(data,secret){
 if(!secret)return;
 if(!password.safeParse(secret).success)throw new ConfigurationError('INITIAL_ADMIN_PASSWORD는 10~128자로 입력해주세요.');
 // Explicit first-time setup only; never reset a password or promote a customer.
 await data.transaction(async()=>{
  const existing=await data.one('users',{phone:'admin'});
  if(existing){
   if(existing.role!=='admin')throw new ConfigurationError('admin 아이디가 이미 사용 중이라 관리자 자동 생성을 중단했습니다.');
   return;
  }
  await data.insert('users',{phone:'admin',name:'농장 관리자',hash:await hashPassword(secret),role:'admin'});
 });
}
