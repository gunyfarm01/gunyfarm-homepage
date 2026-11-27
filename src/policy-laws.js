// Supporting references are separate from the operator's saved policy and consent versions.
export const policyLawsCheckedAt='2026-11-09';
const privacy='개인정보 보호법',commerce='전자상거래 등에서의 소비자보호에 관한 법률',decree=`${commerce} 시행령`,terms='약관의 규제에 관한 법률';
const article=(law,number,branch)=>{
 const clause=`제${number}조${branch?`의${branch}`:''}`;
 return {label:`${law} ${clause}`,href:`https://www.law.go.kr/법령/${law.replaceAll(' ','')}/${clause}`};
};

export const policyLawReferences={
 privacy:[
  {title:'개인정보 수집과 선택 동의',summary:'수집·이용의 근거와 동의 시 알릴 사항, 필요한 최소 정보만 수집하는 원칙입니다.',links:[article(privacy,15),article(privacy,16)]},
  {title:'보유기간 종료와 파기',summary:'목적 달성 등으로 불필요해진 정보는 파기하고, 법령상 보존할 정보는 분리하여 관리합니다.',links:[article(privacy,21)]},
  {title:'배송 등 개인정보 처리 위탁',summary:'위탁 업무와 수탁자 공개, 위탁 계약 및 수탁자 관리·감독의 근거입니다.',links:[article(privacy,26)]},
  {title:'개인정보처리방침 공개',summary:'처리 목적·보유기간·위탁·권리 행사 방법 등을 방침으로 정하여 공개하도록 규정합니다.',links:[article(privacy,30)]},
  {title:'개인정보에 관한 고객의 권리',summary:'개인정보 열람, 정정·삭제, 처리 정지 및 동의 철회에 관한 권리와 절차입니다.',links:[article(privacy,35),article(privacy,36),article(privacy,37)]},
  {title:'거래기록 보관',summary:'계약·청약철회 및 결제·공급 기록은 각 5년, 불만·분쟁 기록은 3년, 표시·광고 기록은 6개월 보관합니다.',links:[article(commerce,6),article(decree,6)]}
 ],
 terms:[
  {title:'약관의 안내와 공정성',summary:'약관을 알기 쉽게 표시·설명해야 하며, 신의성실에 반하여 공정성을 잃은 약관 조항은 무효입니다.',links:[article(terms,3),article(terms,6)]},
  {title:'사업자·거래조건 안내와 주문 확인',summary:'사업자 정보와 가격·공급·철회 등 거래조건 안내, 주문 수신 확인 및 계약 전 정정·취소 절차의 근거입니다.',links:[article(commerce,13),article(commerce,14)]}
 ],
 returns:[
  {title:'상품 공급과 품절 시 조치',summary:'별도 공급 시기 약정이 없으면 주문일부터 7일 이내, 선결제는 결제일부터 3영업일 이내 공급에 필요한 조치를 합니다. 공급이 어려우면 알리고 선결제 대금의 환급 조치를 합니다.',links:[article(commerce,15)]},
  {title:'청약철회 기간과 예외',summary:'원칙적으로 계약내용 서면을 받은 날부터 7일이며, 상품 공급이 더 늦으면 수령일 등을 기준으로 합니다. 하자·오배송은 수령일부터 3개월 이내이면서 안 날 또는 알 수 있었던 날부터 30일 이내입니다. 철회 제한 사유와 사전 고지 요건도 규정합니다.',links:[article(commerce,17)]},
  {title:'환급 기한과 반품 비용',summary:'반환 상품을 받은 날부터 3영업일 이내에 환급하며, 미공급 상품은 청약철회일부터 계산합니다. 단순 변심의 반환 비용은 고객이, 하자·오배송 등 계약과 다른 경우는 판매자가 부담합니다.',links:[article(commerce,18)]},
  {title:'환급 지연 시 배상',summary:'법정 환급 기한을 넘기면 지연기간에 대해 연 15%의 이율로 계산한 지연배상금이 적용됩니다.',links:[article(decree,21,3)]}
 ]
};
