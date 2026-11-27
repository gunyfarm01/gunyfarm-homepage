# 동화풍 3D 매장 재구성 · 2026-11-14

승인된 계절 문 이미지에 맞춰 실제 매장 모델을 다시 구성했다.

- 둥근 원목·크림색 수납 진열장, 몰딩과 황동 손잡이, 다리, 상판 테두리.
- 곡면 아치 창, 두꺼운 목재 창틀, 황동 장식과 등불.
- 타원형 라탄 바구니, 손잡이, 짜임 재질. 기존 상품 선택 연결 유지.
- 테라코타 타일과 원목 단, 직조 무늬 러그, 석재 벽 하단.
- 기존 농장 배지, 항아리와 책장. 계절에 따라 바뀌는 창 위 잎 장식.
- 기존 상품 배치 좌표, 캐릭터·고객 게시판·장바구니·층 이동 기능 유지.
- 겹치는 논리 진열 영역은 가구 상판이 맞닿도록 잘라 렌더링하고, 창가 모드의 바깥 바닥은 단 아래에 배치하여 표면 겹침 방지.

## 이미지 생성

- 방식: builtin image_gen.
- 기준: `public/images/doorway-v3/gate-autumn.png`.
- 최종 재질: `public/images/storybook-v4/walnut-grain.png`.
- 최초 생성 및 색감 수정 프롬프트 전체: `prompts.json`.
- 최초 생성본 보관: `walnut-first-pass.png`.
- 변경 전 소스 백업: `before/`.
- 생성된 이미지는 목재 표면에만 적용했다. 매장 자체는 회전·상품 선택이 가능한 실제 3D 모델이다.

## 검증

- JavaScript 구문 검사 통과.
- 층 전환, 계절, 층 배정, 캐릭터 이동/충돌 관련 기존 테스트 18개 통과: `test-results/storybook-store-v4-tests.log`.
- 브라우저에서 1↔2층, 바구니 상품 선택, 고객 게시판, 계산대 장바구니 확인.
- 390×844 및 320×568 모바일 화면 확인. 확인 후 화면 크기와 농장 풍경 배경 복원.
- 실제 재고가 모두 품절인 기존 상태를 유지했으므로 주문 생성·결제 검증은 하지 않았다.

## 관련 소스

`public/storybook-store.js`, `public/shop3d.js`, `public/shop-interior.js`, `public/shop-background.js`, `public/checkout-counter.js`, `public/store-navigation.js`.

`RoundedBoxGeometry`는 설치된 Three.js 0.187.0의 MIT 배포본을 로컬에 복사한 것이며 추가 외부 서비스 호출이 없다.
