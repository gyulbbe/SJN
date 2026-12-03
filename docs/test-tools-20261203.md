# 시험 도구 문제 정리 (2026-12-03~04)

- 백로그 16번, [열린 문제](open-issues-20261116.md) 12번
- 작업 줄기 `task/test-tools`(origin/main 61f5687): 목록 71(커밋 없음) → 시험 고침 2f29c49 → 앱 진행률 51ff3da → AI 사용량 보정 5509479
- Cloudflare 0회. 앱 동작 변경은 다운로드 진행률 표시 하나다.

## 1. 71 표 10줄의 최종 처리

| # | 시험 | 원인 | 처리 | 결과 |
| --- | --- | --- | --- | --- |
| 1 | `tests/product-direction-browser.ts`(늘 실패 5) | 10-24 벽 붙이기 전 기대값, 그리고 사진 판 전체(투명 여백 포함)·늘 z축으로 잰 것 | **고침**(2절) | 실패 5 → 0 |
| 2 | `tests/tile-mipmap-browser.ts` | 11-05 밉맵 변경 전 코드로 찍는 기준(`baseline`)이 없음 | **건너뜀**: 기준이 없으면 이유를 출력하고 실패 없이 끝냄. 수동 비교 도구로는 그대로 | exit 0, 이유 출력 |
| 3 | `tests/reconstruction-corpus.test.ts`(1) | git은 LF, Windows 작업 폴더는 CRLF라 SHA가 다름 | **고침**: SHA 전에 CRLF → LF(저장소 `.gitattributes` 그대로) | 실패 1 → 0 |
| 4 | `tests/reconstruction-source-plane-mapping.test.ts`(5) | git 밖 로컬 자료 `test-results/reconstruction-product-color-20260914/actual-baseline/`가 없음 | **건너뜀**: 자료가 없으면 이유를 출력하고 5개를 건너뜀 | 21 통과 · 5 건너뜀 |
| 5 | 로컬 D1 23파일 | 파일마다 로컬 Miniflare/workerd를 동시에 띄워 연결이 부딪힘(fetch failed, EADDRINUSE, 저장 503) | **고침**: vitest 설정(3절) | 함께 돌리면 15파일·25개 실패 → 23/23 통과 |
| 6 | `tests/admin-projects.test.ts` 1개 | 짐작: 앞 파일 상태나 시간 차에 따른 경쟁 | **지켜봄**(변경 없음) | 순서 실행 중 1번 실패, 혼자 3/3 통과 |
| 7 | e2e `flux-export.spec.ts:844`(1019행) | 변환 뒤 30초 대기를 부하 중에 넘음 | **고침**: 90초 | flux-export 10/10 |
| 8 | e2e `flux-export.spec.ts:523`(829행) | 같음 | **고침**: 90초 | 같음 |
| 9 | e2e `room-viewer.spec.ts:867` | 내보내기 장 수를 다시 정해 진행률이 실제로 뒤로 감(앱) | **앱 고침**(4절) | 고치기 전 3번 중 2번 실패 → 고친 뒤 3/3 통과 |
| 10 | AI 사용량(뉴런) 추정 | 요금표 추정이 실제보다 적음 | **고침**: 배수 1.7(5절) | 단위 23 |

- 덧붙여 고친 것: `tests/fixture-outline.test.ts` "is the render-outline result without cut-outs" 하나만 제한 시간 15초(혼자 약 3초, 전체 병렬에서 5초를 넘음, 감독 승인).

## 2. 바뀐 기대값과 근거 커밋 (제품 방향 브라우저)

- 근거: **d637a0c(2026-10-24)** "벽 제품은 항상 벽에: 보이는 영역의 벽 쪽 끝을 벽 1mm 앞에(투명 여백 아님), 정면·뒤 사진은 벽면에 붙고(옆벽 2D는 벽면 원근 사각형)"

