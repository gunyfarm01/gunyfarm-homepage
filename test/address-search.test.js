import {test} from 'node:test';
import assert from 'node:assert/strict';
import {selectedAddress} from '../public/address-result.js';
test('카카오 주소: 고객이 선택한 도로명·지번과 0으로 시작하는 우편번호를 유지',()=>{
 assert.deepEqual(selectedAddress({zonecode:'04524',userSelectedType:'R',roadAddress:'서울 중구 세종대로 110',jibunAddress:'선택 안 한 주소',bname:'태평로1가',apartment:'N',buildingName:'서울시청'}),{postcode:'04524',address:'서울 중구 세종대로 110 (태평로1가)'});
 assert.deepEqual(selectedAddress({zonecode:'12345',userSelectedType:'R',roadAddress:'검사 도로 10',bname:'검사동',apartment:'Y',buildingName:'검사 아파트'}),{postcode:'12345',address:'검사 도로 10 (검사동, 검사 아파트)'});
 assert.deepEqual(selectedAddress({zonecode:'12345',userSelectedType:'J',jibunAddress:'검사리 10',roadAddress:'선택 안 한 도로',bname:'검사리'}),{postcode:'12345',address:'검사리 10'});
});
test('카카오 주소: 미선택·잘못된 우편번호·예상 주소를 저장하지 않음',()=>{
 for(const data of [null,{}, {zonecode:'1234',userSelectedType:'R',roadAddress:'검사 도로'}, {zonecode:'12345',noSelected:'Y',userSelectedType:'R',roadAddress:'검사 도로'}, {zonecode:'12345',userSelectedType:'R',roadAddress:'',autoRoadAddress:'추정 주소'}, {zonecode:'12345',userSelectedType:'R',roadAddress:'가'.repeat(201)}])assert.equal(selectedAddress(data),null);
});
