import fs from 'node:fs/promises';
import path from 'node:path';
import {randomBytes,createCipheriv,createDecipheriv} from 'node:crypto';

// Kept outside public/, uploads/ and the settings sent to EJS templates.
export function createKmaCredentials(dataDir,environmentKey=''){
 const keyFile=path.join(dataDir,'.kma-local-key'),secretFile=path.join(dataDir,'.kma-auth.enc');
 let cached;
 async function read(){
  if(environmentKey)return environmentKey.trim();
  if(cached!==undefined)return cached;
  try{
   const [key,bytes]=await Promise.all([fs.readFile(keyFile),fs.readFile(secretFile)]);
   const decipher=createDecipheriv('aes-256-gcm',key,bytes.subarray(0,12));decipher.setAuthTag(bytes.subarray(12,28));
   cached=Buffer.concat([decipher.update(bytes.subarray(28)),decipher.final()]).toString('utf8');return cached;
  }catch(error){if(error.code==='ENOENT')return '';throw Error('KMA credential storage unavailable');}
 }
 return {read,environment:!!environmentKey,async save(value){
  if(environmentKey)throw Error('KMA credential managed by environment');
  await fs.mkdir(dataDir,{recursive:true});
  let key;try{key=await fs.readFile(keyFile);}catch(error){if(error.code!=='ENOENT')throw error;try{await fs.writeFile(keyFile,randomBytes(32),{flag:'wx',mode:0o600});}catch(e){if(e.code!=='EEXIST')throw e;}key=await fs.readFile(keyFile);}
  const iv=randomBytes(12),cipher=createCipheriv('aes-256-gcm',key,iv),encrypted=Buffer.concat([cipher.update(value,'utf8'),cipher.final()]);
  const temp=secretFile+'.'+randomBytes(6).toString('hex')+'.tmp';
  await fs.writeFile(temp,Buffer.concat([iv,cipher.getAuthTag(),encrypted]),{mode:0o600});await fs.rename(temp,secretFile);cached=value;
 }};
}
