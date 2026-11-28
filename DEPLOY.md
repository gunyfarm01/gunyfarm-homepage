# 사이트 운영 배포

사이트는 실사용 규칙으로만 실행합니다. preview/demo 전환, 가상 상품 자동 생성, 테스트 전용 회원 복구와 주문 우회는 제거했습니다. 기존 `APP_MODE`, `PREVIEW_ADMIN_PASSWORD` 환경변수는 삭제해도 됩니다. 기존 Atlas 자료를 자동 삭제하거나 변경하지 않습니다. `[예시]`·`[테스트]` 상품은 보존하되 고객 화면과 주문에서 제외합니다.

## 현재 Render · Atlas 구성

회원·관리자·상품·주문·사진은 `gunyfarm_DB`에 저장합니다. Render Environment에서 다음 값을 사용합니다. 기존 서비스에 render.yaml을 추가하는 것만으로 환경변수가 바뀌지는 않습니다.

```dotenv
NODE_ENV=production
DATABASE_PROVIDER=mongodb
MONGODB_DATABASE=gunyfarm_DB
PUBLIC_URL=https://gunyfarm.kr
PERSISTENT_STORAGE_CONFIRMED=true
SMS_MODE=mock
AI_MODE=mock
ALLOW_EXTERNAL_CALLS=false
EPOST_TRACKING_ENABLED=false
```

`MONGODB_URI`에는 기존 Atlas 연결 문자열을 유지합니다. `SESSION_SECRET`에는 48자 이상의 무작위 비밀값을 입력하고 재배포 시 유지합니다. `PERSISTENT_STORAGE_CONFIRMED=true`는 Atlas 연결 또는 영속 디스크 확인을 뜻하며 백업을 자동 구성하지 않습니다. 백업/복구는 아래 절차로 별도 준비합니다.

첫 관리자 계정이 없다면 `INITIAL_ADMIN_PASSWORD`를 비밀 환경변수로 입력합니다(10~128자). 서버가 처음 시작할 때 `admin` 아이디를 생성하고 비밀번호는 해시로 저장합니다. 기존 계정의 비밀번호나 권한은 바꾸지 않습니다. 생성 확인 후 이 환경변수를 제거해도 계정은 유지됩니다. 터미널에서는 `npm run admin:create`도 사용할 수 있습니다.

`SMS_MODE=mock`은 문자 미발송 설정입니다. 회원·상품·주문 저장은 정상 동작하며 주문은 관리자 화면에서 확인합니다. 문자 인증 기반 아이디·비밀번호 찾기는 문자 연결 전까지 사용할 수 없습니다. 실제 문자 발송이 필요할 때만 SOLAPI 정보와 `ALLOW_EXTERNAL_CALLS=true`를 설정합니다.

관리자에서 실제 상품, 농장·사업자 정보, 입금 계좌, 개인정보 안내·이용약관·배송/환불 안내를 등록하세요. 필수 안내가 비어 있으면 회원가입과 주문 접수를 시작하지 않습니다. 소스의 자동 검증은 임시 DB와 가상 입력을 사용하며 사이트 실행 모드와 별개입니다.

## 배포 구조

고객 브라우저 → HTTPS Node.js 웹서비스(Express + EJS + 3D 정적 파일) → MongoDB Atlas.

Atlas에는 상품, 옵션/재고, 고객 계정, 주문, 고객 게시판, 알림, 캐릭터 설정/공지, 농장 설정, 로그인 세션을 저장합니다. 비밀번호는 현재의 scrypt 해시를 유지합니다. 상품 사진은 Atlas의 `product_photos` GridFS 버킷에 저장하므로 웹서비스 재배포에 의존하지 않습니다. 날씨 캐시는 임시 디스크를 사용할 수 있고, 관리자에서 저장하는 기상청 키는 별도 암호화 키를 사용해 `secrets` 컬렉션에 보관합니다.

### 고객 게시판의 NoSQL 저장 구조