| 기대값 | 전 | 후 |
| --- | --- | --- |
| 재는 것 | 사진 판 전체(투명 여백 포함)의 상자 | 보이는 사진 판의 보이는 영역 네 모서리 |
| 깊이 방향 | 늘 z | 그 벽의 법선(왼벽 x, 뒤벽 z) |
| 벽까지 | 0mm | 1mm(세 경우 모두 1.000mm) |
| 옆벽 정면 사진의 가로:세로·수도꼭지 | 정면 시점 | 오른쪽 시점(벽면에 누운 사진을 마주 봄) |
| 깊이 0 검사 | 모든 사진 | 벽에 누운 사진만(서 있는 왼벽 오른쪽 사진은 제외) |

- 각 기대값 옆 주석에 커밋과 날짜를 적었다. 오늘 동작은 규칙과 같았다(앱 의심 없음).

## 3. 로컬 D1 순서 실행 설정 (`vitest.config.ts`)

- 프로젝트 둘
  - `unit`: 나머지 파일, 지금처럼 병렬
  - `local-d1`: `tests/d1-*.test.ts`, `admin-projects`, `reconstruction-cloud-gemma`, `service-limit-server`, `storage-server`, `storage-status-reuse`. 한 포크에서 하나씩(`poolOptions.forks.singleFork`), `sequence.groupOrder: 1`로 나머지 뒤에 돈다.
- 루트 `include`는 뺐다. 확장 프로젝트에 합쳐져 파일이 두 번 돌았다(583파일).
- 이제 플래그 없는 `npx vitest run`이 통과한다: 304파일, 4,111 통과, 1 실패(그 뒤 15초로 고친 fixture-outline), 14 건너뜀, 약 29분. 예전의 `--no-file-parallelism`은 필요 없다.

## 4. e2e 대기와 진행률

- `e2e/flux-export.spec.ts` 829·1019행: 변환 뒤 기다림 30 → 90초(두 곳만, 이유 주석). flux-export 10/10
- 다운로드 진행률(앱): `src/lib/room-viewer/export-progress.ts` `nextExportProgress`
  - 표시 %는 줄지 않고 다 끝나면 100이다.
  - 공간 둘러보기·편집기 다운로드에 쓴다. 렌더러 작업·결과는 그대로다.
  - `room-viewer:867` 고치기 전 3번 중 2번 실패(기록 0,8,18,31,31… / 0,2,14,27,30…) → 고친 뒤 3/3 통과
  - 단위 `tests/export-progress.test.ts` 4

## 5. AI 사용량 배수 1.7

- `tests/export-photoreal/budget.ts` `NEURON_CORRECTION = 1.7`(한 곳)
- 근거: 하루 무료 10,000이 다 된 날(429)의 장부 추정 합계. 그날 다른 사용이 없다는 가정에서 나온 하한이다.

| 날짜(UTC) | 장부 추정 | 실제/추정 |
| --- | --- | --- |
| 11-05 | 5,959 | ≥ 1.68 |
| 11-13 | 7,910 | ≥ 1.25 |
| 11-14 | 6,163 | ≥ 1.62 |

- 쓰는 곳
  - 예산 판단(`budgetCheck`: 호출과 장부 행 모두 보정값)
  - 표시(`formatNeurons` "110 (보정 187)")
  - 새 장부 행의 `neuronsCorrected`·`correction`
- 지난 장부 행은 고치지 않고 읽을 때 보정한다. 하루 150회 판단과 감독 허용 횟수 규칙은 그대로다.

## 6. 남은 것

- `admin-projects` "rejects duplicate asset retries if the administrator is revoked…"가 때때로 실패한다. → 7절(12-04, 19번)에서 제한 시간을 정리했다.
- 배수 1.7은 하한(1.25~1.68)에 바탕한 값이다. 실제 값은 계정 사용량 화면으로만 확인된다.
- `tile-mipmap-browser`는 수동 도구다. 쓰려면 비교할 코드에서 `baseline`을 먼저 찍는다.
- 저장 관찰 시험 5개는 로컬 자료가 있는 작업 폴더에서만 돈다.

## 7. 부하 시간 초과 정리 (19번, 2026-12-04)

