export const orderFields=[['bank','은행명'],['account','입금 계좌번호'],['holder','예금주'],['privacy','개인정보처리방침'],['terms','이용약관'],['returns','배송·교환·환불 안내'],['farm_address','농장 주소'],['contact','고객 문의 연락처'],['business_name','사업자 상호'],['representative','대표자 이름'],['business_number','사업자등록번호'],['sales_number','통신판매업 신고 또는 면제 정보'],['business_email','문의 전자우편'],['privacy_officer','개인정보 담당자']];
const retiredSampleValues={bank:'테스트용 · 입금하지 마세요',account:'실제 계좌 없음',holder:'테스트 농장'};
export function orderReadiness(settings){const missing=orderFields.filter(([key])=>!String(settings[key]||'').trim()||settings[key]===retiredSampleValues[key]).map(([key,label])=>({key,label}));return {ready:missing.length===0,missing};}
export function isSampleProduct(product){return /^\s*\[(예시|테스트)\]/.test(product.name||'');}
