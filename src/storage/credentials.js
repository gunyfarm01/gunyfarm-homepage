import {randomBytes,createCipheriv,createDecipheriv} from 'node:crypto';
export function mongoCredentials(store,environmentKey='',encryptionKey=''){
 const collection=store.db.collection('secrets');
 const key=()=>{if(!encryptionKey)throw Error('CREDENTIALS_ENCRYPTION_KEY is required to store KMA credentials');return Buffer.from(encryptionKey,'base64');};
 return {environment:!!environmentKey,async read(){
  if(environmentKey)return environmentKey.trim();
  const row=await collection.findOne({_id:'kma'});if(!row)return '';
  const bytes=Buffer.from(row.value,'base64'),decipher=createDecipheriv('aes-256-gcm',key(),bytes.subarray(0,12));decipher.setAuthTag(bytes.subarray(12,28));return Buffer.concat([decipher.update(bytes.subarray(28)),decipher.final()]).toString('utf8');
 },async save(value){
  if(environmentKey)throw Error('KMA credential managed by environment');
  const iv=randomBytes(12),cipher=createCipheriv('aes-256-gcm',key(),iv),encrypted=Buffer.concat([cipher.update(value,'utf8'),cipher.final()]);
  await collection.updateOne({_id:'kma'},{$set:{value:Buffer.concat([iv,cipher.getAuthTag(),encrypted]).toString('base64')}},{upsert:true});
 }};
}
