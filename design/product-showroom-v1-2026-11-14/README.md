# 상품 상세페이지 · 메인 매장과 연결되는 작은 진열대

2026-11-14 적용. 기존 메인의 크림색 벽, 세이지 녹색 나무 프레임, 황동 조명과 나무 매대를 상품 상세페이지에 이어 붙였습니다.

## 적용

- 상세페이지 전용 스타일: `public/product-showroom.css`
- 상품 표시: `views/product.ejs`
- 상세페이지에만 적용되는 로고·검색창·스타일 로딩: `views/layout.ejs`
- 메인의 사계절 실내 배경과 현재 월 표시를 공유합니다.
- 기존 상품 사진은 전체가 보이도록 표시하며, 사진이 없으면 기존 상품별 진열 그림을 표시합니다.
- 과일 바구니와 매달린 농산물의 크기를 각각 조절했습니다.
- 안내 캐릭터는 메인과 같은 2D 그림을 사용합니다.
- 모바일에서는 진열대, 주문 카드, 안내 캐릭터 순서로 배치합니다.
- 상품 옵션·재고·가격·장바구니·주문 및 관리자 권한 처리는 기존 동작을 유지합니다.

## 새 이미지

- 생성 방식: 내장 imagegen 도구, 기존 메인 매장 이미지를 참조한 이미지 생성.
- 참조: `public/images/shop2d-v1/shop-autumn.png`
- 생성 원본: `alcove-original.png` (1254 × 1254, 불투명 배경)
- 적용 파일: `public/images/product-showroom-v1/alcove.webp` (108,272 bytes)
- 전체 생성 프롬프트: [prompt.txt](prompt.txt)
- 해상도와 구도를 유지하고 WebP 품질 88로 인코딩했습니다.
- 계절에 영향을 받지 않는 빈 실내 진열대이며, 상품 그림은 HTML에서 별도로 배치합니다.

## 확인

- 기존 장바구니·계절 테스트 5개 통과 (`node --test test/cart.test.js test/seasons.test.js`).
- 사과(바구니)와 줄기 마늘(매달린 농산물)의 실제 상세페이지 표시 확인.
- 데스크톱 및 390px, 320px 모바일 뷰포트에서 확인. 모바일 가로 넘침 없음.
- 상품 그림·2D 꿀벌 이미지 로드 및 품절 시 구매 버튼 비활성화 확인.
- 브라우저 오류 로그 없음.
- 화면: `test-results/product-showroom-desktop.png`, `test-results/product-showroom-mobile.png`.
- 변경 전 템플릿과 구매 스크립트 보관: `before/`.