- 작업 줄기 `task/test-timeouts`(origin/main 5915678). 시험 내용과 기대값은 그대로이고, 제한 시간만 바꿨다.
- 대상: 전체 실행에서 가끔 5초(기본 제한)를 넘던 시험
  - `admin-projects` "rejects duplicate asset retries…"
  - `d1-catalog` "rejects free text…"(12-04 반영 검증에서 5.16초로 실패)
  - `fixture-outline` "is the render-outline result without cut-outs"(5초를 넘어 15초로 고쳤던 것)

### 잰 값

- 제한을 120초로 둔 전체 실행 한 번(`--testTimeout=120000`, JSON 보고서)과, 바꾼 뒤 전체 실행 세 번에서 잰 값이다.

| 시험 | 혼자 | 전체 실행(잰 값) | 전에 실패한 값 | 새 제한 |
| --- | --- | --- | --- | --- |
| `admin-projects` "rejects duplicate asset retries…" | — | 2.03 · 2.03 · 2.04 · 2.04초 | 5초 넘음(16번 목록) | 15초(`local-d1` 기본) |
| `d1-catalog` "rejects free text…" | 2.99~3.02초(3번) | 3.04 · 3.00 · 2.99 · 2.97초 | 5.16초 | 15초(`local-d1` 기본) |
| `local-d1`에서 기본 제한을 쓰는 다른 시험 | — | 가장 긴 것 4.94초(`d1-catalog` "never resolves guessed private…") | — | 15초(`local-d1` 기본) |
| `fixture-outline` "render-outline result…" | 약 3초 | 6.21 · 6.47 · 6.37 · 6.34초 | 5초 넘음 | 15 → 20초 |

### 바꾼 것

- `vitest.config.ts` `local-d1` 프로젝트에 `testTimeout: 15_000`을 넣었다.
  - 근거: 기본 제한을 쓰는 `local-d1` 시험이 전체 실행에서 4.94초까지 걸렸고, 실패한 값은 5.16초였다. 15초는 그 약 3배다.
  - 시험에 따로 적은 제한(10~120초)은 그대로 쓰인다.
  - `unit` 프로젝트는 그대로 5초다.
- `tests/fixture-outline.test.ts` 그 시험만 15 → 20초로 바꿨다. 전체 실행 6.2~6.5초의 약 3배다.

### 전체 실행 (플래그 없는 `npx vitest run`)

| 실행 | 파일 | 시험 | 실패 | 시간 |
| --- | --- | --- | --- | --- |
| 1 | 300 통과 · 5 건너뜀 | 4,120 통과 · 14 건너뜀 | **0** | 28.7분 |
| 2 | 1 실패 · 299 통과 · 5 건너뜀 | 4,103 통과 · 31 건너뜀 | **1 파일(시간 초과 아님)** | 27.7분 |
| 3 | 300 통과 · 5 건너뜀 | 4,120 통과 · 14 건너뜀 | **0** | 28.5분 |

- 세 시험의 시간 초과는 세 번 모두 0이다.
- 2번째 실행의 실패는 `d1-admin-users` 파일 준비 단계의 `TypeError: fetch failed`, 원인 `bad port`였다. 그래서 시험 17개를 건너뛰었다. 그 파일은 혼자 돌리면 17/17 통과한다.
  - 원인: 로컬 Miniflare가 운영체제에서 받은 무작위 포트가 Node fetch(undici)가 막는 포트에 걸렸다. 막는 포트는 6000, 6665~6669, 10080 등이다.
  - 이 PC의 Windows 임시 포트 범위는 1024~15000이다(`netsh int ipv4 show dynamicport tcp`). 그래서 막힌 포트가 뽑힐 수 있다. 보통 범위(49152~)에는 막힌 포트가 없다.
  - 제한 시간과는 관계없는 별도 문제라 이번에는 고치지 않았다(아래 남은 것).

### 남은 것