`board_posts` 컬렉션에 게시글 하나를 BSON 문서 하나로 저장합니다. 제목·본문·분류·작성 시각·작성자 계정 참조와 공개용 이름, 주인장 답변·답변 시각·답변자 참조, 숨김 상태와 수정 버전을 같은 문서에 둡니다. 회원의 연락처·비밀번호 등은 `users`에만 두며 게시판 공개 응답에 포함하지 않습니다. 현재 주인장 답변은 글당 1개를 저장·수정하는 방식입니다. 추후 고객 간 댓글이 무제한으로 늘어나는 기능을 추가할 때는 별도 댓글 컬렉션으로 분리합니다. [MongoDB 문서 설계 안내](https://www.mongodb.com/docs/manual/data-modeling/best-practices/)

전체 최신 글 목록에는 `{hidden:1,id:-1}`, 분류별 목록에는 `{hidden:1,category:1,id:-1}` 인덱스를 사용하고, 한 번에 12개씩 다음 글을 조회합니다. 답변과 숨김 변경은 현재 버전이 일치할 때만 적용해 다른 관리자의 수정을 덮어쓰지 않습니다. 로그인·권한·입력 검사는 서버에서 실행합니다.

`DATABASE_PROVIDER=mongodb`와 아래 Atlas 연결 설정을 사용하면 게시판도 같은 DB로 전환됩니다. SQLite를 경유하거나 두 DB에 이중 저장하지 않습니다. 로컬에서 작성한 게시글·답변·공개 상태·작성자 연결은 아래 이전 도구의 대상에 포함됩니다. 게시판 기능이 없던 옛 백업은 빈 게시판으로 이전합니다. 실제 Atlas 전송은 아직 실행하지 않았습니다.

현재 앱에는 로그인·주문·관리자 서버가 필요합니다. HTML 파일만 제공하는 정적 호스팅에는 그대로 배포할 수 없습니다. GitHub 연결과 Node.js 프로세스 실행을 지원하는 업체에서 `npm ci --omit=dev` / `npm start`를 사용합니다. 컨테이너 호스팅에는 제공한 Dockerfile을 사용할 수 있습니다. 프런트엔드와 API를 별도 도메인으로 분리하는 작업은 이번 준비 범위에 포함하지 않습니다.

Render를 선택하면 저장소 루트의 `render.yaml`을 사용합니다. 이 설정은 Node.js 22, 1개 인스턴스, `/healthz` 상태 확인, GitHub 검사 성공 후 자동 배포를 선언합니다. 기존 SQLite용 영속 디스크 선언을 Atlas 구성으로 바꿨습니다. 다른 업체를 선택해도 동일한 시작 명령과 환경변수를 적용할 수 있습니다. [Render Node.js 배포](https://render.com/docs/deploy-node-express-app), [Blueprint 사양](https://render.com/docs/blueprint-spec)

## GitHub에 올릴 파일

`src`, `views`, `public`, `scripts`, `test`, `.github`, package.json/package-lock.json, Dockerfile, .dockerignore, .gitignore, .env.example, render.yaml과 문서를 포함합니다. 실제 서비스에 쓰는 GLB/썸네일은 `public/models` 안에 있습니다.

`.gitignore`는 실제 DB, `data/`의 고객·주문·계좌·사진·인증키, .env 파일, 백업, 테스트 결과, node_modules, Blender 원본 및 별도 우체국 프로그램을 제외합니다. 현재 폴더에서 Git 초기화 후 변경 목록을 확인하고 비공개 GitHub 저장소에 연결하세요. .env.example에는 빈 연결 항목만 들어 있습니다. Atlas URI와 키는 호스팅의 비밀 환경변수에 입력합니다.

GitHub Actions의 `GunyFarm checks`는 Node.js 22에서 SQLite 회귀 검사와 임시 MongoDB replica set 통합 검사를 실행합니다. 실제 Atlas 계정이나 고객 정보는 CI에 사용하지 않습니다. 첫 실행에는 MongoDB 테스트 바이너리를 내려받습니다. [GitHub Node.js 검사 안내](https://docs.github.com/en/actions/tutorials/build-and-test-code/nodejs)

## Atlas와 호스팅 설정

1. Atlas에서 사용할 프로젝트/클러스터와 비어 있는 데이터베이스 이름을 정합니다. 주문 트랜잭션을 위해 replica set 또는 sharded cluster가 필요하며 단독 MongoDB 서버는 연결 검사에서 거부합니다.
2. 해당 DB에 필요한 권한을 가진 데이터베이스 사용자를 생성합니다. 애플리케이션은 시작 시 인덱스를 생성하므로 대상 DB의 readWrite 권한이 필요합니다. 브라우저에서 Atlas에 직접 연결하지 않습니다.
3. Atlas Network Access에는 호스팅 업체의 서버 송신 IP 대역과 이전 작업용 PC IP를 등록합니다. 전체 인터넷 허용은 기본 절차로 사용하지 않습니다. [Atlas IP 접근 목록](https://www.mongodb.com/docs/atlas/security/ip-access-list/)
4. GitHub 저장소를 호스팅 서비스에 연결하고 다음 환경변수를 입력합니다.

| 항목 | 값/용도 |
|---|---|
| `DATABASE_PROVIDER` | `mongodb` |
| `MONGODB_URI` | Atlas에서 받은 `mongodb+srv://…` 연결 문자열. 비밀값으로 저장 |
| `MONGODB_DATABASE` | 대상 DB 이름, 기본 `gunyfarm` |
| `NODE_ENV` | `production` |
| `PUBLIC_URL` | 실제 HTTPS 도메인, 끝의 `/` 제외 |
| `SESSION_SECRET` | 고유한 랜덤 48자 이상. 재배포 때 유지 |
| `CREDENTIALS_ENCRYPTION_KEY` | 랜덤 32바이트 base64. 기상청 키 저장 후 변경하면 복호화 불가하므로 안전하게 보관 |
| `KMA_AUTH_KEY` | 선택 사항. 설정하면 관리자 입력보다 우선하며 환경변수에서 관리 |
| `EPOST_TRACKING_ENABLED` | 우체국 배송 기록 자동 조회를 사용할 때 `true`. 기본 `false` |
| `EPOST_SERVICE_KEY` | 공공데이터포털의 우정사업본부 국내우편 배송조회 서비스 인증키. 서버 비밀값으로 저장 |
| `EPOST_ALLOW_HTTP` | 기본 `false`(HTTPS). 공식 구형 서비스가 HTTP만 지원하는 환경에서 전송 위험을 확인한 경우에만 `true` |
| `DATA_DIR` | 임시 날씨 캐시 경로. 예: `/tmp/gunyfarm-cache` |
| `PERSISTENT_STORAGE_CONFIRMED` | Atlas 연결 또는 영속 디스크를 확인한 뒤 `true` |
| `SMS_MODE` | 문자 미발송 `mock`, 실제 발송 `solapi` |
| `SOLAPI_API_KEY`, `SOLAPI_API_SECRET`, `SOLAPI_FROM`, `ADMIN_NOTIFY_PHONE` | 기존 주문 알림 설정 |
| `ALLOW_EXTERNAL_CALLS` | 실제 문자 전송을 사용할 때 `true` |
| `AI_MODE` | `mock`으로 시작 가능. 실제 AI는 별도 설정 |

HTTPS·세션 비밀값·영속 저장소 검사는 유지합니다. 필수 값이 부족하면 서버를 시작하지 않습니다. 문자 서비스를 연결하는 경우에만 실제 문자 설정을 검사합니다. 저장소 연결 실패 시 URI나 비밀번호를 로그에 출력하지 않습니다. 호스팅의 PORT를 사용하며 Render 외 서비스에서 프록시를 사용할 경우 `trust proxy` 구성도 확인하세요.

## 우체국 배송 조회

내 주문의 작은 배송 마을은 실제 주문 상태를 30초마다 확인합니다. 포장 작업장(상품 준비 중) → 우체국(배송업체 전달) → 우체국 택배 차량(배송 중) → 고객님의 집(상품 전달 완료)을 나타내며 실제 차량의 GPS 위치는 아닙니다. 관리자 주문 상세에서 입금 확인, 실제 우체국 인계와 13자리 등기번호 등록, 수동 배송 상태 변경을 할 수 있습니다. 등기번호만 발급받고 아직 인계하지 않았다면 전달 완료로 처리하지 않습니다.

자동 조회는 [우정사업본부 국내우편 배송조회 서비스](https://www.data.go.kr/data/15000390/openapi.do) 사용 승인과 인증키가 필요합니다. 화면 새로고침과 무관하게 서버에서 주문별 최소 5분 간격으로 조회하며 마지막 정상 기록을 유지합니다. 조회 키는 서버에만 보관합니다. 공식 문서에 기재된 구형 주소는 HTTP입니다. HTTPS 연결을 기본으로 시도하며 실패 시 자동으로 HTTP로 전환하지 않습니다. `EPOST_ALLOW_HTTP=true`는 인증키와 등기번호가 암호화되지 않고 전송될 수 있음을 확인한 환경에서만 사용합니다. 현재 실제 인증키를 사용한 외부 연동은 검증하지 않았습니다.

배송 상태와 처리 이력은 SQLite의 `shipments`/`shipment_events`, MongoDB의 동일 이름 컬렉션에 저장되며 이전 도구에 포함됩니다. 수정 충돌 및 이전 등기번호 조회 응답의 덮어쓰기를 방지합니다. 고객은 본인 주문만 조회할 수 있습니다.

## SQLite에서 Atlas로 이전

이전 도구는 현재 데이터 형식을 대상으로 합니다. 먼저 최신 코드를 로컬에서 실행해 SQLite 스키마 업데이트가 끝난 상태여야 합니다. 실서비스를 이전할 때는 원본과 대상의 쓰기를 중단하고 마지막 백업을 만든 뒤 진행합니다.

1. SQLite 모드에서 `npm run backup`을 실행합니다. `data/backups/<시각>/farm.sqlite`와 같은 폴더의 `uploads/`가 한 묶음입니다. 원본 SQLite는 남겨 둡니다.
2. 검토만 하려면 `npm run migrate:atlas`를 실행합니다. 로컬 원본을 읽고 테이블별 개수·사진 개수·검증 해시만 출력하며 Atlas에 연결하거나 정보를 보내지 않습니다.
3. 실제 이전 시 로컬 비밀 환경설정에 MONGODB_URI, MONGODB_DATABASE를 넣고 오프라인 백업 경로를 지정합니다. 이전 도구 실행 자체에는 DATABASE_PROVIDER를 sqlite로 두어도 됩니다.

```text
npm run migrate:atlas -- --source "<백업 폴더>/farm.sqlite" --target-db gunyfarm --apply
npm run migrate:atlas -- --source "<백업 폴더>/farm.sqlite" --target-db gunyfarm --verify
```

`--uploads`를 생략하면 백업 DB와 같은 폴더의 `uploads/`를 사용합니다. 대상 DB 이름은 환경변수와 정확히 일치해야 합니다. 비어 있지 않은 대상에 병합하거나 덮어쓰지 않습니다. 상품/옵션/고객/주문 ID와 비밀번호 해시, 진열 위치, 설정을 보존하고 사진도 옮깁니다. 활성 로그인 세션과 로컬 기상청 인증키 파일은 이전하지 않으므로 고객은 다시 로그인하고 기상청 키는 호스팅 환경변수 또는 관리자 화면에서 설정합니다.

원본의 모든 상품을 옮기므로 비공개 보관 중인 [예시]/[테스트] 23개도 그대로 포함됩니다. 2026-11-09 로컬 live 전환 시 비공개 처리했으며, 실제 판매 정보로 확인·수정한 상품만 게시하세요. 고객 기본 배송지·동의 기록과 `policy_versions` 문서 이력도 이전 대상입니다.

기록은 트랜잭션으로 입력하고 모든 테이블의 내용과 사진 SHA-256을 비교합니다. 실패하면 실패 표식을 남겨 서비스 시작을 막습니다. 실패한 대상은 자동 삭제하지 않으며 새 빈 DB로 다시 이전합니다. 완료된 동일 이전을 재실행하면 내용만 검증합니다. 주문 수가 매우 많은 DB는 현재 일괄 트랜잭션의 실행 시간/용량 한계를 검토한 뒤 분할 이전이 필요합니다.

4. 호스팅에 `DATABASE_PROVIDER=mongodb`를 설정하고 `npm run storage:check`로 연결을 검사합니다. DB가 비어 있어도 초기 인덱스는 생성합니다. 실제 데이터 이전은 자동 실행하지 않습니다.
5. 관리자/고객 로그인, 상품 사진과 층 배치, 장바구니, 주문·취소·재고, 기존 고객 비밀번호를 확인한 뒤 쓰기를 재개합니다. 첫 관리자 계정이 없는 새 DB에는 `npm run admin:create`를 사용할 수 있습니다. 이미 이전된 관리자 계정은 그대로 사용합니다.

## 백업과 되돌리기

Atlas의 백업 기능 또는 MongoDB Database Tools로 DB 전체를 백업합니다. 상품 사진은 `product_photos.files`와 `.chunks`, 기상청 키는 `secrets`, ID 생성 상태는 `_counters`를 함께 보존해야 합니다. 암호화 키는 DB 밖의 별도 안전한 위치에 보관하고 복구를 실제 시험하세요. `npm run backup`은 SQLite 전용이며 MongoDB 모드에서는 잘못된 로컬 백업을 만들지 않고 중단합니다.

Atlas에서 쓰기를 시작하기 전에는 `DATABASE_PROVIDER=sqlite`와 보관한 원본 DB로 돌아갈 수 있습니다. Atlas에서 새 주문·고객·재고 변경이 발생한 뒤에는 옛 SQLite로 바로 바꾸면 그 변경이 유실됩니다. 그 경우에는 쓰기를 중단하고 추가 데이터를 먼저 조정해야 합니다. 역방향 자동 동기화는 제공하지 않습니다.

현재 세션과 주문은 DB를 공유하는 여러 앱 인스턴스에서 검사했습니다. 로그인 시도 제한은 프로세스 메모리 기반이므로 운영 기본값은 1개 인스턴스입니다. 다중 인스턴스 확장 전에는 공유 요청 제한 저장소와 전체 운영 부하를 별도로 검증하세요. 실제 외부 문자 발송은 별도 연결이 필요합니다.

참고: [MongoDB 트랜잭션](https://www.mongodb.com/docs/drivers/node/current/crud/transactions/), [GridFS](https://www.mongodb.com/docs/drivers/node/current/crud/gridfs/).
