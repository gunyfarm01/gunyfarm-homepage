import 'dotenv/config';
import {createInterface} from 'node:readline/promises';
import {stdin,stdout} from 'node:process';
import {config} from '../src/config.js';
import {openDb} from '../src/db.js';
import {repository} from '../src/storage/repository.js';
import {connectMongo} from '../src/storage/mongodb.js';
import {loginId,password,text,hashPassword} from '../src/security.js';
const rl=createInterface({input:stdin,output:stdout});
let data;
try{
 const number=loginId.parse(await rl.question('관리자 아이디 (admin 또는 휴대폰 번호): '));
 const name=text(2,40).parse(await rl.question('관리자 이름: '));
 // Avoid passwords in arguments, environment files, logs, or shell history.
 stdout.write('관리자 비밀번호 (10자 이상, 입력 숨김): ');
 let pw='';
 if(!stdin.isTTY)throw Error('안전한 비밀번호 입력을 위해 VS Code 대화형 터미널에서 실행해주세요.');
 rl.close();stdin.setRawMode(true);stdin.resume();
 pw=await new Promise((resolve,reject)=>{
 const handler=chunk=>{for(const char of chunk.toString()){if(char==='\u0003'){stdin.off('data',handler);reject(Error('취소됨'));return;}if(char==='\r'||char==='\n'){stdin.off('data',handler);resolve(pw);return;}if(char==='\u007f'||char==='\b')pw=pw.slice(0,-1);else if(char>=' ')pw+=char;}};stdin.on('data',handler);
 });
 stdin.setRawMode(false);stdin.pause();stdout.write('\n');password.parse(pw);
 const c=config();data=c.databaseProvider==='mongodb'?await connectMongo(c):repository(openDb(c.dataDir));
 if(await data.one('users',{phone:number}))throw Error('이미 존재하는 번호입니다. 기존 고객 계정을 자동 승격하지 않습니다.');
 await data.insert('users',{phone:number,name,hash:await hashPassword(pw),role:'admin'});
 console.log('관리자 생성 완료. /login 에서 로그인하세요.');
}catch(e){if(stdin.isTTY)stdin.setRawMode(false);stdin.pause();rl.close();console.error('생성 실패:',e.name.startsWith('Mongo')?'Atlas 연결 및 계정 설정을 확인해주세요.':e.message);process.exitCode=1;}finally{await data?.close();}
