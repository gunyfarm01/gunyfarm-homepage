# 사계절 풍경화 입구와 원목 매장 · 2026-11-14

사용자가 선택한 `selected-reference.png`의 원목 아치, 황동 조명, 크림 벽, 농장 풍경을 기존 홈페이지에 적용했습니다.

- 내장 image_gen으로 생성한 사계절 원본: `../../public/images/doorway-v3/gate-spring.png`, `gate-summer.png`, `gate-autumn.png`, `gate-winter.png`. 각 1536×1024. 생성 프롬프트와 모드는 `prompts.json`.
- 문틀은 정지하고 풍경이 그려진 두 문만 미끄러지며, 기존 투명 벌집 로고 전체는 왼쪽 문의 자식으로 이동합니다. 닫힘 상태에서 중앙에 정렬됩니다. 현재 층 표기는 실제 층과 연결됩니다.
- 첫 입장과 엘리베이터는 `views/seasonal-gate.ejs`와 `public/seasonal-gate.css`를 공유합니다. 봄 3~5월, 여름 6~8월, 가을 9~11월, 겨울 12~2월로 기존 한국시간 계절 계산을 공유합니다. 연중 열린 페이지도 기존 매분 계절 갱신에 연결됩니다.
- 입장 연출의 기존 로그인 진입 조건, 다시보기, 바로 입장, 동작 줄이기 동작을 유지합니다. 배경 팝업에 `새 입구 둘러보기`를 추가했습니다. 층 전환 효과의 저장된 켜기/끄기 및 1.12초 타이밍을 유지합니다.
- 3D 매장은 원목 바닥, 짙은 창틀/기둥, 크림색 미장 벽, 둥근 석재 하단 벽, 황동 벽등, 작은 항아리로 정리했습니다. 반복 석재는 네 개의 인스턴스 묶음으로 그립니다. 추가 장식의 충돌 범위를 이동 경로 계산에 등록했습니다.
- 상품, 고객, 주문, 인증 설정 데이터는 변경하지 않았습니다. 실제 호스팅 배포는 수행하지 않았습니다.

검증: JS 구문 검사, 기존 엘리베이터 6개·계절 3개·매장 층/말풍선 4개·이동/대화 5개 총 18개 통과. 계절 자산 존재 확인에 새 문 이미지도 포함했습니다. 실제 브라우저의 데스크톱과 390×844·320×568, 입장 자동 종료와 매장 복귀, 층 선택, 효과 끔 즉시 이동, 효과 켬 복원, 이미지 로드, 브라우저 오류 없음 확인.

화면 증빙은 `../../test-results/seasonal-store-v3-desktop.png`, `seasonal-store-v3-first-floor.png`, `seasonal-arrival-v3-desktop.png`, `seasonal-arrival-v3-mobile.png`, `seasonal-arrival-v3-small.png`, `seasonal-elevator-v3-desktop.png`, `seasonal-elevator-v3-mobile.png`입니다. 엘리베이터 증빙은 열리는 중의 실제 화면입니다.
