// Only fill an explicitly selected Korean address; never guess an auto-mapped address.
export function selectedAddress(data){
 if(!data||data.noSelected==='Y'||!/^\d{5}$/.test(data.zonecode||''))return null;
 const road=data.userSelectedType==='R',base=road?data.roadAddress:data.userSelectedType==='J'?data.jibunAddress:'';
 if(typeof base!=='string'||!base.trim())return null;
 const extra=[];
 if(road&&typeof data.bname==='string'&&/[동로가]$/.test(data.bname))extra.push(data.bname);
 if(road&&data.apartment==='Y'&&typeof data.buildingName==='string'&&data.buildingName.trim())extra.push(data.buildingName.trim());
 const address=base.trim()+(extra.length?' ('+[...new Set(extra)].join(', ')+')':'');
 return address.length<=200?{postcode:data.zonecode,address}:null;
}