- 로컬 D1 시험의 "bad port" 실패
  - 이 PC에서 가끔 난다. 세 번 중 한 번, 파일 하나였다.
  - → 8절(20번)에서 고쳤다.
- `unit` 프로젝트에서 5초에 가까운 시험이 있다(`flux-composite` "flags a moved room…" 3.1~3.3초, `fixture-shape` "puts the render's pixels…" 3.1초). 지금은 실패하지 않아 그대로 두었다.

## 8. 로컬 D1 시험의 bad port 막기 (20번, 2026-12-04)

- 작업 줄기 `task/test-ports`(origin/main bc04023), 커밋 a2995b8. 시험 내용·기대값은 그대로이고, PC 설정(포트 범위)은 바꾸지 않았다.
- 원인(7절)
  - Miniflare의 D1·R2 바인딩은 Node의 fetch(undici)로 실행기 입구 포트에 요청한다.
  - 운영체제가 준 입구 포트가 Fetch 표준의 "bad port"(6000, 6665~6669, 10080 등 82개)면 그 fetch가 `TypeError: fetch failed`(cause `bad port`)로 거절된다.
  - 이 PC는 임시 포트 범위가 1024~15000이라 그런 포트가 뽑힐 수 있다.

### 고친 것

- 새 도우미 `tests/helpers/miniflare.ts` `startMiniflare(options)`
  - 운영체제에서 빈 포트를 받는다.
  - 막는 포트(`FETCH_BLOCKED_PORTS`, undici 7.29 `badPorts`와 같은 목록)면 건너뛰고, 아니면 그 포트로 Miniflare를 띄운다.
  - 띄운 뒤에도 입구 포트가 막는 포트이거나 시작에 실패하면(그 사이 포트를 남이 가져감), 닫고 다음 포트로 다시 띄운다(최대 5번).
- 로컬 D1·R2를 띄우는 시험 22곳과 e2e 도우미 `e2e/helpers/authenticated-app.ts`가 `new Miniflare(...)` 대신 `await startMiniflare(...)`를 쓴다.
- 새 시험 `tests/miniflare-port.test.ts`(3개)를 `local-d1` 목록에 넣었다. 이제 로컬 D1 목록은 24파일이다.
  1. 목록이 undici `badPorts`와 같다.
  2. 막는 포트(이 PC에서 비어 있는 첫 번째, 6000)를 일부러 준 Miniflare에서 D1 쿼리가 "fetch failed / bad port"로 실패한다. 원래 실패를 재현하는 시험이다.
  3. `startMiniflare`에 막는 포트를 먼저 주면 건너뛰고 다른 포트에서 D1 쿼리 `SELECT 1`이 된다.

### 고치기 전후 (막는 포트를 일부러 준 시험 3)

| | 결과 |
| --- | --- |
| 고치기 전(받은 포트를 그대로 쓰는 도우미) | **실패**: 입구 포트가 막는 포트 그대로(`expected true to be false`) |
| 고친 뒤 | **통과**: 다른 포트에서 `SELECT 1` → `{ one: 1 }` |

### 전체 실행 (플래그 없는 `npx vitest run`)

| 실행 | 파일 | 시험 | 실패 | 시간 |
| --- | --- | --- | --- | --- |
| 1 | 301 통과 · 5 건너뜀 (306) | 4,123 통과 · 14 건너뜀 | **0** | 28.6분 |
| 2 | 301 통과 · 5 건너뜀 (306) | 4,123 통과 · 14 건너뜀 | **0** | 28.6분 |

- 도우미를 쓰는 e2e 두 개(`admin-ai-usage`, `admin-management`): 8 통과
- tsc, eslint, prettier: 바꾼 파일 통과

### 남은 것

- 원래 실패는 세 번에 한 번꼴로 드물었다. 전체 두 번 실패 0이 고침의 직접 증거는 아니다. 고침의 증거는 위 시험 3의 고치기 전후다.
- 시험이 아닌 개발 서버(`npm run dev`, wrangler)는 이 도우미를 쓰지 않는다. 그쪽에서 같은 일이 생기면 따로 본다.
