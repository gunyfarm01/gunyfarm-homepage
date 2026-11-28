import {repository} from '../../src/storage/repository.js';
import {orderFields} from '../../src/operating-status.js';
import {policyDefaults,policyDocuments} from '../../src/policies.js';

// These records exist only in disposable automated-test databases.
export const fixtureSettings={...Object.fromEntries(orderFields.map(([key,label])=>[key,'검증용 '+label])),...policyDefaults,bank:'검증용 은행'};
export async function prepareStore(db){
 const data=repository(db);
 for(const [key,value] of Object.entries(fixtureSettings))await data.upsert('settings',{key},{key,value});
 return policyVersions(await data.settings());
}
export function policyVersions(settings){return Object.fromEntries(Object.entries(policyDocuments(settings)).map(([key,doc])=>[key+'_version',doc.version]));}
