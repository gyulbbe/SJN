# 로컬 구현 검증 기록

검증일: 2026-09-06. 작업 환경: Windows, Node.js 22.13.1, npm 10.9.2. 외부 서버 연결·배포 없이 `127.0.0.1:3000`의 로컬 모드를 검증했습니다. 사용자가 입력한 실제 Supabase 자격 증명은 없습니다.

## 2026-12-26 — AI 변환: 띠벽과 옮겨 그린 제품 (P3·R2·M1s, 지시 188–190)

- 무엇: 띠가 있거나 벽마다 타일이 다른 방은 요청에 시점(`azimuth`)과 띠 모양(`shape`)을 보내고, 서버가 벽을 그림에 보이는 자리로 부른다. 다듬기는 AI가 다른 타일로 칠한 면을 렌더로 되돌리고(`tuning.farFaces`), 옆으로 비켜 그려진 변기·세면대를 제자리로 옮긴다(`tuning.movedProducts`). 호출 수·저장 형식·API·SQL·화면·안내 문구는 그대로다.
- 확인:
  - 감독 가린 판정: 시트 28(세 가지 함께 대 앱) 나음 9·나쁨 1·같음 6, 시트 28b(새 방 5, R2·M1s 대 앱) 나음 5·나쁨 0·같음 0
  - 둘 다 `false` = 115b651: 저장 답 674장 모두 바이트까지 같음(M1s가 걸린 42장, 띠가 있거나 벽마다 타일이 다른 155장 포함).
  - 새 기본 = 지시 189의 R2 + M1s 그림: 그림이 있는 71장 모두 같음. 띠도 옮긴 제품도 없는 500장은 115b651과 같음.
  - 새 기본 세 번: 249장 모두 같음(걸린 42장 포함). 브라우저 = node: 17장(걸린 13장).
  - 문장: 저장된 요청 1,020개에서 새 칸이 없으면 모두 옛 문장 그대로. 벽 타일이 하나인 884개는 네 시점 모두 그대로. 앱 요청 경로로 다시 만든 방 34곳의 문장은 시험한 P3과 글자까지 같음.
  - 시간(한 장, 115b651 대비, 72장, 걸린 그림을 일부러 많이 넣음): 가운데값 +0.196초, 가장 큰 것 +6.58초. 둘 다 걸리지 않은 36장 +0.16초, 옮긴 제품 27장 +0.42초. 다른 프로그램이 CPU를 많이 쓰던 중이라 흔들림이 크다(−3.36 ~ +6.58초). 옛 코드끼리의 대조를 넣은 두 번째 재기는 옮긴 제품 4장에서 멈췄다(새 기본 +1.4초, 대조 +0.15초, 같은 코드도 한 장에서 7.3–14.6초). 그래서 +0.196초는 어림값이고, 조용할 때 다시 잰다(backlog 59).
  - 단위 `band-wall`(새 파일 8)·`moved-product`(새 파일 9)·`flux-regions`(새 4), 전체 vitest, local-D1, typecheck, lint, e2e(4123)
- 결과: [띠벽](band-wall-20261224.md).

## 2026-12-23 — 다듬기: 색만 다른 줄눈과 벽의 색 얼룩 (g2·t1, 지시 183–184)

- 무엇: `ai-export/joints.ts` 줄눈 되돌리기가 되돌린 면에서 설계의 잔무늬 색(a\*·b\*)도 되돌리고(`tuning.groutColour` 기본 `'g2'`), 넓은 빛의 색을 AI 것 대신 설계 것으로 한다(`tuning.lightTint` 기본 `'t1'`). 밝기는 그대로다. 지금 방식에만 듣고 빈 방 합성은 그대로다. AI에 보내는 그림·문장·호출 수·저장 형식·API·SQL·화면·안내 문구는 그대로다. 둘 다 `false`면 9d69167 앱이다.
- 확인:
  - 감독 가린 판정: 시트 25(`g2` 대 앱) 나음 13·나쁨 0·같음 3, 시트 26(`t1` 대 앱) 나음 11·나쁨 0·같음 1. 함께 켠 것은 가린 비교 없이 감독이 20장을 나란히 봄(17 나음, 3 같음)
  - 432장 1,728면: 줄눈 색을 절반 넘게 잃은 면 750 → 4/794, 색 얼룩이 1 %를 넘는 면 449 → 10
  - 바이트(check-184): 새 기본 = 183 결과 432/432, 둘 다 `false` = 9d69167 58/58, + `'paste5'` = a2e4f42 24/24, 183183 세 번 같음, 안내 숫자(지운 조각·금속·모양) 441/441. 색 안내의 면은 기준값 옆이던 7장에서 줄어듦
  - 시간: 흐림 계산을 결과 그대로 빠르게 해 9d69167 대비 가운데값 −0.12 s(24장)·0.00 s(20장), 가장 큰 것 +0.12 s
  - 단위 `grout-colour`(새 파일 6), 전체 vitest, local-D1, typecheck, lint, e2e(4123)
- 결과: [줄눈 색과 색 얼룩](grout-colour-20261223.md).

## 2026-12-23 — 다듬기: 표준 샤워의 사라진 부품 (body4, 지시 181–182)

- 무엇: `ai-export/current-refine.ts`의 `tuning.hose` 기본이 `'body4'`다. `'paste5'`에 더해, 표준 모형 샤워의 두꺼운 부품이 하나라도 절반 넘게 벽으로 사라졌으면 샤워 전체를 3D 렌더에서 붙이고 둘레 24px 벽 위에 남은 AI 조각을 설계 벽으로 돌린다. 줄눈·무늬 선은 지킨다(`shower-body.ts` `pasteShowerBody`). 사진 샤워와 샤워 없는 그림은 a2e4f42와 바이트가 같다. AI에 보내는 그림·문장·호출 수·저장 형식·API·SQL·화면·안내 숫자는 그대로다. `'paste5'`면 a2e4f42 앱이다.
- 확인:
  - 감독 가린 판정: 시트 24(`'body3'` 대 앱) 나음 16·나쁨 0·같음 0, 시트 24b(`'body4'` 대 `'body3'`) 나음 4·나쁨 1·같음 3. `'body4'`와 앱을 직접 비교하지는 않음
  - 표준 샤워 218장 가운데 두꺼운 부품이 절반 넘게 안 보이는 그림 152 → 0장
  - 바이트(check-182): 새 기본 = 181 'body4' 412/412, 그대로여야 하는 그림 194/194, 안내 숫자 421/421, `'paste5'` = a2e4f42 58/58, `'paste5'` + `pasteBoxes: false` = 03923c3 20/20, 181181 세 번 같음
  - 시간: 호스 단계 가운데값 +0.14 s, 가장 큰 것 +0.37 s(24장)
  - 단위 `shower-body`(새 파일)·`fixture-outline`(새 1), 전체 vitest, local-D1, typecheck, lint, e2e(4123)
- 결과: [표준 샤워 부품](shower-body-20261223.md).

## 2026-12-23 — 다듬기: 세면대 아래 푸른 회색 띠 (b1, 지시 179–180)

- 무엇: `ai-export/current-refine.ts`의 `tuning.pasteBoxes` 기본이 `'b1'`이다. AI 그림 대신 3D 렌더를 붙이는 도기에서, AI가 옮긴 만큼 제품 상자 밖으로 나간 픽셀도 그 도기로 보고 붙인다(`fixture-shape.ts` `pasteRenderFixtures`, `moveBoxes`). 붙이지 않았거나 옮긴 양이 0인 그림은 03923c3과 바이트가 같다. AI에 보내는 그림·문장·호출 수·저장 형식·API·SQL·화면·안내 숫자는 그대로다. `false`면 03923c3 앱이다.
- 확인:
  - 감독 가린 판정(시트 23, 16줄): 나음 16·나쁨 0·같음 0. 빠진 px 64,681 → 0(붙인 199장)
  - 감독이 그림으로 넘긴 줄 둘: 샤워 위에서 값이 바뀐 px 1,590(6 넘게는 약 84), 아래 벽이 더 멀어진 그림 3장(1·1·3 px)
  - 바이트(check-180): 새 기본 = 179 'b1' 388/388, 그대로여야 하는 그림 252/252, 안내 숫자 397/397, `false` = 03923c3 30/30, `false` + `hose: 'paste3'` = d5b63f7 10/10, 179179 세 번 같음
  - 시간: 늘지 않음(3장, 번갈아 다섯 번)
  - 단위 `fixture-shape`(새 2)·`fixture-outline`(새 1), 전체 vitest, local-D1, typecheck, lint, e2e(4123)
- 결과: [세면대 아래 띠](basin-band-20261223.md).

## 2026-12-23 — 다듬기: 샤워 옆 세면대 얼룩 (paste5, 지시 177–178)

- 무엇: `ai-export/current-refine.ts`의 `tuning.hose` 기본이 `'paste5'`다. `'paste3'`에 더해 호스 단계가 샤워 상자와 겹친 다른 설비(샤워 옆 세면대) 위에 쓴 픽셀을 호스 단계 전 값으로 되돌린다(`hose-finish.ts` `otherFixtures`). 상자가 겹치지 않는 그림은 d5b63f7과 바이트가 같다. AI에 보내는 그림·문장·호출 수·저장 형식·API·SQL·화면·안내 숫자는 그대로다. `'paste3'`면 d5b63f7 앱이다.
- 확인:
  - 감독 가린 판정(시트 22, 16줄): 나음 15·나쁨 0·같음 1. 세면대 위에 칠한 px 1,329 → 5
  - 바이트(check-178): 새 기본 = 177 'paste5' 368/368, d5b63f7과 다른 그림 20장(모두 앞벽 세면대), 안내 숫자 377/377, `'paste3'` = d5b63f7, 예전 값 셋과 세 번 실행 같음
  - 시간: 겹친 2장 +0.21 · +0.24 s, 겹치지 않는 1장 +0.06 s
  - 단위 `fixture-outline`(새 5)·`hose-finish`(새 7), 전체 vitest, local-D1, typecheck, lint, e2e(4123)
- 결과: [3D 호스](hose-3d-20261208.md) 34–35절.

## 2026-12-20 — 다듬기: 컷아웃에 딸려 온 가는 떨어진 조각 (carried2, 지시 173–174)

- 무엇: `ai-export/current-refine.ts`의 `tuning.carried` 기본이 `'carried2'`다. 쓰는 도기 컷아웃에 가늘고 긴 떨어진 조각(두께 4px 이하, 긴 변 15px 이상, 8방향 이음; AI가 변기 옆 벽에 그린 호스 고리)이 있으면 그 조각을 뺀 다듬기를 한 번 더 하고, 조각 + 3px(어느 렌더 제품 + 3px도 뺌)만 그 값으로 바꾼다. 조각이 없는 그림은 ad16551과 바이트가 같다. 지운 조각은 안내 숫자에 세지 않는다(`carriedTaken`). AI에 보내는 그림·문장·호출 수·저장 형식·API·SQL·화면은 그대로다. `'detached'`면 ad16551 앱, `false`면 끔이다.
- 확인:
  - 감독 가린 판정(지시 173 시트 20, 2줄): 나음 2·나쁨 0·같음 0
  - 바이트(check-174): 새 기본 = 173 'carried2' 328/328, = ad16551 326/328(고리 그림 2장), 안내 숫자 333/333 같음, `'detached'` = ad16551, 세 번 같음
  - 시간: 조각 없는 그림 +0.04 s, 조각 있는 2장 +3.0 · +5.4 s(다듬기 두 번)
  - 단위 `fixture-outline`(새 2)·`fixture-shape`·`hose-finish`, 전체 vitest, local-D1, typecheck, lint, e2e(4123)
- 결과: [딸려 온 호스 고리](carried-hose-20261220.md) 3–7절.

## 2026-12-19 — 다듬기: 밝은 벽 사진 샤워 둘레 벽 위 점 (paste3, 지시 171–172)

- 무엇: `ai-export/current-refine.ts`의 `tuning.hose` 기본이 `'paste3'`이다. `'paste2'`에 더해 `hose-finish.ts`가 밝은 벽(L\* 55 이상) 사진 샤워 둘레 벽 위의 1–6px 어두운 점을 2px 안 벽 색 가운데값으로 메운다(w3). 밝은 벽 사진 샤워가 없는 그림은 `'paste2'`와 바이트가 같다. AI에 보내는 그림·문장·호출 수·저장 형식·API·SQL·화면은 그대로다. `'paste2'`면 d51350d, `'paste'`면 263a9dc, `'photo-tap'`이면 2767865, `'photo-dark'`면 416f89f, `'rest-light'`면 c466bf5, `'dark-d3s'`면 064965c, `'mix-light'`면 07efd15, `'off'`면 8cc9c07 앱이다.
- 확인:
  - 감독 가린 판정(지시 171 시트 19, 새 로컬 밝은 벽 사진 샤워 10줄): 나음 9·나쁨 0·같음 1
  - 바이트·세 번 실행·시간: [3D 호스](hose-3d-20261208.md) 31절
  - 단위 `hose-finish`(w3은 밝은 벽 사진 샤워에서만; 어두운 벽·표준 샤워·샤워 없음은 `'paste2'`와 같음)·`wall-def`·`spot-def`·`fixture-outline`, 전체 vitest, typecheck, lint, e2e(4123)
- 결과: [3D 호스](hose-3d-20261208.md) 30–31절.

## 2026-12-19 — 다듬기: 밝은 벽 사진 샤워의 AI 덧그림·테두리 (paste2, 지시 168–169)

- 무엇: `ai-export/current-refine.ts`의 `tuning.hose` 기본이 `'paste2'`다. `'paste'`에 더해 `hose-finish.ts`가 밝은 벽(L\* 55 이상) 사진 샤워에서 사진 위 AI 덧그림을 렌더에서 붙이고(e1), 렌더 사진 1–3px 둘레의 어두운 조각을 벽으로 돌린다(e2). 밝은 벽 사진 샤워가 없는 그림은 `'paste'`와 바이트가 같다. AI에 보내는 그림·문장·호출 수·저장 형식·API·SQL·화면은 그대로다. `'paste'`면 263a9dc, `'photo-tap'`이면 2767865, `'photo-dark'`면 416f89f, `'rest-light'`면 c466bf5, `'dark-d3s'`면 064965c, `'mix-light'`면 07efd15, `'off'`면 8cc9c07 앱이다.
- 확인:
  - 감독 가린 판정(지시 168 시트 17, 새 로컬 밝은 벽 사진 샤워 6줄): 나음 6·나쁨 0·같음 0
  - 바이트·세 번 실행·시간: [3D 호스](hose-3d-20261208.md) 28절
  - 단위 `hose-finish`(e1·e2는 밝은 벽 사진 샤워에서만; 어두운 벽·표준 샤워·샤워 없음은 `'paste'`와 같음)·`spot-def`·`fixture-outline`, 전체 vitest, typecheck, lint, e2e(4123)
- 결과: [3D 호스](hose-3d-20261208.md) 27–28절.

## 2026-12-17 — 다듬기: 검정 옆벽 붙인 사진 샤워 색 (paste, 지시 166–167)

- 무엇: `ai-export/current-refine.ts`의 `tuning.hose` 기본이 `'paste'`다. `'photo-tap'`에 더해 `hose-finish.ts`가 어두운 벽(L\* 55 미만) 사진 샤워에서 붙인 렌더 픽셀의 a\*·b\*를 둘레 AI 크롬 색으로 옮긴다(k3, L\* 그대로). 어두운 벽 사진 샤워가 없는 그림은 `'photo-tap'`과 바이트가 같다. AI에 보내는 그림·문장·호출 수·저장 형식·API·SQL·화면은 그대로다. `'photo-tap'`이면 2767865, `'photo-dark'`면 416f89f, `'rest-light'`면 c466bf5, `'dark-d3s'`면 064965c, `'mix-light'`면 07efd15, `'off'`면 8cc9c07 앱이다.
- 확인:
  - 감독 가린 판정(지시 166 시트 16, 새 로컬 어두운 벽 사진 샤워 9줄): 나음 4·나쁨 0·같음 5
  - 바이트·세 번 실행·시간: [3D 호스](hose-3d-20261208.md) 26절
  - 단위 `hose-finish`(k3은 붙인 픽셀만, L\* 그대로; 밝은 벽·표준 샤워·샤워 없음은 `'photo-tap'`과 같음)·`fixture-outline`, 전체 vitest, typecheck, lint, e2e(4123)
- 결과: [3D 호스](hose-3d-20261208.md) 25–26절.

## 2026-12-13 — 다듬기: 사진 샤워 두 겹 수전 (photo-tap, 지시 162–163)

- 무엇: `ai-export/current-refine.ts`의 `tuning.hose` 기본이 `'photo-tap'`이다. `'photo-dark'`에 더해 `hose-finish.ts`가 밝은 벽(L\* 55 이상) 사진 샤워는 AI 픽셀을 렌더 사진 위에서만 되살리고 사라진 렌더 사진 조각을 붙이며(l1), 어두운 벽 사진 샤워는 사진 위에 렌더와 대비가 크게 다르게 덧그린 AI 조각을 렌더에서 붙인다(d3). 사진 샤워가 없는 그림은 `'photo-dark'`와 바이트가 같다. AI에 보내는 그림·문장·호출 수·저장 형식·API·SQL·화면은 그대로다. `'photo-dark'`면 416f89f, `'rest-light'`면 c466bf5, `'dark-d3s'`면 064965c, `'mix-light'`면 07efd15, `'off'`면 8cc9c07.
- 확인:
  - 감독 가린 판정(지시 162 시트 14, 새 로컬 사진 샤워 16줄): 나음 10·나쁨 1·같음 5(밝은 벽 8/0/0, 어두운 벽 2/1/5)
  - 바이트·세 번 실행·시간: [3D 호스](hose-3d-20261208.md) 23절
  - 단위 `hose-finish`(l1은 밝은 벽, d3은 어두운 벽 사진 샤워에서만; 표준 샤워·샤워 없음은 `'photo-dark'`와 같음)·`fixture-outline`, 전체 vitest, typecheck, lint, e2e(4123)
- 결과: [3D 호스](hose-3d-20261208.md) 22–23절.

## 2026-12-12 — 다듬기: 어두운 벽 사진 샤워 붙이기 (photo-dark, 지시 159–161)

- 무엇: `ai-export/current-refine.ts`의 `tuning.hose` 기본이 `'photo-dark'`다. `'rest-light'`에 더해, 둘레 설계 벽 L\* 55 미만인 사진 샤워에서 `hose-finish.ts`가 사라진 렌더 사진 호스·손샤워 조각과 절반 넘게 사라진 수전·헤드를 렌더에서 통째로 붙인다(P3). 다른 그림은 `'rest-light'`와 바이트가 같다. AI에 보내는 그림·문장·호출 수·저장 형식·API·SQL·화면은 그대로다. `'rest-light'`면 c466bf5, `'dark-d3s'`면 064965c, `'mix-light'`면 07efd15, `'off'`면 8cc9c07.
- 확인:
  - 감독 가린 판정(지시 160 시트 13, 새 로컬 어두운 벽 사진 샤워 14줄): 나음 14·나쁨 0·같음 0
  - 저장 답 155장과 로컬 나무 7개(34·21·22·23·22·19·20장): 새 기본 = 지시 160의 P3 결과 316/316 바이트, 어두운 벽 사진 샤워 없는 그림 = c466bf5 기본 279/279, `'rest-light'` = c466bf5 기본(155장 155/155, 나무 7개 161/161). 20장 나무는 새 기본으로 세 번 돌려 세 번 모두 같음
  - 다듬기 시간(세 번 가운데값, `'rest-light'` → 새 기본): 어두운 벽 사진 샤워 2.87 → 2.85 s, 밝은 벽 사진 샤워 2.77 → 2.84 s, 샤워 없는 장면 3.19 → 3.12 s(흔들림 안). 호스 단계만 재면 어두운 벽 사진 +0.10 s
  - 단위 `hose-finish`(새 기본 = P3, 어두운 벽 사진 샤워에서만 붙임, 옛 방식 그대로)·`fixture-outline`, 전체 vitest, typecheck, lint, e2e(4123)
- 결과: [3D 호스](hose-3d-20261208.md) 19–21절.

## 2026-12-12 — 다듬기: 밝은 벽 호스 둘째 줄 되돌리기 (rest-light, 지시 155–157)

- 무엇: `ai-export/current-refine.ts`의 `tuning.hose` 기본이 `'rest-light'`다. 둘레 설계 벽 L\* 55 이상인 표준 샤워에서 `hose-finish.ts`가 ② 이음 옆 2–16 px에 같은 방향으로 되살아난 AI 호스(둘째 줄)를 ① 전 그림으로 되돌린다. 어두운 벽 샤워·사진 샤워·샤워 없는 그림은 `'dark-d3s'`와 바이트가 같다. AI에 보내는 그림·문장·호출 수·저장 형식·API·SQL·화면은 그대로다. `'dark-d3s'`면 064965c, `'mix-light'`면 07efd15, `'off'`면 8cc9c07.
- 확인:
  - 감독 가린 판정(지시 156 시트 11, 새 로컬 밝은 벽 16줄): 나음 13·나쁨 1·같음 2
  - 저장 답 155장: 기본 = 지시 156의 `'rest-light'` 155/155 바이트, `'dark-d3s'` = 064965c 155/155, `'mix-light'` = 07efd15 155/155, `'off'` = 8cc9c07 155/155. 로컬 나무 34·21·22·23장도 기본 = `'rest-light'`, `'dark-d3s'` = 064965c 기본. 23장 나무는 새 기본으로 세 번 돌려 세 번 모두 같음
  - 다듬기 시간(세 번 가운데값, `'dark-d3s'` → 새 기본): 밝은 벽 샤워 2.70 → 2.73 s, 어두운 벽 샤워 2.75 → 2.83 s(같은 길, 흔들림), 샤워 없는 장면 2.51 → 2.51 s
  - 단위 `hose-finish`(rest-light·옛 앱 방식 그대로)·`fixture-outline`(기본 = `'rest-light'`, `'dark-d3s'` = `'mix-light'` 밝은 벽, `'off'` 예전), 전체 vitest, typecheck, lint, e2e(4123)
- 결과: [3D 호스](hose-3d-20261208.md) 15–17절.

## 2026-12-11 — 다듬기: 어두운 벽 샤워 호스 잇기 (dark-d3s, 지시 152–154)

- 무엇: `ai-export/current-refine.ts`의 `tuning.hose` 기본이 `'dark-d3s'`다. 샤워 둘레 설계 벽 L\* 55 이상은 예전 `mix-light` 그대로, 55 미만이면 `hose-finish.ts`가 표준 모형의 5px 넘는 끊김을 색 맞춘 렌더 호스로 잇는다(3–8px 옆에 AI 호스가 있으면 건너뜀). 사진 샤워는 렌더 샤워 위 어두운 픽셀만 되살린다. AI에 보내는 그림·문장·호출 수·저장 형식·API·SQL·화면은 그대로다. `'mix-light'`면 07efd15, `'off'`면 8cc9c07.
- 확인:
  - 감독 가린 판정(지시 153 시트 9, 새 로컬 어두운 벽 16줄): 나음 10·나쁨 0·같음 6
  - 저장 답 155장(`tests/hose-3d/check-154.mjs`): 기본 = 시험 D3s 155/155 바이트, 밝은 벽·샤워 없는 137장 = 예전 기본 137/137, `'mix-light'` = 07efd15 155/155, `'off'` = 8cc9c07 155/155. 로컬 나무 34장·21장도 기본 = D3s, `'mix-light'` = 07efd15
  - 다듬기 시간: 어두운 벽 샤워 2.72 → 2.81 s, 밝은 벽 샤워 2.74 → 2.75 s, 샤워 없는 장면 2.89 → 2.91 s
  - 단위 `hose-finish` 9·`fixture-outline`(기본 = `'mix-light'` 밝은 벽, `'off'` 예전), 전체 vitest, typecheck, lint, e2e(4123)
- 결과: [3D 호스](hose-3d-20261208.md) 13–14절.

## 2026-12-10 — 다듬기: 밝은 벽 샤워 호스 살리기·잇기 (mix-light, 지시 146–151)

- 무엇: `ai-export/hose-finish.ts` `finishHoses`를 `current-refine.ts`가 기본(`tuning.hose` 없음 = `'mix-light'`)으로 마지막에 돈다. 샤워 둘레 설계 벽 L* 55 이상일 때만, AI가 그린 호스를 되살리고 표준 모형의 5px 넘는 끊김을 색 맞춘 렌더 호스로 잇는다. AI에 보내는 그림·문장·호출 수·저장 형식·API·SQL·화면은 그대로다. `'off'`면 예전.
- 확인:
  - 감독 가린 판정(지시 150 시트 8, 새 로컬 밝은 벽 16줄): 나음 16·나쁨 0·같음 0
  - 저장 답 155장(`tests/hose-3d/refine-147.mjs default|off --tag s151`): 기본 = 시험 mix-light 155/155 바이트, `'off'` = 예전 155/155 바이트. 새 로컬 나무 34장 기본 = mix-light 34/34
  - 다듬기 시간: 밝은 벽 샤워 장면 2.31 → 2.91 s, 샤워 없는 장면 그대로(2.52 / 2.52 s)
  - 단위 `hose-finish` 8·`fixture-outline` 25(기본 mix-light, `'off'` 예전), 전체 vitest, typecheck, lint, e2e(4123)
- 결과: [3D 호스](hose-3d-20261208.md) 8–12절.

## 2026-12-08 — 다듬기: 밸브 자리 1px 점 지우기 (6-a, 지시 143–145)

- 무엇: `ai-export/fixture-outline.ts` `SPECK_DARK`(15)·`liftSpecks`를 `current-refine.ts`가 기본으로 돈다. 색 되돌리기 뒤 벽 면 위에 홀로 남은 제품 1px의 둘레 8px가 모두 그 면(3–6px 밖 가운데값)보다 L\* 15 이상 어두우면 그 1px를 벽으로 돌리고 줄눈·색 단계를 한 번 더 한다(그런 점이 있을 때만). AI에 보내는 그림·문장·호출 수·저장 형식·API·SQL·화면은 그대로다. `specks: false`면 예전.
- 확인:
  - 감독 가린 판정(지시 144 시트 11곳): 나음 3·나쁨 0·같음 8
  - 저장 답 113장(`tests/remain-ideas/refine-145.mjs`): 기본 = 시험 켜짐 113/113 바이트, `specks: false` = 예전 113/113 바이트. 바뀐 것은 밸브 장면 1장(점 L\* 49 → 91, 제품 픽셀 0)
  - 다듬기 시간: 밸브 장면 3.08 → 4.16 s, 점 없는 장면 그대로(2.61 / 2.62 s)
  - 단위 `fixture-outline` 23(기본 D1n·`false` 예전·`liftSpecks` 3), 전체 vitest 313파일 4230 통과, typecheck, lint, e2e(4123) 12파일 38 통과·2 건너뜀(flux-export·flux-refine 포함)
- 결과: [남은 것 조사](remain-ideas-20261207.md) 7–9절.

## 2026-12-06 — 다듬기: 빈 컷아웃 세면대 붙임·붙인 곳 아랫면 점 (9-a·2-d, 지시 134·135)

- 무엇: AI에 보내는 그림·문장·호출 수·저장 형식·API·SQL은 그대로다.
  - `ai-export/current-refine.ts` `EMPTY_CUT_BASIN`(F9): 컷아웃이 아무것도 더하지 않은 세면대(쓰지 않음, 부분 윤곽 1.05배 이하)도 렌더 + `PASTE_E12`로 붙인다. 다른 도기를 되돌리지 않은 장면에서만. `emptyCutPaste: false`면 예전.
  - `ai-export/fixture-shape.ts` `PASTE_SPECK`·`fillPasteSpecks`(pst): 붙인 세면대 아랫면 경계 줄에서 줄 이웃 7픽셀 가운데값보다 L\* 6 넘게 어두운 점을 그 값으로. `pasteSpeck: false`면 예전.
  - 변환 창 안내(지시 135): C2·F9로 붙인 세면대(`reshaped`)는 "AI가 설계와 다른 모양으로 그린 세면대 N개는…"로 따로 센다. 금속 문구는 `metal`에서 `reshaped`를 뺀 수가 1 이상일 때만(`notices.ts` `shapes.reshaped`, `ai-export.tsx` `setShapes`).
- 확인:
  - 감독 가린 평가(지시 133): F9 나음 9·같음 0·나쁨 0, pst 나음 2·같음 1·나쁨 0
  - 저장 답 105장(`tests/limits-ideas/check-134.mjs`): 둘 다 끔 = main 105/105 바이트, F9만 = 시험 그림 105/105 바이트, pst만 = 시험 그림 105/105 픽셀. 앱 기본은 F9 9장만 F9 시험 그림과 1–16픽셀(모두 아랫면 경계 줄) 다르고 나머지 96장은 pst만과 같음
  - 감독 확인 시트(지시 134): 앱 기본 대 F9만 ×4에서 9곳 모두 같음(×16에서 2곳 흔적, 고치지 않음)
  - 단위 `fixture-shape`(pst, 안내: 금속만·모양만·둘 다·솟은 것만)·`fixture-outline`(F9 기본·끄기, CUT_PARTIAL 시험은 F9 끄고), 전체 vitest, flux-composite-browser, typecheck, lint
- 결과: [방안 조사](limits-ideas-20261206.md) 9절.

## 2026-12-06 — 운영 확인 때 본 반복 요청 재기 (지시 131)

- 무엇: 앱 코드는 그대로다. 측정 시험 둘을 더했다. 둘 다 변수를 켤 때만 돈다.
  - `SJN_REQUEST_COUNT=1 npx playwright test e2e/request-count.spec.ts`: 로그인한 흐름(프로젝트 열기 → 자재 서랍 → AI 변환 창 → 변환 1회, 변환은 시험이 대답)의 `/api/` 요청 수와 `/api/d1/` 호출 위치. 관리자·회원. 결과는 `test-results/request-count/`
  - `SJN_D1_COST=1 npx vitest run tests/d1-request-count.test.ts`(local-d1): 역할·자산 메타·목록 이미지·서랍 한 쪽·getVersions·프로젝트 목록·불러오기의 요청 1회 쿼리 수와 읽은 행, N과 5N, 예산 expect
- 확인: 모두 기준 안(역할 4행, 자산 9–11행, N과 5N 쿼리 수 같음). 하루 약 2만 행/사용자라 사용자 결정(12-06)으로 그대로 둔다.
- 결과: [요청 횟수](request-count-20261206.md).

## 2026-12-06 — 다듬기: 쓴 도기 조각 윗면 어두운 선 (9-b, 지시 129)

- 무엇: `ai-export/fixture-edge.ts` `keepRimLines`(`RIM_KEEP_DROP` 20)를 도기 음영 뒤에 둔다. 쓴 AI 도기 조각 테두리 1–2px에서 색 단계보다, 그리고 안쪽 도기보다 L\* 20 넘게 어두워진 픽셀만 색 단계 값으로 되돌린다. AI에 보내는 그림·문장·호출 수·저장 형식·API·SQL은 그대로다. `edgeLine: false`면 예전.
- 확인:
  - 감독 가린 평가(지시 128): 지금 대비 나음 4·같음 4·나쁨 0. K2(섞을 때 AI 벽 몫만 바꿈)는 새 얼룩·점 3곳으로 탈락
  - 앱 기본 다듬기 = K1 시험 그림 105/105 바이트 같음(저장 답 87 + basin-photo 16 + 검정 벽 2), `edgeLine: false` = 예전 105/105 같음
  - 단위 `fixture-outline`(검정 벽 반쯤 걸친 윗줄: 기본은 안 어둡고 끄면 어두움, 바뀐 곳은 조각 안만)·`fixture-shadows`, 전체 unit, typecheck, lint
- 결과: [윗면 선](edge-line-20261206.md) 6–8절.

## 2026-12-05 — 다듬기: C2 렌더 붙임 발끝·색 (2-d, 지시 126)

- 무엇: `ai-export/fixture-shape.ts` `PASTE_E12`. C2(`BASIN_RESHAPE`)가 렌더로 바꾼 세면대를 붙일 때 다음 두 가지를 한다. AI에 보내는 그림·문장·호출 수·저장 형식·API·SQL은 그대로다. `paste: false`면 예전.
  - 렌더 윤곽 밖 1–4px에서 설계와 L\* 12 넘게 다른 곳(남은 AI 받침 자국)을 설계로 메운다.
  - 붙임 배율은 색 기울기 없이 밝기 변화 ¼만 쓴다.
- 확인:
  - 감독 가린 평가: E1·E2 각각 통과(지시 124), 합친 판 5 / 3 / 0(지시 125)
  - 앱 기본 다듬기 = E12 시험 그림 103/103 바이트 같음(저장 답 87 + basin-photo 16; `tests/render-paste/same.ts`). 지금 대비 바뀐 것은 C2의 19장. `paste: false` = 예전 103/103 같음
  - 단위 `fixture-shape` 14(기본이 E12, `old`면 예전, C2가 안 바꾼 도기는 그대로), 전체 unit 286파일, typecheck, lint
- 결과: [렌더 붙임](render-paste-20261205.md) 6–7절.

## 2026-12-05 — 다듬기: 변기 옆 벽 위 붙은 물건 되돌리기 (6-a, 지시 117)

- 무엇: `ai-export/fixture-outline.ts` `ATTACHED`(D2)를 `current-refine.ts`가 기본으로 넘긴다. 쓰는 컷아웃이 렌더 제품 밖 벽 면에 더한 어두운 덩어리가 변기 옆이면 벽으로 되돌린다(측면 물탱크 옆 밸브). AI에 보내는 그림·문장·호출 수·저장 형식·API·SQL은 그대로다. `attached: false`면 예전.
- 확인:
  - 감독 가린 평가(지시 116) 1 / 0 / 0
  - 앱 기본 다듬기 = D2 시험 그림 103/103 바이트 같음(저장 답 87, 새 로컬 16; `tests/attached-object/same.mjs`). 바뀐 것은 밸브 장면 1장
  - 단위 `fixture-outline` 16(앱 기본이 밸브를 벽으로, 끄면 예전, 뚜껑·몸통·가장자리 선·바닥 그림자·세면대·욕조는 그대로), 전체 unit 285파일, typecheck, lint
- 결과: [붙은 물건](attached-object-20261205.md) 5–8절.

## 2026-12-05 — 기본 배치도 사진의 보이는 폭으로 재기 (13-a, 지시 114)

- 무엇: `fixture-layouts.ts` `placeLayout`이 사진 제품을 보이는 폭(`'shown'`)으로 잰다(사용자 결정 L1). 규격 3D 제품·보이는 영역을 읽을 수 없는 제품은 등록 상자 그대로. `'registered'`는 전후 시험용. 시험용 저장값 읽기는 지움. 2D·3D 그리기, 저장 형식, AI 입력, API·SQL은 그대로다. 13-b(비스듬한 사진)는 한계로 남김.
- 확인:
  - 단위 `layout-width` 6(앱 = L1 숫자, 전 = 등록 가로), `fixture-layouts` 21(시험 사진 3개를 등록 가로만큼 보이게), 전체 unit 285파일, typecheck, lint
  - e2e(4123) fixture-layouts·front-photo-width·room-fixtures·fixture-contact·wall-contact·editor-four-view 17 통과, 그림 4곳(제품 가운데가 지시 113 L1 그림과 같음) — 21 통과(17.4분)
  - 다른 크기 방: 겹침 −26 – −162mm → 틈 61–88mm, 벽 너머 38mm → 0, 1.6m 방의 사각 욕조 빠짐 → 놓임. 등록한 방에서는 자리 그대로
- 결과: [기본 배치 폭](layout-width-20261205.md).

## 2026-12-05 — 다듬기: 실패한 도기 컷아웃의 렌더 둘레 부분 쓰기(U1, 9-a, 지시 110)

- 무엇: `ai-export/fixture-outline.ts` `CUT_PARTIAL`(12px, 2.5배)을 `current-refine.ts`가 기본으로 넘긴다. 구조까지 실패한 도기 컷아웃만, 렌더 윤곽에 렌더 제품 둘레 12px 안 컷아웃 픽셀을 더한다(제품은 렌더 윤곽 제품 그대로). 감독 판정 전이라 따로 둔 커밋이고, 떨어지면 되돌린다. AI에 보내는 그림·문장·호출 수·저장 형식·API·SQL은 그대로다.
- 확인:
  - 감독 가린 평가(지시 109, 개발 묶음) 1 / 4 / 0. 남겨 둔 묶음 35장: 바뀐 2장(물탱크 변기), 33장 바이트 같음. 곧은 끊김 몫 0.351 → 0.120, 0.308 → 0.058(`tests/cutout-haze-2/edges.ts`)
  - 앱 기본 다듬기 = U1 시험 그림 87/87 바이트 같음(개발 52, 남김 35)
  - 단위 `fixture-outline`(새 1: 앱 기본이 U1을 쓰고 `partial: false`면 예전)·다듬기 관련 9파일 통과, typecheck, lint
- 결과: [컷아웃 번짐 둘째](cutout-haze-2-20261205.md).

## 2026-12-05 — 합성 브라우저 시험 407행 원래 실패 (23번, 지시 108)

- 무엇: `tests/flux-composite-browser.ts` 407행(오른쪽 궤도 시점의 내보내기가 사진 판 0·1번만 만든다)이 main에서 실패했다(실제 0·1·2번).
- 시작: `git bisect`(5d7dc96 통과 → cb081cf 실패, 그 시험만 돌림)로 **0b248d2**(2026-10-05 "시점마다 맞는 사진을 카메라를 보는 평면으로")가 첫 실패. 그 커밋은 사진 선택을 `choosePhotoForView` 하나로 모으고, 같은 발자국 사진만 쓰던 규칙(sameFootprint)과 방위 25° 규칙을 일부러 없앴다. 그 뒤로 가로 방향 사진은 모두 제 판을 만들고(좁은 오른쪽 사진도, 보이는 폭으로 크기), 고른 하나만 보인다.
- 판단: 시험이 낡았다(앱은 의도대로). 보이는 사진(모서리 시점 0번, 오른쪽 궤도 1번), 모서리 시점의 상자, 저장된 선택은 그대로 맞다. 그래서 407행 기대값을 [0, 1, 2]로, 위 설명을 지금 규칙으로 고쳤다. 사용자 화면 영향 없음(그림 없음).
- 이 PC에서 다른 브라우저 시험을 한 번씩: `npm run test:webgl`(render-browser), `direction-guide-browser`(가이드 44장), `basin-side/app-guides`(G 94/94, C0 56/56, 23/23 모양), `basin-side/legacy-geometry`(23/23), `flux-composite-browser` 전체 — 모두 통과. 원래 실패하는 것은 407행 하나뿐이었다.
- Cloudflare 0회.

## 2026-12-05 — 빈 방 합성을 캡처 격자로 (4-b R1, 지시 106)

- 무엇: 빈 방 합성(실험 A)의 줄눈 되돌리기와 색 맞춤을 캡처 격자에서 한다(`composeFluxResult` 기본 `composeOnCapture`). 예전 방식은 시험용 `jointGrid: 'result'`. [올리브 얼룩](olive-spot-20261205.md) 8절.
- 로컬 FLUX 새 seed 515151·909090 × 흰 유광 0°·올리브 0°·90°(오늘 앱 장면): 흰 옆벽 대비 비 0.67–0.77 → 0.91–1.01. Cloudflare 0회.
- 확인: 합성 관련 vitest 6파일 102 통과(step-104 단위를 기본 R1로 고침), 단계 재생 = L0 합성 바이트 같음 6장.
- 안내 문구: 지금 방식은 "AI가 그린 빛 줄기·그림자는 지웠어요"(B, AI 빛 안 남김), 빈 방 합성은 "옅게 했어요" 그대로(`notices.ts`). `flux-joints` 안내 시험 고침·합성 문구 시험 추가, e2e `flux-export` 두 곳 고침.

## 2026-12-05 — 지금 방식 AI 빛 안 남김(B) 반영 준비 (4-b, 지시 105)

- 무엇: 사용자 선택 B. 지금 방식 다듬기의 AI 빛 남김을 0으로 했다(`REFINE_LIGHT_KEEP`, 가지 task/olive-spot). 빈 방 합성은 0.25 그대로다.
- Cloudflare 6회(항목 장부 olive-spot, 보정 1,117.6 / 상한 1,300), 모두 200. 새 장면 6개, seed 777001. 같은 답을 L0·B로 다듬어 비교했다([올리브 얼룩](olive-spot-20261205.md) 7절).
- 확인
  - 새 단위 1개(`flux-joints` 11개 통과): 기본 다듬기 = `lightKeep` 0 지정, 빛 띠 1/4 약 0.88 → 0 약 1.
  - 다듬기 관련 vitest 8파일 통과. B 다듬기가 `lightKeep` 0 지정과 바이트까지 같다(올리브 90° Cloudflare 답).
  - e2e(포트 4123) `flux-refine` 3개·`flux-export` 10개 통과. tsc·eslint·prettier(바꾼 코드) 통과.

## 2026-12-05 — 빈 방 합성 옆벽 흐린 무늬 원인 (4-b, 지시 104)

- 원인 단계: 합성의 줄눈 되돌리기가 AI 답 격자(992×672)에서 하고 다시 캡처 크기로 돌려서 1px 줄눈이 두 번 다시 뽑힌다(496px 아님). [올리브 얼룩](olive-spot-20261205.md) 6절.
- 시험용 선택지 `composeFluxResult({ jointGrid: 'capture' | 'repaint' })`: 없으면 네 장면에서 HEAD 함수와 raw·corrected·색 확인이 바이트까지 같음. 앱 기본값은 바꾸지 않음.
- 확인: `flux-joints` 단위 1개 추가(10개 통과), 단계 재생이 앱 합성과 바이트까지 같음. AI 호출 없음(11-21 로컬 저장 답만).

## 2026-12-05 — 항목 장부와 올리브 얼룩 재현 (4-b, 22번 첫 항목)

- 항목 장부(도구만): `tests/export-photoreal/item-ledger.ts`. `fluxCall`·`jsonCall`이 보내기 전에 항목 상한, UTC 날짜 모든 장부 9,000(보정), 한국 날짜 모든 장부 150회를 확인한다(`CF_ITEM`·`CF_ITEM_CAP` 또는 `Call.item`). 단위 `tests/item-ledger.test.ts` 7개 통과, 실제 호출 없음. 실제 장부 13개·Cloudflare 줄 124개를 0.2초에 읽음.
- 시험용 선택지 `composeFluxResult({ jointTuning })`: 없으면 결과가 바이트까지 같음(흰 유광 합성 재생 `cmp` 같음). `flux-composite`·`flux-joints` 단위 통과.
- 재현과 후보: [올리브 얼룩](olive-spot-20261205.md) 5절. AI 호출 없음(11-21 저장 답만).
- 확인: 관련 vitest 6파일 72 통과, tsc·eslint·prettier 통과.

## 2026-12-05 — 모양 안 고른 세면대 안내 (11-2번 A)

- 무엇: 사용자 결정 A. 모양을 고르지 않은(기본 4모양) 세면대가 옆·뒤를 만들 때, 방향 사진 만들기 단추 위에 "세면대 모양을 고르면 옆·뒤 사진이 더 정확해집니다. 안 고르면 기본 모양(○○)으로 만들어요." 안내와 "세면대 모양 고르기" 단추(모양 칸으로 이동·포커스)를 보인다. 23모양을 고르면 사라진다. 안 골라도 그대로 만든다([기본 모양 세면대](basin-default-shapes-20261205.md) 9절).
- 확인
  - 단위 `tests/basin-shape-hint.test.ts` 7개 통과. 관련 vitest 10파일 147 통과.
  - e2e(포트 4123): 새 `basin-shape-hint` 1개와 `basin-guide-shape`·`direction-photo-ai`·`direction-photo-prompts`, 모두 6개 통과(기록용 1개는 변수 없으면 건너뜀).
  - 안 고른 세면대의 요청 4개를 고치기 전(4575fb0)·후 코드에서 기록해 비교: 필드 순서와 바이트가 같음(seed 값만 뺌).
  - tsc·eslint·prettier 통과. DB·API·마이그레이션 변경 없음, AI 호출 없음.

## 2026-12-05 — upload-read-error e2e (21-2번)

- 무엇: 사용자 허락(12-05)으로 Playwright 브라우저 부품을 한 번 받았다. 앱·시험 코드는 바꾸지 않았다.
  - `npx playwright install chromium-headless-shell` 1번(Playwright 1.63.0). 받은 것은 cdn.playwright.dev의 3개, 합계 약 121.7MB다(chrome-headless-shell 120.2MB, ffmpeg 1.4MB, winldd 0.13MB). 다른 브라우저와 `--with-deps`는 쓰지 않았다.
  - 설치 위치는 `%LOCALAPPDATA%/ms-playwright`이고, 풀린 크기는 `chromium_headless_shell-1243` 271MB, `ffmpeg-1011` 3.4MB, `winldd-1007` 0.26MB다.
- 이 부품을 쓰는 시험: e2e 74파일 중 `channel`을 정하지 않은 것은 `upload-read-error`뿐이다(`cloudflare-local`은 기본 설정에서 빠짐). 나머지 72파일은 `test.use({ channel: 'chrome' })`로 설치된 Chrome을 쓴다.
- 확인: `upload-read-error` 2개를 포트 4123 임시 설정으로 두 번 돌려 두 번 모두 2개 통과했다(46.1초, 41.8초). 실패가 없어 반영 전 코드와 비교할 것은 없다. AI 호출은 없다.

## 2026-12-05 — 반영 전 코드로도 실패하던 e2e 정리 (21번)

- 무엇: step-93 RELEASE에서 반영 전 코드(3d8f64f)로도 실패한 e2e를 원인별로 정리했다. 앱 코드는 바꾸지 않았다(모두 시험이 옛것이거나 환경).
  - `cloud-recovery` 6개: 시험의 가짜 `/api/d1/materials` 응답이 배열 `[]`였다. 자재 목록 페이징(bc23bfa, 10-23) 뒤로 편집기는 `page` 응답 `{items, nextCursor}`를 읽어 `use-material-pages.ts`에서 멈췄다. → 가짜 응답을 `page` 모양으로. 저장·복구 확인은 그대로다.
  - `editor` 342·528·602줄: 23ef27d(18번, 빈자리·방 안 두기를 사진이 보이는 폭으로, 사용자 결정 12-01)부터 실패한다. 23ef27d^에서는 통과한다(두 번 확인). 시험은 등록 폭 600으로 쟀고, 앱은 보이는 폭(이 시험 사진은 약 324mm)으로 잰다. → 시험도 보이는 폭으로 잰다. 겹침 없음·50mm 간격·방 안·각도 전환 때 개수·단가·면·배율 유지는 그대로다. 각도 전환의 가로 위치는 방 안에 두는 만큼만 움직인다(넓은 옆 사진 143%가 31%에서는 왼쪽 벽을 넘음 → 33.6%).
  - `four-directions-cover` 69줄: 편집기 목록 그림은 WebP 0.82 목록 이미지(`list-images.ts`, 10-23)라 빨강 210이 211이 된다. → 편집기 목록 그림 확인에만 채널당 1을 허용한다. 관리 목록 카드 확인은 그대로 정확히 같은 색이다.
  - `material-images` 5개: 시험이 `http://127.0.0.1:3000/`을 직접 썼다. → 설정의 baseURL(`/`)을 쓴다. 포트 3000이 Windows 예약 범위(2970–3069)인 이 PC에서도 돈다.
- 남은 것: `upload-read-error` 2개는 Playwright `chromium_headless_shell` 내려받기가 필요해 사용자 허락 전이라 그대로 두었다(환경). → 12-05에 받고 통과했다(바로 위 21-2번 절).
- 확인: 고친 4파일 e2e(포트 4123 임시 설정) 두 번 모두 24개 통과. 관련 vitest 6파일 61 통과, tsc·eslint·prettier 통과. AI 호출 없음.

## 2026-12-04 — 로컬 D1 시험의 bad port 막기 (20번)

- 무엇: `tests/helpers/miniflare.ts` `startMiniflare`
  - Node fetch가 막는 포트(undici `badPorts`와 같은 목록)를 건너뛰고 빈 포트로 Miniflare를 띄운다.
  - 그래도 막는 포트이거나 시작에 실패하면 다시 띄운다.
  - 로컬 D1 시험 22곳과 e2e `authenticated-app`이 이것을 쓴다.
  - 새 시험 `miniflare-port`(3)를 넣었다. 시험 내용·기대값은 그대로다(a2995b8).
- 확인
  - 막는 포트를 일부러 준 시험: 고치기 전 실패 → 고친 뒤 통과. 원래 실패 "fetch failed / bad port"도 재현했다.
  - 플래그 없는 `npx vitest run` 두 번: 306파일 중 301 통과 · 5 건너뜀, 4,123 통과, 실패 0 · 0
  - e2e `admin-ai-usage`·`admin-management` 8 통과
- 결과: [시험 도구](test-tools-20261203.md) 8절.

## 2026-12-04 — 부하 시간 초과 정리 (19번)

- 무엇: `vitest.config.ts` `local-d1` 프로젝트 기본 제한 5 → 15초(따로 적은 제한은 그대로), `fixture-outline` 한 시험 15 → 20초. 시험 내용·기대값은 그대로
- 잰 값(전체 실행)
  - `d1-catalog` "rejects free text" 약 3.0초(실패했을 때 5.16초)
  - `admin-projects` "rejects duplicate asset retries" 약 2.0초
  - 기본 제한을 쓰는 `local-d1` 시험은 가장 길게 4.94초
  - `fixture-outline` 6.2~6.5초
- 확인: 플래그 없는 `npx vitest run` 세 번
  - 1·3번째: 305파일 중 300 통과 · 5 건너뜀, 4,120 통과, 실패 0
  - 2번째: `d1-admin-users` 파일 준비 단계 "fetch failed(bad port)" 1건(시간 초과 아님, 혼자 17/17 통과)
  - 세 시험의 시간 초과는 0
- 결과: [시험 도구](test-tools-20261203.md) 7절.

## 2026-12-04 — 시험 도구 정리 (16번)

- 무엇:
  - 시험 쪽: 제품 방향 브라우저 기대값(d637a0c), 밉맵 비교·저장 관찰 시험은 자료가 없으면 건너뜀, 코퍼스 SHA는 LF로, `vitest.config.ts` 로컬 D1 23파일 순서 실행, e2e flux-export 2곳 90초, fixture-outline 한 시험 15초
  - 앱: 다운로드 진행률이 뒤로 가지 않게(`export-progress.ts`)
  - 시험 도구: 뉴런 추정 ×1.7(`budget.ts` `NEURON_CORRECTION`)
- 확인:
  - 플래그 없는 `npx vitest run` 304파일, 로컬 D1 23/23 통과(전에는 15파일·25개 실패), reconstruction 실패 6 → 0
  - 제품 방향 브라우저 실패 5 → 0
  - room-viewer:867 고치기 전 2/3 실패 → 고친 뒤 3/3 통과, room-viewer + flux-export 17/17(1 건너뜀은 원래)
  - 단위 export-progress 4, export-photoreal 23
- 결과: [시험 도구](test-tools-20261203.md).

## 2026-12-03 — 세면대를 다른 모양으로 그린 AI 답 (7번)

- 무엇:
  - `current-refine.ts` `BASIN_RESHAPE`: 윤곽 점수 0.85 아래 세면대는 렌더로(컷아웃 안 쓴 것도)
  - `scene.ts`: 바닥 사진 세면대는 "floor-standing"
  - `prompt.ts` `hasFloorPhotoBasin`: 그런 장면에서만 제품 위치·크기 먼저
  - 다른 장면의 문장·다듬기는 그대로다.
- 확인:
  - 재현: 화신 사진으로 로컬 등록한 Z01L·LL-802, 로컬 FLUX 16 + 후보 16
  - 가린 평가: C2 로컬 8/0/0, Cloudflare(6회) C2 1/0/3·C1+C2 2/0/1
  - 대조(욕조·변기 22장) 픽셀 같음
  - 단위 `basin-photo-candidates`·관련, e2e flux-export·flux-refine·simple-editor·room-fixtures(숫자는 `docs/plans/reports/step-69.md`)
  - 남은 것: 옆벽 얇은 세면대 금속 끝·번짐(로컬만), 수건 재현 안 됨
- 결과: [등록 사진 세면대](basin-photo-20261203.md).

## 2026-12-01 — 사진 제품의 화면 폭으로 빈자리 재기

- 무엇: `room-slot.ts` `shownWidthMm`·`fixtureSlotBox`(기본 `'shown'`), `room-wall-contact.ts` 재기 `'shown' | 'kept' | 'registered'`, `room-editing.ts`(옮긴 제품만 `'shown'`), `fixture-layouts.ts`(`'registered'`). 2D·3D 그리기, 저장 형식, AI 입력·문장, API·SQL은 그대로다.
- 확인:
  - 단위 `front-photo-width` 12(재현 `it.fails` 2 → 통과, 열기·다른 편집·3D 자리 그대로), 관련 39파일 517, typecheck, lint
  - e2e `front-photo-width` 2(로컬 등록 사진, 고치기 전 코드 실패 확인), room-fixtures·fixture-contact·wall-contact·fixture-layouts·editor-four-view 15/15, test:webgl
  - 전후: 변기 둘 틈 11 → 61mm, 욕조 옆 변기 406 → 약 56mm
  - 남은 것: 기본 배치는 등록 가로(2026-12-05 보이는 폭으로 바꿈, 아래), 비스듬한 사진은 3D에서 더 붙어 보일 수 있음(한계)
- 결과: [사진 폭](front-photo-width-20261201.md).

## 2026-11-28 — D1 사용 줄이기 3차: 역할 확인 탭당 하나, 공개 배치 이미지 확인, 공개 이미지 캐시 5분, 준비 검사 재사용 5분

- 무엇: [결과 문서](d1-efficiency-round3-results-20261128.md). 운영 통계(7일, 읽기만)와 화면별 요청 수·요청 1회 비용을 잰 뒤, 사용자 결정으로 A·I·C·D를 바꿨다. B·F는 하지 않았다. 새 migration은 없다.
- 전후
  - 관리자 수정 창 열기·닫기 3회의 역할 요청: 6 → 0
  - 공개 배치 이미지 확인(48개, 버전 1·5·20개): 288·864·3,024행 → 240행
  - 준비 검사: 27쿼리 → 5쿼리, 5분 안 재사용 0쿼리
- 새 시험: `admin-role`(4), `d1-public-images`(4: 옛 SQL과 같은 결과 15가지 사례·무작위 300가지, 읽은 행, 쿼리 계획), `storage-status-reuse`(3), `e2e/role-check-once`(2). 측정 도구 `e2e/d1-round3-baseline.spec.ts`(`SJN_D1_ROUND3=1`), `tests/d1-round3-baseline.test.ts`(`SJN_D1_COST=1`)는 평소 건너뛴다.
- 통과: `npm run typecheck`, `npx eslint . --ignore-pattern ".claude/**"`(오류 0, 경고 1은 이번에 바꾸지 않은 `tests/direction-photo-methods/review/server.mjs`), 바꾼 코드 파일 Prettier.
- D1 시험 차례 실행(`tests/d1-*.test.ts`, `admin-*`, `storage-*`, `service-limit*`, `catalog-*`, 35개 파일)
  - e2e와 동시에 돌린 첫 실행은 3시간 넘게 걸렸고, 8개 파일이 시간 초과와 Miniflare `fetch failed`로 실패했다. 판정 실패는 없었다.
  - 실패한 8개 파일을 혼자 다시 돌려 모두 통과했다(73개).
- 관련 e2e 61개(material-paging, fixture-layouts, catalog-access, login-flow, guest-workspace, list-thumbnails, service-limit, storage-bootstrap, role-check-once): 59개 통과.
  - `list-thumbnails` 관리자 버튼 1개는 단독 재실행에서 통과했다.
  - `service-limit`의 "실사 변환이 AI 하루 한도…"는 내보내기 창이 변환할 이미지를 준비하는 단계에서 멈춘다. 이번 변경이 없는 `origin/main`(`9aef49a`) 깨끗한 폴더에서도 같은 자리에서 실패해 원래 있던 실패다.

## 2026-11-27 — 방 밖 제품의 남은 한계 2개

- 무엇:
  - `room-editing.ts` `reprojectRoomScene`(설계를 열 때 읽기 이주)가 사진 제품을 `insidePlace`로 방 안에 넣는다. 메모리에서만이고, 다음 편집 때 저장한다.
  - `room-slot.ts` `fixtureSlotBox`가 바닥의 옆을 보는 사진 제품을 돌려 잰다. 새 제품(`editor.tsx`)·자동 배치(`fixture-layouts.ts`)도 이 상자를 쓴다.
  - AI 입력·저장 형식·API·SQL은 그대로다.
- 확인:
  - 단위 `room-keep-inside-rest` 15(재현 `it.fails` 2 → 통과, 한계 2 새 시험 6개는 고치기 전 실패), 관련 32파일 434, typecheck, lint
  - e2e `fixture-contact` 새 2개: 열기 저장 0회·다음 편집 때 저장, 로컬 등록 사진 옆 변기 둘 450mm(고치기 전 750mm 실패). 묶음 14/14
  - 남은 것: 정면 사진 화면 폭 ≠ 등록 가로(로컬 24개 중 9개 20% 넘게), 고치지 않음
- 결과: [남은 한계](keep-inside-rest-20261127.md).

## 2026-11-26 — 다듬기: 컷아웃에 딸린 떨어진 조각 되돌리기(DETACHED_CARRY)

- 무엇: `ai-export/fixture-shape.ts` `trimCarried`를 `current-refine.ts`가 기본으로 부른다. 쓰는 도기 컷아웃에서 렌더 제품과 3px 안에 닿지 않는 200px·6px 이상 조각(변기 옆 변기솔)을 빼서 벽·바닥으로 되돌린다. AI에 보내는 그림·문장·호출 수·저장 형식·API·SQL은 그대로다.
- 확인:
  - 빈도: 지금 앱 최종에 설계 없는 물건 2/83(로컬 2, Cloudflare 0/15)
  - 감독 가린 평가 1 / 0 / 5. 앱 기본 다듬기 = 채택 그림 95/95 픽셀 같음, 정상 장면 93장 바뀐 픽셀 0, 저장 Cloudflare 답 15장 재생 그대로(새 호출 0)
  - 단위 `fixture-shape`(새 3)·다듬기 관련 12파일 136 통과, typecheck, lint, e2e `flux-export`·`flux-refine`
  - 남은 것: 고친 사례 로컬 1장, 제품에 붙은 물건(밸브)은 남음
- 결과: [놓지 않은 물건](extra-objects-20261126.md).

## 2026-11-26 — 다듬기: 컷아웃 구조(CUT_RESCUE)

- 무엇: `ai-export/fixture-outline.ts` `CUT_RESCUE`를 `current-refine.ts`가 기본으로 넘긴다. 겹침 0.6에 못 미친 도기 컷아웃만 렌더 제품 둘레 12px로 잘라, 겹침 0.5·덮음 0.75·윗부분 1/4 덮음 0.5·넓이 2.5배 이하일 때 쓴다. 통과하던 컷아웃은 그대로다. AI에 보내는 그림·문장·호출 수·저장 형식·API·SQL은 그대로다.
- 확인:
  - 감독 가린 평가: g1 5 / 0 / 7, 기준에 안 쓴 답 3 / 1 / 1, Cloudflare 최종(새 배치 3회 + 저장 답 4) 1 / 0 / 4
  - 앱 기본 다듬기 = 채택 그림 44/44 픽셀 같음. 렌더 윤곽 도기 13 → 7(중복 뺀 58), 기준에 안 쓴 답 9 → 4(38)
  - 단위 `fixture-outline`(새 4)·다듬기 관련 12파일 133 통과, typecheck, lint. e2e `flux-export`·`flux-refine` 12/13(`flux-export:523` 829행 30초 대기 = 기존)
  - 남은 것: 흰 벽 물탱크·얇은 세면대 번짐, 구조가 바뀐 Cloudflare 사례 1장
- 결과: [컷아웃 번짐](cutout-haze-20261126.md).

## 2026-11-26 — 비도기 사진 제품 색 시험(앱 변경 없음)

- 무엇: 비도기 사진 제품(공개 카탈로그의 샤워 3037N 하나)의 색 문장 후보 세 가지를 로컬 FLUX로 시험했다. 모두 버려 앱 코드·AI에 보내는 그림·문장은 main과 같다(`git diff origin/main -- src e2e` 비어 있음).
- 확인:
  - 공개 카탈로그 비타일 12개·사진 32장 읽기(쓰기 없음): 배경 모두 투명, 비도기는 샤워 1개, 수전 사진 제품 없음
  - 감독 가린 평가(지금 대비): 등록명 white 1 / 5 / 0, 밝힌 흰색 1 / 5 / 0, 조금 밝힌 light grey 4 / 2 / 2(앱 최종 1 / 2 / 1). 모두 버림
  - 단위 `flux-prompt`·`catalog-sync`, typecheck, lint 통과
- 결과: [비도기 사진 제품 색](photo-colour-20261126.md). 사진 평균색은 남은 한계.

## 2026-11-25 — 다듬기: 지금 방식의 벽·바닥 밝기 허용 폭 0

- 무엇: `ai-export/current-refine.ts` `FACE_LIGHTNESS_BAND` 0을 색 단계(`reviewResultColors`)에 넘긴다. 벽·바닥 면 평균 밝기 변화를 ±8 없이 90% 되돌린다. `color.ts` `LIGHTNESS_BAND` 8, 도기 밝기 규칙, 합성 방식, AI에 보내는 그림·문장·호출 수·저장 형식·API·SQL은 그대로다.
- 확인:
  - 감독 가린 평가(같은 AI 답, 앱 최종 12쌍): 폭 0 6 / 0 / 0, 폭 4 4 / 0 / 2
  - 저장 답 24장(Cloudflare 4는 오늘 입력·main 문장과 해시 같음, 로컬 8, 큰 방 12)에서 앱 기본 다듬기 = 채택 그림, 픽셀 같음 24/24
  - 앱이 잰 올리브 벽: 약 +9 → +1.6(Cloudflare)·+1.2(로컬). 34단계의 "+4"는 AI 그림 이동을 따르지 않은 측정 오차
  - 단위 `flux-color`(새 1)·`fixture-outline`(기대값 폭 0)·다듬기 관련 11파일, typecheck, lint. e2e `flux-export`·`flux-refine` 12/13: `flux-export:523` 829행 경고 30초 대기 초과는 다듬기 파일을 main 것으로 되돌려도 같은 줄에서 실패
- 결과: [올리브 벽 밝기](olive-light-20261125.md).

## 2026-11-25 — AI 프롬프트: 올리브 벽 이름 시험(앱 변경 없음)

- 무엇: 올리브 벽(#6a6b51)을 "olive"·"dark olive"로 부르는 `ai-export/prompt.ts` 규칙을 작업 줄기에서 시험했다. 둘 다 되돌려 앱 코드·AI에 보내는 그림·문장은 main과 같다(`git diff origin/main -- src` 비어 있음).
- 확인:
  - 감독 가린 평가: 로컬 olive 6 / 0 / 0 두 번, dark olive 12 / 0 / 0. Cloudflare olive 4 / 2 / 2(7회), dark olive 6 / 2 / 2(4회, 저장 답 8장 재사용). 두 번 모두 욕조 정면 2패로 버림.
  - 각 규칙을 넣었을 때 단위 109–337개·typecheck·lint·e2e `flux-export`·`flux-refine` 13/13 통과. 저장 장면 155개 프롬프트 비교에서 올리브 문장 밖 변화 0
  - 되돌린 뒤: 프롬프트·flux 단위 19파일 336개, typecheck, lint 통과
- 결과: [올리브 벽 이름](olive-name-20261125.md). AI 원본 회색화는 미해결.

## 2026-11-24 — 다듬기: 큰 제품(욕조) 가장자리

- 무엇: `ai-export/current-refine.ts`가 AI 이동만큼 옮긴 제품 상자를 `fixture-outline.ts` `cutoutMask`의 `movedFixtures`로 넘긴다(어느 상자에도 없는 렌더 제품 픽셀만 그 소유). `BATH_WALL_LIKE`(욕조 조각이 AI 벽색과 70 안이면 벽). AI에 보내는 그림·문장·AI 호출 수·저장 형식·API·SQL은 그대로다.
- 확인:
  - 앱 다듬기 = 시험 후보 F2, 큰 방 12장·정상 18장 바이트 같음. 정상 장면 18장 중 바뀐 것 1장 9픽셀
  - 감독 가린 평가: 로컬 F2 5 / 0 / 7, Cloudflare 0 / 0 / 4(4회, 기존 문제 재현 안 됨)
  - 단위 `big-fixture-edges`(새로 만듦)·`fixture-outline`·`flux-refine*`·`fixture-*`·`flux-joints`·`flux-composite`·`tile-ai`·`side-tile-ai` 142개, typecheck, lint, e2e `flux-export`·`flux-refine`(`flux-export:523` 경고 대기 시간 초과는 흔들리는 시험, 혼자 다시 돌려 통과)
- 결과: [큰 제품 가장자리](big-fixture-edges-20261124.md).

## 2026-11-23 — 편집 화면 3D: 천장 조명의 벽 하이라이트를 화면 표시에서만 넓고 옅게

- 무엇: `room-viewer/surfaces.ts` `LIVE_DIRECT_ROUGHNESS` 0.5. 셰이더 `lights_fragment_begin`에서만 벽 거칠기를 `max(원래, sjnLiveDirectRoughness)`로 보고, 주변 반사 전에 되돌린다. `renderer.ts` `export()`·`exportLayers()` 동안 `setLiveLook(false)`(uniform 0). 결정 B·모서리 그늘·AI 호출·문장·저장 형식·API·SQL은 그대로다.
- 확인:
  - AI 입력(capture·input·joints·behind·soft·mask·문장·grounding)이 main e86f980과 5장면 모두 바이트까지 같다.
  - 편집 화면 3D(`defaultRoomView`)가 시험 후보 r50과 4방 모두 픽셀까지 같다. 점 봉우리 26.9~~42.1 → 1.1~~7.9 L*
  - 감독 가린 평가 r50 대 지금 3 / 0 / 1
  - 단위 `editor-glare`(새로 만듦)와 렌더 관련 22파일 328개, `test:webgl`, typecheck, lint, e2e `flux-export`·`flux-refine`·`simple-editor`·`room-fixtures`
- 결과: [편집 화면 반사 점](editor-glare-20261123.md).

## 2026-11-23 — 3D 그림: 벽–벽 세로 모서리 그늘(방 입체감)

- 무엇: `render/realistic-lighting.ts` `CORNER_OCCLUSION_GLSL`의 벽–벽 항에 `1 − 0.5·exp(−d / 650 mm)`을 더 곱한다(`WALL_CORNER_OCCLUSION`·`WALL_CORNER_RADIUS_MM`, 벽 면에만, 간접광에만). `DESIGN_RENDER_REVISION` 12. 결정 B(`GRAZING_REFLECTION_KEEP` 0, `ENVIRONMENT_WALL` 2)는 그대로. 2D 편집 배경(`room-background.ts` PNG), AI 호출 수·문장·저장 형식·API·SQL은 그대로다.
- 확인:
  - 앱 AI 입력이 시험 후보 c6과 5장면 모두 픽셀까지 같다. 편집 화면 3D(`defaultRoomView`)에서 모서리 그늘 확인
  - 감독 가린 평가: 로컬 FLUX c6 대 지금 8 / 0 / 2, Cloudflare(seed 424242, 4장면, 5회 + 11-21 답 재사용) 4 / 0 / 0
  - 최종 그림 면별 검사(같은 타일) Cloudflare 4/4 유지, 모서리 차 4.4 → 6.3, 밝은 점 12.91 → 12.59%
  - 단위 `room-depth`(새로 만듦)·`room-shadow`·`room-viewer-*`·`design-preview*`·`flux-view`·`wall-*`·`ledge-join`·`render-math` 323개, `test:webgl`, typecheck, lint
  - e2e `flux-export`·`flux-refine`·`simple-editor`·`room-fixtures`: 14개 통과, `flux-export:523` 1개는 다른 무거운 작업과 함께 돌 때 경고 시간 초과였고 혼자 다시 돌려 통과
- 결과: [방 입체감](room-depth-20261123.md).

## 2026-11-23 — 새 3D 그림(정면·옆벽 같은 빛)으로 받은 AI 결과 확인

- 무엇: 3037c8e 3D 그림으로 AI 결과가 나아졌는지 확인했다. 앱 코드 변경 없음(시험 도구만 `tests/side-tile-ai/`).
- 확인:
  - 등록 자재 5장면(세면대 없음)을 예전·새 렌더러로 그렸다. 프롬프트는 같다.
    - 로컬 FLUX 20장: 가린 평가에서 새 그림 9 / 엇갈림 1
    - Cloudflare 6장(seed 424242): 다듬기 결과의 면별 검사 1/3 → 3/3
  - 감독 가린 평가(11-23): 지금 방식 Cloudflare 3쌍과 빈 방 합성 로컬 3쌍에서 새 그림 6 / 패 0
  - 빈 방 Cloudflare 답(시험용 테라조 방, 보낸 입력과 바이트 같은 프레임) 재생: 바닥선 −4, 네 면 줄눈 되돌림, cb4fafb 전후 최종 그림 같음
  - 단위 `flux-*`·`tile-ai`·`fixture-outline`·`side-tile-ai` 291개, typecheck, lint. 브라우저 `flux-composite-browser.ts`는 바닥선 검사까지 통과하고, 사진 방향 검사는 원래 실패한다.
- 결과: [결과 문서 7장](side-tile-20261121.md).

## 2026-11-21 — 빈 방 합성: 바닥선 검사가 타일 줄눈을 바닥선으로 읽지 않기

- 무엇: `ai-export/composite.ts` `floorLineOffset`가 한 행의 밝기 차 대신 위아래 11행(`FLOOR_STEP_ROWS`)의 중앙값 차로 벽–바닥 계단을 찾는다. 위치는 그 계단이 유지되는 행들 안에서 가장 날카로운 한 행이다. 찾는 범위 32행은 그대로. AI 호출 수·문장·저장 형식·API·SQL은 그대로다.
- 확인:
  - 단위 시험: `flux-joints`("puts the joints back on the model room", 고치기 전 실패), `flux-composite`에 줄눈 방의 제자리·25px 내린 방 시험 추가(고치기 전 −10)
  - 브라우저 `tests/flux-composite-browser.ts`: 바닥선 검사 통과(제자리 0·−1, 내린 방 12~13 표시). 같은 파일의 사진 방향(`export-orbit-right` planes) 검사는 고치기 전부터 실패한다.
  - e2e `flux-export` 10개 통과(실제 AI 호출 없음)
  - 등록 타일 방(올리브 벽돌·흰 유광, 두 렌더러)에 입력을 2배로 키운 모의 답: 제자리 0, 25px 내린 방 25~26. 고치기 전 올리브는 −23(제자리)·−31(내린 방).

## 2026-11-21 — 3D 그림: 같은 타일이 정면 벽과 옆벽에서 같게 보이기

- 무엇:
  - `room-viewer/surfaces.ts` `GRAZING_REFLECTION_KEEP` 0: 방 면의 반사 세기와 남는 확산광을 정면에서 본 것처럼 계산한다(반사 방향은 그대로).
  - `render/realistic-lighting.ts` `ENVIRONMENT_WALL` 2: 반사 환경의 네 벽을 같은 밝기로 했다(카메라 쪽만 2.15, 나머지 `#cccccc`였음).
  - `DESIGN_RENDER_REVISION` 11(브라우저 미리보기 캐시만)
  - `ai-export/composite.ts` `floorLineOffset` 찾는 범위 24 → 32행. 빈 방(실험 A)에서 AI가 방을 내렸는지 보는 바닥선 검사다. 무늬 없는 방의 벽·바닥 밝기가 가까워져, e2e의 약 25px 내린 방을 놓쳤다(범위 끝에 걸쳐 겨우 잡히던 것).
  - 시험 도구: `tests/fixture-haze/scenes.ts`·`tests/side-wall/render.ts`의 `SCENES_PATCH`(상수를 바꿔 그림), `tests/side-tile/face-stats.mjs`
  - 편집 화면 2D, AI 호출 수·프롬프트·저장 형식·API·SQL은 그대로다. AI에 보내는 3D 그림은 바뀐다.
- 확인:
  - 면별 숫자: 유광 5장면·등록 제품 10장면 모두 벽끼리 채도 85% 이상, L\* 차 8 이하(지금은 15장면 중 2장면)
  - 앱 기본값 그림 = 시험 그림(픽셀 같음)
  - 사용자 결정(그림): A 다음 B
  - 단위 시험(`room-viewer-surfaces`·`room-shadow`·`design-preview-*`·`flux-view`·`wall-*`·`ledge-join` 등 11개 파일), `test:webgl`, typecheck, lint, e2e `flux-export`·`flux-refine`·`simple-editor`·`room-fixtures`
  - `tests/tile-mipmap-browser.ts`는 11-05 밉맵 변경 전 기준 그림과 비교하는 시험이라(줄무늬 깨짐 절반 등) 이 변경에는 맞지 않는다.
- 결과: [결과 문서](side-tile-20261121.md).

## 2026-11-21 — 줄눈 되돌리기: 검정·진회색 타일의 밝은 줄눈 지키기

- 무엇:
  - `joints.ts` `DETAIL_MAX` 6: 렌더 잔무늬가 빛을 밝게 하는 위 한도를 1.5에서 6으로 올렸다(어둡게 하는 쪽 0.55와 AI 잔무늬 `DETAIL_RANGE`는 그대로).
  - 시험용 `tuning.detailMax`(`current-refine.ts`)와 `tuning.lightnessBand`(`color.ts` `CorrectionOptions`, 넣지 않음)
  - AI 호출 수·프롬프트·보내는 그림·저장 형식·API·SQL·안내 문구는 그대로다.
- 확인:
  - 사용자 블라인드 `gt1`: 낫다 2(검정 타일 둘)·비슷하다 6·못하다 0. 등록 결과 중 바뀐 것은 줄눈이 밝은 어두운 타일 8장뿐이다(면 픽셀 2~5%).
  - 앱 기본값 그림이 시험 그림과 픽셀까지 같다(4장).
  - `tests/tile-ai.test.ts`(새 1개), `flux-joints`·`fixture-*`·`flux-refine`·`flux-color`·`flux-notices`, typecheck, lint, e2e `flux-export`·`flux-refine`
  - 올리브 문장 시험: 두 번째 계정 5회(추정 548, 모두 200, 사용자 OK).
- 결과: [결과 문서](glossy-tile-20261121.md).

## 2026-11-21 — 지금 방식 다듬기: AI가 세면대에 지어낸 짧은 수전과 그 줄기 지우기(T2)

- 무엇:
  - `fixture-shape.ts` `trimBasinTaps`(`TAP_RISE` 0.008, `TAP_THIN` 0.2): 세면대 컷아웃에서 렌더 윗줄보다 솟은 가는 조각과 그 아래 좁은 줄기를 뺀다.
  - `current-refine.ts`: T1 앞에 기본으로 돈다(`tuning.taps: false`면 끔). 시험용 `shapeBelow`·`shapeFallback`(S2, 넣지 않음)과 `outlineScores`도 남긴다.
  - AI 호출 수·프롬프트·보내는 그림·저장 형식·API·SQL·안내 문구는 그대로다.
- 확인:
  - 블라인드 `pt1`(등록 제품만 10쌍, 내 평가, 사용자가 맡김): 낫다 7·비슷하다 3·못하다 0. 바뀐 픽셀은 장당 13~576px이고 모두 세면대 위다.
  - `tests/fixture-shape.test.ts`(새 2개), `fixture-outline`·`fixture-shadows`·`flux-joints`·`flux-refine`·`fixture-light`·`flux-notices`·`tile-ai`, typecheck, lint, e2e `flux-export`·`flux-refine`
- 결과: [결과 문서](photo-shape-20261121.md).

## 2026-11-21 — 유광 벽의 천장 조명 반사 줄이기(덜 반짝이는 배경 층, 빛 덩어리 낮추기)

- 무엇:
  - `renderer.ts` `exportLayers` `roughness`: 비금속 면을 그 거칠기 이상으로 그린 층(끝나면 되돌림).
  - `editor.tsx` `captureAiInput`: 배경 층을 거칠기 0.6(`GLARE_SOFT_ROUGHNESS`)으로 한 번 더 그려 `behind.soft`로 넘긴다(보내지 않음).
  - `joints.ts`: 줄눈 되돌리기가 그 층에서 빛·잔무늬를 가져오고(`reference`), 넓은 빛이 둘레보다 2% 넘게 솟은 곳을 낮춘다(`GLARE_LIGHT_CAP`). `current-refine.ts` `soft`, `ai-export.tsx` 연결.
  - AI 호출 수·프롬프트·보내는 그림·저장 형식·API·SQL은 그대로다. 편집 화면 3D도 그대로다.
- 확인:
  - 사용자 블라인드 `wg1`: 덜 반짝이는 층 + 빛 덩어리 낮추기 대 지금 낫다 4·비슷하다 9·못하다 0, 빛 덩어리 낮추기만(사진 제품) 1·11·0.
  - 앱 경로(`exportLayers` `roughness`)로 그린 층이 시험 층과 픽셀까지 같다(2장면, `behind.ts` `BEHIND_APP_SOFT`).
  - `tests/tile-ai.test.ts`(새 2개), `flux-joints`(빛 덩어리 낮추기가 고른 빛·줄눈 벽을 어둡게 하던 것을 이 시험이 잡아 고침), `fixture-*`·`flux-*` 관련 단위 시험, e2e `flux-export`·`flux-refine`
- 결과: [결과 문서](wall-glare-20261121.md).

## 2026-11-21 — 사진 제품 설계도 지금 방식으로 열기, 색을 바꿔 그린 흰 도기 되돌리기

- 무엇:
  - `ai-export.tsx`: 사진 제품이 있는 설계를 실험 A로 열던 것을 뺐다. 기억한 방식이 없으면 지금 방식으로 연다. 실험 A 안내 문구도 바꿨다.
  - `fixture-shape.ts` `recolouredCeramics`: 흰 도기를 AI가 L* 30 아래로 그리면 P1처럼 설계 도기로 되돌린다.
  - `current-refine.ts` `tuning`(시험용, 비우면 앱 값 그대로), `joints.ts` `aiDetail`, `fixture-body.ts`·`fixture-light.ts` 인자. 앱은 쓰지 않는다.
  - AI 호출 수·프롬프트·저장 형식·API·SQL은 그대로다.
- 확인:
  - 사용자 블라인드: 사진 제품 12장면 지금 방식 대 실험 A 낫다 8·못하다 4. 되돌림 단계 L5 대 지금 0·25·0(넣지 않음).
  - 시험 호출: 두 번째 계정 12회, 추정 1,315.
  - `app-check.ts` 등록 결과 44장 같음, `tests/fixture-shape.test.ts`(새 1개), `tests/tile-ai.test.ts`(`aiDetail` 1개), e2e `flux-export`(사진 제품 설계가 지금 방식으로 열림)
- 결과: [결과 문서](refine-level-20261120.md).

## 2026-11-20 — 지금 방식 다듬기: AI가 지어낸 수전 지우기(T1), 금속으로 그린 도기 되돌리기(P1)

- 무엇:
  - 새 `fixture-shape.ts`
    - T1: 컷아웃에서 렌더 제품 위로 가늘게 솟은 조각(수전)을 빼서 벽으로 되돌린다.
    - P1: 띠 점수로 금속처럼 그린 도기(얇은 옆모습 세면대)를 골라, 그 도기만 컷아웃 없이 다시 다듬고 렌더 도기를 AI 빛에 맞춰 올린다.
  - `current-refine.ts`가 둘을 부른다. `notices.ts`·`ai-export.tsx`에 안내 한 줄을 더했다.
  - AI 호출 수·프롬프트·저장 형식·API·SQL은 그대로다.
- 확인:
  - `tests/fixture-shape.test.ts`(새 7개), `fixture-shadows`·`fixture-outline`·`flux-joints`·`flux-refine`·`fixture-light`·`flux-notices`
  - `tests/fixture-shape/app-check.ts`: 앱 함수 그림이 시험 그림과 등록 제품 결과 44장 모두 픽셀까지 같다.
  - 평가: 등록 제품 13쌍 내 평가(사용자가 맡김) 낫다 11·비슷하다 2·못하다 0.
  - 변기 문장 시험(두 번째 계정 16회, 추정 1,753)은 사용자 평가 0·8·0·0·8·0이라 넣지 않았다.
  - typecheck, lint, 단위 시험(알려진 실패만: `reconstruction-*`, 병렬에서 시간 초과하는 `fixture-outline` 1개), D1 시험(따로, 163 통과), e2e `flux-export`·`flux-refine` 13 통과
- 결과: [결과 문서](fixture-shape-20261120.md).

## 2026-11-19 — 유광 도기·타일의 빛 비침 줄이기(고정 문장의 빛 부분, semi-gloss)

- 무엇:
  - `contract.ts` `FLUX_PROMPT`: 빛 부분을 "soft diffuse lighting, … glossy tiles and ceramics show only faint, soft highlights, with no mirror-like reflections, light streaks or glare; transparent glass."로 바꿨다.
  - `prompt.ts` `finishWord`: 설비·타일 문장의 glossy·polished를 semi-gloss로 말한다. 빈 방 합성 문장은 그대로다.
  - 장면 계약·저장 형식·API·SQL·결과 확인·다듬기는 그대로다. AI 호출 수도 같다.
- 확인:
  - `tests/flux-prompt.test.ts`(새 1개, 짧은 문장 순서 시험을 설비 2~7개로), `tests/flux-regions.test.ts`, `tests/export-photoreal.test.ts`(옛 장면 글에 빛 문장·마감 말을 바꾸고 줄이면 지금 앱 글과 같음)
  - 시험 호출(두 번째 계정, 11-19 UTC): 1차 20회, 2차 24회, 등록 자재 장면 24회. 내용 필터 거절 3회는 다시 보내지 않았다.
  - 사용자 블라인드 평가(등록 자재만, 비침 위주): 낫다 4·비슷하다 8·못하다 0
  - 시험 장면 20개 중 9개는 앱 글이 시험 때 보낸 글과 다르다(`tests/fixture-glare/app-prompt-check.ts`). 그 9개를 앱 글 그대로 보냈다(11-20 UTC, 9회). 다른 물건으로 바뀐 제품이 없다.
  - 앱 글 그대로 대 지금 앱 블라인드(등록 자재 8쌍): 낫다 5·비슷하다 2·못하다 1
  - typecheck, lint, 단위 시험, D1 시험(따로)
- 결과: [결과 문서](fixture-glare-20261119.md).

## 2026-11-19 — 사진 평균 회색 도기를 흰 자기 도기로 말하기(크롬 변기 줄이기)

- 무엇:
  - `prompt.ts` `fixtureSentence`: 밝은데(세 채널 모두 0xb0 이상) "white"로 말하지 않는 변기·세면대·욕조는 "white", glossy는 "semi-gloss", 끝에 "It is vitreous china, not metal or chrome."을 붙인다.
  - 원래 white인 도기, 어두운 도기, 도기가 아닌 제품은 그대로다.
  - 장면 계약·저장 형식·API·SQL·결과 확인은 그대로다. AI 호출 수도 같다.
- 확인:
  - `tests/flux-prompt.test.ts`(새 1개), `tests/export-photoreal.test.ts`(11-04 문장에 도기 문장 변경을 더하면 지금 앱 문장과 같음)
  - 시험 호출(두 번째 계정, 11-18 UTC): 문장 후보 20회(추정 2,191), 모든 밝은 도기 형태 12회(추정 1,315), 좁힌 형태 10회(추정 1,096). 모두 200이었다.
  - 사용자 블라인드 평가(그림 전체, 도기만): 좁힌 형태 낫다 4·비슷하다 5·못하다 1
  - typecheck, lint, 단위 시험, D1 시험(따로), e2e `flux-export`·`flux-refine`
- 결과: [결과 문서](fixture-material-20261118.md).

## 2026-11-18 — 지금 방식 다듬기: 제품 둘레 검은 테두리·그림자 띠·도기 회색 줄이기

- 무엇:
  - `fixture-outline.ts`: 컷아웃 밖 렌더 도기 픽셀을 덩어리로 판단한다(그림자 덩어리는 벽, 선이 둘린 덩어리는 제품, 선 없는 덩어리는 벽).
  - `joints.ts` `OUTLINE_RIMS`: AI 윤곽 경로에서 면을 제품 옆(절반)·바탕 옆·면 사이까지 되돌린다. 실험 A 합성 경로는 그대로다.
  - 새 `fixture-edge.ts`(도기 가장자리 다시 섞기·검은 선 밝히기), `fixture-body.ts`(도기 음영 폭·중앙값을 렌더 쪽으로).
  - `current-refine.ts`가 도기 밝기 다음에 둘을 부른다.
  - `notices.ts`·`ai-export.tsx`: 도기 안내 문구를 바꿨다.
  - AI 호출 수·보내는 그림·프롬프트·저장 형식·API·SQL은 그대로다.
- 확인:
  - `tests/fixture-shadows.test.ts`(새 10개), `fixture-outline`·`flux-joints`·`flux-refine`·`fixture-light`·`wall-refinement` 시험, typecheck, lint
  - 시험 그림: `tests/fixture-shadows/app-check.ts`가 앱 함수로 만든 그림이 시험 그림(`sb5lkf`)과 등록 제품 35장·마지막 확인 4장 모두 픽셀까지 같다. 표준 모형 장면 44장을 넓게 봤다(내 평가).
  - 사용자 블라인드 평가 2회(그림 전체): 22쌍 낫다 4·비슷하다 18·못하다 0, 고친 뒤 15쌍 낫다 11·비슷하다 4·못하다 0
  - 전체 vitest: 한꺼번에 돌리면 D1 시험 14개 파일이 실패한다(파일 병렬). D1 시험은 따로 돌린다(아래 결과). `reconstruction-corpus`·`reconstruction-source-plane-mapping`은 이번 변경과 무관하게 실패한다.
- 결과: [결과 문서](fixture-shadows-20261118.md).

## 2026-11-17 — 반투명 방향 사진이 3D에서 검게 그려지지 않게

- 무엇:
  - 3D 사진 제품 텍스처의 색 채우기(`edgeFilled`)는 테두리 띠(반 이하 불투명한 픽셀에서 3칸 이내)와 투명한 곳만 채운다. 반 넘게 불투명한 몸통은 제 색을 쓴다. `DESIGN_RENDER_REVISION` 9 → 10.
  - AI 호출·저장 형식·API·SQL·사진 데이터는 그대로다.
- 확인:
  - `tests/photo-product-export.test.ts`, typecheck, lint
  - 시험 그림: `tests/half-alpha-photos/render.ts`로 LC-2100·반스 장면 0°·90° 고치기 전·후(내 평가)
  - 전체 vitest: 한꺼번에 돌리면 D1 시험 등 12개 파일이 시간 초과로 실패했다. 따로 돌리면 통과했다. `reconstruction-corpus`의 해시 시험 1개는 이번 변경과 무관하게 실패한다.
- 결과: [결과 문서](half-alpha-photos-20261117.md).

## 2026-11-16 — 사진 제품이 방 밖으로 튀어나오지 않게

- 무엇:
  - 편집(끌기·위치 입력·배율·각도·벽에 붙이기)에서 사진 제품의 기준점만이 아니라 제품 전체(바닥은 폭·깊이, 옆을 보면 바꿔서, 벽은 폭·높이)가 방 안에 남는다(`room-slot.ts` `keepBoxInside`, `room-wall-contact.ts` `insidePlace`, `normalizeRoomScene`). 바뀐 제품만 고치고, 손대지 않은 저장본은 그대로다.
  - 3D 그림(공간 둘러보기·AI 입력)은 보이는 영역이 방을 넘으면 바닥 제품은 좌우·앞뒤, 벽 제품은 벽을 따라 안으로 밀어 그린다(`seatProduct`, 저장은 그대로). 방보다 크면 가운데에 두고 안내한다. `DESIGN_RENDER_REVISION` 8 → 9.
  - AI 호출·저장 형식·API·SQL은 그대로다.
- 확인:
  - `tests/room-keep-inside.test.ts`, `tests/room-viewer-fixtures.test.ts`(방 밖 안내 시험을 안으로 미는 시험으로 바꿈), room·fixture 단위 시험
  - 그림: `tests/keep-inside/render.ts`로 왼쪽 벽·앞쪽 구석의 사진 변기를 0°·90°·−90° AI 입력으로 고치기 전후 비교(사용자 그림의 경우가 방 안으로 들어옴)
  - e2e `fixture-contact`(새 시험: 변기를 왼쪽 벽 너머로 끌어도 벽에 닿은 자리에서 멈춤), typecheck, lint

## 2026-11-16 — 지금 방식의 다듬기를 AI가 그린 제품 윤곽으로(제품 둘레 아지랑이 없앰)

- 무엇:
  - 지금 방식의 결과에서 제품 상자 둘레를 배경 지우기와 같은 컷아웃 모델로 잘라 AI 제품 윤곽을 찾고(`fixture-outline.ts`), 줄눈·색·도기 밝기를 그 윤곽으로 다듬는다(`current-refine.ts`).
  - 캡처 때 제품을 숨긴 렌더와 그 면 구분을 함께 그린다(`regionMask`의 `withoutFixtures`, 보내지 않음).
  - 컷아웃 모델(약 98MB)은 처음 한 번 받는다. 컷아웃이 실패하거나 구도가 바뀐 결과는 이전과 같은 픽셀이다.
  - AI 호출 수·보내는 그림·프롬프트·저장 형식·API·SQL은 그대로다.
- 확인:
  - `tests/fixture-outline.test.ts`(이전과 같은 픽셀인 경우 포함), `flux-joints`·`flux-color`·`fixture-light`·`tile-ai`·`photo-product-export` 시험
  - 시험 그림: `tests/fixture-haze/pictures.ts`가 앱 함수로 만든 F1 그림 60장이 시험 그림과 픽셀까지 같다. 표준 결과 40장, 방향 사진 제품 장면 16장과 열지 않은 4장을 확대해 봤다(내 평가).
  - e2e `flux-export`(컷아웃 모델을 못 받는 경우), `flux-refine`(컷아웃 대역으로 지금 방식 한 번), typecheck, lint
- 결과: [결과 문서](fixture-haze-20261116.md).

## 2026-11-15 — 사진 제품 설계는 빈 방 합성(실험 A)으로, 3D 사진 제품의 검은 테두리 없앰

- 무엇:
  - 사진으로 등록한 제품이 있는 설계는 AI 변환 창이 실험 A로 열린다(`photoProductCount`, 기억한 실험은 그대로).
  - 3D 그림의 사진 제품 텍스처는 반투명·투명 픽셀에 가장 가까운 불투명 픽셀 색을 채운다(`edgeFilled`). `DESIGN_RENDER_REVISION` 7 → 8.
  - AI 호출 수·보내는 그림(A는 기존 그대로)·저장 형식·API·SQL은 그대로다.
- 확인:
  - `tests/photo-product-export.test.ts`
  - 시험 그림: 사진 제품 장면 6개 × seed 2 + 열지 않은 2장면 × 2, 내 평가 기준 1~3 통과
  - e2e `flux-export`·`flux-refine`·`standard-model-switch`, typecheck, lint
- 결과: [결과 문서](photo-products-20261115.md).

## 2026-11-15 — AI 변환의 빛 줄기·그림자 옅게

- 무엇: 줄눈 되돌리기(`src/lib/ai-export/joints.ts`)가 되돌린 면에서 모델 빛의 "렌더 빛 대비" 차이를 1/4만 남긴다(`RESTORE_LIGHT_KEEP` 0.25, 1이면 그 전과 같음). 안내 문구에 "AI가 그린 빛 줄기·그림자는 옅게 했어요"를 넣고, 색 안내 끝은 "제품(모양)·유리는 AI 결과 그대로예요."가 된다. AI 호출·보내는 그림과 문장·저장 형식·API·SQL은 그대로다.
- 확인: `tests/flux-joints.test.ts`(렌더에 없는 그림자 띠 0.6 → 약 0.88, 고른 빛·바닥은 그대로), `fixture-light`·`flux-notices` 시험, `tests/ai-light/app-check.ts`(앱 코드 = 시험 k25 그림 40장 픽셀 같음), e2e `flux-export`, typecheck, lint.
- 결과: [결과 문서](ai-light-20261115.md).

## 2026-11-15 — 3D 그림의 닫힌 홈 그늘

- 무엇: 닫힌 홈의 위·옆 안쪽 면을 어둡게(0.5, 0.72), 뒤판을 위에서 아래로 밝아지게(0.68 → 0.95) 그린다(`src/lib/room-viewer/niche-look.ts`, `surfaces.ts`). 홈 밖·젠다이·바닥 오목은 그대로. `DESIGN_RENDER_REVISION` 6 → 7. 저장 형식·API·SQL은 그대로다.
- 확인: `room-wall-feature-integration.test.ts`, `room-wall-features-browser.ts`, `wall-ledge-browser.ts`, `tile-mipmap-browser.ts --gpu`, `tests/niche-look/render.ts`(앱 = 시험 `h3s` 픽셀 같음), e2e `room-viewer`·`flux-export`, typecheck, lint.
- 결과: [결과 문서](niche-look-20261115.md).

## 2026-11-15 — AI 변환에서 어두워진 흰 도기 밝기 되돌리기

- 무엇: 지금 방식의 결과에서 흰 도기(변기·세면대·욕조)를 모델이 렌더보다 많이 어둡게 그렸으면 벽·바닥과 같은 규칙으로 L\*만 되돌린다(`src/lib/ai-export/fixture-light.ts`). 안내 한 줄과 "AI 원본 보기". AI 호출·보내는 그림·저장 형식·API·SQL은 그대로다.
- 확인: `tests/fixture-light.test.ts`, `flux-joints`·`flux-notices`·`flux-color` 시험, `tests/fixture-colour/pictures.ts`(시험 W1과 앱 코드 그림 96장 픽셀 같음, 열지 않은 8장 확대 확인), e2e `flux-export`, typecheck, lint.
- 결과: [결과 문서](fixture-colour-20261115.md).

## 2026-11-15 — 비스듬한 옆벽의 줄눈 최소 굵기

- 무엇: 줄눈 최소 1px을 화면에서 눌린 축(그 축의 픽셀 크기가 다른 축의 1.5배 넘음)에서는 서서히 빼서 3배부터 실제 굵기로 그린다(2D·3D 공용 `TILE_JOINT_WIDTH_GLSL`). 정면처럼 바로 보이는 면은 픽셀까지 그대로다. `DESIGN_RENDER_REVISION` 5 → 6(브라우저 안 시안 미리보기만 새로 그림). `ROOM_VIEWER_RENDERER_REVISION`은 올리지 않았다(올리면 모든 프로젝트 요약이 오래된 것이 되어 목록마다 R2를 읽음). 저장 형식·API·SQL은 그대로다.
- 확인: `tests/side-wall/render.ts`·`score.ts`(실제 타일 7개 × 보기 5개, 4배 참고 대비; 앱 코드 그림 = 후보 `squash2` 픽셀 동일), `tests/tile-joint-width.test.ts`, `tile-mipmap-browser.ts`(GPU·SwiftShader, 오늘 코드를 기준으로: 민무늬에 선 없음·무늬 칸 섞임 없음·면 밖 픽셀 그대로·합성 줄무늬 깨짐 같거나 줄어듦; "11-05 이전 대비 절반" 항목은 기준이 오늘 코드라 해당 없음), `shading-browser.ts`, `tile-regions-browser.ts`, 전체 vitest(로컬 D1·워크트리에 없는 자료 기존 실패 외 통과), typecheck, lint.
- 결과: [결과 문서](side-wall-tiles-20261115.md).

## 2026-11-14 — 앱 그림의 줄눈 최소 굵기와 3D 빛

- 무엇: 2D·3D 모두 타일이 화면에서 6px 이상이면 줄눈을 최소 1px로 그린다. 3D 천장 조명 0.44 → 0.32, 반사광 0.58 → 0.66. SMC 천장 조명을 끈 방의 2D 밝기 0.53 → 0.65(3D에 맞춤). 렌더 버전 `room-view-v14-light`, `DESIGN_RENDER_REVISION` 5. 저장 형식·API·SQL은 그대로다.
- 확인: `node tests/run-browser-test.mjs tests/light-tuning-browser.ts --variants app --gpu`와 `tests/light-tuning-compare.ts --variants app`(기준 1~4 통과), `tests/tile-joint-width.test.ts`, `shading-browser.ts`(그린 줄눈 폭으로 기대값 고침), `render-realism-browser.ts`(ΔE 0.4 안), `room-viewer-render-browser.ts`, `render-browser.ts`, `comparison-render-browser.ts`, `room-wall-features-browser.ts`, `smc-ceiling-browser.ts`, `photo-lighting-render-browser.ts`, 전체 vitest(`--maxWorkers=4`, 기존 6개 외 통과).
- e2e: `flux-export`, `flux-refine`, `room-viewer`, `simple-editor`, `base-room` 통과(1개 건너뜀). 변환 창 색 보정 시험 2개는 가짜 AI 답이 이제 줄눈을 지녀 되돌리기가 일어나지 않아, 하나는 흐린 답으로 되돌리기를, 하나는 되돌리기 없는 버튼을 보게 고쳤다.
- 일부러 달라진 것: `tile-mipmap-browser.ts`(새 기준 대비 "줄인 그림과의 차이"가 줄눈을 굵게 그린 만큼 커짐, 물결무늬 없음을 그림으로 확인), `ledge-join-browser.ts`의 "그대로인 장면 픽셀 같음" 3개(빛이 바뀜, 이음매 값은 그대로).
- 결과: [결과 문서](light-tuning-results-20261114.md).

## 2026-11-14 — AI 변환 결과에 타일 줄눈 되돌리기

- 무엇: 캡처 때 줄눈을 넓힌 그림을 한 장 더 그리고(모델에는 안 보냄), 결과에서 줄눈이 어긋난 벽·바닥에 설계의 줄눈·무늬를 되돌린다. AI 호출 수·보내는 그림과 문장·저장 형식·API·SQL은 그대로다.
- 확인: `npx vitest run tests/flux-joints.test.ts tests/tile-ai.test.ts tests/flux-composite.test.ts tests/flux-notices.test.ts`, `npx playwright test e2e/flux-export.spec.ts e2e/flux-refine.spec.ts`(10 + 2), 전체 vitest(`--maxWorkers=4`, 워크트리에 없는 데이터를 읽는 기존 6개 외 통과), `npx tsc --noEmit`, eslint.
- 사람 평가: 개발 장면 112건과 마지막 확인 12건([결과](tile-ai-trials-20261113.md) 6절).

## 2026-11-13 — 젠다이 AI 변환 시험(앱 변경 없음)

- 무엇: AI 변환이 젠다이·벽 홈을 지키게 하는 방법 6가지를 시험했다. 기준을 넘은 방법이 없어 `src/`는 바꾸지 않았고 시험 도구(`tests/ledge-ai/`)와 문서만 더했다.
- 확인: `npx vitest run tests/ledge-ai.test.ts`(10개), `npx tsc --noEmit`, `npx eslint tests/ledge-ai tests/ledge-ai.test.ts`. 평가 화면은 Chrome으로 글 칸·키 동작·두 번 저장 방지 17가지를 확인했다(저장 요청은 가로채서 평가 파일에 쓰지 않음).
- 결과: [결과 문서](ledge-ai-trials-20261111.md) 6절·9절.

## 2026-11-11 — 맞닿은 젠다이를 하나로 그리기, 옆에 이어 만들기

- 무엇: 젠다이끼리 맞닿게 놓을 수 있고(옆·위아래·ㄱ자) 5mm 이하 틈은 이어서 그린다. 옆에서 끌거나 누르거나 옮기면 붙고 높이·깊이가 맞춰진다. 저장 형식·API·SQL은 그대로이고 검증 규칙만 바뀐다. 렌더 버전은 `room-view-v13-ledge-join`이다.
- 확인: `npx vitest run tests/ledge-join.test.ts`, `node tests/run-browser-test.mjs tests/ledge-join-browser.ts --label after`, `npx playwright test e2e/wall-feature-drawing.spec.ts`
- 결과: [결과 문서](wall-ledge-join-results-20261111.md) 9절.

## 2026-11-06 — 옛 자재 전체 목록 요청(`list`) 삭제

- 무엇: 회원·관리자 프로젝트의 `materials({operation:'list'})`를 지웠다. 화면은 2026-10-22부터 쪽 목록(`page`)만 쓴다. 이제 `list`는 없는 작업으로 400을 받는다. 시험과 도구(`catalog-fixtures`, `make-r1b`)는 `page`·`getVersions`로 바꿨다.
- 결과: vitest `admin-projects`·`d1-catalog`·`d1-storage`·`d1-material-paging-equivalence`·`d1-visibility-equivalence`, `SJN_D1_COST=1 d1-read-cost`, e2e `base-room` 통과.

## 2026-11-05 — 타일 텍스처 밉맵(2D·3D)

- 무엇: 타일 아틀라스만 밉맵·sRGB 저장·이방성으로 읽는다. 단계는 이어지는 좌표의 미분으로 정하고(`textureGrad`), −0.25만큼 옮긴다. 무늬가 여러 장이면 칸 여백을 둔다. 렌더 버전은 `room-view-v12-tile-mipmaps`, `DESIGN_RENDER_REVISION`은 4다. 저장·DB·API는 그대로다.
- 시험
  - `tests/tile-mipmap-browser.ts`(SwiftShader·D3D11): 줄무늬 깨짐이 절반 이하로 줄었다. 이음매·4색 변형·무늬 없는 타일(ΔE ≤ 0.56)도 통과했다. 타일 밖 픽셀은 52장 모두 같다.
  - `tests/compare-render-regions.mjs`로 render-realism을 비교했다. 마스크가 있는 30장의 타일 밖 픽셀이 같다.
- 결과: [결과 문서](tile-mipmap-results-20261105.md) 5·9절. AI 호출 없음.

## 2026-11-01 — 기본 배치를 전용 탭으로 옮김

- 무엇: `/admin/layouts`에서 편집창과 같은 화면으로 놓고 저장한다. 편집창의 등록 버튼을 뺐다. migration 없음.
- 결과: [결과 문서](fixture-layouts-results-20261101.md) 11절.

## 2026-11-01 — 기본 배치

- 무엇: 관리자가 등록한 위생도기 세트를 회원·게스트가 눌러서 놓는다. migration 0013, 공개 API와 관리자 API를 더했다. 원격 적용은 하지 않았다.
- 결과: [결과 문서](fixture-layouts-results-20261101.md) 8절.

## 2026-11-01 — 벽 구조에 젠다이 추가

- 무엇: 벽에서 튀어나온 조적 젠다이를 도구로 그리고, 3D·둘러보기·다운로드·면적에 넣는다. 저장 API·SQL은 그대로다.
- 결과: [결과 문서](wall-ledge-results-20261101.md) 6절.

## 2026-11-01 — SMC 천장에 사용자의 그림을 입힘

- 무엇: 그림을 2D·3D 천장에 입히고, 읽지 못하면 단색으로 그린다. 3D 켬 채움을 0.6으로 낮춰 앞쪽 가장자리가 보이게 했다.
- 결과: [결과 문서](smc-ceiling-results-20261031.md) 첫머리. 실제 AI 호출 없음.

## 2026-10-31 — 비회원에게 자재 금액을 보이지 않음

- 무엇: 비회원의 오른쪽 패널에서 수량·단가·합계·견적을 빼고 편집 속성만 남겼다. 시안 비교 카드의 합계와 자재 보기도 뺐다. 화면에서만 막으며, 체험 초안의 사용량 값과 공개 API 응답은 그대로다.
- 결과: `guest-workspace`, `studio-ui` e2e를 새 동작으로 바꿨다. 회원 화면은 `material-usage`로 확인했다.

## 2026-10-31 — SMC 천장 옵션

- 무엇: 도구줄에서 눌러 천장을 보이게 하고, 조명 패널과 빛을 함께 끈다. 가격에 들어가지 않는다. 사용자의 천장 그림은 아직 없다.
- 결과: [결과 문서](smc-ceiling-results-20261031.md) 7절. 천장 없는 장면의 픽셀 48장이 변경 전과 같다.
- 실제 AI: 로컬 FLUX 2번만. Cloudflare 호출 없음.

## 2026-10-31 — 끌어 만든 부분 타일은 타일을 고를 때만 남긴다

- 무엇: 드래그로 만든 영역을 저장하지 않고 임시로 두고, 타일을 고르면 타일과 함께 넣는다. 고르지 않으면 적용 위치에 쌓이지 않는다.
- 결과: `tile-regions`, `tile-regions-guest` e2e를 새 동작으로 바꾸고, 다시 끌기·Ctrl+Z·Delete·Esc·다른 곳 클릭·새로고침에서 사라지고 저장이 0회인 시험을 더했다. 저장 API·SQL은 그대로이고, 끌기 한 번마다 나던 저장 요청이 없어졌다.

## 2026-10-31 — 프로젝트의 위생도기를 관리자 전용으로(임시)

- 무엇: 편집 화면의 위생도기 탭을 관리자에게만 보인다. 게스트의 제품 동작을 시험하는 e2e는 개발 서버에서만 읽는 세션 키로 탭을 켠다.
- 결과: 새 `fixtures-admin-only`(회원·게스트에 탭 없음, 관리자 탭 있음, 권한을 잃으면 바닥 타일로 돌아옴)와 회원·게스트·제품 e2e 47개 통과. 화면 표시만 바뀌어 D1·API 호출은 그대로다.

## 2026-10-31 — 벽 구조 도구의 3D 표시 안내

- 무엇: 벽 구조 도구가 켜진 동안 2D·3D 편집 화면 위쪽에 항상 3D로 표시되는 이유를 보인다. 2D의 "자재를 골라 보세요" 안내는 도구가 켜진 동안 숨겨 겹치지 않게 했다.
- 결과: `wall-feature-drawing` e2e에 2D·3D에서 켜고 끌 때 보이고 사라지는지, 375px에서 화면 안에 들어오고 포인터를 막지 않는지를 더했다. 화면 문구만 바뀌어 D1·API 호출은 그대로다.

## 2026-10-31 — 벽 홈으로 통일, 벽 구조 편집 창 제거, FLUX klein 9B 고르기

- 무엇
  - 벽 홈과 후퇴 공간을 화면에서 벽 홈 하나로 합쳤다(바닥에서 0이면 바닥까지, 저장 형식 그대로, [결과](wall-feature-drawing-results-20261029.md) 첫머리).
  - 오른쪽 패널의 벽 구조 편집 버튼과 창을 없앴다. 24개여도 도구로 고르고 지울 수 있게 했다.
  - 내보내기 변환 창에서 klein 4B와 9B를 고른다. 운영 서버에서만 보이고 호출된다([FLUX 현장 사진 변환](flux-export.md)).
- 결과
  - 창으로 3D에 들어가던 e2e 4개는 도구를 쓰는 `addWallNiche`로 바꿨고, `wall-features-ui`는 카드로 다시 썼다.
  - vitest 3,717개 통과, `storage-server`의 새 시험 1개는 전체 실행 때 시험 코드 실수로 실패해 고친 뒤 파일만 다시 돌려 13개 통과. 알려진 워크트리 전용 실패 6개(reconstruction-corpus 1, source-plane-mapping 5), `d1-material-paging-equivalence`는 전체 실행에서 시간 초과, 따로 돌려 통과
  - typecheck, eslint 통과, `tests/room-wall-features-browser.ts` 177개 통과
  - e2e 통과: wall-feature-drawing, wall-features-ui, tile-regions, tile-regions-guest, editor-four-view, editor-four-view-drag, editor-history-shortcuts, flux-export(9B 고르기 1개 추가), admin-ai-usage
- 실제 AI 호출 없음(FLUX는 모의 응답). 9B 실제 품질·시간·사용량은 사용자가 시험한다.

## 2026-10-29 — 벽 구조를 편집 화면에서 끌어 만들고, 놓은 뒤 깊이 입력하기

- 무엇([결과](wall-feature-drawing-results-20261029.md))
  - 가운데 편집 화면(2D·3D)의 **벽 구조** 도구로 벽을 끌거나 눌러 벽 홈·바닥까지 열린 공간을 놓는다.
  - 옆 카드(휴대폰은 아래 시트)에서 깊이 등을 넣고 Enter로 적용한다.
  - 3D에서 눌러 고르고, 끌어 옮기고, Delete로 지운다.
- 사용자 결정: Q1 방 그림 위에서 바로, Q2 그린 자리 옆 카드, Q3 선택·이동·숫자·Delete, Q4 지금 두 형태만
- 코드 확인
  - 벽 구조 선택이 고칠 때마다 풀려서(`selectionFor`) 고쳤다.
  - 미리보기는 store 밖(SVG 윤곽)에 둔다(`normalizeRoomScene`이 잘못된 구조에 예외).
  - 2D 면 찾기가 옆벽 소실선 위 점에서 예외를 던지던 것을 고쳤다.
  - 빠른 터치 끌기 뒤 첫 탭이 먹히던 것을 그리기 도구가 켜진 동안 `touchmove` 기본 동작을 막아 고쳤다.
- 결과
  - 새 시험
    - `tests/wall-feature-editing.test.ts` 10개
    - `e2e/wall-feature-drawing.spec.ts` 3개(2D→3D 전체 흐름, Before 편집, 게스트 375px 터치)
    - `tests/room-wall-features-browser.ts`에 `pickWallFeature` 확인 3개 추가(177개 통과)
  - 요청 수
    - 끄는 동안·입력 중·옮기는 동안 프로젝트 요청 0
    - 적용·숫자 변경·이동·삭제마다 저장 1
    - Esc 0
    - D1 쿼리 측정은 해당 없음(저장 API·SQL 그대로)
  - vitest 3,714개 통과
    - 알려진 워크트리 전용 실패 6개: reconstruction-corpus 1, source-plane-mapping 5
    - `d1-material-paging-equivalence`는 전체 실행에서 시작 10초를 넘겨 실패했고, 따로 돌려 통과했다.
  - typecheck, eslint, Prettier 통과
  - e2e 회귀 8개 파일 28개 모두 통과
    - 대상: wall-feature-drawing, wall-features-ui, tile-regions, tile-regions-guest, editor-four-view, editor-four-view-drag, editor-history-shortcuts, guest-workspace
  - AI 호출 없음, 원격 D1 읽기·쓰기 없음
- 사진: `test-results/wall-feature-drawing/screens/`(로컬 전용)

## 2026-10-28 — 위생도기 종류 칩: 마우스로 넘기기 · 문·창 빼기 · 관리자가 종류 관리

- 무엇([결과](fixture-kinds-results-20261028.md))
  - 칩 줄 끝 48px에 마우스를 대면 그쪽으로 넘어간다.
  - 문·창은 고르는 목록에서 뺐다.
  - 위생도기 종류를 분류 관리에서 관리한다(migration 0012, 새 종류는 기타처럼 동작).
- 원인 확인(실제 크롬): 휠로는 넘어갔고, 끌기와 가장자리 hover로는 움직이지 않았다.
- 사용자 결정: Q1 기타와 똑같이, Q2 기본 종류는 순서·사용만, Q3 숨기기·빈 새 종류만 삭제, Q4 문·창 자재는 그대로
- 원격 D1
  - 승인받은 SELECT 1회: 문·창 자재는 창 2개(사진 분석 표준 모형), 읽기 4,611행, 쓰기 0
  - **0012는 원격에 아직 적용하지 않았다(사용자가 병합 전에 한다).**
- 결과
  - 새 시험: `tests/d1-material-kinds.test.ts` 9개, `tests/fixture-categories.test.ts` 4개, `e2e/fixture-kinds.spec.ts` 2개, `e2e/fixture-category-chips.spec.ts` hover 2개 추가
  - D1 비용: 목록 첫 쪽과 `readCatalog`에 쿼리 1개(13행)가 늘었다(N·5N 같음). 0012의 쓰기는 44행이다.
  - vitest 3,699개 통과
    - 알려진 워크트리 전용 실패 6개: reconstruction-corpus 1, source-plane-mapping 5
    - `d1-material-paging-equivalence`(시작 10초 초과)와 `d1-material-order`(시험당 5초 초과)는 전체 실행에서 시간이 넘어 실패했고, 따로 돌려 통과했다.
    - `d1-material-order`는 시간 제한을 60초로 올리고, 준비 검사 시험이 0012도 적용하게 고쳤다.
  - typecheck, eslint, Prettier 통과
  - e2e 회귀 9개 파일 47개: 46개 통과
    - 대상: material-panel-layout, material-paging, fixture-category-chips, fixture-kinds, guest-workspace, editor, material-usage, catalog-selection-completion, four-directions-cover
    - 실패 1개 `four-directions-cover`(목록 그림 색 210 대신 211)는 바꾸기 전 main(f49080a)에서도 똑같이 실패한다(기존 실패).
  - AI 호출 없음
- 사진: `test-results/fixture-kinds/`, `test-results/fixture-chips/`(로컬 전용)

## 2026-10-27 — 자재별 우선순위 대신 브랜드 우선순위(분류 관리 표시 순서), 표시 순서는 빈칸 또는 숫자

- 무엇([결과](material-order-results-20261027.md)): 목록의 기본 순서를 분류 관리의 브랜드 "표시 순서"로 정한다. 중요한 브랜드 몇 개에만 숫자(0부터)를 넣으면 그 브랜드 자재가 먼저(브랜드 안은 이름순), 나머지는 이름순이다. 표시 순서는 빈칸 또는 숫자만 받고, migration 0011이 모든 분류의 표시 순서를 빈칸으로 시작한다. 자재 관리 카드의 자재별 우선순위 칸과 `setPriority`는 없앴다. 종류가 브랜드일 때 설명 한 줄을 보인다.
- 사용자 결정: 브랜드 단위, 같은 브랜드 안·순서 없는 브랜드는 자재 이름순, 자재별 우선순위 없앰, 표시 순서는 빈칸 또는 숫자, 기존 값은 모두 빈칸
- 결과
  - `tests/d1-material-order.test.ts` 7개 통과(브랜드 0·1 먼저, 같은 번호, 새 자재, 지우기, 값 검사, 0011 뒤 빈칸, 커서, 준비 검사)
  - 동등성 `SJN_EQ_SEEDS=3`(모든 조합 × 정렬 4가지, 브랜드 순서·연결 무작위): 불일치 0. 요약 동기화(0009 전·0010 전·0011 전 자료 채우기 = 트리거, 브랜드 순서 변경·연결 해제 뒤 사본) 통과
  - D1 비용 `SJN_D1_COST=1`: 목록 경로는 바뀌지 않음. 브랜드 순서 바꾸기 1회는 그 브랜드 버전 수 × 약 10행 쓰기(약 320버전 3,331행). 0011 적용은 읽기 5,805행·쓰기 8행
  - e2e(이 환경에 Chrome이 없어 `channel: 'chrome'`을 뺀 Chromium 임시 사본): `material-paging`(새 브랜드 시험 포함), `material-panel-layout`, `fixture-category-chips`, `catalog-access`, `catalog-selection-completion`, `list-thumbnails` 24개 통과. 처음에 `catalog-access`·`catalog-selection-completion` 2개가 실패했다. 자재 등록 양식의 선택 목록이 예전 표시 순서(대림바스·그린·포세린이 앞)를 기대했는데, 지금은 모두 빈칸이라 이름순이다(GROHE·화이트(마지막)·도기). 기대값을 고친 뒤 통과했다.
  - vitest 3,698개 통과. 실패 5개는 이 작업 환경에 없는 로컬 결과 파일을 읽는 기존 시험이다(`reconstruction-source-plane-mapping`).
  - typecheck, eslint, Prettier 통과
  - 작업 중 원격 D1 읽기·쓰기, 배포, AI 호출은 없다. 원격 0011은 같은 날 사용자가 적용했다(사용자 보고).

## 2026-10-27 — 자재 목록 순서(우선순위·최신 등록순·이름 오름·내림차순)와 관리자 우선순위

- 무엇([결과](material-order-results-20261027.md)): 모든 자재 목록(공개·편집기 서랍·게스트·관리자 프로젝트·관리자 자재)에서 순서를 고른다. 기본은 우선순위다. 관리자가 공용 자재 카드에 매긴 번호(1~9999)가 작은 것부터 먼저 보이고, 나머지는 이름순이다. migration 0010이 `d1_materials.priority`와 정렬 열·인덱스 15개·트리거를 더한다.
- 사용자 결정: 최신 등록순만, 오름·내림차순은 이름 기준, 우선순위는 관리자 자재 카드에서 바로 입력
- 결과
  - 새 시험 `tests/d1-material-order.test.ts` 6개 통과. 요청의 예(번호 1·2 먼저, 나머지 이름순), 권한·값 검사, 커서 거절, 0010 없는 DB의 준비 검사 실패를 본다.
  - 동등성 `SJN_EQ_SEEDS=3`(모든 조합 × 정렬 4가지): 불일치 0. 요약 동기화(0009 전·0010 전 자료 채우기 = 트리거)도 통과
  - D1 비용 `SJN_D1_COST=1`: 기본 순서 경로는 0009 때 측정값과 같다. 다른 순서도 같은 쪽이면 5배 규모에서 읽는 행이 같고, 커지는 표의 `SCAN`과 인덱스 안 정렬 단계가 없다. 공용 자재 저장 1회 쓰기가 약 21행 늘었다(새 자재 29 → 50행). 0010 적용은 읽기 50,414행·쓰기 22,049행(한 번)이다.
  - e2e `material-paging`(새 시험 포함 5개), `material-panel-layout`, `fixture-category-chips`, `list-thumbnails` 12개 통과. 이 환경에 Chrome이 없어 `channel: 'chrome'`을 뺀 임시 사본으로 Chromium에서 돌렸다.
  - vitest 3,698개 통과. 실패 5개는 이 작업 환경에 없는 로컬 결과 파일을 읽는 기존 시험이다(`reconstruction-source-plane-mapping`).
  - typecheck, eslint, Prettier 통과
  - 작업 중 원격 D1 읽기·쓰기, 배포, AI 호출은 없다. 원격 0010은 같은 날 사용자가 적용했다(사용자 보고).

## 2026-10-25 — Cloudflare AI 추가 계정을 먼저, 다 쓰면 내 계정으로

- 무엇([결과](ai-account-pool-results-20261025.md)): FLUX·Gemma 호출이 공통 호출기를 거쳐 `AI_EXTRA_1_*` 계정(REST)을 먼저 쓰고, 하루 할당 소진(3036)이나 토큰 거절(401·403)일 때만 `AI` 바인딩으로 넘어간다. 설정이 없으면 예전과 같다.
- 사용자 결정: 추가 계정 1개, 게이트웨이 없으면 바로 부름, 사용량은 진단의 계정 번호로만
- 결과
  - `tests/ai-pool.test.ts` 16개 통과(실제 AI 호출 없음). 기존 AI 라우트 시험 189개는 바꾸지 않고 통과
  - vitest 3,690개 통과. 실패 6개는 알려진 워크트리 전용 실패다(reconstruction-corpus 1, source-plane-mapping 5).
  - typecheck, eslint, Prettier 통과
  - 실제 호출 확인은 사용자가 로컬 `.dev.vars`에 값을 넣은 뒤 한다(결과 문서 6절).

## 2026-10-24 — 편집 화면 위생도기 종류 칩, 라이브러리 "기타" 추가·"샤워 커튼" 제외

- 무엇
  - 편집 화면 위생도기 탭에 라이브러리와 같은 종류 칩 줄(타일·샤워 커튼 제외, 기타 마지막)을 두었다. 고르면 그 종류의 첫 쪽만 받는다(`editorTabQuery(tab, kind)`). 서버 SQL은 그대로다(`category=?` 범위가 원래 있음).
  - 사람이 고르는 종류 목록(라이브러리 칩, 공개 자재 종류, 등록 양식, 관리자 하위 카테고리의 상위)은 `listedCategories`다. 기타(`other`)를 더하고 샤워 커튼은 뺐다. 샤워 커튼은 사진 분석 표준 모형의 내부 종류로 남는다.
  - 기타에는 하위 카테고리가 없다(0003의 CHECK 때문, 서버 400). 표준 모형, AI 방향 사진도 없고, AI 내보내기 문장에서 빠진다.
  - 칩 줄은 배치 안내 문구 자리를 대신한다. 스크롤바는 없고, 더 있는 쪽을 흐리게 하며, 휠로도 가로로 움직인다. 고른 칩은 늘 보인다.
- 결과
  - 새 단위 시험 `tests/fixture-categories.test.ts` 3개 통과. `d1-catalog`에 기타 하위 카테고리 거절을 추가했다.
  - D1 비용(`tests/d1-material-paging-cost.test.ts`, 작은 규모와 `SJN_D1_COST=1` 운영 규모): 종류 칩 경로 회원 6쿼리 199행, 게스트 5쿼리 218행, 관리자 프로젝트 7쿼리 292행(첫 쪽 8개). N과 5N이 같고 커지는 표 SCAN은 없다. 하루 약 9.3만 행 증가로 추정한다([페이징 결과](material-paging-results-20261022.md)).
  - e2e `e2e/fixture-category-chips.spec.ts` 3개 통과: 칩마다 첫 쪽 1회, 같은 칩 다시 누르면 0회, 기타 제품 배치·저장, 라이브러리·양식·분류 관리·공개 자재 종류, 게스트, 375px
  - e2e 회귀 `material-panel-layout`, `material-paging`, `guest-workspace`, `editor`, `studio-ui`, `material-usage` 42개 통과
    - 처음에는 `material-panel-layout`의 1097×617 위생도기에서 카드 둘째 줄이 화면 밖이었다. 칩 줄이 안내 문구 자리를 대신하게 고친 뒤 통과했다.
  - vitest 3,671개 통과. 실패 6개는 알려진 워크트리 전용 실패다(reconstruction-corpus 1, source-plane-mapping 5). `d1-material-paging-equivalence`는 전체 실행에서 Miniflare 시작이 10초를 넘어 건너뛰어졌고, 따로 돌려 3개 모두 통과했다.
  - typecheck, eslint, Prettier 통과
  - AI 호출과 운영 DB 사용, 마이그레이션은 없다.
- 사진: `test-results/fixture-chips/`(로컬 전용)

## 2026-10-24 — 벽에 설치한 제품은 항상 벽에 붙게(샤워 설비가 떠 보이던 문제)

- 무엇([결과](wall-contact-results-20261024.md))
  - 벽 면 사진 제품은 보이는 영역의 벽 쪽 끝이 벽 1mm 앞이다(2D·3D 네 방향).
  - 정면·뒤 사진은 벽면에 붙는다. 옆벽에서는 2D도 벽면 위 원근 사각형이다.
  - 벽 그림자, 속성 패널 한 줄 안내와 설치 방식 불일치 버튼, `againstWall` 정리
  - 렌더 버전은 `room-view-v11-wall-contact`다.
- 사용자 결정
  - 옆벽 정면 사진은 벽면에 붙여 그리기
  - Q1 한 줄, Q2 안내와 옮기기 버튼, Q3 천장 제품도 붙이기
  - 그림자 (c) 옅은 벽 그림자(비교 시트 보고 결정)
- 원인 측정(`tests/wall-contact-measure.test.ts`)
  - 보고 화면(2D, 오른쪽 벽, 정면 샤워): 화면을 보는 카드라 벽에서 324mm 튀어나왔다.
  - 3D: 투명 여백을 포함한 사각형으로 맞춰 판이 벽과 수직인 보기에서 샤워 406mm, 세면대 109~141mm 떴다.
  - 표준 모형은 0mm였다.
- 결과
  - `tests/wall-contact.test.ts` 7개 통과(고치기 전 측정값이 위처럼 기준 2mm를 크게 넘음)
  - 옛 규칙을 기대하던 단위 시험을 고쳤다: `room-viewer-fixtures` 3, `room-fixtures` 2, `product-direction` 1, `room-shadow`(렌더 버전)
  - vitest 3,671개 통과. 실패 6개는 알려진 워크트리 전용 실패다(reconstruction-corpus 1, source-plane-mapping 5).
  - typecheck, eslint, Prettier 통과
  - e2e 회귀 13개 파일 56개: 53개 통과(guest-workspace 고친 뒤), 2개 건너뜀(조건부), 실패 1개
    - 대상: fixture-contact, editor-four-view(·drag), four-view-photos, standard-model-switch, reconstruction-standard, designs, flux-export, guest-workspace, product-scale, room-viewer, editor, wall-contact
    - `guest-workspace`의 체험 세면대 끌기는 선택 테두리가 다각형이 되어 선택자를 `[data-entity]`로 고쳤다(다시 돌려 14개 통과).
    - `reconstruction-standard`의 "이전 사진 거울은 명시 변환만…"은 고치기 전 main에서도 같은 차이로 실패한다(기존 실패, 이번 범위 밖).
  - AI(FLUX·Cloudflare) 호출 없음, 운영 DB 사용 없음
- 사진: `test-results/wall-contact/`(before/, after-geometry/, shadow-compare.png, e2e/, 로컬 전용)

## 2026-10-24 — 방 안 제품을 등록 높이로(작게 보이던 문제)

- 무엇([결과](product-scale-results-20261024.md))
  - 제품 사진은 보이는 영역을 등록 높이로 그리고, 가로는 사진 비율을 따른다(`product-photo-size.ts`). 3D와 2D 편집 화면이 같은 규칙을 쓴다.
  - 렌더 버전은 `room-view-v10-product-size`다.
- 사용자 결정
  - 확대 기능은 만들지 않고 원인을 고친다.
  - 맞춤 방식은 높이에 맞추기(비교 시트 보고 결정)
- 원인 측정(`tests/product-scale-measure.test.ts`)
  - 2D 편집 화면은 옆 사진도 가로로 맞췄다(변기 옆모습 높이 60%).
  - 깊이 없는 자재의 옆 사진은 3D에서 가로로 그렸다(60%, 보고 화면과 같음).
  - 비스듬히 찍은 사진은 "상자 안에 넣기"로 낮아졌다(스마트 변기 정면 82%).
  - 바닥 가운데와 구석의 mm 크기는 같았다. 흐린 픽셀은 1% 안이었다.
- 결과
  - 모든 경우 높이 100%, 2D와 3D 같음. 위에서 찍은 욕조 정면 사진은 가로 53%가 남는다(선택에 따른 차이).
  - `tests/product-scale.test.ts`는 고치기 전 코드에서 4개 중 3개 실패
  - `e2e/product-scale.spec.ts`는 고치기 전 코드에서 2D 높이가 39% 작아 실패
  - 옛 맞춤 규칙을 기대하던 단위 시험 4개를 고쳤다(`room-viewer-fixtures` 3, `room-fixtures` 1).
  - vitest 3,664개 통과. 실패 6개는 알려진 워크트리 전용 실패다(reconstruction-corpus 1, source-plane-mapping 5).
  - typecheck, eslint(바꾼 파일), Prettier 통과
  - e2e 회귀 12개 파일 41개 통과, 1개 건너뜀(room-viewer의 조건부 건너뜀)
    - 대상: room-fixtures, room-viewer, editor-four-view(·drag), four-view-photos, standard-model-switch, designs, flux-export, fixture-contact, editor, product-scale, direction-photo-ai
  - AI(FLUX·Cloudflare) 호출 없음
- 사진: `test-results/product-scale/`(before-after.png, fit-compare.png, e2e/, 로컬 전용)

## 2026-10-24 — 사이즈 분류 순서, 바닥 제품을 바닥·벽에 붙이기

- 무엇([결과](size-order-and-contact-results-20261024.md))
  - 타일 사이즈 분류가 600X1200·1200X600·600X600·600X300·300X600·300X300부터 보인다.
  - 바닥 사진 제품은 보이는 제품이 바닥에 닿고, 접지 그림자가 생긴다.
  - "벽에 붙이기"(`roomPlacement.againstWall`)로 뒤를 뒤 벽에 붙인다. 새 바닥 제품은 벽을 따라 붙여 놓고, 끌어서 벽 100mm 안이면 붙는다.
  - 렌더 버전은 `room-view-v9-floor-contact`다.
- 사용자 결정: Q1~Q7 모두 추천안. 운영 D1 읽기 1회(타일 사이즈 분포, 260행, 승인)
- 원인 측정(`tests/fixture-contact-measure.test.ts`)
  - 기본 기준점 0.97로 등록한 정면 사진이 투명 여백만큼 떴다(곰 변기 105.5mm, 스마트 변기 48.8mm). 사진 사각형으로 바닥에 맞췄기 때문이다.
  - 발판 뒤를 벽에 둬도 정면 사진판은 벽에서 320~350mm 떨어져 있었다.
- 결과
  - 네 방향 모두 보이는 아래 끝과 바닥 0mm, 벽에 붙였을 때 사진 뒤와 벽 1mm(표준 모형 0mm). `tests/fixture-contact.test.ts`는 고치기 전 코드에서 10개 중 9개가 실패한다.
  - 새 단위 시험: `room-wall-contact`·`fixture-contact`. 고친 단위 시험: `catalog-facets`, `room-viewer-fixtures`(그림자), `room-fixtures`(2D 바닥 규칙), `design-storage`(저장소·저장·스키마), `room-shadow`(렌더 버전)
  - vitest 3,660개 통과. 실패 6개는 알려진 워크트리 전용 실패다(reconstruction-corpus 1, source-plane-mapping 5).
  - typecheck, eslint(바꾼 파일), Prettier 통과
  - e2e 새 2개 통과: `size-order`, `fixture-contact`(놓기 → 스위치 → 실행 취소 → Space → 끌어서 떨어짐·붙음, 끄는 동안 저장 0회 → 다시 열기 → 네 방향 → 375px)
  - e2e 회귀
    - 처음 실행: 12개 파일 59개 중 52개 통과, 6개 실패, 1개 건너뜀
    - 실패한 6개를 고친 뒤 4개 파일 16개 통과
    - 다른 파일 다시 실행: 54개 통과, 1개 건너뜀(room-viewer의 조건부 건너뜀)
    - 대상: room-fixtures, editor-four-view(·drag), four-view-photos, room-viewer, room-dimensions, standard-model-switch, designs, flux-export, guest-workspace, editor-history-shortcuts, editor, catalog-access, material-panel-layout
- 회귀에서 고친 것
  - 빈 자리는 저장될(반올림된) 자리로 50mm 간격을 검사한다(연달아 놓기·복제).
  - 벽 자리는 반올림하지 않는다(표준 모형 스위치).
  - 2D 그림은 u/v로 다시 그린 것이면 자리를 되읽지 않는다(각도 썸네일 전환).
  - four-view-drag 시험 도우미는 정해진 자리에 둘 때 벽 붙이기를 뺀다.
- 사진: `test-results/fixture-contact/`(before·floor-a/b/c·plane-center/mid/back·e2e, 로컬 전용)

## 2026-10-23 — 자재 카드 목록 이미지(긴 변 256px WebP)

- 무엇: 목록 카드가 원본 대신 작은 사본을 받는다([결과](list-thumbnails-results-20261023.md)).
  - 대상: 공개 목록, 편집기 서랍, 관리자 자재, 관리자 프로젝트 서랍, 게스트 서랍
  - 카드는 원본 id에 `size=list`를 붙여 요청한다. 서버는 원본으로 권한을 판단하고, 있으면 사본을 보낸다(없으면 원본).
  - 사본은 기존 자산 하나다(`kind` thumbnail, `derivation` list, 원본마다 하나). migration은 없다.
  - 자재를 저장할 때 브라우저가 만들고, 기존 자재는 관리자가 `/admin/materials`의 "목록 이미지 만들기"로 한 번 만든다.
- 사용자 결정: 등록할 때 + 일괄 생성 둘 다, 일괄 생성은 관리자 화면 버튼, 형식은 WebP(모두 추천안)
- 권한: 사본 자체 id로는 아무도 못 읽고, 원본을 못 읽으면 사본이 있어도 404다. 공개 경로는 자재를 비활성화하면 404다. 정리는 원본을 자재가 쓰는 동안 사본을 남긴다.
- 비용(`tests/d1-list-images.test.ts`, 자재 100개와 500개에서 같음)
  - 카드 1장: 회원 2쿼리·9행, 공개 2쿼리·5행. 목록 이미지를 찾느라 쿼리 1개와 1행이 늘었다.
  - 백필 한 쪽(48개) 4쿼리·245행. 사본 저장 1개는 읽기 13행·쓰기 18행이다.
  - 운영 백필 추정(약 960개, 한 번): 읽기 약 2.7만 행, 쓰기 약 1.7만 행, R2 객체 960개(약 10MB)
- 결과
  - 새 시험: `tests/d1-list-images.test.ts` 5개, `e2e/list-thumbnails.spec.ts` 3개 통과. 정리 규칙을 빼면 정리 시험이 실패하는 것을 확인했다.
  - vitest 3,638개 통과. 실패 6개는 알려진 워크트리 전용 실패다(reconstruction-corpus 1, source-plane-mapping 5). `d1-material-paging-equivalence`는 전체 실행에서 준비 단계가 10초를 넘겼고, 따로 돌리면 통과했다.
  - e2e 회귀 8개 파일 56개: material-paging, catalog-access, material-images, editor, guest-workspace, studio-ui, material-panel-layout, admin-management
    - 처음 실행에서 4개가 실패했다. material-images 3개는 WebP 손실로 카드 색이 1씩 달라서였고, studio-ui 1개는 모바일 메뉴의 로그아웃 버튼을 기다리다 시간이 넘었다(이번 변경과 무관).
    - 고친 뒤 두 파일을 다시 돌려 13개 모두 통과했다.
  - typecheck, eslint(바꾼 파일), Prettier 통과
- 시험을 바꾼 곳
  - material-images: 카드 색 비교에 채널마다 ±3을 허용한다. 시험 색끼리는 100 이상 달라서 어느 사진인지는 그대로 가린다.
  - material-paging: 요청 기록이 목록 이미지 요청(`raw=1&size=list`)도 카드 이미지 요청으로 센다.
  - 시드 함수는 `e2e/helpers/material-seed.ts`로 옮겨 함께 쓴다.

## 2026-10-22 — 자재 목록 페이징: 한 쪽(48개)씩, 서버가 거름

- 무엇: 공개 목록·편집기 서랍·관리자 자재·관리자 프로젝트 서랍·게스트 서랍이 한 쪽씩 받는다([결과](material-paging-results-20261022.md)).
  - 검색·종류·분류도 서버가 거르고, 분류 목록과 결과 개수는 전체 기준이다.
  - 이미지는 화면에 보이는 카드만 받는다.
  - 장면 자재는 `getVersions` 한 번으로 받는다.
  - 목록 요약은 0009 표 3개와 트리거다(원격 `sjn`은 2026-10-23 사용자가 적용).
- 사용자 결정
  - 서버 쪽 나누기 + 요약, 자동 + "더 보기", 48개(모두 추천안)
  - 첫 쪽 이미지 6.0MB(원격 읽기 1회, 승인) → 목록용 작은 이미지는 다음 작업
- 같은 결과
  - `tests/d1-material-paging-equivalence.test.ts`가 옛 전체 목록·브라우저 거르기 고정 사본과 쪽을 이어 붙인 결과를 비교한다.
  - 대상: 회원 서랍·관리자 자재·관리자 프로젝트·공개·게스트, `find`, `getVersions`
  - 요약 동기화는 `tests/d1-material-list-sync.test.ts`가 본다. 기존 행 채우기 = 트리거, counts = 다시 센 값, 분류 = `facetValues`.
- 비용: `tests/d1-material-paging-cost.test.ts`. 목록 쪽은 N과 5N에서 읽은 행과 쿼리 수가 같고, 커지는 표의 `SCAN`은 없다. 검색·분류 첫 쪽은 맞는 항목을 한 번 읽는다(문서화한 예외).
- 화면: `e2e/material-paging.spec.ts` 4개. 쪽 넘기기·키보드 "더 보기"·오류 다시 시도·60초 대기·375px·요청 수를 본다.
- 결과(2026-10-23)
  - 기록용 동등성 증명 `SJN_EQ_SEEDS=6`: 6개 seed 모두 불일치 0
  - 운영 규모 비용 `SJN_D1_COST=1`: 목록 쪽은 960개와 4,800개에서 읽은 행이 같다. 공개 첫 쪽은 4,908행에서 507행, 게스트는 7,680행에서 658행, 회원 서랍은 2,880행에서 390행이 됐다.
  - 저장 쓰기는 늘었다. 새 자재 +19행, 새 버전 +29행, 활성 전환 +26행이다.
  - vitest 3,636개 통과. 실패 6개는 알려진 워크트리 전용 실패다(reconstruction-corpus 1, source-plane-mapping 5).
  - e2e 회귀 15개 파일 82개 통과. 대상: catalog-access, catalog-selection-completion, material-images, material-usage(·inputs), editor, guest-workspace, guest-promotion-recovery, designs, admin-management, d1-storage-policy, storage-bootstrap, studio-ui, material-panel-layout, material-paging
  - 재구성 e2e 5개 파일은 앞선 재실행에서 통과했다.
- 시험을 바꾼 곳
  - 공개 목록의 모의 응답을 쪽 형식으로 바꿨다(catalog-access, storage-bootstrap, studio-ui).
  - 썸네일 맞춤은 이미지를 받은 카드만 확인한다(material-panel-layout, 화면 밖 카드는 지연 불러오기).
- 오는 길에 고친 것
  - 같은 자산 읽기를 5초 다시 쓰면 제품 사진을 다시 고를 때 서버 확인 없이 열렸다. 그래서 진행 중인 요청만 합치도록 바꿨다(editor e2e).
  - 검색어를 바꾸면 목록을 비웠다 채워 상세 창을 연 카드의 초점이 사라졌다. 그래서 새 첫 쪽이 올 때까지 이전 카드를 그대로 둔다(studio-ui e2e).

## 2026-10-22 — 부분 타일: 벽·바닥의 네모 영역에 다른 타일

- 무엇: After 시안에서 벽·바닥의 네모 영역에 다른 타일을 넣는다([결과](tile-regions-results-20261022.md)). 저장은 면 항목의 `region`(면 좌표 mm) 하나다. 면 나누기 함수 하나([room-face-partition](../src/lib/room-face-partition.ts))를 3D 렌더러·벽 구조 조각·면적·견적·사용량이 함께 쓴다. 2D 합성은 영역을 바탕 뒤에 그린다. AI 변환은 영역을 위치(%)와 함께 따로 적는다.
- 사용자 결정: 네모만, After만, 모서리 시작 + 바탕 줄눈 맞춤, AI 프롬프트 + Cloudflare 4회(모두 추천안)
- 같음 확인
  - 이전 코드를 그대로 옮긴 `tests/helpers/legacy-face-bands.ts`와 무작위 장면 400개 비교: 칸·알림·면적·견적은 같고, 사용량은 1e-12 안
  - 다른 경우는 "전체 면 + 일부 띠"의 견적 하나다. 실제 자료에는 없다.
  - 렌더 48개(3D 네 방향·비교·면 마스크·알림, 2D After·면 마스크)가 바꾸기 전 기준과 픽셀까지 같았다(`tests/tile-regions-equality-browser.ts`). 렌더 버전은 그대로다.
- 테스트
  - 단위: `room-face-partition`, `room-surface-regions`, `region-editing`, `flux-regions`
  - 브라우저: `tests/tile-regions-browser.ts` 29개(영역 안팎 픽셀 3D·2D, 면 마스크 라벨, 경계 바탕 줄눈 한 줄, 네 방향 보기의 왼쪽, AI 상자, 색 검사·되돌리기)
  - e2e: `tile-regions`(2D·3D), `tile-regions-guest`(375px). 끄는 동안 프로젝트 요청 0, 그리기·숫자·이동마다 저장 1
- 실제 호출: Cloudflare FLUX klein 4B 4회(지금·새 프롬프트 × seed 2), 모두 성공, 추정 약 460뉴런, 429 없음(사용자 확인: 그날 다른 사용 없음, 시험용 Worker, 재시도 없음). 뒤에 Worker와 :8799를 정리했다.
- 확인
  - e2e 회귀 15개 파일(`tile-regions`, `tile-regions-guest`, `editor`, `editor-four-view`, `editor-four-view-drag`, `editor-history-shortcuts`, `room-viewer`, `room-dimensions`, `room-fixtures`, `wall-features-ui`, `material-usage`, `material-usage-inputs`, `designs`, `guest-workspace`, `flux-export`): 64개 통과, 1개 건너뜀(실제 사진 보고서는 `SJN_VIEWER_REAL_REPORT=1`일 때만 도는 기존 선택 테스트), 53.4분
  - `npx vitest run`: 3,628개 통과, 6개 실패, 1개 건너뜀
    - 실패 6개(`reconstruction-corpus`의 봉인 해시, `reconstruction-source-plane-mapping` 5개)는 새 워크트리 환경 때문이다. 체크아웃 줄바꿈이 CRLF라 봉인 해시가 다르고, git 제외 자료(`test-results/reconstruction-product-color-20260914`)가 없다.
    - 같은 두 파일은 main 체크아웃에서 31개 모두 통과했다. 병합 뒤 main에서 다시 확인한다.
  - `npm run typecheck`, `npm run lint`, 바꾼 코드 파일의 Prettier 검사
  - `next-env.d.ts`는 되돌렸다.

## 2026-10-22 — AI 방향 사진: 가이드를 다시 그리는 동안 만들기 막기 (e2e 간헐 실패)

- 무엇: `direction-photo-ai` e2e의 후보 순서 검사가 가끔 실패했다(첫 후보 겹침 0.655, 기대 0.85 초과).
  - 원인: 폼은 모양·크기를 바꾸면 0.25초 뒤 가이드를 다시 그린다. 그 사이에도 만들기를 누를 수 있어서, 이전 모양의 가이드가 새 모양의 문장(spec)과 함께 나갔다.
  - e2e에서는 몸통·뚜껑을 바꾼 뒤 그 전부터 보이던 글자만 기다리고 눌렀다. 그래서 치마형 투피스의 가이드가 나갔고, 모의 답이 그것을 칠하면 겹침이 정확히 0.655다(같은 크기로 그려 앱의 `outlineMask`로 잼: 일체형·시트만 0.915, 치마형 투피스 0.655, 비데 일체형 0.631).
  - 실제 사용자도 바꾸자마자 누르면 같은 일이 생긴다.
- 고친 것: [direction-photo-generator](../src/components/materials/direction-photo-generator.tsx)는 가이드를 그린 입력(`guidesFor`)이 지금 고른 것(`guideInput`)과 같을 때만 만들기·다시 만들기를 연다. 다시 그리는 동안 "가이드를 다시 그리는 중이에요. 다 그리면 만들 수 있어요."를 보인다. 요청·계약·저장·사용량은 그대로다.
- 테스트: e2e에서 변기 요청마다 보낸 가이드가 화면의 그 방향 가이드와 같은지(sha256) 본다.
- 확인
  - 재현용 사본(커밋 안 함)에서 사진·각도를 먼저 넣고 몸통·뚜껑을 바꾸자마자 눌렀다. 고치기 전 컴포넌트는 실패했다(보낸 가이드 ≠ 화면 가이드). 고친 뒤에는 4번 모두 통과했다.
  - e2e `direction-photo-ai`·`material-images`를 두 번 돌려 두 번 다 8개 통과했다.
  - `npm run typecheck`, `npm run lint`, 바꾼 파일의 Prettier 검사, `npx vitest run`
  - `next-env.d.ts`는 되돌렸다.

## 2026-10-22 — 양변기 옆모습 개선 방향 넓게 찾기: 변기 옆 평면도 문장(T4)

- 무엇: 로컬 FLUX로 고칠 방향을 넓게 거르고 일부를 Cloudflare로 확인했다([결과](direction-photo-explore-results-20261021.md)). 사용자 결정으로 T4만 앱에 넣었다.
  - T4: 변기의 왼쪽·오른쪽 프롬프트 끝에 옆 평면도 문장을 붙인다(`TOILET_SIDE_ELEVATION`, `toiletSideSentence`, `prompt.ts`). 몸통 상관없이 넣는다.
  - 계약·가이드·요청 수·뉴런 추정·후보 순서·저장·라우트는 그대로다.
- 시험 도구: `local-flux/flux_local.py`(서버·진단 공용 로딩), `local-flux/diag.py`, 서버의 사진 0장 허용, `side-vlm.mjs`, `variants.ts`의 넓은 거르기 스위치(`GUIDE_ELEVATION`, `GUIDE_LOOK`, `GUIDE_FRAME`, `GUIDE_EDGE`, `GUIDE_FILES`의 `blend`·`lever`·`{seed}`, `REF_CROP`, `PHOTOS=none`, `PREPEND_REFS`, `PROMPT_FILE`, `PROMPT_EDIT`, `FLUX_GUIDANCE`)
- 실제 호출
  - Cloudflare: 22회, 모두 성공, 추정 약 2,529뉴런, 429 없음(시험용 Worker, 재시도 없음).
  - 로컬: 842회 중 838회 성공, 뉴런 0. 실패 4회는 다른 앱(게임)이 GPU 메모리를 써서 300초에 끊긴 것이다.
- 확인
  - 하네스를 스위치 없이 `DRY=1`로 돌렸다. 곰의 가이드·보낸 사진·프롬프트 12개 파일이 바꾸기 전 하네스와 같았다. 새 스위치는 `DRY=1`로 만든 입력을 눈으로 봤다.
  - 서버 로딩을 옮긴 뒤 같은 요청·seed의 답이 지난 결과와 픽셀까지 같았다(곰 오른쪽 4장).
  - 실제 화면(`run.mjs` `PRODUCT=bear-toilet FLUX_ENGINE=local`, 로컬 개발 서버, 시험 계정): 배경 제거 → 6장 → 후보 순서 → 칸에 넣기. 왼쪽·오른쪽 프롬프트 끝에 T4가 있었다. 자재는 저장하지 않았다.
  - Cloudflare 실제 화면 확인은 하지 않았다(예산).
- 검사
  - `npx vitest run` 249파일 통과(3,604 테스트, 1 건너뜀)
  - `npm run typecheck`, `npm run lint`, 바꾼 코드 파일의 Prettier 검사
  - e2e: `direction-photo-ai` 3개, `material-images` 5개. 첫 실행에서 `direction-photo-ai`의 후보 순서 검사 1개가 실패했다(첫 후보 겹침 0.655). 그 검사만 다시 돌리면 통과했고, 두 파일을 다시 함께 돌리면 8개 모두 통과했다.
  - `next-env.d.ts`는 되돌렸다. `wrangler.dev.jsonc`·`next.config.ts`는 바꾸지 않았다.

## 2026-10-21 — 양변기 옆모습: 로컬 FLUX 시험, 변기 옆 후보 순서

- 무엇: 변기 옆모습이 살짝 사선으로 나오는 문제를 시험했다([결과](toilet-side-view-results-20261021.md)). 사용자 결정으로 R8만 앱에 넣었다.
  - R8: 변기의 왼쪽·오른쪽 후보를 가이드와 윤곽이 더 겹치는 순서로 보인다(`src/lib/direction-photo/candidate-order.ts`, `TOILET_ORDERED_VIEWS`, 폼 안내 문구).
  - 요청·프롬프트·가이드·계약·저장은 그대로다.
- 시험 도구: 로컬 FLUX.2 klein 4B 서버 `tests/direction-photo-real/local-flux/`(127.0.0.1:8798, 시험 하네스만)와 하네스의 `FLUX_ENGINE=local`을 더했다. 그 밖에 `variants.ts`의 시험용 스위치(`PHOTOS`, `REF_EDGE`, `REF_FLIP`, `REF_ADD_FLIP`, `GUIDE_FILES`, `GUIDE_EDIT`), `compare.mjs`의 `AI_VIEWS`, `side-grade.mjs`, `side-order.ts`가 있다.
- 실제 호출
  - Cloudflare: 30회, 모두 성공, 추정 약 3,448뉴런, 429 없음. 시험용 Worker(원격 AI 바인딩, klein 4B만, 재시도 없음)로 보냈다.
  - 로컬: 484회, 모두 성공, 뉴런 0.
- 확인
  - 같은 하네스를 `FLUX_ENGINE` 없이 `DRY=1`로 돌렸다. 곰·스마트의 가이드·보낸 사진·프롬프트 11개 파일이 바꾸기 전 하네스와 같았다.
  - 로컬 서버: 시험 요청 1장, 같은 seed 두 번(픽셀 같음), 사진 4장·다른 모델 거절(400)을 확인했다.
  - 실제 화면(`run.mjs` `PRODUCT=bear-toilet FLUX_ENGINE=local`, 로컬 개발 서버, 시험 계정)에서 배경 제거 → 6장 → 옆 후보 순서와 안내 → 칸에 넣기까지 갔다. 자재는 저장하지 않았다.
  - Cloudflare 실제 화면 확인은 하지 않았다(예산).
- 검사
  - `npx vitest run` 249파일 통과(3,603 테스트, 1 건너뜀)
  - `npm run typecheck`, `npm run lint`, 바꾼 코드 파일의 Prettier 검사
  - e2e: `direction-photo-ai` 3개, `material-images` 5개 통과
  - 로컬 개발 DB에 0008을 적용했다(`npm run db:dev:migrate`).
  - `next-env.d.ts`는 되돌렸다. `wrangler.dev.jsonc`·`next.config.ts`는 바꾸지 않았다.

## 2026-10-18 — 양변기 방향 사진: 세부 종류별 문장·가이드, 색 선택지

- 무엇: 자재별 모듈 `src/lib/direction-photo/categories/toilet.ts`를 만들었다. 다음을 앱에 넣었다([결과](toilet-direction-photo-results-20261018.md)).
  - 비데 일체형 전용 앞 정의·방향 문장(물탱크라는 말 없음)
  - 투피스 아래 모양(받침·치마형, 가이드만 바뀜, `toiletSkirt`)
  - 몸통·시트 색 선택지(고를 때만 문장)
  - 욕조·세면대는 옮기지 않았다.
- 실제 호출(하루 무료 사용량 안, klein 4B만, 자동 재시도 없음): 2026-10-17 54회(모두 성공, 추정 약 5,790), 2026-10-18 45회(44회 성공, call 99 429 하루 한도, 추정 약 5,068). 장부와 시트는 git 제외 경로 `test-results/toilet-direction/`에 있다.
- 같음 확인(AI 호출 없음):
  - HEAD의 `prompt.ts`·`contract.ts`와 나란히 비교했다. 받는 spec 378개 조합의 프롬프트가 같았고, 다른 것은 비데 일체형 48개뿐이다. 거절 여부도 모두 같았다.
  - 앱의 비데 일체형·색 문장은 시험에 보낸 문장과 같다.
  - 기본 가이드 PNG(t1·t3·t5)는 전날 것과 바이트 단위로 같고, 치마형 가이드는 v2 시험의 가이드와 같다.
- 단위: `direction-photo-prompt`(36: 욕조·세면대·투피스·일체형 기본 프롬프트 전문 고정, 비데 일체형 문장, 색 문장, 거절 조합 8개 추가)·`direction-photo-plan`·`direction-photo-server`·`direction-guide` 90개 통과.
- 실제 WebGL 가이드 검사: `node tests/run-browser-test.mjs tests/direction-guide-browser.ts` 통과(44장). 치마형 투피스가 받침보다 아래(70–85% 높이)에서 넓고 위(10–40%)는 같은지 확인한다.
- e2e: `e2e/direction-photo-ai.spec.ts` 3개 통과(모의 모델). 확인한 것은 다음과 같다.
  - 아래 모양 선택지는 투피스에만 보이고, 고르면 가이드가 바뀐다.
  - 색 선택지가 보인다.
  - 요청 spec에 `bodyColor`·`seatColor`가 실리고 `skirt`는 없다.
- 실제 화면 확인(2026-10-19): 로컬 개발 서버 + 확인 동안만 붙인 원격 AI 바인딩, 로컬 DB에만 만든 시험 계정으로 진행했다. t1·t6·t2 × 정면·왼쪽·오른쪽 × 후보 2 = 18회, 모두 200이다.
  - 비데 일체형 물탱크 없음 12/12, 파란 시트 6/6, 검정 6/6
  - 시점 11/18(오른쪽 1/6 사선)
  - 화면 추정(585·690·690뉴런) = 장부
  - 칸에 넣기 성공(기준점 바닥 가운데). 자재는 저장하지 않았다.
  - 같은 seed(1001·1002)로 4회 다시 보냈다(t6 오른쪽, t1 왼쪽 색). 1단계와 같았고, 화면 차이는 seed 때문이다.
  - 1단계 t6 오른쪽 "시점 2/2"는 너그러운 채점이었다(실제로는 사선). 결과 문서 2절에 정정했다.
  - 날짜별: 2026-10-19 22회(모두 성공, 추정 약 2,424, 429 없음).
- main(한도 안내) 합친 뒤 검사(2026-10-19)
  - 충돌: `verification.md` 맨 위 항목만 있어서 둘 다 살렸다. 폼(`AiLimitHint`)과 e2e는 자동으로 합쳐졌다.
  - 통과: `npm run typecheck`, `npx eslint . --ignore-pattern ".claude/**"`(문제 0). 남아 있는 다른 워크트리만 뺐다.
  - Prettier: 바꾼 코드 파일이 통과했다. `templates.ts`는 main에서부터 샤워 부분이 맞지 않았고(91줄), 같은 수 그대로다.
  - 전체 vitest: 249개 파일 중 240개 통과, 8개 실패, 1개 건너뜀.
    - 알려진 환경 실패: reconstruction-corpus 1, source-plane-mapping 5(기준 파일 없음), storage-server 1(D1/R2 첫 연결 5초)
    - 부하성 시간 초과: d1-auth, d1-reconstruction-diagnostics, flux-backdrop, flux-composite, room-source-depth-clip. 단독 재실행에서 모두 통과했다.
  - 가이드 브라우저 검사 44장 통과.
  - e2e: `service-limit` 4개, `material-panel-layout`, `direction-photo-ai` 3개 통과.
    - `direction-photo-ai` 첫 시험은 세 spec을 함께 돌릴 때 "방향 칸에 넣는 중"(배경 제거)이 15초를 넘겨 실패했다. 단독 재실행에서 통과했다.
  - d1-query-budget: 이번 변경은 D1을 거치지 않는다(SQL·API·화면 호출 변화 없음).
- main 병합 `7fe97c6`을 푸시했다. 자동 배포는 `2026-10-19T07:10:28Z`에 나갔다.
  - 운영 `ready:true`, `/`·`/login`·`/materials`는 200이다(띠 없음, 자재 928개).
  - 배포된 화면 코드에 양변기 선택지가 있다.
- `npm run typecheck`, 바꾼 파일의 eslint(문제 0)·Prettier 통과.
  - e2e 개발 서버가 쓰다 만 `.next/dev/types/validator.ts`가 처음 typecheck를 깨뜨렸다. 그 생성 파일을 지우고 다시 돌려 통과했다.
- 전체 vitest: 246개 파일 중 235개 통과, 10개 실패. 바뀐 코드와 관계없는 실패다.
  - 알려진 환경 실패: reconstruction-corpus 1, source-plane-mapping 5, storage-server의 D1/R2 첫 연결 1.
  - 동시 실행 부하로 약 5초에서 시간 초과: d1-auth, d1-storage, flux-backdrop, flux-color, flux-composite, reconstruction-partial-wall, reconstruction-tile-courses. 단독 재실행에서 모두 통과했다.

## 2026-10-18 — Cloudflare 하루 한도 화면 안내(DB·AI)

- 무엇: D1 하루 한도(읽기·쓰기·용량)와 Workers AI 하루 할당이 차면 모든 화면이 다음을 알린다([결과](service-limit-notice-results-20261018.md)).
  - 무엇이 멈췄는지
  - 언제(한국 시간) 다시 되는지
  - 지금 할 수 있는 것
- 응답 계약
  - D1 한도: 503 `SERVICE_LIMIT` + `limit`
  - AI 할당: 429 `quota_exhausted` + `limit`
  - 준비 검사: `daily_limit`·`storage_full`
- 새 요청, 폴링, D1 쿼리는 없다. Better Auth가 삼키는 get-session 한도는 DB 감시로 알린다(추가 쿼리 없음, 시험으로 확인).
- 단위·서버: `service-limit`(7), `service-limit-server`(7, 실제 Miniflare·Better Auth), `service-limit-notice`(7). AI 5곳 라우트의 `limit`도 기존 시험에 더했다.
- 전체 vitest: 249개 파일 중 245개 통과, 3개 실패, 1개 건너뜀.
  - 알려진 환경 실패: reconstruction-corpus 1, source-plane-mapping 5
  - 부하성 시간 초과: flux-composite 1(단독 재실행 통과)
- e2e: `service-limit` 4개(호출 수 비교·60초 무요청·09:00 뒤 사라짐·375px), `direction-photo-ai` 3개, `cloud-recovery`, `login-flow`가 통과했다.
  - `flux-export`의 2개(453행, 772행)는 이번 변경이 없는 기준 코드에서도 실패했다.
  - 1개는 실행마다 바뀌고 단독 재실행에서 통과했다.
- typecheck와 전체 lint(문제 0), 바꾼 코드 파일 Prettier 통과.
- main 병합 `b59ac39`를 푸시했고, 자동 배포는 `2026-10-18T08:31:04Z`에 나갔다.
  - 운영 `/api/storage/status`는 `ready:true`다.
  - `/`·`/login`·`/materials`는 정상이고 띠가 없었다. 자재는 928개다.

## 2026-10-17 — D1 읽기 줄이기: 권한 확인은 요청한 자산에서 출발, 공개 이미지, 0008 인덱스

- 무엇: 운영 D1 `sjn`이 하루 읽기 한도(500만 행)를 넘은 원인인 자산 권한 확인 CTE(1회 2,000~5,500행, 전체 자산 수에 비례)를 요청한 자산·버전에서 출발하도록 바꿨다. 공개 이미지·배치 이미지도 그 자산의 참조에서 출발한다(CROSS JOIN으로 순서 고정). `0008_query_indexes.sql`(`d1_mutations(owner_id,created_at)`)을 추가했다. 권한 판단은 바꾸지 않았다. 원격 D1에는 쓰지 않았고 0008은 로컬 개발·테스트 DB에만 적용했다. 배포하지 않았다([결과](d1-query-efficiency-results-20261017.md)).
- 원격 읽기(사용자 승인): 읽기 전용 COUNT 7개를 두 번 실행했다(25,875행 + 29,726행, 첫 번째는 `--file`이라 결과 없이 요약만 옴). 자산 2,037, 자재 958, 버전 973, 불변식 두 가지 어긋남 0.
- 같은 결과 증명: `tests/d1-visibility-equivalence.test.ts`, `SJN_EQ_SEEDS=60`에서 범위 480개·자산 판정 28,480·버전 판정 14,544·실제 함수 단건 288·목록 168·공개 판정 3,320·라우트 331, 불일치 0. 기본 실행(10 seed) 통과, 약 3분.
- 읽은 행: `SJN_D1_COST=1 npx vitest run tests/d1-read-cost.test.ts` 통과. 자산 읽기 4,922~~9,782 → 5~~11행, 프로젝트 저장 검사(참조 50) 8,051 → 331행, 공개 이미지 1,398 → 4행, 공개 배치 이미지 전체 1,385,760행(6.4초) → 5,760행(0.14초), 재시도 정리 902 → 2행. 5배 데이터에서도 같다.
- 단위: D1·카탈로그·관리자 8파일(d1-storage 15, admin-projects 9, admin-project-repository 5, catalog-visibility 3, catalog-auth-boundary 13, d1-catalog 23, d1-route 8, guest-public-routes 2) 통과. `d1-catalog`의 옛 `위` 사진 시험 데이터에 실제 저장이 넣는 `d1_material_assets` 행을 더했다. 전체 vitest는 246개 파일 3,569개 중 3,557개 통과, 9개 실패였다. 실패는 알려진 환경 실패 7개(reconstruction-corpus 1, source-plane-mapping 5, storage-server의 D1/R2 첫 연결 5초 초과 1)와 동시 실행 부하의 시간 초과 2개(flux-backdrop, flux-composite, 단독 재실행에서 통과)다. 새 equivalence 파일은 전체 실행 때 준비 시간 초과(10초)로 실패해 다른 D1 시험처럼 30초를 주었고 단독 실행에서 통과했다.
- e2e(격리 D1/R2): catalog-access, catalog-selection-completion, guest-workspace, guest-promotion-recovery, material-images, d1-storage-policy, admin-management, four-directions-cover, cloud-recovery, flux-export 59개 중 58개 통과. 실패 1개(`guest-workspace` "비로그인 견적·타일…")는 시험 안의 fetch가 "bad port"로 실패한 것으로, 단독 재실행에서 통과했다(10-14 기록과 같은 증상).
- 로컬 개발 서버(`npm run dev`, 새 로컬 D1/R2에 0001~0008, 생성한 로컬 전용 `.dev.vars`·시험 계정, 로컬 DB에서만 관리자 지정): 자재 목록·상세·수정 창 이미지, 타일 새 버전 저장, 기본 공간 프로젝트에 타일 적용·자동 저장·다시 열기, 공개 목록·공개 이미지(표시 이미지 200, 원본 404)·공개 배치, 쿠키 없는 회원 API 401 확인. 기본 공간 만들기의 개발 서버 업로드 한도 413은 문서대로 `next.config.ts`를 임시로 바꿨다가 되돌렸다.
- 원격 0008: 17:05 KST 적용 시도가 그날 읽기 한도 초과(`code 7500`)로 목록 조회부터 실패했다. 2026-10-18 원격 적용 완료: `migrations list`에 미적용 없음, `sqlite_master`에 `d1_mutations_owner_age` 있음. (적용 직전 첫 목록 조회가 `code 7403`으로 한 번 실패했고, 다시 하니 정상이었다.)
- typecheck·Prettier(바꾼 코드 파일) 통과. eslint는 `npx eslint . --ignore-pattern ".claude/**"`로 문제 0이다. 그냥 `npm run lint`는 `.claude/worktrees`에 남은 다른 작업의 워크트리 복사본(빌드 산출물 포함)까지 읽어 15,302개를 보고한다. 설정 문제이며 이번 변경과 무관하다.

## 2026-10-15 — AI 방향 사진: 변기 몸통·뚜껑, 일체형·비데 일체형 변기의 사진 각도, 변기 뒤 없음

- 무엇: 곰 변기로 "엉망"이던 원인(가이드의 투피스 모양을 그대로 그림, 제품 모양 가이드에서는 사진의 사선 각도를 베낌, 뒤는 앞모습)을 같은 seed 실제 호출로 찾아 고쳤다. 변기 가이드는 몸통(투피스·일체형·비데 일체형)×뚜껑(닫힘·열림·시트만), 일체형·비데 일체형 변기만 참고 사진마다 찍은 각도를 받아 프롬프트에 사진 각도 문장을 넣고, 변기는 뒤를 만들지 않는다. 욕조·세면대·투피스 변기의 프롬프트는 이전과 같다([결과](direction-photo-results-20261013.md) 4절, [자재 이미지](material-images.md), [FLUX 변환](flux-export.md)의 **자재 방향 사진**).
- 단위(워크트리): `direction-photo-prompt`(몸통·뚜껑 이름이 시험 문장과 같음, 사진 각도 문장 한 장·여러 장·같은 시점·욕조에는 없음, 새 거절 규칙), `direction-photo-server`(일체형 변기의 각도가 프롬프트에, 사진 수와 다른 각도·욕조의 각도·변기 뒤 거절), `direction-photo-plan`(변기 뒤 건너뜀), `direction-guide` 통과. 전체는 워크트리에서 3,563개 중 6개 실패였고 모두 git 밖 자료(`test-results/reconstruction-product-color-20260914`)와 줄바꿈에 기대는 재구성 자료 시험이다(원래 작업 폴더에서 31개 통과). 병합 뒤 원래 작업 폴더에서 전체를 다시 돌린다.
- 실제 WebGL 가이드 검사(AI 호출 없음): 10가지 모양 × 4방향 40장(일체형+시트만, 비데 일체형+뚜껑 닫힘 추가), 크기·여백·접지 그림자·좌우 반전 윤곽 통과.
- e2e(워크트리, 모의 FLUX): `direction-photo-ai` 3개(욕조는 사진 각도 칸 없음, 변기 몸통·뚜껑 기본값과 비데 일체형의 뚜껑 목록, 변기 뒤 건너뜀, 일체형·시트만·사진 각도가 요청마다 감), `material-images` 5개, `editor` 10개, `direction-photo-prompts` 1개 통과. typecheck·eslint·Prettier(바꾼 코드 파일, `--end-of-line auto`) 통과.
- 실제 AI(하루 무료 사용량 안에서, klein 4B만, 재시도 없음): 이틀 92회(성공 85회), 추정 약 9,606뉴런. 바꾼 뒤의 실제 화면 실행(곰 변기)은 첫 요청 2개가 하루 한도(429)로 실패해 결과가 없다. 화면은 남은 요청을 보내지 않고 서버 문구를 보였다. 스마트 변기 화면 실행과 실제 화면의 욕조 회귀 확인은 하지 못했다.
- 임시 변경: 워크트리 `wrangler.dev.jsonc`의 원격 AI 바인딩은 되돌렸고, 로컬 데이터·`.dev.vars`·로그인 상태는 git 밖 복사본이다.

## 2026-10-14 — AI 방향 사진: 라우트가 받지 않는 크기는 화면에서 막기

- 무엇: 변기를 등록하다 크기를 타일 기본값(600×600×9mm) 그대로 두자 옆 가이드가 선처럼 얇게 그려지고 요청 6회가 모두 "제품 정보 형식이 올바르지 않아요"로 거절됐다(서버가 깊이 10mm 미만을 추론 전에 거절, 사용량 없음). 화면이 라우트와 같은 범위(`directionPhotoSizeOk`, 반올림해 10~10,000mm)로 검사해 범위 밖이면 가이드를 그리지 않고 지금 크기와 함께 안내하며 만들기를 막는다. 가이드 아래에 그린 크기를 적는다([자재 이미지](material-images.md)).
- 단위: 전체 244개 파일·3,551개 통과. `direction-photo-server`에 깊이 9mm 거절과 화면 크기 검사 2개 추가. typecheck·eslint·Prettier(바꾼 코드 파일) 통과.
- e2e: `direction-photo-ai` 3개 통과(크기 시험에 깊이 9mm → 안내·가이드 없음·만들기 막힘 → 750mm → 그린 크기 표시 추가). 첫 실행에서 1번 시험(바꾸지 않은 주 흐름)이 한 번 실패했고 단독 재실행과 파일 전체 재실행에서 통과했다. 실패 기록은 재실행으로 덮여 원인은 확인하지 못했다.
- 돌리지 않음: 실제 AI 호출(이 수정은 요청을 보내기 전 단계만 바꿈), 다른 e2e.

### 이어서: 새 자재는 카테고리를 바꾸면 크기도 그 종류의 기본값으로

- 무엇: 새 자재 등록 창에서 크기 칸을 직접 고치기 전까지는 카테고리를 바꾸면 크기가 표준 모형 기본값(`reconstructionDefaults`, 세면대는 설치 방식이 바닥이면 받침대형)으로 바뀐다. 타일로 돌아가면 600×600×9mm이고, 수전은 표준 모형이 없어 그대로 둔다. 기존 자재 수정과 크기를 입력한 뒤에는 바꾸지 않는다. 설치 방식은 바꾸지 않는다([자재 이미지](material-images.md)의 **제품 크기와 깊이**).
- e2e: `direction-photo-ai` 3개 통과(타일 9mm → 변기 400×750×680 → 받침대 세면대 600×800×480 → 가로를 입력한 뒤에는 카테고리를 바꿔도 그대로). 카테고리를 고르는 e2e 24개 파일 84개를 함께 돌려 77개 통과, 3개 건너뜀, 4개 실패였다.
  - `upload-read-error` 2개: Playwright 기본 브라우저(chromium_headless_shell)가 이 PC에 없어 시작하지 못함(환경).
  - `room-dimensions` "잘못된 치수…" 1개: 시험 안의 fetch가 "bad port"로 실패, 단독 재실행에서 통과.
  - `model-loading-progress` "사진으로 시작…" 1개: Before 다시 만들기가 "참고 사진의 형식과 크기 확인 중"에서 멈춤. 이 브랜치 5번 중 1번, origin/main 3번 중 2번 통과해 원래 불안정한 시험이다(자재 폼과 무관한 흐름).
- typecheck·eslint·Prettier(바꾼 코드 파일) 통과.

## 2026-10-13 — 자재 등록: 사진으로 방향 사진을 AI가 만들고 배경을 지워 방향 칸에 넣기

- 무엇: 자재 폼의 "AI로 방향 사진 만들기"(욕조·변기·세면대). 참고 사진 1~3장을 브라우저에서 배경 제거하고, 표준 모형을 등록 크기·10° 위에서 그린 가이드(image 0)와 함께 새 라우트 `POST /api/materials/direction-photo`가 klein 4B에 보낸다. 방향마다 후보 2장 중 고른 사진은 배경을 지우고 기준점을 잡아 방향 칸에 넣는다(대칭이면 오른쪽은 왼쪽 반전, 벽 제품은 뒤 없음, 첫 참고 사진은 대표 이미지로 쓸 수 있음, 자동 저장 없음). 고른 답: 1차 욕조·변기·세면대, 표준 모형 + 타원형 독립 욕조 옵션, 10°, 후보 2장, 대칭이면 반전, 바닥 제품만 뒤, 자유 입력 없음, 배경 제거는 AI 결과·참고 사진만, 로그인 회원·기존 한도 체계, 실제 시험 욕조 8회, 통과하면 푸시. 기존 "AI로 방향별 사진 만들기"(프롬프트 복사)는 이름을 "외부 AI용 프롬프트 복사"로 바꿨다. 방 화면의 사진 선택·시점·저장 스키마는 바꾸지 않았다([자재 이미지](material-images.md), [FLUX 변환](flux-export.md)의 **자재 방향 사진**, [결과](direction-photo-results-20261013.md)).
- 단위: 전체 244개 파일·3,549개 통과(이전 240개 파일·3,487개). 새 `direction-guide` 8개(카메라 방위·왼쪽은 앞이 화면 왼쪽·방이 그 이름의 사진을 정면에서 보는 모습과 같은 좌표, 크기 16px·496, 방 화면 축소율), `direction-photo-prompt` 14개(방향·카테고리 문장, 안 보이는 것, 같은 입력 같은 출력, 규격 거부 10가지), `direction-photo-plan` 12개(반전·뒤 규칙, 좌우 반전 픽셀, 뉴런 추정, 기준점 자동 계산, 한도면 중단·취소), `direction-photo-server` 28개(모델 입력, 필드·이미지 수·크기·형식·자유 문자열·중복 거부, 동일 출처·로그인·본문 한도, 402·429, 진단은 크기만, 페이지 요청). typecheck·eslint(바꾼 파일) 통과, Prettier(바꾼 코드 파일) 통과. `src/lib/reconstruction/templates.ts`는 원래 Prettier 형식이 아니어서 넣은 부분만 맞췄다. 문서에는 Prettier를 돌리지 않았다.
- 실제 WebGL 가이드 검사(`node tests/run-browser-test.mjs tests/direction-guide-browser.ts`, AI 호출 없음): 8가지 모양 × 4방향 32장, 크기·여백·바닥 제품 그림자 있음·벽 제품 없음, 왼쪽과 반전한 오른쪽의 윤곽이 같음. 1700×560×750 타원 욕조는 방 화면에서 정면 0.837(약 16% 작게), 짧은 끝 0.674(약 33%)다.
- e2e(기본 config, 모의 FLUX·배경 제거 대역): 새 `direction-photo-ai` 3개(카테고리·크기·사진 → 가이드 4장 → 만들기 6회(필드·규격·seed 확인) → 후보 선택 → 방향 칸 4개·기준점·대표 이미지 → 자재 등록 → 방에 놓고 AI 입력 시점의 네 방향에서 각 방향 사진(오른쪽은 반전)이 보임 / 크기 없음 안내·429와 402에서 남은 요청을 보내지 않음·취소·비대칭이면 8회·벽걸이 세면대는 뒤 없음·타일은 없음 / 게스트는 신규 자재 등록이 없고 로그인 없는 요청은 거절). 다시 돌린 것(모두 통과): direction-photo-prompts 1(이름 바꾼 안내), material-images 5, editor 10, room-viewer 7(1개는 원래 건너뜀), four-view-photos 1.
- 실제 AI(사용자 승인, 욕조 1개, 상한 8회, `tests/direction-photo-real/run.mjs`): klein 4B 8회, 모두 200, 9.2~20.5초, 약 750뉴런(추정). 연출 사진의 배경이 지워져 보내졌고, 정면·뒤 4장은 가이드를 따랐다. 짧은 끝은 4장 중 2장만 가이드 비율을 지켰다(시험은 4장 모두). 결과는 [결과](direction-photo-results-20261013.md) 3절에 있다. 개발 서버의 `wrangler.dev.jsonc`에 원격 AI 바인딩을 임시로 붙였다가 되돌렸고 커밋하지 않았다. 남아 있던 낡은 vinext 잠금 파일(`.vinext/dev/lock.json`, PID가 다른 프로그램으로 재사용됨)은 지우지 않고 옮겨 두었다.

## 2026-10-12 — 자재 등록 폼에서 방향별 "AI 이미지 생성 프롬프트" 복사

- 무엇: 자재 폼(관리자 자재 등록·수정, 편집기 신규 자재 등록)에 접히는 "AI로 방향별 사진 만들기"(4방향 탭·영어 프롬프트 글상자·복사·순서·확인 목록·권장 장수·주의 문구)와 사진 칸마다 "이 방향 프롬프트 복사", "지켜야 할 제품 특징(선택)" 입력(저장 안 함)을 넣었다. 앱은 AI를 부르지 않는다(AI 호출 0회). 방향 규칙·사진 선택 규칙·저장 스키마는 바꾸지 않았다.
- 프롬프트: `buildDirectionPhotoPrompt`(`src/lib/product-photo-prompt.ts`, 순수 함수). 정면·뒤는 가로 : 높이, 왼쪽·오른쪽은 깊이 : 높이 비율, 왼쪽은 앞이 사진의 LEFT, 오른쪽은 RIGHT, 바닥형·매립형은 약 10° 내려다보기, 벽걸이형은 가운데 높이에서 정면, 카테고리별 앞 정의, 정면이 아닌 방향은 정면 결과 참조. 카메라 각도는 방 화면 기본 카메라(높이 1,200mm, 약 5.3m, 시야각 50°)에서 계산한 바닥 제품 9~13°·벽 제품 ±5°에서 정했다([자재 이미지](material-images.md)).
- 단위: 새 `tests/product-photo-prompt.test.ts` 11개 통과(왼쪽/오른쪽 문장, 비율, 크기 없을 때, 바닥·벽 카메라, 특징, 정면 결과 참조, 카테고리 앞 정의와 기본 문장, 같은 입력 같은 출력, 벽 제품 뒤 안내, 권장 장수). 전체 240개 파일·3,487개 통과, typecheck·eslint·Prettier(코드 파일) 통과. 문서에는 Prettier를 돌리지 않았다.
- e2e: 새 `direction-photo-prompts` 1개(클립보드 권한을 주고 실제 복사 내용 확인: 정면은 3.0 : 1·10°·순백 배경, 왼쪽 LEFT·1.3 : 1, 오른쪽 RIGHT, 특징 입력 반영, 깊이를 비우면 안내와 비율 빠짐, 벽걸이 세면대의 뒤 안내와 정면 카메라, 사진 칸 버튼은 그 칸의 방향) 통과. 다시 돌린 것(기본 config, 모두 통과): material-images 5, editor 10, four-directions-cover 2, file-drop 6.

## 2026-10-08 — 제품 방향 4개(위·아래 없앰)와 대표 이미지

- 무엇: 방향 목록 `PRODUCT_DIRECTIONS`를 정면·왼쪽·오른쪽·뒤 4개로 줄였다(최대 4장). 위·아래로 저장돼 있던 사진은 `isRetiredDirection`으로 알아보고 방 화면·목록·속성 패널·자재 상세·공용 카탈로그 목록 어디에도 쓰지 않는다. 저장 데이터는 건드리지 않아(마이그레이션 없음) 사진 번호(`viewIndex`)가 밀리지 않고, 그 자재를 다시 저장하면 새 버전에서 빠진다(옛 프로젝트는 옛 버전 그대로). 위 사진을 고른 제품은 방 화면에서 정면(없으면 첫 방향) 사진으로 보이며 알리고, 방향 사진이 하나도 없으면 "방 화면에 쓸 방향 사진이 없어요. 정면 사진을 등록해 주세요"를 알리고 그리지 않는다.
- 대표 이미지: 제품만, 선택, 한 장, JPG·PNG·WebP 25MB 이하, 배경 제거·기준점 없음. 저장은 예전에 쓰던 `coverAssetId`를 다시 쓴다(새 열·마이그레이션·프로젝트 스키마 변경 없음). 한 곳의 도우미 `getMaterialImageAssetId`가 대표 → 정면 → 첫 방향 사진 순으로 고르고 목록·카탈로그·관리·사용 내역·공용 카탈로그가 같이 쓴다. 방 화면에는 쓰지 않는다. 등록 폼에 대표 이미지 올리기·지우기와 안내 문구 3개를 넣었다.
- 개발 DB(로컬 D1, 읽기만): 자재 버전 26개 중 위·아래 사진을 가진 것 0, 대표 값을 가진 것 0, 위·아래 사진을 고른 프로젝트 제품 0. 운영 DB는 조회·변경하지 않았다(미확인). 운영에서 대표 값이 남은 제품 자재가 있으면 그 그림이 대표로 보이기 시작하므로 `SELECT count(*) FROM d1_material_versions WHERE json_extract(payload_json,'$.coverAssetId') IS NOT NULL AND json_array_length(payload_json,'$.views')>0`로 먼저 센다.
- 단위: 239개 파일·3,476개 통과. 새·고친 테스트: `product-direction`(4개 이름, 옛 위·아래 이름은 retired), `material-images`(대표 우선·위·아래 건너뜀·번호 유지·저장 때 빠짐), `room-viewer-fixtures`(위 사진을 고른 제품은 정면으로, 위·아래뿐이면 오류 알림), `d1-catalog`(대표 노출·옛 위·아래는 목록에 안 나오고 배치 번호는 유지·쓰기 때 4개 이름만), `flux-photo-angle`. typecheck·eslint·Prettier 통과.
- e2e(기본 config, 모두 통과): 새 `four-directions-cover` 2개(선택 목록에 위·아래 없음·4장 제한·안내 문구·대표 이미지 올리고 지우면 목록 그림이 바뀜·옛 위·아래 사진이 있는 자재는 목록에 안 나오고 수정 저장하면 새 버전에서 빠지고 이전 버전은 그대로), material-images 5, four-view-photos 1, standard-model-switch 4, guest-workspace 14, room-viewer 7(1개는 원래 건너뜀), editor 10, flux-export 8, material-usage 5, flux-refine 2, room-fixtures 1, editor-four-view 1, editor-four-view-drag 1, file-drop 6. 고친 e2e: file-drop(5장 → 4장 제한), material-images(제품에는 대표 이미지 칸이 있고 타일에만 없음). upload-read-error는 이 PC에 Playwright 내장 브라우저가 없어 시작하지 못했고 Chrome 채널로 바꿔 돌리면 2개 통과한다(파일은 그대로).

## 2026-10-05 — 4방향 고정 시점(90° 간격)과 시점마다 맞는 사진을 2D로 보여 주기

- 문제: 제품이 방향별 평면 사진이 되어 자유롭게 도는 3D는 의미가 없었다. 위·옆에서 보면 사진 판이 선만 남았고, 옆 사진은 정면 폭으로 그려져 AI 변환이 거의 쓰지 못했으며(발자국이 다르다고 걸렀다), 오른쪽에서 본 그림에 "왼쪽 벽 쪽을 본다"고 쓰는 문구도 있었다.
- 만든 것(규칙은 [방 크기](room-dimensions.md)의 **네 방향 시점**, [FLUX 변환](flux-export.md)의 돌리기·제품 방향)
  - 시점 제한(`view-state.ts`의 `FOUR_DIRECTION_VIEWS`, `snapRoomView`, `snapFluxOrbit`): AI 입력 시점 선택기는 끌기·위에서/옆에서·↑↓를 없애고 왼쪽/오른쪽 90°·←→·정면으로만 남겼다. 공간 둘러보기는 위·아래 90° 버튼·방 안 시점을 숨기고 ↑↓ 키를 막았다. 저장된 시점이 네 방향이 아니면 열 때 가장 가까운 방향으로 연다(저장 데이터는 사람이 바꿀 때까지 그대로, 스키마 변경 없음). 편집기 가운데 3D 방 화면(`room-canvas-workspace.tsx`)도 위·아래 90° 버튼을 없애고(2026-10-05 마무리), 저장된 시점은 `snapRoomView`로 가까운 방향에 맞춰 그리되 사람이 돌리기 전에는 저장하지 않는다. 사진 시점 보기(source-photo)는 바꾸지 않았다. 되돌리는 방법: `FOUR_DIRECTION_VIEWS`(`view-state.ts`)를 `false`로 하면 공간 둘러보기의 위·아래 90° 버튼·방 안 시점·↑↓ 키, 편집기 가운데 3D 방 화면의 위·아래 90° 버튼, 시점 맞춤(`snapRoomView`·`snapFluxOrbit`)과 `turnFluxOrbit`의 위·옆 동작이 돌아온다. AI 입력 시점 선택기(`ai-view-picker.tsx`)의 끌기·위에서/옆에서 버튼·↑↓ 키는 코드를 지웠으므로 상수로는 돌아오지 않는다. 커밋 `df9880f`에서만 되살릴 수 있다(`git show df9880f:src/components/editor/ai-view-picker.tsx`).
  - 사진 선택(`choosePhotoForView`, `room-viewer/view-photo.ts`): 공간 둘러보기와 AI 입력이 같은 함수를 쓴다. 고른 사진 이름 `base`에서 시점 방위 θ를 뺀 이름의 사진(16칸 표를 단위 테스트로 고정), 없으면 가장 가까운 등록 사진(같은 거리면 고른 사진, 좌우 뒤집기 없음), 위·아래는 쓰지 않는다. 대체되면 해당 화면의 공간 둘러보기 알림과 AI 변환 창에 알린다.
  - 사진 판(`room-viewer/fixtures.ts`): 모든 판이 카메라를 보고(수직축 회전만), 크기는 정면·뒤=가로×높이, 왼쪽·오른쪽=깊이×높이(`photoPlaneSize`, 깊이가 없으면 가로로 그리고 알림). 접지·벽에 닿는 쪽·가운데 맞춤은 화면마다 다시 잡는다. `sameFootprint`·방위 25°·위아래 35° 규칙과 `exportAngles`의 효과는 없앴다(옵션은 호환용으로 남김).
  - AI 문구(`describeFixture`의 방위 인자, `facingPhrase`): 제품 방향을 카메라 기준 "the camera / the right side of the picture / the left side of the picture / away from the camera"로 쓰고 벽 이름은 쓰지 않는다.
- **확인**
  - 단위: 전체 vitest 239개 파일·3,467개 통과(이전 3,433개). 새 `four-direction-views`(가장 가까운 방향·카메라 방위(위·아래 포함)·저장된 임의 시점 스냅·사진 시점은 그대로·90° 순서), `flux-photo-angle`을 다시 씀(16칸 표·대체 규칙·위아래 제외·불러올 수 있는 사진만·알림 문구), `room-viewer-fixtures`(카메라를 향한 회전·접지 유지·옆 사진 깊이 크기·대체 알림), `flux-scene`·`flux-prompt`(네 시점 × 네 방향 문구, 벽 이름 없음), `flux-view`. typecheck(`npm run typecheck`)·eslint 통과, 바꾼 파일 Prettier 통과. `next-env.d.ts`는 되돌렸다.
  - e2e(기본 config, 모두 통과): flux-export 8개, room-viewer 7개(user01 실제 보정 보고서 테스트 1개는 `SJN_VIEWER_REAL_REPORT=1`일 때만 도는 건너뜀 테스트라 돌리지 않았다), 새 four-view-photos 1개(색이 다른 사진으로 오른쪽 사진을 고른 제품이 오른쪽 화면에서 정면 사진이 됨·없는 방향의 대체 알림을 AI 변환 창과 공간 둘러보기에서 확인), 그리고 editor·flux-refine·standard-model-switch·guest-workspace·material-images·room-fixtures 36개. 의도한 변경으로 깨진 기존 e2e는 새 규칙에 맞게 고쳤다: room-viewer의 위·아래 90°·방 안 시점 사용 부분(왼쪽/오른쪽으로, 방 안 시점 테스트는 "네 방향만" 테스트로 교체)과 flux-export의 끌기·위에서/옆에서·↑↓·터치 끌기 부분(끌어도 시점이 안 바뀜을 확인).
  - 실제 화면(AI 호출 없음, `tests/product-representation/`의 `capture-views.mjs`·`sheet-four-views.mjs`): 이전 시험의 제품 4종 방(Q1, 사진 2장씩)과 방향별 사진 4장짜리 시험 변기 3개(정면·오른쪽·왼쪽을 골라 놓음, `make-sides.mjs`·`register-sided.mjs`)를 넣은 방(S1)을 네 방향으로 캡처했다. 시점마다 표의 사진이 보이고(오른쪽 사진의 변기는 오른쪽 화면에서 정면 사진, 뒤 화면에서는 왼쪽 사진), 옆 사진이 깊이(640mm)만큼 넓게 그려지며(정면 370mm보다 넓다), 바닥 제품이 네 화면 모두 바닥에 닿고 벽 세면대는 벽에 붙어 있다. 사진이 모자란 욕조·세면대는 대체 사진과 알림이 나온다. 이미지: `test-results/product-representation/report/11-four-views-Q1.png`, `12-four-views-S1.png`.
  - **AI 변환(사용자 승인, FLUX 4·Gemma 4 상한, 모두 사용)**: S1을 지금 방식으로 정면·오른쪽에서 seed 2개씩 변환했다(`ai-run.mjs`, `AI_CAP_FLUX`·`AI_CAP_GEMMA`·`AI_LEDGER`로 상한 4/4, 장부 8줄). 방 윤곽·제품 위치·크기가 입력대로 유지됐고, 오른쪽 시점의 결과는 Gemma 확인이 모두 "배치한 제품 5개가 모두 보여요"였다. 정면 시점은 두 번 모두 "배치한 제품이 바뀌었을 수 있어요"로 나왔는데, Gemma 답(`ai/F1-front-s1·s2/지금_방식-정면-call2-answer.json`)을 보면 직접 그린 시험 변기 2개를 `present: no, seenAs: other`로 읽은 것이 원인이다(곰 변기는 "변기가 있음", 욕조는 첫 seed만 `no/other`). 이미지에서 AI는 직접 그린 변기를 거의 그대로 뒀고 눈에 띄게 바뀐 것은 곰 변기 실제 사진뿐이라, 이 경고는 그림이 변기답지 않은 시험 자료의 영향이 크고 이번 기능이 만든 문제로 볼 근거가 없다. 이미지: `13-ai-four-view-S1.png`. 개발 서버에 AI 바인딩이 없어 처음 한 번은 앱이 503으로 막아 모델을 부르지 않았다(`ledger-fourview-refused-attempt.jsonl`에만 남김, 청구 없음). 이후 `wrangler.dev.jsonc`에 원격 AI 바인딩을 임시로 붙여 돌렸다가 되돌렸고 커밋하지 않았다. 프로젝트 만들기의 1MB 업로드 한도(413) 때문에 `next.config.ts`의 `serverActions.bodySizeLimit`도 임시로 올렸다가 되돌렸다(커밋하지 않음).
- 알아 둘 점
  - 2D 편집기는 고른 사진을 등록한 가로로 그대로 그린다(이번에 바꾸지 않았다). 옆 사진을 고른 제품은 2D와 3D에서 폭이 다를 수 있다.
  - 면 이름(타일 면 문장, "on the back wall", 결과 확인의 벽 이름)은 방 기준 이름 그대로다. 정면 외 시점에서는 그림에서의 위치와 다를 수 있다.
  - 편집기 가운데 3D 방 화면(`RoomCanvasWorkspace`)도 네 방향으로 제한했다(마무리 작업: 위·아래 90° 버튼 제거, 저장된 시점은 가까운 방향으로 그리고 열기만으로는 저장하지 않음). 새 단위 테스트 1개와 e2e `editor-four-view` 1개로 확인했다. 네 시점 × 설치면(바닥·뒷벽·왼쪽 벽·오른쪽 벽) 16곳의 제품 선택·끌기는 e2e `editor-four-view-drag`로 확인했다. 맞은편 옆벽 제품(왼쪽 벽 제품을 오른쪽에서, 오른쪽 벽 제품을 왼쪽에서 볼 때)은 사진 판이 벽에 붙어 눌러도 벽이 잡혔으므로 그 방향일 때만 판을 벽에서 1mm 띄웠다(`seatProduct`의 `gap`, 단위 테스트 1개 추가). 벽을 옆에서 보거나 바닥을 수평 시선으로 보면 끌기가 민감하지만(옆에서 본 벽은 화면 1px이 약 20mm, 수평 시선의 바닥은 앞뒤로 더 큼) 제품은 포인터를 따라가다 면 끝에서 멈추므로 막지 않았다(`docs/four-view-results-20261005.md` 3-1).
  - 좌우 사진을 뒤집어 대신 쓰지 않으므로 사진이 한 장뿐인 제품은 어느 방향에서도 그 사진이다(방향마다 안내가 나온다).
  - `tests/*-browser.ts`(실제 브라우저 실험 도구)의 `exportAngles` 비교 스크립트는 돌리지 않았다. 옵션이 호환용으로 남아 있어 컴파일은 되지만 비교 결과의 뜻은 달라졌다.

## 2026-10-05 — 직접 등록한 제품에 "표준 모형으로 보기" 켜고 끄기(선택형, B2)

- 문제: 평면 사진 판은 위·옆에서 선만 남아 AI 변환 입력에서 제품이 사라지고 AI가 없던 물건을 그린다. 표준 모형은 모든 시점에서 입체였고 지금 방식 변환이 가장 안정적이었다([비교 결과](product-representation-results-20261004.md)). 그래서 제품마다 사용자가 켜고 끄게 했다(기본 꺼짐).
- 만든 것
  - 변환 함수(`src/lib/standard-model-view.ts`): `showAsStandardModel`(켜기), `showAsPhoto`(끄기), `brightHalfColor`·`readPhotoColor`(사진의 밝은 쪽 절반 평균색), `standardModelKind`·`isStandardModelOfPhoto`·`canShowAsStandardModel`. 변기·세면대·욕조만 켤 수 있고, 자재에 `reconstruction` 표시가 있는 사진 재구성 모형은 제외한다. 저장은 기존 `fixture.reconstruction` 필드뿐이라 **저장 스키마를 바꾸지 않았다**(R2가 `.strict()`를 이미 통과했다). 벽 제품은 `v`가 모형의 아래 가장자리를 가리키므로(`syncReconstructionHeight`) 켜면서 `v`를 사진의 가장 낮은 점이 걸린 높이로 바꾸고 끌 때 되돌리며, 모형의 투영이 덮어쓴 기준점은 자재의 사진에서 되돌린다.
  - 편집기(`inspector.tsx`, `standard-model-switch.tsx`): 제품 속성의 스위치와 옵션(색상, 변기 뚜껑 닫힘·열림·시트만, 세면대 형태 벽걸이·받침대, 그릇 모양 둥근·사각). 켜면 각도 썸네일을 숨기고 이유를 알리며(`viewIndex` 보존) 설치 면·배율·위치·잠금·복제·삭제는 그대로 된다. 설치 면을 바꾸면 모형 높이(바닥 0, 벽은 `v`)도 따라간다. 켜기·끄기는 각각 `st.change` 한 번이다. 켜기 안내: "표준 모형은 일반 모양이라 제품 생김새는 사라져요. 끄면 사진으로 돌아와요." Before 편집과 방이 없는 장면에는 스위치가 없다.
  - 빈 자리(`room-slot.ts` `fixtureSlotBox`): 켠 제품의 상자는 바닥은 모형의 가운데(90° 돌면 가로·깊이 교환), 벽은 아래 가장자리 기준이라 복제가 켠 채로 원본 옆 빈 자리에 놓인다.
  - AI 변환 기본값(`refineTargets`의 `fromPhoto`, `ai-export.tsx`의 `refineByDefault`): 켠 제품만 있는 방은 변환 창이 **지금 방식**으로 열리고, 사진 재구성이 만든 모형이 있으면 C 그대로다. 저장된 사용자 선택과 창에서 C 고르기는 그대로다. 근거는 [FLUX 변환](flux-export.md)에 적었다.
  - 게스트(`guest/session.ts`): 공용 자재를 켠 모형은 초안에 보관하고, 사진 재구성이 만든 모형은 여전히 거절한다.
- **옵션 기본값과 이유:** 변기 뚜껑 닫힘(뚜껑 없는 시트만 모형은 위에서 가운데가 회색 타원이라 AI가 검은 구멍으로 그렸다), 세면대는 자재가 벽 설치면 벽걸이·아니면 받침대에 둥근 그릇, 욕조는 기본 모형, 색은 사진의 밝은 쪽 절반 평균(전체 평균은 더 어둡다). 시험의 R2는 곰 변기를 시트만으로 했지만 이번 기본값은 닫힘이다.
- **AI 호출:** 없음(이 작업은 AI를 쓰지 않는다).
- **확인**
  - 단위: 새 `tests/standard-model-view.test.ts` 22개 — 켤 수 있는 분류와 재구성 모형 구분, 밝은 쪽 절반 색(정렬 기준과 1단계 안에서 일치), 켜기 값(분류별 종류·크기·색·뚜껑·바닥/벽 높이·방향 이름별 yaw·깊이/색 대체), 끄기가 사진 상태로 정확히 돌아오는지(편집기의 정규화를 거쳐 바닥 변기·벽 세면대·옮긴 모형), 켤 수 없는 경우, 모형 상자, `refineTargets`의 `fromPhoto`, 견적 불변. 전체 vitest 238개 파일·3,433개 통과, typecheck·eslint 통과.
  - e2e: 새 `e2e/standard-model-switch.spec.ts` 4개(켜면 모형·위치·자재·각도 사진 유지·3D 방 안내 변화·설치 면·배율·옵션·복제·잠금, 벽 세면대 끄면 정확히 복귀·실행 취소/다시 실행 한 번씩·저장 뒤 다시 열기, 켠 제품만 있을 때 변환 창이 지금 방식으로 열림과 C 선택, 욕조·모형 없는 분류에 스위치 없음)와 `guest-workspace` 새 1개(게스트 켜기·새로고침·금액 불변)를 더하고 기존 "Google 왕복" 테스트에 켠 제품을 넣어 계정 저장까지 확인했다. `flux-refine`는 그 테스트의 제품이 사진 자재에 모형을 붙인 것이라 이제 지금 방식으로 열리므로 열림 기본값과 C 선택으로 바꿨다. 기본 config로 editor·material-images·room-fixtures·flux-export 24개, guest-workspace·flux-refine 16개, 새 4개가 모두 통과했다.
  - **실제 화면**(AI 호출 없음, `build-project.mjs --model`·`--roundtrip`, `capture-views.mjs`, `compare-views.mjs`): 시험 때와 같은 방·제품 4종을 편집기에서 놓고 켠 방(R1m)은 시험의 R2와 AI 입력 시점 정면·오른쪽·위에서에서 평균 절대차 0.10·0.12·0.44/255로 같았고(차이는 기본값이 바뀐 곰 변기 뚜껑뿐), 켰다 끈 방(R1o)은 R1과 세 시점 모두 **0.000**(픽셀 동일)이며 저장된 제품 4개의 필드가 R1과 모두 같았다. 켠 방의 내보내기 변환 창은 지금 방식으로 열렸고 내보내기 이미지에 모형이 보인다. 이미지: `test-results/product-representation/report/10-compare-R1m-R2.png`, `views/`. 개발 서버에서 프로젝트를 만들 때 1MB 업로드 한도(413) 때문에 `next.config.ts`의 `serverActions.bodySizeLimit`을 임시로 올렸다가 되돌렸다(커밋하지 않음).
- 알아 둘 점
  - 켜면 벽 제품은 `v`가 바뀌고(세면대 0.55 → 0.666) 끄면 돌아온다. 켜 둔 채 `provenance.position`이 'user'로 붙는 것은 정규화의 부수 효과이고 끄면 함께 사라진다.
  - 켠 모형이 방보다 크면 바닥은 기존 모형처럼 방 안으로 맞춰지고(`fitReconstructionFootprint`) 끌 때 원래 위치로는 돌아오지 않는다(방에 들어가는 보통 경우는 정확히 돌아온다).
  - 사진 재구성이 만든 모형이 있는 방의 변환 창이 C로 열리는 것은 단위(`refineTargets`)로만 확인했고 e2e로는 만들지 못했다(재구성 모형의 자재는 프로젝트 자재라 e2e의 직접 등록 경로로 만들 수 없다).
  - 표준 모형의 모양 한계(곰 얼굴·스마트 변기 모양 없음, 욕조 안쪽이 평평한 회색)는 이번 범위가 아니다.
  - 돌린 e2e는 editor·material-images·room-fixtures·flux-export·guest-workspace·flux-refine와 새 spec(7개 파일 44개, 모두 통과)이다. 이번 변경과 닿지 않는 나머지 e2e 파일은 돌리지 않았다.

## 2026-10-04 — 제품을 벽에 놓을 때 맞는 각도를 자동으로 고르고, 같은 자리에 겹쳐 놓이지 않게 하기

- 문제: ① 벽 제품(예: 벽걸이 세면대)을 처음 놓으면 면과 상관없이 '정면' 사진이 먼저 골라져, 처음 만나는 벽(왼쪽 벽)에서 벽에서 튀어나온 모양으로 놓였다(경고와 [맞는 각도로 바꾸기]는 있지만 직접 눌러야 했다). ② 제품을 연달아 놓으면 늘 같은 자리(면 가로 50%·세로 55%)라서 욕조가 스마트 변기를 완전히 가렸다. 복제도 +4%만 옮겼다.
- 고친 것
  - 각도(`src/lib/material-images.ts` `getPlacementViewIndex`, `editor.tsx`): 배치 흐름을 **면 먼저, 각도 나중**으로 바꿨다. 그 면에 어울리는 이름의 사진이 있으면 그 사진으로 놓고, 없으면 예전 순서(정면 → 첫 사진)로 놓고 "‘오른쪽’ 각도 사진이 없어 ‘정면’ 사진으로 놓았어요."를 알린다(인스펙터의 "…자재 편집에서 방향별 사진을 추가하면…"과 같은 말을 되풀이하지 않도록 알림은 사실만 말한다). 바닥은 정면 우선 그대로, 교체는 이전 제품의 면을 따르고, 방이 없는 옛 2D 장면은 그대로다. 목록·자재 패널의 대표 사진 정책(`getPreferredProductViewIndex`)과 저장된 제품의 `viewIndex`는 건드리지 않았다.
  - 면을 바꿀 때(`inspector.tsx`): 지금 사진이 새 벽에 어울리지 않고 어울리는 사진이 있으면 면과 사진이 `st.change` 한 번에 바뀐다(실행 취소 한 번으로 함께 되돌아감). 앵커·보이는 영역·종횡비·높이를 다시 계산하는 일은 `changeFixtureView`와 같은 공통 함수(`src/lib/fixture-view.ts`의 `prepareFixtureView`·`applyFixtureView`)로 뺐다. 잠긴 제품·편집 중 초안·바닥으로 바꿀 때·표준 모형은 건드리지 않고, 직접 고른 각도는 면을 바꾸는 순간이 아니면 덮어쓰지 않는다. "각도를 ‘오른쪽’으로 바꿨어요."를 알린다.
  - 빈 자리(`src/lib/room-slot.ts` `findFreeSlot`): 같은 면의 제품(잠긴 제품 포함, 교체 중인 제품 제외)과 겹치지 않는 가장 가까운 자리를 고른다. 바닥은 가로×깊이(자재의 깊이, 표준 모형은 모형 깊이), 벽은 가로×높이, 둘 다 배율을 곱하고 기준점이 사진 안 어디인지에 따라 둘레에 놓는다. 50mm 격자·50mm 간격으로 기본 자리에서 가까운 순서로 훑어 상자가 면 안에 완전히 들어가는 첫 자리를 고르고, 없으면 기본 자리에 두고 "놓을 자리가 없어 겹쳐 놓았어요. 위치를 옮겨 주세요."를 알린다. 면 길이는 `roomFacePoint`로 구하므로 왼쪽 벽의 u 뒤집힘을 따로 다루지 않는다. 새 제품과 복제가 쓴다(고정 u/v와 +0.04는 없앴다).
  - 하지 않은 것: 끌어서 옮길 때의 겹침 방지·경고, 다른 면의 제품끼리의 겹침, 방이 없는 옛 2D 장면. 저장 스키마·방 viewer의 사진 전환·AI 변환 입력·방향 이름 규칙은 바꾸지 않았다.
- **AI 호출:** 없음.
- **확인**
  - 단위: 새 `tests/room-slot.test.ts` 14개(빈 면은 기본 자리, 한 개가 차지한 면은 옆·간격·면 안, 가장 가까운 자리, 변기·스마트 변기·욕조·변기 연달아, 가득 찬 면은 기본 자리와 crowded, 면보다 큰 제품은 crowded가 아님, 벽 가로×높이, 왼쪽 벽 u, 정사각이 아닌 방, 기준점 비대칭, 배율, 면별 장애물·잠긴 제품·교체 제외·깊이 출처), `tests/placement-view.test.ts` 7개(맞는 각도 있음/없음, 순서 무관, 바닥, 옛 이름, 대표 사진 정책 불변). 전체 vitest 237개 파일·3,411개 통과. `npm run typecheck`, `eslint .`, Prettier(LF로 본 내용 기준) 통과.
  - e2e(`e2e/editor.spec.ts`): 새 5개 — 벽 제품이 놓일 때 '오른쪽' 각도·경고 없음, '오른쪽' 사진이 없으면 정면+알림+인스펙터 경고 한 번, 바닥 제품 세 개가 겹치지 않음(면 안·50mm 간격), 설치 면 변경 시 각도 전환과 실행 취소/다시 실행 한 번, 복제가 원본 위가 아님. 기존 "각도 이름이 방향을 정한다"는 자동 전환 때문에 `왼쪽 벽에 정면 사진`이 처음부터 생기지 않으므로 직접 고른 불일치(썸네일)로 경고·[맞는 각도로 바꾸기]를 확인하도록 순서를 바꿨다(경고·버튼 확인은 그대로 있다). 확인용 `registerMaterial`이 설치 방식·깊이를 채우도록 고쳤다. 편집기·게스트·공간·타일·시안·견적 등 11개 파일 52개 중 51개 통과, 1개(`room-dimensions` "직접 입력한 면적…", `fetch failed`)는 한 번 실패했고 다시 돌리면 통과했다.
  - **실제 화면**(개발 서버·관리자 세션·로컬 D1, 방향별 사진 4장씩 있는 제품 4종 = 로컬에 있던 옛 360° 자재의 저장 캡처): 곰 변기 → 스마트 변기 → 사각 욕조 → 벽걸이 세면대 순으로 놓았다. 곰 변기는 바닥 (50%, 55%), 스마트 변기는 (31%, 55%)로 곰 변기 옆에, 욕조는 둘 뒤쪽 (50%, 22%)에, 세면대는 왼쪽 벽에서 '오른쪽' 각도(방 안쪽을 봄)로 놓였고 경고는 한 번도 뜨지 않았다. 3D 방(After)의 정면·왼쪽·위와 내보내기 창의 AI 입력 시점에서 네 제품이 모두 보이고 서로 가리지 않는다(욕조가 변기 뒤에 있어 정면에서는 변기가 욕조의 일부를 가리는 것은 원근 때문이다). 이미지: `test-results/placement-angle-slot/`. 개발 서버의 1MB 업로드 한도(413) 때문에 `next.config.ts`의 `serverActions.bodySizeLimit`을 임시로 올렸다가 되돌렸다(커밋하지 않음).
- 알아 둘 점
  - 2D 편집기는 제품을 놓은 순서대로 겹쳐 그려서(깊이로 정렬하지 않음) 뒤쪽에 놓인 욕조가 나중에 놓였다면 앞쪽 변기 위에 그려진다. 3D 방과 내보내기 입력은 깊이로 가려지므로 맞다. 이번 작업 범위가 아니라 바꾸지 않았다.
  - 빈 자리는 처음 놓을 때와 복제에만 적용한다. 면을 바꾸거나 끌어서 옮길 때 겹침은 따지지 않는다. 벽 제품의 상자는 방 안으로 튀어나오는 정도가 아니라 벽면에 투영한 가로×높이로 잰다.
  - 자재의 깊이를 모르면(0) 가로의 절반으로 어림한다.

## 2026-10-04 — 360° 입체화(TripoSR) 기능 전부 제거

아래 2026-10-01~10-04의 360°·입체 제품 항목은 그때의 기록이다. 그 코드와 테스트, 문서는 이 항목에서 지웠다(마지막 코드: 커밋 `0fe8748`, 상세: [제거 기록](product3d-removal.md)).

- 이유: 한 장 사진으로 만든 3D(TripoSR)의 품질이 한계라서(뭉툭한 점토 모양, 보이지 않는 면은 추측) 쓰지 않기로 했다. 제품 이미지는 방향별 사진을 직접 등록한다.
- 한 것
  - 자재 폼의 입체화·각도 편집 버튼과 편집기, 3D 방의 메시 분기, `src/lib/product3d/` 전체(32개), 360° 전용 테스트·설정·라이선스 파일·문서를 지웠다. 지운 파일 89개, 고친 파일 40여 개(약 −22,300줄 / +500줄).
  - 옛 360° 자재가 깨지지 않게 읽기 호환만 남겼다: `views[].product3d` 타입·스키마(`.strict()` 그대로), `product-mesh` 자산 종류와 참조 보호. 옛 3D 각도는 저장된 캡처 PNG를 평면 사진으로 보여 준다. 메시는 열지 않고, 새 메시 업로드는 거절한다.
  - 실험 C(제품별 다듬기)의 대상은 표준 모형만이다(옛 360° 자재는 평면 사진이라 다듬지 않는다).
  - 운영 D1·R2 데이터는 바꾸지 않았다. 정리 방법만 [제거 기록](product3d-removal.md)에 적었다.
- **AI 호출:** 없음(유료 AI·모델 추론 0회).
- **확인**
  - 단위: 전체 vitest 235개 파일·3,390개 통과. `npm run typecheck`, `eslint .`, Prettier(LF로 본 내용 기준) 통과.
  - 빌드: `next build`, `vinext build` 통과. 빌드 결과에서 `triposr`·`dcharlot65`·`sjn-multiview`·`sjn-product3d`·`ProductRenderer`·"360° 입체화"·"각도 편집" 문자열이 0개다. 남은 `product3d`는 읽기 호환 스키마의 필드와 `ai-product3d` 값뿐이다.
  - e2e(`playwright.config.ts`): 관련 14개 파일 실행에서 52개 통과, 1개 건너뜀, 3개 실패. 실패 중 `upload-read-error` 2개는 이 PC에 Playwright의 headless chromium이 설치돼 있지 않아 브라우저가 뜨지 않았고, `model-loading-progress`의 '사진으로 시작'(DeepLab 다시 분석 작업 수)은 다시 돌려도 실패한다. 둘 다 360° 쪽 코드와 무관한 부분이지만 제거 전 코드에서 같은 실패인지는 확인하지 못했다. 새로 바꾼 `flux-refine`·`material-images`·`room-viewer`·`flux-export`·`editor`·`catalog-selection-completion`은 모두 통과했다.
  - **옛 자재 실제 확인**(로컬 D1에 남아 있던 옛 360° 자재, 개발 서버·관리자 세션, 오류 0): 자재 목록·상세(정면·오른쪽·왼쪽·뒤 4방향이 모두 저장된 평면 캡처로 보임)·수정 폼(입체화·360° 버튼이나 문구 없음, 방향별 사진 4장, "AI 배경 제거 테스트"와 "제외"만 있음)이 열리고, 옛 3D 제품(사각 욕조·스마트 변기·벽걸이 세면대)이 놓인 프로젝트가 편집기와 3D 방(정면·오른쪽 옆·위)에서 평면 사진으로 오류 없이 보이며 옆에서는 방향별 사진이 바뀐다. 이미지: `test-results/product3d-removal/`.
  - 서버: `tests/d1-storage.test.ts`의 새 테스트가 새 메시 업로드 거절(400)과, 옛 메시 자산 행이 있는 상태에서 `product3d` 참조가 든 자재 저장(200)·다시 읽기·참조 검사를 확인한다.
  - 방향 규칙: `tests/room-viewer-fixtures.test.ts`·`tests/product-direction.test.ts`가 이름×벽 규칙(오른쪽 사진은 왼쪽 벽에서 방 안쪽을 봄 등)을 평면 사진으로 계속 확인한다.
- 알아 둘 점
  - 정면에서 보면 제품 사진이 평면(카드 한 장)이라 옆·위에서 돌려 보면 얇게 보인다. 이는 360° 입체화를 쓰기 전과 같다.
  - 사진 재현 도구(`tests/flux-refine-browser.ts`, `tests/flux-product-crops-browser.ts`)는 3D 제품의 클로즈업으로 기록한 실제 AI 결과 12장에 의존해 같은 것을 평면 사진·표준 모형으로 재현할 수 없어 지웠다(새 AI 호출이 필요). 합성·정렬·서버 계약은 단위 테스트가 확인한다.
  - 지난 항목들이 가리키는 `docs/product3d-editor.md` 등은 삭제됐다. 이 저장소 기록(git)에서 `0fe8748`로 볼 수 있다.

## 2026-10-04 — 입체화가 끝나면 정면도 자동으로 3D로 저장하고, 첫 화면을 그 각도의 방향에 맞추기

- 문제: ① 입체화가 끝나도 폼의 정면이 원본 2D 사진 그대로라서 "선택한 각도 수정"을 따로 눌러야 3D가 됐다(왼쪽·오른쪽만 추가하고 저장하면 3D 방에서 정면이 종이처럼 얇고 AI 변환 입력도 납작한 사진). ② 입체화 직후 첫 화면에 "왼쪽 이름과 방향이 달라요"와 "사진 방향에서 약 40° 돌아가 있어요" 경고가 동시에 떴다(다음 이름 기본값이 왼쪽이라서).
- 고친 것
  - 자동 저장(`src/lib/product3d/auto-save.ts`, `product3d-editor.tsx`, `product3d-viewport.tsx`): 입체화를 시작한 각도가 사진 그대로인 각도면 뷰어가 열리고 윤곽 수평 보정이 끝난 뒤(`onReady`) 그 이름의 방향으로 돌려 "선택한 각도 수정"과 같은 경로로 저장한다. 이미 3D인 각도·권한 없음·이름이 목록에 없음·창을 닫음·사진이 바뀜은 저장하지 않고, 실패하면 결과를 유지하고 다시 시도하지 않는다. 저장 뒤에도 편집기는 방금 만든 모델을 그대로 이어 쓴다(저장본을 다시 읽으면 수평 안내·크기 확인 질문·앞쪽 방향 안내가 사라졌다).
  - 첫 화면: 새 모델이 입체화한 각도의 방향으로 열린다(`openingPose`). 이름 불일치 경고는 사용자가 이름을 고르거나 제품을 1° 넘게 돌린 뒤에만 뜨고, 그 전에는 안내가 보인다. 이름도 자세도 건드리지 않고 "이 각도 추가"를 누르면 제안된 이름의 방향으로 돌려 저장한다. 40° 안내는 "‘정면’ 모습은 사진에 없던 면이라 AI가 추측해요(…). 정면에서 찍은 사진을 쓰면 더 정확해요"로 다듬었다.
- **AI 호출:** 유료 서비스 호출은 없다. 브라우저에서 TripoSR(WebGPU) 추론을 7회 했다(곰 변기 3회: 업로드 한도 413 실패 1·스크립트 대기 오류 1·성공 1, 스마트 변기·욕조·세면대 각 1회, 세면대 스크립트 재확인 1회).
- **확인**
  - 단위: `tests/product3d-auto-save.test.ts` 16개(저장 대상 조건표, 이름이 정하는 첫 자세 4방향과 기울어진·돌아간 모델, 수평 보정 뒤 다시 맞춤, 제품을 돌렸는지 읽기, 이름을 고르지 않은 추가). 전체 vitest 257개 파일·3,656개 통과, typecheck·`eslint .`·Prettier(LF로 본 내용 기준) 통과.
  - e2e(`playwright.product3d.config.ts`): 전체 30개(자재 이미지 5 + 360° 25) 중 29개 통과, 1개는 옵트인 실제 AI라 건너뜀(기준선은 20개 중 19개 통과·1개 건너뜀). 마지막에 자동 저장 표시 시점을 고친 뒤 관련 10개를 다시 돌려 모두 통과. 새 테스트 5개: 입체화가 끝나면 클릭 없이 정면이 3D로 저장되고 첫 화면에 경고가 없고 안내가 보임(저장된 정면 0°±2°·고도 10°, 추가한 왼쪽은 −90°로 저장), 이름을 고르거나 제품을 돌리면 경고가 뜸, 이미 3D인 각도를 다시 입체화해도 덮어쓰지 않고 안내, 입체화 도중 창을 닫으면 늦게 온 결과를 저장하지 않음, 자동 저장 실패 시 결과 유지·다시 시도 없음·직접 저장 가능. 기존 테스트는 입체화 뒤 자동 저장을 기다리도록 헬퍼(`reconstruct`)를 고쳤고, 저장 용량 실패 테스트는 자동 저장 뒤의 사진을 기준으로 읽도록 고쳤다.
  - **실제 4종**(`tests/product3d-auto-save-real-browser.ts`, 실제 편집기·실제 TripoSR WebGPU·로컬 D1): 곰 변기·스마트 변기·사각 욕조·벽걸이 세면대 모두 클릭 없이 정면이 3D로 저장됐고(입체화 시작부터 24~27초) 저장된 정면은 0°·고도 10°, 첫 화면에 이름 불일치 경고 0·안내 1, 추가한 오른쪽·왼쪽·뒤는 +90°·−90°·180°·고도 10°로 저장, 자재 등록 4종 모두 완료. 40° 안내는 곰 변기(약 40°)·스마트 변기(48°)에서만 떴다.
  - **조사**(바꾸지 않음, `tests/product3d-front-compare-browser.ts`, 이미지 `test-results/product3d-front-compare/`): 사진을 찍은 쪽과 정면의 각도 차 곰 39.4°·스마트 변기 48.0°·욕조 33.1°·세면대 0.0°. 정면에서만 보면 평면 사진이 3D 정면보다 자연스러웠지만(곰 변기·스마트 변기·욕조), 평면 사진은 방을 옆·위에서 보면 종이처럼 얇다. 상세는 360° 제품 각도 편집 문서(삭제됨, [제거 기록](product3d-removal.md)).
- 알아 둘 점
  - 개발 서버는 1MB 넘는 업로드를 413으로 막아(vinext `serverActions.bodySizeLimit`) 실제 저장 확인 때만 `next.config.ts`를 임시로 바꿨고 끝나고 되돌렸다(커밋하지 않음). 한도를 올리지 않으면 자동 저장이 413으로 실패하고 "자동 저장하지 못했어요 … 직접 저장할 수 있어요"가 뜨는 것까지 실제로 확인했다. 운영에서도 그런지는 확인하지 못했다.
  - 자동 저장으로 정면이 3D가 된 뒤 사진 그대로로 되돌리는 버튼은 없다(자재 폼 "취소"로 초안을 버릴 수 있다). 대각선에서 찍은 제품의 3D 정면은 거칠다.
  - 자동 저장은 자재 폼 초안에만 반영하고 자재 저장이 확정이다. 입체화 모델·맞춤·사진 색·광택 계산은 바꾸지 않았다.

## 2026-10-04 — AI 변환 결과의 벽·바닥 밝기까지 원본 자재에 맞추기

- 문제: 모델이 어두운 타일을 밝게 그려도(숯색 벽 L* 34 → 62–73) 되돌리지 않았고, 경고도 없이 "벽·바닥 색을 원래 자재 색에 맞췄어요"라고 했다. 남아 있는 실제 결과 20장(숯색 방 4, 방 안 3D·2D 8, 합성 비교 8)은 어두운 벽 결과 모두에서 +23–+44였다.
- 고친 것
  - 밝기 보정(`color.ts`): 면 평균 L*가 렌더와 ±8 안이면 모델 그대로, 넘는 부분의 90%를 되돌림(상한 50). 기존 규칙(밝은 타일이 어두워지면 절반, 최대 10)은 포함(큰 쪽). 되돌리는 방식은 L* 덧셈·선형 밝기 곱·감마를 같은 면에서 비교해 L* 덧셈으로 정함.
  - 경고·문구(`color.ts`, `notices.ts`, `ai-export.tsx`): `FaceChange.lightnessDelta`, 면 평균 L*가 20 넘게 달라지면 경고, `ColorReview.unmatched`(보정 뒤에도 14 넘게 다른 면), 밝기를 되돌렸다/밝기는 원본과 달라요 문구, 변환 창 안내 문구.
  - 설비 둘레 후광 방지: 합성 방식은 설비 아래의 빈 방도 보정(`underFixtures`), 블러는 보정된 화소만 평균, 밝기 페이드 4px.
- **AI 호출:** 0회(저장된 결과·합성 입력만).
- **확인**
  - 전체 vitest 256개 파일·3,640개 통과(새 테스트: `flux-color.test.ts`에 밝기 규칙·경고 기준(실측 L*)·숯색 +46 복원·설비 불변·설비 아래 보정·잔차 보고, `flux-notices.test.ts`에 밝기 문구 3개; 밝은 타일 테스트는 새 규칙에 맞게 이름과 기대값을 고침). typecheck, `eslint .`, Prettier(LF로 본 내용 기준) 통과.
  - e2e `flux-export` 8개(새 테스트 1개: 모델이 벽을 훨씬 어둡게 그린 결과 → 보정본 기본·"훨씬 어둡게 …되돌렸어요", 원본 색 보기에서 밝기 경고)·`flux-refine` 2개 통과.
  - 오프라인 20장(`tests/flux-lightness-offline.ts`): 어두운 벽 결과 13장은 경고가 뜨고 보정 뒤 면 평균 밝기 차 4.5–11.8(이전 4.5–43.9), 흰 벽 4장·2D 2장·구도 변경 1장은 경고 없음, 보정 뒤 색 변화 변동 최대 ΔE 0.25, 설비·유리·면 밖 화소 변경 0, 숯색 방 방식별 뒷벽 L* 61.5–72.8 → 43.9–45.0(렌더 34). 자세한 표는 [밝기 맞추기 결과](flux-material-color-results-20261004.md).
- 알아 둘 점
  - 원래 열 장(2026-09-25 여섯, 3단계 네 장)은 이 컴퓨터에 없어 남은 실제 결과 20장으로 대신했다. 석재풍 벽의 "경고 없음"은 실측 Lab 값 단위 테스트로 고정했고 기준 20과 1.4 차이다.
  - 보정 뒤에도 렌더보다 +10쯤 밝게 남는다(숯색 근처). 지금 방식은 설비를 모델이 다시 그려 설비 둘레에 옅은 밝은 번짐이 남을 수 있다. 숯색 방 입력은 스크린샷에서 그린 근사 마스크다.
  - 프롬프트에 "어두운 타일을 밝게 하지 마" 한 줄을 더하는 방안은 유료 호출이 필요해 하지 않았다.

## 2026-10-03 (이어서) — 실험 C: 겹침 기준 0.90, 기본값 C, 작은 무늬 추가 시험

- 사용자 결정: 윤곽 겹침 기준을 **0.90**으로 올리고, **실험 C를 기본값**으로 하고, 작은 무늬 추가 시험을 한도 없이 승인했다.
- 기준 0.90(`REFINE_MIN_IOU`): 0단계의 실제 결과 12장은 실제 브라우저 확인(`tests/flux-refine-browser.ts --gpu`)에서 **10장이 쓰이고 2장이 3D 렌더로 되돌려진다**(곰 (ii) 424242와 욕조 (ii) 424242, 모두 "윤곽 겹침 89%").
- 기본값: 방에 C가 다듬을 수 있는 제품(저장된 입체 제품·표준 모형)이 있으면 변환 창이 C로 열린다. 없으면 C는 실험 A와 같으므로 지금 방식으로 열린다. 지금 방식도 `sjn:flux-composite`에 값으로 기억해(이전에는 값을 지웠다) 지금 방식을 고른 사람은 다음에도 지금 방식이다. 아무것도 고르지 않았던 브라우저는 새 기본을 따른다. e2e(`flux-refine`)가 기본 C, 지금 방식 선택의 기억, 다시 C 선택의 기억을 확인한다. 기존 `flux-export` e2e(제품이 평면 사진뿐이거나 없는 프로젝트)는 지금 방식으로 열려 그대로 통과한다.
- 작은 무늬 추가 시험(실제 호출 성공 48회, 제공자 시간 초과로 실패한 시도 26번을 다시 보냄, 성공 호출 기준 약 6,100뉴런 추정): 프롬프트에 사진의 무늬를 같은 자리에 그대로 그리라는 문장을 더하면 곰 얼굴이 4/4로 살았고 세 제품 모두 겹침이 조금씩 높아졌다(0.908→0.922, 0.927→0.943, 0.887→0.903). 출력 3배는 곰에서만 좋고 스마트 변기(0/4)·욕조(1/4)에서 모양이 틀어져 쓰지 않았다. 여백 4%는 나아지지 않았다. 모델은 같은 입력·seed로도 결과가 달라 표본이 작은 비율은 확률로 읽어야 한다. 상세와 표는 [결과](flux-product-refine-results-20261003.md)의 "작은 무늬 추가 시험".
- 알아 둘 점: 무늬 문장을 넣어도 (ii)의 3~4/12는 겹침 0.90에 못 미쳐 3D 렌더로 되돌려진다. 기본값을 바꿨으므로 제품이 있는 프로젝트의 변환은 이제 호출이 N+1회(제품 N + 방 1)이고 처음 한 번 윤곽 모델(약 98MB)을 받는다.

## 2026-10-03 — 내보내기 "AI로 현장 사진처럼": 제품별 다듬기(실험 C)

- 문제: 방 전체를 한 장으로 변환하면 496px 입력에서 변기가 20~30px라 AI가 디테일을 그릴 픽셀이 없고, 어느 방식이든 3D 렌더의 거친 질감과 낮은 해상도가 결과에 남는다(`docs/flux-export.md` "제품 정보 전달").
- 방법: 방은 빈 채로 AI에 한 번, 제품은 같은 카메라에서 하나씩 크게 잘라 따로 AI로 다듬은 뒤 컷아웃을 3D 제품의 접지점·높이에 세워 제자리에 올린다. 변환 창의 "변환 방식"에 **실험 C · 제품별 다듬기**를 더했다(기본값은 지금 방식 그대로). 규칙과 계약은 [FLUX 변환](flux-export.md)의 "실험: 제품별 다듬기", 실험은 [제품별 다듬기 결과](flux-product-refine-results-20261003.md)에 있다.
- **0단계 실험(사용자 승인 12회)**: 곰 변기·스마트 변기·욕조 × (i) 크롭만·(ii) 크롭+제품 사진 × seed 2개, 모두 200, 호출당 5.6~~10.1초(중앙값 8.1초), 약 1,140뉴런(공식 요금표 기준 추정, 응답에서 잰 값은 아님). 윤곽 겹침은 (i) 0.957~~0.981, (ii) 0.858~~0.967. 질감은 사진처럼 좋아지고 방향은 유지됐지만, 곰 얼굴 같은 작은 무늬는 불안정했고(눈·코·입이 모두 산 것은 6장 중 1장), 사진을 주면 모양이 흔들렸고(0.86~~0.89 세 장), 속이 막힌 3D 욕조에는 AI가 속을 팠다.
- **1단계에서 만든 것**
  - 서버: `POST /api/export/photoreal/product`(`product-server.ts`, `product-prompt.ts`). 필드 `image`·`seed`·`product`와 선택 `reference`만, enum·숫자·색만, 프롬프트는 서버가 조립. 방 라우트의 모델 호출은 공용 함수로 뺐고 방 라우트의 필드 제한은 그대로다(기존 26개 테스트 통과).
  - 클라이언트: `refine.ts`(모델 입력, 접지점·높이로 세운 겹침, 합성), `refine-run.ts`(동시 2개·컷아웃 직렬·한도 소진 시 중단·제품별 되돌림·취소), `scene.ts`(`refineTargets`), `renderer.ts`(`exportProductCrops`), `notices.ts`, `ai-export.tsx`(방식 선택·호출 수와 뉴런 안내·진행 n/N·취소·되돌린 제품 알림), `editor.tsx`(크롭·참조 사진 준비).
  - 안전장치: 제품마다 독립. 요청 실패·컷아웃 실패·결과 없음·높이 0.7~1.4배 밖·겹침 0.85 미만이면 그 제품만 3D 렌더로 두고 이유를 알린다. 한도 소진·로그인 거부는 나머지 요청을 멈춘다. 자동 재시도 없음.
- **확인**
  - 전체 vitest 256개 파일·3,631개 테스트 통과. 새 테스트: `flux-refine.test.ts`(23개: 모델 입력 격자, 이동·확대한 결과의 정렬, 높이·모양이 다른 결과 거절, 크롭 창→화면 좌표, 가장자리 흰색 걷기, 혼자 선 제품만 바꾸기·겹침·되돌린 제품 유지, 밝기 방향, 실행 순서·동시 수·한도 중단·취소, composeFluxResult 전체), `flux-product-server.test.ts`(28개: 모델 입력 필드·프롬프트·크기, 거부 사례, 출처·로그인·본문 크기·바인딩, 한도 재시도 없음, 진단에 프롬프트·이미지 없음, 방 라우트가 제품 필드를 거부), `flux-product-prompt.test.ts`(5개). 기존 `flux-*.test.ts`·`flux-export.test.ts`(26개)는 그대로 통과.
  - typecheck, `eslint .`(경고 없음), Prettier(작업 파일의 CRLF를 LF로 본 내용 기준), `next build`(라우트 `/api/export/photoreal/product` 포함), `vinext build` 통과.
  - e2e `flux-export`(7개, 방식 선택 4개·평면 제품 사진뿐일 때 "다듬을 제품이 없어요"·요청 0), `flux-refine`(2개: 저장된 실제 입체 변기를 방에 놓고 호출 수 안내·진행 표시·제품 요청 1회(필드 `image`·`product`·`reference`·`seed`)·방 요청은 빈 방 1회·결과에 다듬은 제품·한도 오류로 그 제품만 3D 렌더로 되돌림·390px 넘침 없음, 취소 후 더 보내지 않음), `editor`, `room-viewer`: 22개 중 21개 통과, 1개 건너뜀(기존 건너뜀). 모델은 모의 응답, 윤곽 모델은 대역이라 실제 AI와 모델 다운로드는 없다.
  - 실제 브라우저(`tests/flux-refine-browser.ts --gpu`, 실제 WebGL 방 렌더·실제 BiRefNet·실제 합성, 모델 답은 0단계의 실제 결과 12장): 접지점·높이로 세운 겹침 0.891~~0.982(세우기 전 0.861~~0.982)로 **12장 모두 기준 0.85를 넘어 3D 렌더로 되돌려진 제품은 0장**이다. 기준을 0.90으로 올리면 2장(곰 변기 (ii) 424242 0.892, 욕조 (ii) 424242 0.891)이 되돌려진다. 방에 올린 합성은 `test-results/flux-product-refine/composite/sheet-all.png`에서 다듬은 제품이 3D 제품의 그림자와 접촉 음영 위에 앉는다. 크롭 자체(`tests/flux-product-crops-browser.ts`)는 모서리가 순백이고 실루엣이 좁힌 창에서 예상한 곳(오차 4px)에 있다. 윤곽 모델 자체의 오차는 3D 크롭 컷아웃 대 3D 실루엣 IoU 0.998로 무시할 수 있다.
  - **AI 호출:** 1단계 확인에서 새 실제 AI 호출은 0회다(0단계 12회가 전부).
- 알아 둘 점
  - 되돌린 제품 비율은 0단계의 3개 제품·12장 기준이다. 표본이 작고 seed에 따라 다르다. 세면대·나무 수납장은 저장소에 입체가 없어 시험하지 못했다.
  - 방을 AI가 다시 그린 결과와 다듬은 제품이 어울리는지는 실제 호출 없이 확인하지 못했다(위 합성은 방의 답을 빈 방 렌더 자체로 둔 것이다). 실제 방과의 확인은 사용자가 변환 창에서 한다.
  - 처음 한 번은 윤곽 모델(약 98MB)을 받는다. 호출은 지금 방식의 N+1배다. 겹친 제품은 그 부분이 3D 렌더다. 평면 제품 사진·유리·문·창·거울은 다듬지 않는다.
  - 가장자리에 흰 점이 드문드문 남는 곳이 있다(컷아웃 경계의 흰색 걷기가 완전하지 않다).

## 2026-10-03 — 입체 제품이 찰흙처럼 보이던 문제: 원본 사진 색 입히기와 도기 광택

- 증상: 곰 얼굴 일체형 변기를 360° 입체화하면 얼굴 무늬가 없고 귀가 접힌 판 같은 회색의 매끈한 찰흙처럼 보인다(`test-results/diag/cat-toilet/user-result-side-a.png`, `-b.png`). 사용자 사진은 `cat-toilet-source-500.png`(500×500).
- 원인(직접 확인)
  - 색: 입체 형상의 정점 색은 TripoSR가 예측한 값이고 정점은 16만 개쯤이라, 얼굴의 가는 선·눈·입이 점으로 흐려진다. `혼합`도 이 색에서 디테일을 뽑는다. 원본 사진이 훨씬 선명하다.
  - 재질: 조명을 받는 모드의 재질은 거칠기 0.55(에디터)·0.5(3D 방)에 반사가 없는 회색이다. 이전 실험(`test-results/diag/gloss-ab*.png`)에서 환경 반사를 더하면 하얗게 날아갔다.
- 바꾼 것
  - **사진 색 입히기**(`photo-camera.ts`, `photo-color.ts`, `photo-refine.ts`, `painted.ts`, `input-cutout.ts`, `shading.ts`, `mixed-color.ts`, `surface.ts`, `surface-worker.ts`): 입력 사진을 모델이 본 512 그림에 놓은 그대로 두고, 컷아웃과 형상 윤곽의 겹침(IoU)으로 사진 카메라를 찾아(TripoSR의 정해진 값을 가정하지 않음) 카메라에 보이는 정점에 사진 색을 직접 입힌다. 깊이 비교로 가려진 곳을 거르고 가장자리 2~5px는 쓰지 않는다. `원본 색`과 `혼합`의 보이는 영역에 쓰고(`혼합`은 기본색은 그대로, 디테일 비율만 사진에서), `조명 보정`은 그대로다. 겹침 0.85 미만이면 적용하지 않는다.
  - **도기 광택**(`glaze.ts`, `renderer.ts`, `fixtures.ts`): 도기 분류(변기·세면대·욕조)만 유약 재질(거칠기 0.25~0.35, 얇은 코팅, 약한 환경 반사)로 그린다. 밝기를 다시 맞췄다. `광택 없음/약하게/보통`.
  - 편집기 **사진 색 입히기**·**도기 광택** 항목, 선택 필드 `product3d.photoCamera`·`product3d.gloss`(옛 저장본은 그대로).
  - `albedo.ts`와 보기 모드의 기본 동작, 형상 맞추기·각도 이름 규칙은 건드리지 않았다.
- 측정 A(`tests/product3d-photo-metrics.ts`는 Node, `tests/product3d-photo-browser.ts`는 실제 WebGL·Worker·캔버스 디코드; 곰 변기 3종과 기존 8종의 저장 형상과 컷아웃 사진, 새 AI 실행 없음). 색 오차는 맞춘 카메라에서 형상을 그려 컷아웃과 비교한 평균(0~255, 윤곽 안), 강한 경계는 사진 기울기가 큰 화소(선·윤곽)만이다.

  | 제품                                          | 윤곽 겹침 | 카메라 방위·고도·거리·초점 | 색 오차 평균 모델→사진 | 강한 경계 오차 모델→정점 샘플링→분할 | 늘어난 정점  | 입히는 시간(Worker) |
  | --------------------------------------------- | --------- | -------------------------- | ---------------------- | ------------------------------------ | ------------ | ------------------- |
  | 곰 변기 500px                                 | 0.992     | 1.0°·−0.6°·1.76·2.67       | 5.5 → 1.5              | 27.8 → 10.9 → 9.2                    | 3,115 (1.9%) | 3.8초               |
  | 곰 변기 1000px 확대                           | 0.993     | 0.7°·−0.3°·1.85·2.81       | 5.3 → 1.3              | 28.0 → 9.1 → 7.8                     | 3,026 (1.9%) | 3.4초               |
  | 곰 변기 1000px 자름                           | 0.993     | 0.5°·0.3°·1.78·2.71        | 4.9 → 1.2              | 26.8 → 10.4 → 9.0                    | 2,977 (1.8%) | 3.3초               |
  | 선반                                          | 0.968     | 0.8°·−1.6°·1.33·1.96       | 9.8 → 2.1              | 29.1 → 9.3 → 8.8                     | 1,220 (1.1%) | 3.8초               |
  | 비데 변기                                     | 0.993     | −1.6°·2.0°·1.73·2.62       | 7.2 → 3.0              | 26.7 → 10.5 → 9.1                    | 3,166 (1.1%) | 4.0초               |
  | 사각 욕조                                     | 0.996     | 0.2°·0.1°·1.84·2.78        | 4.3 → 2.2              | 3.8 → 3.3 → 3.3                      | 40 (0.0%)    | 3.3초               |
  | 욕조 실내 사진                                | 0.983     | 2.0°·−0.1°·1.98·3.04       | 12.5 → 2.4             | 16.9 → 4.9 → 4.7                     | 1,709 (0.7%) | 3.1초               |
  | 욕조 위에서                                   | 0.920     | −0.1°·3.7°·1.56·2.29       | 12.3 → 3.2             | 25.1 → 9.2 → 8.8                     | 1,236 (0.7%) | 3.0초               |
  | 휴지걸이                                      | 0.871     | 3.2°·7.4°·3.02·4.78        | 33.2 → 13.5            | 37.7 → 18.9 → 18.1                   | 1,707 (4.6%) | 1.7초               |
  | 스툴                                          | 0.983     | −0.8°·0.7°·2.02·2.70       | 23.3 → 7.3             | 37.0 → 29.8 → 29.7                   | 240 (0.1%)   | 3.3초               |
  | 원형 거울                                     | 0.991     | 1.0°·0.8°·1.57·2.37        | 19.6 → 0.4             | 15.2 → 4.3 → 3.8                     | 1,273 (0.8%) | 3.2초               |
  | (사진이 다른 제품) 비데 변기 형상 + 스툴 사진 | 0.721     | —                          | 적용 안 함             | —                                    | —            | —                   |
  - 겹침·카메라·늘어난 정점·시간은 브라우저(실제 캔버스 디코드, Worker) 값이고, 색 오차는 Node 값이다(같은 알고리즘이고 사진 디코드가 달라 카메라 값이 조금 다르다).
  - 카메라는 TripoSR의 정해진 값(방위 0°·고도 0°·거리 1.9·화각 40°=초점 2.75) 근처로 수렴했다. 휴지걸이(3.2°·7.4°)를 빼면 방위 ±2°·고도 ±4° 안이다. 거리와 초점은 서로 겹쳐 있어(멀리서 크게 찍은 것과 가까이서 작게 찍은 것이 비슷한 윤곽이다) 선반·휴지걸이·거울에서는 다르게 잡혔다. 정해진 값을 가정하지 않고 겹침으로 찾아도 같은 값 근처가 나온다는 것은 맞춤이 믿을 만하다는 확인이다.
  - 윤곽 겹침이 0.85 미만인 실제 제품은 이 11종에 없었다(가장 낮은 것이 휴지걸이 0.871). 안 쓰는 경로는 사진이 다른 제품(비데 변기 형상에 스툴 사진: 겹침 0.721)으로 확인했고 이때 `paintFromPhoto`는 `failed`(outline)를 주어 색이 바뀌지 않는다. 합성 형상의 실패 경로는 단위 테스트가 확인한다.
  - 색 오차 평균은 모든 제품에서 줄었다(곰 변기 5.5 → 1.5). 선과 윤곽 부근은 27.8 → 10.9(정점 샘플링) → 9.2(사진 기울기가 큰 곳 삼각형 분할)로 줄었다. 분할은 정점을 2% 늘려 오차를 15% 더 줄이므로 채택했고, 사진 해상도 텍스처(UV·저장 형식·25MB·옛 저장본 호환 변경이 필요하고 사진을 찍은 쪽에서만 이득)는 비용이 커서 구현하지 않았다. 그래도 강한 경계 오차는 0이 되지 않는다: 형상이 사진과 한두 화소 어긋난 곳에서는 선이 번진다. 스툴은 사진 무늬가 거칠어 강한 경계 오차가 그대로다.
  - 시간은 카메라 찾기 2~3초와 색 읽기·분할 1초쯤이다(`preparePaintedMesh`, 소프트웨어 렌더링 PC의 Worker). 저장된 카메라로 3D 방에서 입히면 약 0.5초가 더 든다(비데 변기 `혼합` 1090 → 1611ms, 원본 색 247 → 872ms, 입력 사진 읽기 포함).
  - 3D 방·AI 입력: `tests/product3d-photo-room-browser.ts`(저장된 입력 사진을 자산에서 읽어 실제 캔버스로 디코드하고 저장된 카메라로 입힘). 곰 변기 얼굴(눈·코·입)과 시트 테두리가 방에서도 알아볼 수 있고 `혼합`·`원본 색` 모두 달라진다(`test-results/product3d-photo/room-cat-toilet-a.png`).

- 측정 B(`tests/product3d-gloss-browser.ts`, 실제 WebGL, 편집기 렌더러): 흰 구와 저장 형상 5종을 `광택 없음`·`약하게`·`보통`으로 정면과 60°에서 본다. 도기가 아닌 분류(선반을 `vanity`, 거울을 `mirror`로)는 화소까지 같아야 통과한다.

  | 제품                      | 광택                 | 정면 흰색 밝기       | 255로 날아간 비율   | 가장 밝은 0.1%  | 평균 밝기             |
  | ------------------------- | -------------------- | -------------------- | ------------------- | --------------- | --------------------- |
  | 흰 구(0°)                 | 없음                 | 235.7                | 0.00%               | 251             | 218.0                 |
  |                           | 약하게               | 230.9 (−2.0%)        | 1.04%               | 255             | 209.3                 |
  |                           | 보통                 | 229.6 (−2.6%)        | 1.65%               | 255             | 206.1                 |
  | 곰 변기(0°)               | 없음 → 약하게 → 보통 | —                    | 0.00 → 0.01 → 0.02% | 219 → 220 → 228 | 180.0 → 174.8 → 173.3 |
  | 비데 변기(60°)            | 없음 → 약하게 → 보통 | —                    | 2.18 → 2.08 → 2.23% | 255             | 222.9 → 215.2 → 213.1 |
  | 사각 욕조(60°)            | 없음 → 약하게 → 보통 | —                    | 0.00 → 0.78 → 1.20% | 252 → 255 → 255 | 225.6 → 216.9 → 209.7 |
  | 선반(vanity)·거울(mirror) | 어느 광택이든        | 무광과 화소까지 같음 | 0.00%               | 같음            | 같음                  |
  - 정면을 향한 흰 유약의 밝기는 무광과 ±3% 안(−2.0%·−2.6%). 하얗게 날아간 화소 비율은 무광보다 2%p 넘게 늘지 않는다(비데 변기 60°는 무광도 2.18%). 하이라이트는 흰 구에서 창 모양 반사로 보이고(`test-results/product3d-gloss/gloss-sphere.png`), 변기·욕조에서는 시트·탱크 모서리의 얇은 빛으로 읽힌다(`gloss-<제품>.png`). 환경 반사를 크게 하면(0.4~~0.7) 비데 변기 60°에서 날아간 화소가 5~~20%가 되어 낮췄다.
  - 대가: 정면 밝기를 맞추느라 제품 평균 밝기는 무광보다 3~4% 낮다.
  - 3D 방·AI 입력(`tests/product3d-gloss-room-browser.ts`): 제품의 평균 밝기가 무광과 같고(비데 변기 189.8 → 189.2·188.3) 날아간 화소가 없다. 보통 광택에서 탱크·시트 옆면에 하이라이트가 생긴다(`test-results/product3d-gloss/room-<제품>.png`, 제품을 확대한 `room-close-<제품>.png`). 선반(vanity)·거울(mirror)은 무광과 같은 그림이다.
  - 성능: 방 내보내기 한 장(1000px)의 시간을 한 제품·네 제품에서 쟀다. 실제 GPU에서는 차이가 없었다(무광 19·33ms, 광택 16~~18·26~~33ms). 소프트웨어 렌더링에서는 20~25% 느려졌다(1031 → 1248ms, 3246 → 4082ms). 이 환경에서는 방 전체가 몇 초 걸리고, 광택은 제품 화소에만 더해진다.
  - 세면대 사진·나무 수납장 입체 형상은 저장소에 없고 새 AI 실행은 하지 않았다. 도기는 변기(곰·비데)와 욕조로, 비도기는 선반(`vanity`)과 거울(`mirror`)로 대신 확인했다.

- 테스트
  - 단위: `tests/product3d-photo-color.test.ts`(카메라 수렴: 알려진 카메라를 윤곽만으로 방위·고도 4° 안으로 찾음, 이미 맞는 카메라 유지, 겹침이 낮으면 적용 안 함, 빈 사진, 가려짐 판정: 앞 판 뒤의 면은 가중치 0, 돌아앉은 면·뒷면에 사진 색 없음, 가장자리 제외: 회색 테두리가 칠해지지 않음, 혼합이 사진의 가는 선을 그리고 가중치가 없으면 바뀌지 않음, 원본 색·혼합·조명 보정의 경계, 삼각형 분할이 갈라지지 않고 모양·면적을 지킴), `product3d-paint-surface.test.ts`(메모·사진 한 번만 읽음·옛 모양 그대로·읽기 실패 시 다시 시도), `product3d-glaze.test.ts`(분류별 재질 선택: 도기만, 모호하면 무광·광택 값 범위), `product3d-storage`·`product3d-apply`(옛 저장본 읽기, 두 선택 필드 저장·읽기), `room-viewer-fixtures`(저장된 사진 색 읽기와 실패 시 안내, 도기·비도기 재질, 색 보정·그림자·프로그램 키 유지).
  - e2e(`product3d`): 사진 색 입히기 켜고 끄기·실행 취소·저장·재열기(추론 0회), 도기 광택 고르기·저장·재열기, 원본 색에서는 광택 안내, 분류를 세면대장으로 바꾸면 항목이 꺼지고 저장되지 않음.
  - 전체 검사: 전체 vitest 253개 파일·3,575개 통과(이전 250개·3,547개에서 새 파일 3개·테스트 28개 증가). `npm run typecheck`·전체 lint·변경 파일 Prettier(CRLF 작업 파일은 `--end-of-line auto --check`) 통과, `next build`와 `vinext build` 통과. 처음 `next build`는 Turbopack이 `get_multiple_mut was called with equal keys`로 죽었다: Worker 파일(`surface-worker.ts`)이 `surface.ts`의 값을 가져오고 `surface.ts`가 그 Worker를 만들어 순환이 생긴 탓이라, 공용 함수를 `photo-color.ts`로 옮겨 풀었다(타입만 가져오면 안전하다).
    - 브라우저 스크립트 통과: `product3d-photo-browser`(11종, 실제 Worker·캔버스), `product3d-photo-room-browser`, `product3d-gloss-browser`(위 기준을 단언), `product3d-gloss-room-browser`(도기 3종·비도기 2종).
    - e2e: `product3d` 19개 통과·1개 건너뜀(실제 AI opt-in), `editor`·`material-images`·`room-viewer` 17개 통과·1개 건너뜀.
- 알아 둘 점
  - 기존에 저장한 각도는 자동으로 바뀌지 않는다. 각도를 열어 **사진 색 입히기**를 켜고(도기는 **도기 광택**도 고르고) **선택한 각도 수정**으로 저장하고, 자재를 새 버전으로 저장해야 3D 방과 AI 입력에 반영된다. 각도마다 따로 해야 한다.
  - 사진에 보이지 않는 면의 모양과 색은 여전히 모델의 추측이다. 얇은 귀 같은 작은 구조는 형상 자체가 접힌 판처럼 나오고 색을 입혀도 형상은 달라지지 않는다(곰 변기의 귀 윤곽은 색으로만 또렷해진다). 광택은 형상의 울퉁불퉁함도 같이 비춘다.
  - 카메라 맞춤은 윤곽이 단순하거나 사진이 많이 잘린 경우 실패할 수 있고, 그러면 지금 색을 쓴다(이유를 편집기에 적는다).
  - 새 필드 `product3d.photoCamera`·`product3d.gloss`는 이전 앱에서 읽으면 무시되고, 이전 서버로 되돌리면 두 필드가 든 자재는 다시 저장되지 않는다(끄고 저장하면 풀린다).

## 2026-10-02 — 사진 한 장으로 만든 제품이 찌그러져 보이던 문제: 제품 맞추기(실제 크기·좌우 대칭·앞쪽 방향)와 모서리를 살리는 다듬기

- 증상: 변기·세면대·욕조 입체 형상의 탱크 면이 물결치고 윗면이 뭉개지며, 깊이가 짧아 키 큰 상자처럼 보인다. 사진이 대각선이면 모델의 앞뒤 방향도 제품의 진짜 앞쪽이 아니다.
- 재현·원인(직접 확인)
  - 같은 곰 얼굴 일체형 변기 사진(대각선 3/4 시점)을 원본 500px / 2배 확대 1000px / 변기만 잘라 1000px로 입체화했다(`test-results/product3d-batch/bear-*`). 정점 수 164,932 / 159,856 / 161,828, 표면 울퉁불퉁함 0.112 / 0.114 / 0.113으로 사실상 같다. **입력 사진 크기·자르기는 효과가 없다**(그래서 이 작업에 "사진 크기 안내" 같은 입력 개선은 넣지 않았다).
  - 자동 수평 뒤 비율(높이=1): 곰 변기 가로 0.61·깊이 0.72, 스마트 변기 1.12·1.12. 일체형 변기의 깊이는 높이의 0.9~1 안팎이라 모델이 깊이를 짧게 추측한다. 모델의 앞뒤 축(+x, 사진을 찍은 쪽)은 대각선 사진에서 제품의 앞뒤가 아니라서 축별로 맞추기도 어렵다.
  - 코드: `createSavedProductGeometry`는 가로·세로만 맞추고 깊이는 저장 형상의 비율을 썼고, 다듬기는 등방성인 `taubinSmooth`(모서리도 둥글어짐)뿐이었다.
- 바꾼 것
  - **제품 맞추기**(`fit.ts`, `symmetry.ts`): 실제 크기(자재의 가로·깊이·높이로 축별 비율, 곱이 1), 좌우 대칭 다듬기, 대칭면에서 앞쪽 방향을 정해 모델의 +x로 돌림. 각도마다 선택 필드 `product3d.fit`으로 기록하고 저장한 형상은 그대로 둔 채 불러올 때 같은 함수로 맞춘다(편집기·PNG·3D 방·AI 입력이 같은 비율, 자재 크기를 고치면 따라감). 편집기 뷰어 아래 항목 `실제 크기 맞추기`·`좌우 대칭 다듬기`·`앞쪽 뒤집기`·`맞춤 실행 취소/다시 실행`. 새로 입체화하면 크기(사진 비율과 40% 안일 때)와 대칭(변기·세면대·욕조·세면대장)이 켜진 채 시작하고, 40% 넘게 다르면 묻는다. 깊이가 비었거나 9mm(타일 기본값)이거나 10~5000mm 밖이면 크기를 맞추지 않고 이유를 알리며, 자재 폼은 타일이 아닌 분류의 깊이 칸 아래에서 입력을 요구한다.
  - **모서리를 살리는 다듬기**(`mesh-cleanup.ts` `bilateralSmooth`): 법선 양방향 필터로 평평한 면의 망치 자국 무늬는 평균하고 이음선·테두리는 둔다. Taubin 뒤에 Worker 파이프라인(`worker.ts`)에서 새로 입체화하는 형상에만 적용한다.
  - 색 작업(혼합 보기 모드, `albedo.ts`)은 건드리지 않았다. 각도 이름 규칙(`product-direction.ts`, `direction-pose.ts`)도 바꾸지 않았다: 앞쪽을 모델의 +x로 돌려 맞춰 정면 이름이 제품의 진짜 앞을 보여 준다. 사진을 찍은 쪽이 +x에서 돌아가므로 "사진에서 40° 넘게 돌림" 안내만 찍은 방향 기준(`sourceViewAngle(pose, photo)`)으로 센다.
- 측정(`tests/product3d-fit-browser.ts`, `test-results/product3d-fit/metrics.json`): 곰 변기 3종과 기존 8종, 새 AI 실행 없음. 크기는 이런 제품의 흔한 규격으로 가정했다(곰 변기 360×700×780mm, 스마트 변기 400×650×500, 사각 욕조 1700×800×600 등, 실제 자재 값은 모른다).
  - 지표: 비율은 서 있는 자세에서 앞뒤·좌우·상하 폭(양끝 0.1% 제외)이 입력 치수의 비와 얼마나 다른가(1.00이면 일치), 반사 거리는 가장 좋은 대칭면에서 반사한 표면과 표면의 평균 거리(제품 크기 대비 %, 같은 방법으로 전후 측정), 울퉁불퉁함은 두 링 크기에서 꼭짓점이 주변 평균보다 솟은 높이(평균 모서리 길이 단위), 꺾임은 이웃 면이 60° 넘게 꺾인 모서리의 꼭짓점 수, 부피는 `meshVolume` 비.

  | 제품(가정한 크기)             | 앞쪽 방향                 | 비율 깊이/가로 맞춤 전 → 후 | 반사 거리 전 → 후 | 울퉁불퉁함 전 → 후 | 60° 꺾임 꼭짓점 전 → 후 | 부피  |
  | ----------------------------- | ------------------------- | --------------------------- | ----------------- | ------------------ | ----------------------- | ----- |
  | 곰 변기 500px (360×700×780)   | 34°                       | 0.80/1.32 → 1.00/1.00       | 0.87% → 0.62%     | 0.0550 → 0.0519    | 200 → 473               | 0.999 |
  | 곰 변기 1000px 확대           | 38°                       | 0.72/1.32 → 1.00/1.00       | 0.97% → 0.79%     | 0.0510 → 0.0487    | 289 → 446               | 0.999 |
  | 곰 변기 1000px 자름           | 38°                       | 0.74/1.33 → 1.00/1.00       | 0.91% → 0.70%     | 0.0495 → 0.0473    | 185 → 404               | 0.999 |
  | 비데 변기 (400×650×500)       | 48°                       | 0.85/1.39 → 1.00/1.00       | 0.65% → 0.51%     | 0.0452 → 0.0384    | 292 → 558               | 1.000 |
  | 사각 욕조 (1700×800×600)      | −33°                      | 1.85/1.01 → 1.00/1.00       | 0.62% → 0.61%     | 0.0441 → 0.0384    | 140 → 218               | 0.999 |
  | 욕조 실내 사진 (1700×800×600) | 22°                       | 0.80/0.49 → 1.00/1.00       | 1.22% → 0.85%     | 0.0716 → 0.0590    | 925 → 1558              | 0.998 |
  | 욕조 위에서 (1600×750×580)    | 면 없음                   | 1.13/0.73 → 1.00/1.00       | 1.47% → 1.41%     | 0.0379 → 0.0321    | 47 → 30                 | 1.000 |
  | 휴지걸이 (280×200×750)        | 면 없음                   | 0.93/1.15 → 1.00/1.00       | 1.20% → 1.18%     | 0.1207 → 0.1169    | 318 → 384               | 1.000 |
  | 스툴 (430×330×440)            | 44°                       | 1.39/1.08 → 1.00/1.00       | 0.89% → 0.91%     | 0.0464 → 0.0446    | 1047 → 1354             | 0.986 |
  | 선반 (600×130×70)             | 사진과 40% 넘게 달라 묻기 | 0.63/0.37 그대로            | 0.55% → 0.54%     | 0.0712 → 0.0654    | 77 → 146                | 1.000 |
  | 원형 거울 (600×40×600)        | 사진과 40% 넘게 달라 묻기 | 7.37/0.91 그대로            | 0.57% → 0.39%     | 0.0540 → 0.0468    | 103 → 279               | 1.000 |
  - 크기를 맞춘 모든 제품이 입력한 비율의 ±2% 안(오차 0.000)이다. 사진 비율을 입력 크기와 비교하면 곰 변기의 최대 어긋남이 앞쪽 방향을 모델 축(0°)으로 놓았을 때 28~~34%에서 앞쪽 방향으로 돌린 뒤 8~~9%로 줄어, 앞쪽 방향 추정이 맞는다는 독립 확인이 된다(비데 변기 24% → 19%, 사각 욕조 33% → 3%).
  - 반사 거리는 변기·욕조에서 19~30% 줄었다(곰 변기 0.87 → 0.62). 이 지표는 점을 뽑아 재는 바닥값(약 0.3%)이 있어 완전한 대칭이어도 0이 되지 않는다. 그 위의 어긋남은 약 절반으로 줄었다. 대칭면이 없는 제품(위에서 찍은 욕조, 휴지걸이)과 한쪽이 다른 스툴은 바뀌지 않는다. 선반·거울은 대칭 분류가 아니라 기본으로 켜지지 않고(옆 표의 거울 0.39%는 대칭 항목을 강제로 켠 값), 크기도 사진과 달라 묻고 적용하지 않아 형상이 그대로다.
  - 울퉁불퉁함은 3~~18% 줄었다(비데 변기 -15%, 욕조 실내 -18%). 점 하나와 이웃 평균의 거리인 기존 지표 `surfaceRoughness`는 마칭큐브 격자의 접선 방향 흔들림이 대부분이라 0.98~~1.01배로 거의 변하지 않는다(법선 방향으로만 움직이는 다듬기라서 그렇다). 35° 안팎의 잔 주름이 선 꼭짓점은 20~50% 줄었다.
  - 60° 넘게 꺾인 꼭짓점은 줄지 않았다(위에서 찍은 욕조만 0.64배로 줄고 나머지는 1.2~2.7배로 늘었다: 축별로 늘이면 면 사이 각이 바뀌고 대칭 다듬기가 약간의 주름을 더한다. 절대 수는 꼭짓점의 1% 이하). 부피는 ±1.4% 안이다(스툴 0.986).
  - 시간(소프트웨어 렌더링 PC, 한 스레드): 대칭면·앞쪽 탐색 0.4~~1.0초, 맞춤(대칭 다듬기·돌림·늘임) 0.4~~1.0초(29만 정점에서 1.0초), 모서리를 살리는 다듬기 0.25초(3.7만 정점)~2.65초(39만 정점). 모두 Web Worker에서 한다.

- 이미지: 제품별 시트와 전체 시트를 `test-results/product3d-fit/sheet-<제품>.png`·`sheet-all.png`로 저장했다(각 시트는 맞춤 전 / 맞춤 / 맞춤+모서리 세 줄, 0°·90°·180°·270° 네 방향, 0°는 맞춘 뒤 제품의 앞).
  - 곰 변기는 맞춘 뒤 옆모습(90°)에서 낮은 변기 몸통과 뒤쪽의 높은 물탱크가 L자 윤곽으로 읽히고, 정면(0°)에서는 곰 얼굴이 탱크 앞에 정면으로 보이며 앞뒤 비율이 실제 일체형 변기답다(맞추기 전에는 사진의 대각선 방향이 정면이고 깊이가 짧아 키 큰 상자였다). 비데 변기도 뚜껑이 앞에서 뒤로 높아지는 옆모습이 된다.
  - 대칭면을 못 찾는 제품(위에서 찍은 욕조, 휴지걸이)은 모양이 바뀌지 않고 비율만 맞는다. 선반·거울은 크기가 사진과 많이 달라 묻고 그대로 둔다.
  - 스툴은 아치 모양이 가정한 크기(430×330×440)에 맞춰 늘어나는데 모델이 그리 신통치 않아 결과도 어색하다(앞쪽 방향은 두 방향이 모두 대칭이라 비율로 골랐다). 실제 자재 크기를 넣었을 때의 결과는 확인하지 못했다.
- 테스트
  - 단위(`tests/product3d-fit.test.ts` 19개, `product3d-mesh-cleanup` 5개 추가, `room-viewer-fixtures`·`product3d-storage`·`product3d-apply` 각 1개 추가): 합성 대칭 형상(변기형)의 대칭면 오차(2.5° 이내, 모든 방향·이동), 둥근·한쪽으로 치우친·점이 모자란 형상은 면 없음, 두 방향 대칭(직사각형)의 직교 면, 앞쪽 방향(낮은 끝, 사진과 어긋나면 불확실 표시, 두 끝이 같으면 사진 쪽), 대칭 다듬기(반사 거리 감소, 반대쪽 짝이 없는 수전은 그대로, 이미 대칭이면 거의 안 움직임), 축별 크기 맞춤(±2%, 대각선 사진도), 크기 없음·타일 기본값 9mm·범위 밖·NaN이면 적용 안 함, 40% 불일치 판정과 묻기, 앞쪽 뒤집기, 대칭면이 없으면 크기만, 맞춘 형상의 색·법선, Worker 없이 같은 결과·한 번만 계산, 사진을 찍은 방향 기준 40° 안내, 평평한 면 평탄화와 단차 유지·모서리 수 유지·부피 5%·깨끗한 면 불변, 3D 방에서 자재 깊이를 고치면 깊이가 따라감(깊이 2배면 2배), 스키마(`fit` 읽기·옛 저장본 그대로·모르는 키 거부)와 기록.
  - e2e(`product3d`): 제품 맞추기 — 자재 폼의 깊이 안내(9mm는 꼭 입력, 입력하면 바뀜, 타일은 없음), 40% 불일치 묻기, 크기 켜고 끄기와 실행 취소·다시 실행(자세는 그대로), 대칭 켜기 또는 못 찾았다는 안내, 저장한 `fit`, 재열기에서 같은 항목과 새 AI 추론 없음, 자재 깊이를 900으로 고치면 편집기가 깊이 900을 따라가고 9mm이면 크기 항목이 꺼짐. `fit`이 없는 옛 저장본은 기존 e2e가 그대로 열린다.
  - 전체 검사(이 작업을 모두 넣은 뒤)
    - 전체 vitest 250개 파일·3,547개 통과(이전 248개·3,521개에서 새 파일 2개·테스트 26개 증가: `product3d-fit`·`product3d-symmetry`는 새 파일, 나머지는 기존 파일에 추가). `npm run typecheck`·전체 lint·변경 파일 Prettier 통과. 프로덕션 빌드 `next build`와 `vinext build`가 통과한다.
    - 브라우저 스크립트 통과: `product3d-fit`(11종 전후 시트와 수치), `product3d-mixed`·`product3d-mixed-room`, 방에 저장 제품을 놓는 기존 스크립트 `product-level`·`product-direction`·`flux-orbit-view`·`flux-composite`·`flux-input-in-room`·`flux-orbit-fov`.
    - e2e 44개(`editor`·`flux-export`·`material-images`·`product3d`·`room-viewer`): 42개 통과·2개 건너뜀(실제 AI opt-in), 27.7분.
- 알아 둘 점
  - 기존에 저장한 각도는 자동으로 바뀌지 않는다. 각도를 열어 `제품 맞추기`를 켜고(자재의 가로·깊이·높이가 맞게 입력됐는지 확인) **선택한 각도 수정**으로 저장하고, 자재를 새 버전으로 저장해야 한다.
  - 비율은 입력한 크기를 따른다. 크기를 잘못 넣으면 그만큼 어긋나므로 사진과 40% 넘게 다르면 묻는다. 깊이를 안 넣은(9mm) 변기·세면대는 깊이가 모델의 추측 그대로다.
  - 보이지 않는 면의 모양은 여전히 모델의 추측이고, 이 작업은 비율과 표면 품질을 고칠 뿐 실제 제품과 같게 만들지는 못한다. 대칭 가정이 안 맞는 제품은 적용하지 않는다.
  - 새 필드 `product3d.fit`은 이전 앱에서 읽으면 무시되고, 이전 서버로 되돌리면 `fit`이 든 자재는 다시 저장되지 않는다(맞춤을 모두 끄고 저장하면 풀린다).

## 2026-10-02 — 안 찍힌 면이 칙칙하거나 뭉개지던 문제: 보기 모드 "혼합"

- 증상: 360° 입체화한 제품에서 사진에 찍히지 않은 면(옆·뒤)이 어둡고 칙칙한 회갈색으로 나오거나, `조명 보정`으로 밝히면 뚜껑 이음선·버튼 같은 디테일이 지워져 덩어리처럼 뭉개졌다.
- 원인(직접 확인): 입체 형상은 사진 한 장(TripoSR)에서 만든다. 찍힌 정면 쪽만 실제 정보이고 옆·뒤 색은 모델의 추측인데, 그 추측이 그림자 쪽과 회색 배경 색으로 끌려간다. `원본 색`의 비데 변기는 정면이 선명하지만 180° 뒤쪽은 회갈색(`test-results/diag/side-ab.png`)이다. `조명 보정`은 재질별(최대 3개) 단일 기본색이라 색으로 그린 디테일이 같이 사라진다.
- 바꾼 것(`mixed-color.ts`, `shading.ts`, `surface.ts`) — 새 보기 모드 **혼합**(기본값)
  - 꼭짓점마다 사진에 찍힌 정도 w(0~~1, 법선과 사진 방향의 코사인을 0.25~~0.65에서 smoothstep)를 계산한다. 찍힌 쪽은 `기본색 × (원본 색 ÷ 주변 평균 색)`이라 큰 면의 사진 명암은 걷히고 선·버튼은 남고, 안 찍힌 쪽은 기본색만 칠하고(모델의 추측 색은 쓰지 않음) 형태는 조명과 오목한 홈·모서리의 은은한 음영(cavity)으로 읽히게 한다. 둘은 w로 이어져 경계가 안 보인다.
  - 안 찍힌 꼭짓점의 재질은 사진 방향으로 투영한 화면에서 같은 자리에 찍힌 꼭짓점이 정한다(병의 뒷면은 병의 색, 받침 밑은 병의 색이 되지 않음).
  - 색 계산 함수 하나(`productSurface`)를 360° 편집기·PNG 캡처·3D 방·AI 변환 입력이 공유한다. 계산은 Web Worker(`surface.ts`)에서 하고 결과를 메시마다 한 번만 둔다.
  - 보기 모드 버튼은 `혼합(권장)` · `조명 보정` · `원본 색`. 새로 입체화하면 `혼합`으로 시작하고, 저장한 각도는 저장한 모드(`mixed`·`lit`·옛 값=원본 색) 그대로 열린다.
  - 작은 사진 안내: 제품 사진의 짧은 변이 512px 미만이면 "작은 사진은 흐리게 입체화돼요. 1000px 이상을 권해요"를 자재 폼에서 고를 때와 360° 편집기의 입체화 시작 전에 보인다(막지 않음).
- 전후 비교(`tests/product3d-mixed-browser.ts`, 실제 WebGL·같은 `ProductRenderer`): 저장된 메시 8종(`test-results/product3d-batch`, 새 AI 실행 없음)을 0°·90°·180°·270°에서 `원본 색`/`조명 보정`/`혼합` 세 줄로 한 장에 놓았다. 제품별 시트와 전체 시트는 `test-results/product3d-mixed/sheet-<제품>.png`·`sheet-all.png`. 변기는 혼합에서 정면의 뚜껑 이음선·버튼 구멍이 원본 색만큼 남고, 뒤·옆면은 회갈색이 아니라 깨끗한 흰색에 형태가 읽힌다. 3D 방에서도 같다(`tests/product3d-mixed-room-browser.ts`, `test-results/product3d-mixed/room-02-smart-toilet.png`: 같은 변기를 방 바닥에 놓고 정면·뒤에서 세 모드로).
- 수치(`tests/product3d-mixed-metrics.ts`, `test-results/product3d-mixed/metrics.json`)
  - 기준: 안 찍힌 쪽(w=0) 꼭짓점이 정면 큰 면(w≥0.95)의 중앙값 색과 얼마나 다른가(밝기 |ΔL*| 평균, a*·b* 평면 거리), 찍힌 쪽의 어두운 표시(주변보다 35% 이상 어두운 꼭짓점)가 정면 색보다 28% 이상 어두운 채 남은 비율.

  | 제품              | 정점    | 안 찍힌 쪽 ΔL* 원본 → 혼합 | a*·b* 거리 원본 → 혼합 | 어두운 표시 남음 조명 보정 → 혼합 | 혼합 계산(Node) |
  | ----------------- | ------- | -------------------------- | ---------------------- | --------------------------------- | --------------- |
  | 선반              | 112,021 | 6.9 → 0.3                  | 2.8 → 0.0              | 0% → 100% (499개)                 | 0.76초          |
  | 비데 변기         | 286,978 | 26.7 → 0.0                 | 3.0 → 0.0              | 0% → 100% (437개)                 | 1.48초          |
  | 사각 욕조         | 172,840 | 26.9 → 0.1                 | 5.4 → 0.0              | 표시 없음                         | 0.95초          |
  | 욕조(실내 사진)   | 256,162 | 16.9 → 0.2                 | 1.7 → 0.0              | 0% → 100% (1,007개)               | 1.37초          |
  | 욕조(위에서)      | 183,720 | 23.2 → 0.1                 | 2.5 → 0.0              | 0% → 100% (61개)                  | 1.01초          |
  | 휴지걸이(병·받침) | 36,843  | 15.5 → 11.1                | 4.1 → 3.2              | 55% → 92% (774개)                 | 0.23초          |
  | 스툴              | 394,056 | 8.1 → 0.1                  | 1.9 → 0.0              | 0% → 100% (8개)                   | 2.24초          |
  | 원형 거울         | 155,038 | 22.0 → 0.1                 | 4.6 → 0.0              | 표시 없음                         | 0.96초          |
  - 휴지걸이는 갈색 병과 흰 받침이 함께 있어 "정면 큰 면 색과 같아야 한다"는 기준에 해당하지 않는다(병의 뒷면은 병의 색이 맞다). 비교 실험 때 병 색이 받침 위로 번지던 것은 위의 투영 방식으로 병 밑 일부만 남겼다.
  - 29만 정점(변기)은 실제 Web Worker 안에서 1.5초, 39만 정점(스툴)은 1.9초다(`조명 보정` 0.8초·1.3초). 계산 단계(변기, Node): 음영 법선 40회 0.69초(찍힌 정도를 읽는 12회 법선은 같은 평균의 도중에 얻는다), 재질 0.31초, 주변 평균 0.23초, 오목 음영 0.34초.

- 구현 비교 실험(`원본 ÷ 주변 평균` 비율 대 `원본 − 주변 평균` 차이, 평균 폭 세 가지. 실험 시점의 값이라 위 표와 조금 다를 수 있다)
  - 어두운 표시 남음 / 큰 면에 남은 사진 명암(10~90분위 L* 폭):
    변기: 비율 3% 100% / 1.7, 1.5% 100% / 1.0, 6% 100% / 2.6, 차이 3% 88% / 1.6.
    욕조(실내): 비율 3% 99% / 3.0, 1.5% 18% / 1.7, 6% 99% / 6.3, 차이 3% 6% / 1.8.
    스툴: 비율 3% 100% / 1.1, 1.5% 88% / 0.7, 6% 100% / 1.5, 차이 3% 100% / 0.9. (원본 색은 큰 면 명암 폭 9.5·28.2·9.0.)
  - 그래서 비율 방식, 평균 폭 3%. 평균을 표면 위 이웃 평균으로 내면 반경 약 17칸(300회)에 2.1초라 법선별 격자(0.23초)로 했다.
  - 음영 법선은 12회에서 표면의 망치 자국 무늬가 뚜렷했고 24회도 40회보다 무늬가 남아 조명 보정과 같은 40회로 정했다. 오목 음영은 16·48회로 둥글리고, 세기를 처음(30%·45%)보다 줄였다(20%·25%). 세기가 크면 선반 위처럼 모델이 추측한 울퉁불퉁한 표면이 얼룩처럼 보였다. 색 번짐은 그대로 두면 가장자리에 무지개 같은 테두리가 남아 절반으로 줄였다.
  - 표면의 이웃 법선이 비슷한 조각으로 나눠 재질을 정하는 방법은 쓰지 못했다(촘촘한 메시는 이웃 법선이 거의 같아 꺾인 곳에서도 끊기지 않고 조각이 1~4개로 합쳐졌다).
- 테스트
  - 단위(`tests/product3d-mixed-color.test.ts` 41개 외): 찍힌 정도(정면 1·옆면 0·뒤 0, 연속, 사진 방향), 주변 평균의 경계 조건(단색은 그대로, 범위 안, 가중치 0이면 자기 색, 마주 보는 면은 섞이지 않음), 안 찍힌 쪽이 정면 큰 면 색에 가까움(밝기 4 이하·색 2 이하, 원본은 25·3 이상), 얇은 어두운 선 80% 이상 유지(큰 면 명암은 4→2 아래로), 크기와 무관, 홈은 어둡고 평평한 면은 그대로, 안 찍힌 쪽 재질. 실제 메시 8종은 같은 두 검사(파일이 있을 때만). `shadingNormalSteps`, `isLitShading`·`productSurface`(한 번만 계산·원본 색은 그대로·조명 보정과 같음), 3D 방이 편집기와 같은 색·법선(저장 자세로 돌려도 같음)을 쓰는지, 저장 호환(`mixed`·`lit`·`baked`·필드 없음 모두 읽힘, 모르는 값은 거부, `mixed` 기록·원본 색은 필드 없음) 테스트를 더했다.
  - 작은 사진 안내 단위 테스트(`tests/image-size-hint.test.ts`): 세 형식의 머리글에서 크기 읽기, 읽을 수 없는 파일, 512px 경계·짧은 변 기준, 여러 장.
  - e2e(`product3d`): 기본이 혼합·세 모드가 서로 다른 PNG, 혼합 저장·새로고침 후 유지·`원본 색`(필드 없음) 저장·재열기·되돌리기. `material-images`: 작은 사진 안내(자재 폼). `product3d`: 편집기 안내.
  - 전체 검사(이 작업을 모두 넣은 뒤)
    - 전체 vitest 248개 파일·3,521개 통과(이전 246개·3,472개에서 새 파일 2개·테스트 49개 증가). typecheck(`npm run typecheck`)·전체 lint·변경 파일 Prettier 통과. 프로덕션 빌드 `next build`와 `vinext build`가 통과하고 Worker 파일(`surface-worker`)이 만들어진다.
    - 브라우저 스크립트 통과: `product3d-mixed`(8종 시트와 Worker 시간), `product3d-mixed-metrics`, `product3d-mixed-room`(3D 방), 그리고 방에 저장 제품을 놓는 기존 스크립트 `product-level`·`product-direction`·`flux-orbit-view`·`flux-composite`·`flux-input-in-room`·`flux-orbit-fov`.
    - e2e 43개(`editor`·`flux-export`·`material-images`·`product3d`·`room-viewer`): 41개 통과·2개 건너뜀(실제 AI opt-in), 27.6분.
- 알아 둘 점
  - 기존에 저장한 각도는 자동으로 바뀌지 않는다. 360° 각도 편집을 열어 보기 모드를 `혼합`으로 두고 **선택한 각도 수정**으로 저장해야 3D 방·AI 입력에 혼합 색이 반영된다.
  - 안 찍힌 면의 모양은 모델의 추측이라 실제와 같지 않다. 이 작업은 칙칙함과 뭉개짐을 줄이는 것이지 정확도를 높이는 것이 아니다. 더 정확하려면 다른 각도의 사진을 추가로 올려야 한다.
  - 새 값 `mixed`는 이전 앱에서 읽으면 `원본 색`으로 보이고, 이전 서버로 되돌리면 `mixed` 각도가 든 자재는 다시 저장되지 않는다(각도를 다른 모드로 저장하면 풀린다). 옛 값(`lit`·필드 없음)은 항상 읽힌다.
  - 전체의 3% 미만인 부품(수전·병 뚜껑)은 한 재질로 합쳐져 흰색에 가깝고(조명 보정과 같음), 색이 다른 병이 선 받침은 병 밑에 병 색이 약간 번진다.

## 2026-10-01 — 3D 제품이 기울어 보이던 문제: 윤곽으로 수평 맞추기·수동 도구·바닥 접지·AI 입력 화각

- 증상: 360° 편집기에서 "자동 수평 맞춤"을 다시 눌러 저장해도 변기·세면대의 360° 사진이 화면 안에서 기울어 있었다(변기 약 15° 시계 방향, 세면대 반대 방향). 3D 방과 AI 변환 입력에서도 기울고, 변기는 바닥에 빠져 보였다. 아래 "저장한 3D 제품이 3D 방에서 기울어 놓이던 문제 수정"(카메라 내려다보는 각도 제거)은 이미 배포됐고, 이 항목은 그 뒤에 남은 문제다.
- 원인(코드로 확인)
  - 자동 수평은 제품의 바닥·뒷면 얇은 판에 점이 몰리는 각도를 pitch·roll ±25° 안에서만 찾는다. 세면대는 기울기가 25°에 가까워 범위 밖이고, 변기는 바닥이 둥글어 기준 면이 없어 "확실하지 않으면 그대로 둔다"에 걸린다. 같은 추정기가 실제 비데 변기 메시에서도 25.03°(한계값)를 냈다. 한계에 붙는 패턴이다.
  - 바닥 접지는 기준점 `ay`로 y를 맞추고 가장 낮은 점을 바닥에 닿게 하는 장치가 없었다.
- 윤곽 수평 맞춤(`outline-level.ts`, `silhouette-tilt.ts`) — 1·2번 작업
  - 보정 전 측정: 두 샘플(`test-results/tilt-samples`)의 윤곽 직선이 변기 +14.1°(시계 방향), 세면대 −19.7°(반시계 방향). 독립 측정(탱크 윗변 경계 직선 맞춤 13.7°, 세면대 윗변 모서리 약 −21°·오른쪽 변은 수직에서 16.5°)과 맞는다. 시제품이 낸 세면대 29°는 기울기 방향 히스토그램의 과대 읽기로 보인다.
  - 보정 뒤 다시 측정(그림을 읽은 만큼 반대로 돌림): 변기 14.07° → 0.06°, 세면대 −19.74° → −0.17°(기준 2° 이하). 전후 그림과 나란히 놓은 시트는 `test-results/product3d-level/samples/`.
  - 실제 메시 8종(브라우저·실제 렌더러, `tests/product-level-browser.ts`): 윤곽이 분명한 제품(선반·사각 욕조·위에서 찍은 욕조·휴지걸이·스툴)에 형상 추정 위로 ±15°·±35° roll을 얹었다가 다시 맞추면 0.0~0.3° 안에서 제자리로 돌아오고 읽기 남은 기울기가 0.3° 이내다. 형상 추정 없이 원래 방향에서 윤곽만 쓴 경우 위에서 찍은 욕조 28.4° → −0.1°, 사각 욕조 14.1° → 0.1°(둘 다 형상 추정이 못 맞추거나 한계 밖인 모양). 둥근 거울·비데 변기 같은 모양은 방향이 불분명해 손대지 않는다.
  - 단위 테스트(`tests/silhouette-tilt.test.ts` 18개, `tests/outline-level.test.ts` 11개): 변기형·세면대형·욕조형 합성 윤곽을 −43°~43°로 돌려 오차 1° 이내(한계 근처 ±43°까지 0.1° 단위로 읽히고 ±44°는 접힘 경계라 답하지 않음), ±45°·원·육각형·45° 사각형·울퉁불퉁한 윤곽·빈 그림·가득 찬 그림은 답하지 않음, 정사각형은 0°로 읽혀 손대지 않음, 크기를 2배로 키워도 같은 값. 실제 컷아웃(`product3d-batch/*/cutout.png`, 있을 때만)을 알려진 각도로 돌려도 오차 1.5° 이내(둥근 거울·스툴은 답 없음). 상자 메시를 소프트웨어로 투영해 파이프라인을 확인: 돌려 놓은 제품이 −40°~38°에서 바로 서고, 카메라는 그대로(제품만 시점 축으로 돌림), 읽기는 최대 2회, 한 번 더 누르면 같은 자세, 수평 카메라로 재는지, 한계 밖은 그대로.
  - 알아 둘 점(측정하며 고친 것): 처음 만든 읽기는 제품이 화면에서 차지하는 비율과 선의 방향에 값이 흔들렸다. 같은 윤곽을 돌려 수평으로 만들면 읽기가 오히려 약해져(봉우리 0.51 → 0.37) 판정에서 탈락했다. 최소 직선 길이를 윤곽 면적의 제곱근 기준으로 정규화하고, 격자 이웃 쌍에서 비스듬한 선이 점이 최대 41% 더 많이 잡히는 편향을 방향 가중치로 없앴다. 이후 전후 읽기의 강도가 같다.
- 수평선·수직선 맞추기(`product3d-viewport.tsx`) — 2번 작업: 선을 끌어 수평(수직)으로 맞춘다. 키보드(방향키·Enter·Esc)·터치(CDP 터치 이벤트)·실행 취소·잘못된 선·짧은 선·모양을 e2e 3개로 확인했다(`product3d`: 수평선·수직선 맞추기, 자동 수평 맞춤 안내, 모바일 터치). 자동 버튼의 기존 e2e(윤곽이 불분명한 변기 메시는 그대로)도 통과한다.
- 바닥 접지(`room-viewer/fixtures.ts`) — 3번 작업: 바닥의 입체 제품은 앵커 `ay`와 상관없이 가장 낮은 점이 y=0에 닿는다. 3D 방·AI 입력·내보내기가 같은 `seatProduct`를 쓴다.
  - 단위 테스트(`tests/room-viewer-fixtures.test.ts`): `ay` 1·0.9875·0.95·0.9·0.5·0 모두 최저점 0(0.5mm 이내), 시계·반시계 roll −14°·9°·22°와 2D 회전 0°·30°로 기울거나 돌려도 최저점 0, 사진 평면은 기존 규칙 그대로(앵커가 가까우면 붙이고 중간이면 가라앉음), 벽의 3D 제품은 앵커 높이 그대로.
  - 브라우저(실제 메시 8종, 방 바닥 중앙, `ay` 1·0.95·0.9·0.5): 32가지 모두 최저점 0.000mm, 방 폭 안.
- AI 입력 화각(`room-viewer/view-state.ts`의 `ORBIT_FOV`) — 4번 작업: 궤도 렌즈를 40°에서 20°로 줄였다. 궤도 카메라가 화각에서 거리를 계산하므로 카메라가 뒤로 물러나 방이 그대로 들어온다.
  - 같은 방(회색 테라조 방: 왼쪽 벽 세면대·샤워, 뒤쪽 변기, 벽장)을 같은 코드로 이전(40°)·이후(20°) 나란히 그렸다(정면·오른쪽 모서리·오른쪽·왼쪽 위·위에서 5곳, `test-results/flux-orbit-fov/sheet.png`). 방이 화면에서 차지하는 크기는 같고(정면 65% × 97%) 원근만 줄었다. 뒤 벽에 걸린 벽장의 상자 폭은 75px → 96px, 변기는 102px → 115px로 커졌다(먼 곳이 덜 작아진다).
  - 계산: 2.4m 방에서 카메라는 중심에서 3.9m → 8.0m, 뒤 벽 폭이 앞쪽 열린 면의 0.53배 → 0.74배.
  - 단위 테스트(`tests/flux-view.test.ts` 4개 추가): 렌즈 20°, 세 가지 방과 8개 방향에서 모든 모서리가 화면의 97% 안·95% 이상, 뒤 벽/앞 면 폭 비 0.7~0.8, 카메라 거리. 이전 화각과 관련된 플럭스 계약·프롬프트·장면 테스트는 그대로 통과한다(화각은 프롬프트에 들어가지 않는다).
- 전체 검증(이 네 가지 작업을 모두 넣은 뒤)
  - 전체 vitest 246개 파일·3,472개 통과. typecheck·전체 lint·변경 파일 Prettier 통과.
  - 브라우저 스크립트 5개 통과: `product-level`(샘플 두 장·실제 메시 8종), `product-direction`(방향 이름, 바닥 접지 뒤에도 통과), `flux-orbit-view`(렌즈 변경으로 뒤에서 본 장면의 흰 여백이 77%가 되어 기준을 75% → 80%로 풀었다), `flux-composite`, `flux-input-in-room`. 이전·이후 입력 비교는 `flux-orbit-fov`.
  - e2e 41개(`product3d` 전체·`room-viewer`·`flux-export`·`editor`·`material-images`·`room-fixtures`): 38개 통과·2개 건너뜀(실제 AI opt-in 등). 1개(`room-viewer`의 WebGL 시작 실패 재시도)는 테스트 도우미의 `fetch failed … bad port`(이전 기록에도 있는 일회성 오류)였고 단독 재실행에서 통과했다.
- 알아 둘 점
  - 기존에 저장한 제품은 자동으로 바뀌지 않는다. 360° 각도 편집에서 **자동 수평 맞춤**을 다시 누르고 **선택한 각도 수정**으로 저장해야 3D 방에 반영된다(화면 안내에 적었다).
  - 윤곽이 불분명한 제품(둥근 거울·스툴·덩어리 모양)은 형상 추정까지만 적용하고 그렇게 알린다. 어긋나 보이면 수평선·수직선 맞추기로 손으로 맞춘다.
  - 측정 기준은 수평 카메라의 직교 화면이다. 방 카메라(AI 입력)는 위에서 원근으로 보므로 상자 모서리가 몇 도 더 비스듬히 보인다(위에서 찍은 욕조 +3.9°). 방이 제품의 roll을 따라가는지는 12° 얹어 확인했다(12.0°).

## 2026-10-01 — 제품의 방향은 각도 이름이 정한다

- 무엇: 제품이 향하는 방향을 편집기에서 따로 고르지 않는다. 자재 등록·360° 편집에서 고른 **각도 이름**(정면·왼쪽·오른쪽·위·아래·뒤, 목록에서만 고름)이 방향이고, 2D 편집기·3D 방·AI 변환 입력이 모두 따른다. 속성 패널의 "보는 방향"(벽 안쪽 / 앞쪽)과 벽에 따른 회전 곱하기(왼쪽 벽 +90°, 오른쪽 벽 −90°)는 없앴다. 상세는 [방 크기](room-dimensions.md), 360° 제품 편집 문서(삭제됨, [제거 기록](product3d-removal.md)), [자재 이미지](material-images.md), [FLUX 내보내기](flux-export.md)에 있다. 아래 "벽 제품의 보는 방향" 항목은 이 변경으로 대체됐다.
- 바꾼 것
  - 이름: 닫힌 목록 6개(방향마다 한 장, 최대 6장). 쓰기는 엄격(zod, 목록·중복·6장), 읽기는 너그럽게(오른쪽 측면→오른쪽, 뒤에서→뒤, 사선→가까운 옆, 읽을 수 없으면 정면으로 읽고 다시 고르게 안내). `사선`·`원본 사진 방향`은 없앴다.
  - 360° 편집기: 이름을 고르면 제품이 그 방향을 보도록 자세가 돈다(`poseForDirection`). 직접 돌려 25° 넘게 어긋나면 경고와 [가장 가까운 이름으로 바꾸기]. 위·아래는 카메라 높이(35°)로 맞춘다.
  - 3D 방: 이름이 방향이다(정면 0°·오른쪽 90°·왼쪽 −90°·뒤 180°). 벽 회전을 없애고, 보이는 메시의 경계로 벽·바닥에 닿게 하는 방식으로 새로 썼다(`seatProduct`). 사진 고르기는 `base − 카메라 방위`(25° 안)로 바꿨다.
  - AI: 제품마다 방향 문장(`facingPhrase`), 내보내기 사진 고르기는 새 이름 표.
  - 인스펙터: 각도 이름과 방향 문구, 벽과 안 맞으면 경고와 [맞는 각도로 바꾸기](막지 않음).
  - `roomPlacement.facing`은 읽기만 하고 쓰지 않는다. 렌더 버전을 `room-view-v8-angle-direction`으로 올렸다.
- 검증
  - 전체 vitest 244개 파일·3,434개 통과. 이름→방향·옛 이름·저장 검증(D1 엄격 쓰기·너그러운 읽기)·이름×벽 회전·바닥 접촉·AI 문장·자세↔이름 왕복.
  - 브라우저 `product-direction`(SwiftShader): 합성 세면대 사진(오른쪽 사진은 수도꼭지가 오른쪽 끝)을 왼쪽 벽 ‘오른쪽’·왼쪽 벽 ‘정면’·뒤 벽 ‘정면’에 놓고 공간 둘러보기 정면과 AI 입력 정면을 2D 사진과 비교했다.
    - 가로:세로가 사진과 같다: 1.68·1.66 대 1.67(왼쪽 벽 오른쪽), 1.39·1.39 대 1.39(왼쪽 벽 정면), 1.38·1.40 대 1.39(뒤 벽 정면). 수도꼭지는 사진과 같은 쪽(오른쪽 사진 0.71·0.70 대 0.76).
    - 벽 접촉 0.000mm. 왼쪽 벽 사진은 정면 카메라에서 정면으로 보인다(이전에는 벽에 맞춰 90° 돌아 얇은 선이었다). 어울리는 이름이 아니면 3D 방 안내에 알린다.
    - 캡처 `test-results/product-direction/photo-sheet.png`.
  - 같은 스크립트로 실제 제품 사진 8장(선반·비데 변기·사각 욕조·욕조 실내 사진·위에서 찍은 욕조·휴지걸이·스툴·원형 거울)의 저장된 메시(새 AI 실행 없음)를 정면·오른쪽·왼쪽·뒤 자세로, 왼쪽 벽·뒤 벽·바닥에 놓았다(96가지).
    - 자세가 이름으로 읽힘(오차 0.0°), 벽·바닥 접촉 오차 0, 방 폭 안.
    - 뒤 벽 중앙에서 정면 카메라로 본 윤곽을 같은 자세의 360° 캡처와 비교한 겹침(IoU)은 0.85~~0.99다(휴지걸이 0.85~~0.92, 스툴 0.88~~0.92, 거울 0.97~~0.99). 윤곽이 구분되는 제품은 모두 자기 이름의 캡처와 가장 닮았다. 선반·변기·욕조·거울처럼 좌우 모양이 비슷한 쪽은 윤곽만으로는 구분되지 않아 판정에서 뺐다.
    - 왼쪽 벽에서 재면 값이 낮다(휴지걸이 0.53~~0.71, 스툴 0.74~~0.79). 방 중앙 카메라가 왼쪽 벽 제품을 약 11° 비스듬히 보는 원근 때문이고, 뒤 벽 중앙에서는 사라졌다. 캡처 `real-sheet.png`(제품 한 줄에 이름별 360° 캡처와 방 정면 뷰).
  - 기존 실험 스크립트: `flux-composite`(내보내기 사진 고르기 기대값을 새 의미로 고침: 오른쪽 90° 궤도에서 ‘왼쪽’ 사진, 모서리 시점은 정면 유지)와 `flux-input-in-room` 통과.
  - e2e(이번 변경 뒤 실행): 편집기·공간 둘러보기·배경 제거 적용·파일 끌어놓기·공간 도기·단순 편집기 23개 중 22개 통과·1개 건너뜀. 내보내기·360°·자재 사용량·패널·스튜디오·시안·타일·카탈로그·자재 이미지 55개 중 53개 통과·1개 건너뜀이고 나머지 1개(`flux-export`)는 같은 출력 폴더로 동시에 돌린 다른 실행이 trace 파일을 지워 실패했으며 단독 재실행에서 통과했다.
  - 새 e2e 1개(`editor` "각도 이름이 방향을 정한다"): 바닥은 경고 없음, 왼쪽 벽 ‘정면’은 경고와 [맞는 각도로 바꾸기]로 ‘오른쪽’ 전환, 오른쪽 벽은 ‘왼쪽’ 사진이 없다는 안내, 정면 벽은 ‘정면’으로 전환, "보는 방향" 선택이 없고 저장값에 `facing`이 없음. `product3d`는 이름을 고른 직후 자세가 그 이름으로 읽히고 경고가 없음을 단언한다. 목록 입력창이 없음(`SELECT`)과 사용 중인 이름 비활성도 e2e로 확인했다.
  - typecheck, 전체 lint, 변경 파일 Prettier 통과.
- 알아 둘 점
  - 렌더 버전을 올려 프로젝트 요약이 오래된 것으로 처리된다. 목록을 열 때 R2 문서를 한 번 다시 읽는다(배포 직후 한 번).
  - 저장된 자재가 여러 장의 같은 방향(예: 오른쪽 사선과 오른쪽 측면)이거나 7장 이상이면 읽을 때는 그대로 두지만, 자재 수정에서 저장하려면 방향마다 한 장으로 정리해야 한다.
  - 사진 한 장뿐인 정면 제품을 옆 벽에 놓으면 벽에 수직으로 서서 열린 앞쪽을 본다(경고가 나온다). 평면은 두께가 없어 옆에서 보면 보이지 않는다.
  - 삭제한 `product-facing` 브라우저·e2e는 옛 "보는 방향" 전용이라 위 `product-direction`·`editor` 새 검증으로 대체했다.

## 2026-09-30 — 저장한 3D 제품이 3D 방에서 기울어 놓이던 문제 수정

- 증상: 360° 편집기에서는 정상인 변기·세면대가 공간 둘러보기·AI 내보내기의 3D 방에서는 앞으로 기울고 바닥 아래로 빠져 보였다.
- 원인: `createSavedProductGeometry`가 제품을 "저장한 카메라의 좌표"에 놓았다(`cameraQuaternion⁻¹ × objectQuaternion`). 360° 편집기의 기본 카메라는 제품을 10° 내려다보므로, 그 각도가 제품 자세에 그대로 들어가 똑바른 제품이 10° 앞으로 기울었다. 또 기울어진 상자의 세로 길이(높이 × cos + 깊이 × sin)로 규격에 맞춰서 제품이 실제보다 작게 놓였다.
  - 완전히 똑바른 상자(TripoSR 좌표)를 기본 자세로 놓으면 뒤쪽 아랫면이 바닥에서 65mm 떠 있고 앞쪽 아랫면만 바닥에 닿았다(깊이 368mm에서 10.0°).
  - 실제 변기·욕조 모형을 자동 수평 맞춤 자세로 놓으면 바닥의 앞뒤 기울기가 −6.8°(변기)·−5.9°(욕조)였다.
- 수정: `levelCameraQuaternion`(src/lib/product3d/pose.ts)으로 카메라가 위아래로 본 각도만 뺀다. 카메라가 선 쪽(좌우 돌림)과 카메라 기울기(roll)는 그대로 둔다. 바로 위·아래에서 본 카메라는 화면 위쪽 방향으로 쪽을 정한다.
  - 같은 실제 모형: 변기 −0.3°, 욕조 +0.2°, 스툴 −0.6°로 바닥이 수평이 된다.
  - 어느 높이(−30°~85°)에서 본 카메라로 저장해도 같은 자리에 같은 모양으로 놓인다.
- 검증: 단위 테스트(`tests/product3d-pose.test.ts`의 수평 카메라 5개, `tests/room-viewer-fixtures.test.ts`의 "똑바로 세운다" 3개)와 전체 244개 파일·3,413개 통과. 실제 변기 모형을 3D 방 바닥에 놓아 렌더 비교(수정 전 앞으로 기울고 그림자가 떨어져 보임, 수정 후 바닥에 평평).
- 알아 둘 점
  - 기존 테스트의 도우미가 항등 회전을 카메라로 썼다(실제 앱이 만들지 않는 자세). TripoSR 좌표의 상자와 수평 카메라로 바꿨다.
  - 자동 수평 맞춤 이전에 저장한 자세는 모형 자체의 기울기(약 5~9°)가 3D 방에서 그대로 보인다. 360° 편집기에서 **자동 수평 맞춤** 뒤 다시 저장하면 바닥에 평평해진다.
  - "바닥 아래로 빠져 보임" 중 배치 기준점이 제품 아랫면보다 위에 있어서 생기는 경우는 확인하지 못했다(사용자 프로젝트 없음).

## 2026-09-30 — 벽 제품의 보는 방향(벽 안쪽 / 앞쪽)

> 2026-10-01에 각도 이름 방식으로 대체됐다(위 항목). "보는 방향" 선택과 `facing`은 더 쓰지 않는다. 아래는 당시의 기록이다.

- 무엇: 왼쪽·오른쪽 벽의 사진·입체 제품에 "보는 방향"을 넣었다. 벽 안쪽(기본, 이전과 같음) 또는 앞쪽(정면, 방 기준 고정). 앞쪽이면 3D 방에서 회전 0으로 열린 앞면을 향하고 옆면이 벽에 붙도록 가로 위치만 맞춘다. 저장은 `roomPlacement.facing: 'front'`일 때만. 표준 모형·바닥·정면 벽은 영향 없음. 상세는 [방 크기](room-dimensions.md)에 있다.
- 잔여 기울기 조사: 기본 자세의 3D 제품은 좌우 돌림 0°(앞 방향 벡터가 정확히 +z)이다. 앞으로 10° 기울어 있는 것은 "촬영 고도"라서 정상이라고 결론냈으나 **틀렸다.** 그 기울기는 바닥 접지를 깨는 결함이었고 아래 "저장한 3D 제품이 3D 방에서 기울어 놓이던 문제 수정"에서 고쳤다.
- 검증
  - 전체 vitest 244개 파일·3,405개 통과. 스키마(없음·wall·front 허용, 잘못된 값 거부, 옛 모양 그대로), 복제·시안 복사·실행 취소·저장·불러오기·스키마 왕복, 3D 방(값 없음·wall은 행렬까지 같음, 왼쪽·오른쪽 + front는 회전 0·벽 접촉·세로·벽 따라간 위치 유지, 바닥·정면 벽 불변, 사진 평면·입체 둘 다, 방 밖 안내), 기본 자세 yaw 0.
  - 브라우저 `product-facing`(SwiftShader·D3D11): 정면에서 앞쪽이 벽 안쪽보다 3.4배(공간 둘러보기 54px 대 16px)·3.8배(AI 정면 61px 대 16px) 넓고, 오른쪽에서는 반대(벽 안쪽 48px, 앞쪽 0px). 설비 상자 밖 제품 픽셀 0, 면 마스크가 제품을 설비로 인식. 캡처는 `test-results/product-facing/`.
  - e2e `product-facing`(1.7분): 바닥에서는 비활성과 이유, 왼쪽 벽에서 활성, 앞쪽 선택 시 저장(`facing: 'front'`)·벽 안쪽이면 필드 없음, 공간 둘러보기와 AI 입력 그림(모의 FLUX)의 파란 제품 폭이 2.5배 이상, 2D 화면 상자 불변, 실행 취소·다시 실행, 새로고침 뒤 유지, 벽 변경 시 값 유지, 390px 넘침 없음.
  - 기존 e2e 49개 통과·2개 건너뜀(editor, room-viewer, flux-export, room-fixtures, fixture-tiling, material-usage·inputs, designs, studio-ui, product3d). typecheck·전체 lint·변경 파일 Prettier 통과.

## 2026-09-29 — FLUX 입력 시점: 방 바깥 궤도

- 무엇: 방 안에서 고개를 돌리던 AI 입력 시점을 방 바깥에서 방 가운데를 보며 도는 궤도 시점으로 바꿨다(사용자 결정). 방위각·높이각(roll 없음, 바닥 아래 불가)이고 90° 버튼·위에서·옆에서·정면으로·끌기·방향키로 돌린다. 카메라 쪽 벽은 가리고 천장은 그리지 않으며 방 둘레는 흰 배경 한 가지다. 결과의 배경 픽셀은 입력의 흰색으로 되돌리고(구도를 지킨 결과만), 프롬프트에 단면 문장을 넣는다. 상세는 [입력 시점](flux-export.md#입력-시점)에 있다. 실제 AI 호출은 아직 하지 않았다.
- 지운 것: `RoomEye.pitch`·`ROOM_EYE_MAX_PITCH`, AI 방 안 눈과 앞쪽 광선 검사·방향 자르기, 5° 버튼·문구, `tests/flux-free-view-browser.ts`와 관련 테스트.
- 검증
  - 전체 vitest 243개 파일·3,389개 통과. `flux-view`(roll 0, 90° 버튼, 바닥 아래 막기, 세 방에서 윤곽 97% 맞춤·가운데, 카메라 쪽 벽 가림, 이름, 저장 스키마가 궤도 시점을 거부), `flux-backdrop`(배경=입력·방=결과, 가린 벽 쪽 구멍, 작은 이동 따라감), `flux-prompt`(단면 문장은 바깥 시점에만·줄일 때도 유지), `flux-notices`(여백을 되돌리지 못한 경우 안내).
  - e2e flux-export 7개 통과(5.8분). 요청 입력과 미리보기 차 1.09(정면과는 21.4). 모의 결과가 여백에 지은 가짜 벽은 보이는 결과와 확인 요청 그림에서 흰색으로 되돌아왔다(흰 비율 입력 58.6% → 결과 59.3%).
  - 브라우저 `flux-orbit-view`(SwiftShader·D3D11): 6개 시점 모두 배경 순수 흰색, 천장 없음, 카메라 쪽 벽 빠짐, 마스크·설비 레이어 IoU 0.97 이상, 설비 상자 밖 0, 가짜 벽 남음 0, 방 픽셀 변경 0. 캡처는 `test-results/flux-orbit-view/`.
  - 렌더러 회귀: room-viewer-render(19 검사), export-realism, photo-lighting-render 통과. 옛 입력을 다시 만드는 flux-input-in-room·flux-composite 스크립트의 입력 PNG는 이전과 바이트 단위로 같다(20장·33장).
  - `npm run typecheck`·`npm run lint`·변경 파일 Prettier 통과.

## 2026-09-28 — 편집기 자재 라이브러리 썸네일(화면 배율)

- 원인(재현): 카드의 `overflow: hidden` 때문에 그리드 항목의 최소 높이가 0이 되고, 높이가 정해진 목록(flex 항목)이 스크롤 대신 줄 높이를 줄였다. 목록 `scrollHeight`가 `clientHeight`와 같았고, 2560×1440 말고는 이름이 하나도 보이지 않았다.
- 고침: 줄 높이는 내용 그대로(`grid-auto-rows: max-content`), 썸네일 4:3·최소 72px, 패널 폭 `clamp(248px, 17vw, 440px)`, 340px 이상이면 3열(휴대폰 2열), 조작부 32px(휴대폰·터치 44px), 서랍에서는 적용 위치·검색 한 줄. 조작부와 썸네일 2줄이 안 들어가면 패널 전체가 스크롤된다.
- 보이는 썸네일(벽 타일, 전→후): 1920×1080 103×105(이름 안 보임)→142×106, 1440×900 103×72→103×77, 1366×768 103×39→103×77, 1280×720 103×28→103×77, 1097×617 154×11→100×75, 2560×1440 103×105→127×96, 390×844 154×52→155×116. 이름은 모든 크기에서 한 줄로 보인다. 전후 캡처는 `test-results/material-panel/before/`, `after/`.
- 검증
  - 새 e2e `material-panel-layout`: 7개 크기 × 세 탭(+필터 펼침)에서 비율·최소 높이, 이름 한 줄, 카드 높이 유지·목록 스크롤, 필터 펼침 뒤에도 같은 조건, 썸네일 2줄 보임(필터 닫힘), 글자 11px·클릭 영역 32px(390px 44px) 이상, 가로 넘침 없음.
  - 회귀 e2e 53개 통과(editor, material-usage·inputs, studio-ui, guest-workspace, simple-editor, base-room, auto-apply, fixture-tiling, catalog-selection-completion, room-fixtures, designs, material-images).
  - 전체 vitest 242개 파일·3,372개 통과, `npm run typecheck`·변경 파일 ESLint·Prettier 통과.

## 2026-09-28 — FLUX 입력 방향 자유 회전

- 무엇: 변환 창의 고정 시점 버튼(방 안 · 가운데 / 왼쪽 모서리 / 오른쪽 모서리 / 저장한 방 안 시점)을 없앴다. 대신 앞쪽 가운데·1.2m·90° 카메라를 3D 미리보기에서 끌기·버튼·방향키로 좌우·위아래 돌리고, 변환하면 그 방향 그대로 보낸다. 앞벽이 없는 방이라 바깥이 조금이라도 보이는 방향은 막는다(기본 방 좌우 ±50.14°·위아래 ±61.49°). 상세는 [입력 시점](flux-export.md#입력-시점)에 있다. 실제 AI 호출은 없다.
- 검증
  - 전체 vitest 242개 파일, 3,372개 통과(실패 0). `flux-view` 11개: 세 방(기본·1.2×3.2m·3.6×1.7m)에서 한계와 무작위 40방향 모두 표본 광선·150×100 픽셀 광선 바깥 0, 한계 0.5° 밖은 바깥, 자르기 결정성·미끄러짐, 저장한 시점 불변.
  - e2e flux-export 7개 통과(5.6분): 방향 미리보기(버튼·방향키·끌기·CDP 터치 끌기, 한계 알림, 정면으로, 저장한 시점 무시), 요청 입력과 미리보기 48×32 평균 차 0.87(정면 미리보기와는 29.5), 돌린 뒤 다시 변환하면 새 비교, 변환 중에만 잠금, 390px 넘침 없음, 창을 다시 열면 정면.
  - 브라우저 `flux-free-view`(SwiftShader·D3D11): 정면·좌우·위아래·돌린 채 위아래 한계 7장 모두 자홍색(방 바깥) 0px, 한계 3° 밖 대조군 12,294px. 기울인 방향의 면 마스크와 설비 레이어 IoU 0.99 이상, 설비 상자 밖 마스크 픽셀 0. 캡처는 `test-results/flux-free-view/`.
  - 옛 고정 시점을 쓰는 `flux-input-in-room`·`flux-composite` 스크립트는 `presetFluxView`로 옮긴 뒤 입력 PNG가 이전과 바이트 단위로 같다(20장·33장).
  - `npm run typecheck`·`npm run lint`·변경 파일 Prettier 통과.

## 2026-09-28 — FLUX 합성 방식 실험(빈 방은 AI, 도기는 3D 렌더)

- 무엇: AI에 도기를 뺀 방을 보내고 결과 위에 3D 렌더의 도기를 같은 자리·크기로 올리는 방식을 넣었다. 기본값은 지금 방식 그대로이고, 변환 창의 "변환 방식"에서 실험 A(빈 방)·B(회색 자리)를 고를 수 있다(브라우저에 기억). 상세는 [결과](flux-composite-results-20260928.md)에 있다.
- 실제 호출(사용자 승인): FLUX 8회·Gemma 확인 8회, 모두 200, 재시도 없음. 로컬 임시 Worker(상한을 코드에 둠)로 했다. 약 945뉴런(Gemma 실측 65, FLUX 추정 880)이다.
- 판정: 빈 방(A)은 4장 모두 추가 물건 0이다(현재 방식 큰 추가 1/4). 도기는 렌더 픽셀 그대로이고 바닥선 어긋남은 5px 안이다. 회색 자리(B)는 1/2에서 자리 표시가 타일 상자로 바뀌어 비쳤다. 채택은 사용자 결정 대기다.
- 검증
  - 전체 vitest 242개 파일, 3,367개 통과(실패 0).
  - e2e flux-export 7개 통과(4.4분): 합성 테스트(변환 방식 선택·기억, A 빈 방·B 회색 자리 요청과 확인, 제품 픽셀 유지, 떠 보임 알림, 390px, 다운로드) 포함.
  - 브라우저: flux-composite(SwiftShader·D3D11: 레이어 = 내보내기 차 0, 모의 응답 도기 픽셀 오차 0, 각도 선택), room-viewer-render(19 검사), flux-grounding, flux-input-in-room 통과.
  - `npm run typecheck`·`npm run lint`·변경 파일 Prettier 통과.

## 2026-09-27 — FLUX 방 안 시점 입력과 추가 물건 알림

- 무엇: AI 현장 사진 변환이 없던 벽·유리 칸막이를 만들고 제품을 옮기는 문제를 줄이고 알린다. 상세는 [결과](flux-input-in-room-results-20260927.md)에 있다.
  - 입력: 방이 있는 모든 프로젝트를 3D 렌더러의 방 안 시점으로 그린다. 가운데(기본)·왼쪽·오른쪽 모서리·저장한 방 안 시점 중 고르고, AI용 구도(90°·1.2m)를 쓴다. 천장이 보이면 천장 문장을 넣는다. 방 없는 옛 장면만 2D 합성이다.
  - 확인 v2(같은 Gemma 한 번): 제품의 설치 면, 목록 밖 물건(extras), 벽별 타일 배열을 묻는다. 큰 물건·먼 벽의 같은 제품·옮겨짐만 알리고, 좌우 끝에 잘린 제품은 경고하지 않는다(사용자 결정). 작은 물건·타일 답은 응답에만 남는다.
  - 구도 정렬: 세밀한 윤곽과 흐린 윤곽 중 높은 점수를 쓴다. 무늬를 새로 깐 방 안 결과(0.21~~0.32 → 0.59~~0.63)에도 색 보정이 적용된다.
- 실제 호출(사용자 승인): FLUX 8회·Gemma 확인 9회, 모두 200, 재시도 없음. 로컬 임시 Worker(상한을 코드에 둠)로 했다. 약 990뉴런(Gemma 실측 109.8, 회당 12.2 / FLUX 추정 880)이다.
- 판정
  - 새로 생긴 구조·큰 물건: 옛 구도 장당 2.0 → 방 안 0.5(벽 조각 0). 방 안 결과는 구도 정렬 모두 0.4 이상이고, 제품은 모두 유지했다.
  - 확인 v2의 큰 물건 검출은 5/9로 기준(90%)에 못 미쳤다. 알림 범위를 좁혀 이번 9장에서 거짓 알림은 0이다.
  - 이 PC에는 기존 결과 19장이 없어 새 8장과 사용자 사례 1장만 평가했다.
- 검증
  - 전체 vitest 240개 파일, 3,341개 통과(실패 0).
  - e2e flux-export 6개 통과(3.7분): 방 안 입력·시점 선택·저장 시점·추가/이동 알림·390px·다운로드 포함.
  - 브라우저: flux-input-in-room(SwiftShader·D3D11), flux-grounding, room-viewer-render(19 검사) 통과. 렌더러·합성기 코드는 바꾸지 않았다(`src/lib/render`·`src/lib/room-viewer` 차이 없음). 그래서 render-realism은 다시 찍지 않았다.
  - `npm run typecheck`·`npm run lint`·변경 파일 Prettier 통과.

## 2026-09-27 — FLUX 결과 자재 색 지키기

- 무엇: AI 현장 사진 변환에서 타일 색이 바뀌는 문제(흰 벽 → 베이지)를 줄였다. 상세는 [결과](flux-material-color-results-20260927.md)에 있다.
  - 프롬프트 보강(C): 밝은 무채색은 "white", 벽·바닥 색 문장을 설비 앞에 두고 "그림 0에 보이는 이 색 그대로" 문장, 길이를 줄여도 색이 남음, 사진 조명 프로젝트는 그림에 보이는 색.
  - 결과 색 보정(B, AI 없음): 구도가 맞으면(정렬 0.4 이상) 벽·바닥마다 a\*b\* 평균을 렌더로 옮기고, 어두워진 밝은 타일은 밝기 절반을 되돌린다. 설비·유리·면 밖 픽셀은 바꾸지 않는다.
  - 색 경고(A)와 "AI 원본 색 보기" 전환. 구도가 바뀐 결과는 비교하지 못했다고 알린다. 호출 수는 그대로다.
- 실제 호출(사용자 승인): FLUX 8회·Gemma 8회, 모두 200, 재시도 없음. 로컬 임시 Worker(상한을 코드에 둠)로 했다. 약 930뉴런(Gemma 실측 54, FLUX 추정 880)이다. 프롬프트 채택은 수치가 애매해 사용자가 "보강 유지"를 골랐다.
- 검증
  - 기존 결과 10장 오프라인: 정상 결과 거짓 경고 0, 흰 벽 결과는 모두 경고. 보정 뒤 명도 뺀 ΔE 0.5 이하, 설비 픽셀 변경 0. 구도 변경 3장은 건너뜀.
  - render-realism 45장·room-viewer-render 9장 픽셀 차 0, flux-grounding 통과.
  - e2e flux-export 5개(새 보정 테스트 포함)·room-viewer 통과(12 통과, 옵트인 1 건너뜀, 12.9분).
  - 전체 vitest 3,293 통과, 건너뜀 1. 실패 6개는 알려진 환경 실패(reconstruction-corpus 1, reconstruction-source-plane-mapping 5). `npm run typecheck`·`npm run lint`·변경 파일 Prettier 통과.

## 2026-09-27 — 휴대폰 사진(Ultra HDR·모션 포토) 업로드

- 무엇: 요즘 Android·iPhone JPEG이 "손상된 이미지"로 거부되던 문제를 고쳤다. 상세는 [이미지 업로드 규칙](material-images.md#휴대폰-사진-ultra-hdr모션-포토heic-2026-09-27)에 있다.
  - 원인: 서버 검사 `validateD1Image`가 APP2 MPF와 "끝이 FFD9가 아님"을 거부했다. 이미지 자산은 모두 이 검사를 거쳐 모든 사진 입력이 막혔다.
  - 가져올 때(`importImage`) JPEG의 첫 이미지만 바이트 그대로 남긴다. 게인 맵 JPEG·영상 꼬리와 그것을 가리키는 MPF·ISO 21496-1 표지·컨테이너 XMP만 빼고, 재인코딩하지 않는다.
  - 서버 검사는 모든 스캔을 지나 첫 EOI가 파일 끝인지 본다. 끝이 FFD9인 두 번째 JPEG이 MPF 없이 붙으면 통과하던 빈틈도 막았다.
  - HEIC/HEIF는 JPG로 저장하라고 안내한다(변환 없음). 로컬 저장 모드는 없어 D1/R2 한 경로만 확인했다.
- 검증
  - 저장소의 실제 Ultra HDR 사진 5장: 정리 후 서버 검사 통과(960×1280), sharp와 실제 Chrome 디코딩 픽셀 차 0, 정리 전 원본은 여전히 거부. 23.2MB JPEG 서버 스캔 14.6ms.
  - 합성 시험 파일(실물 없음): iPhone형 MPF+두 번째 JPEG, Google형 컨테이너 XMP+MP4, Samsung형 꼬리, 손으로 만든 RST·채움 바이트 구조.
  - e2e(격리 D1/R2, 휴대폰 JPG 그대로) 4개: 비교 공간 만들기, 홈 직접 편집 끌어 놓기, 자재 폼 제품 사진 선택·끌어 놓기 등록, HEIC 안내. 서버에 저장된 원본이 첫 이미지와 해시·크기가 같고 새로고침 뒤에도 보인다.
  - 회귀 e2e 42개 통과(26.7분): ultra-hdr-upload, file-drop, material-images, upload-read-error, reconstruction, reconstruction-cloud-browser, flux-export.
  - 전체 vitest 3,304 통과, 건너뜀 1. 실패 7개는 알려진 환경 실패다(reconstruction-corpus 1, reconstruction-source-plane-mapping 5, 로컬 D1/R2 첫 연결 5초 초과 1). `npm run typecheck`·`npm run lint`·변경 파일 Prettier 통과.

## 2026-09-27 — 사실감 3-3: 사진 조명 맞춤(밝기·색온도)

- 무엇: 사진으로 만든 비교 공간의 Before·After를 원본 사진의 노출과 화이트 밸런스에 맞춘다. AI 없이 사진 픽셀 통계로만, 브라우저 안에서 추정한다. 상세는 [결과](photo-lighting-match-results-20260927.md)에 있다.
  - 3-3a 측정 관문 통과(사진 5장): 새 Before 면 ΔE가 5장 모두 0.5 안에서 같고, 베이지 타일은 베이지로 남고, After 흰 벽과 사진 흰 위생도기 ΔE가 4장에서 5.8→1.9, 16.8→1.9, 6.1→1.8, 27.1→17.5로 줄었다(사진 5는 근거 부족으로 색온도만).
  - 3-3b: `comparison.photoLighting` 저장(선택 필드, 이전 문서 그대로), 사진에서 뽑은 Before 색은 빛을 걷어낸 색, 렌더는 선형 곱 한 규칙(2D·3D·미리보기·다운로드·FLUX 입력), 편집기 "사진 조명 맞춤" 켜기/끄기·세기.
- 바꾸지 않은 것: 사진 없는 공간·이전 비교 공간의 렌더(곱 없음), 견적·수량·추천(색을 쓰지 않음). AI 호출과 비용 0, 원본 사진 외부 전송 없음.
- 검증
  - render-realism 45장·room-viewer-render 9장 픽셀 차 0, flux-grounding 통과. 새 렌더 경로 검사에서 2D·3D 모두 CPU 곱과 8비트 1단계 안.
  - vitest 3,283 통과(알려진 환경 실패 6개만), typecheck·lint·Prettier 통과.
  - 관련 e2e 53개 중 51 통과, 1 건너뜀(옵트인). room-viewer 진행률 1개는 부하 중 기존 진행률 추정이 40%→37%로 내려간 것으로, 한가할 때 3/3 통과했다(별도 과제).

## 2026-09-27 — 사실감 3단계: 서버 AI 대기 표시·FLUX 결과 제품 확인

- 무엇: 상세는 [결과](export-realism-stage-3-results-20260927.md)에 있다.
  - 3-1 Gemma 분석 단계와 FLUX 변환·결과 확인을 기다리는 동안 %없이 경과 시간과 근거 있는 보통 시간을 보인다. 근거는 이 브라우저의 최근 성공 5회 중앙값, 없으면 실측값(FLUX 9초, 확인 1.4초)이다. Gemma 분석 단계는 근거가 없어 경과만 보인다.
  - 3-2 FLUX 결과마다 Gemma로 배치 제품이 그대로 있는지 한 번 확인해 경고한다(사용자 결정). 설비 되돌리기(합성)는 실제 비교에서 화질을 떨어뜨려 채택하지 않았다.
- 실제 AI 호출(사용자 승인 상한): FLUX 4회, Gemma 12회, 모두 200, 재시도 없음. 로컬 임시 Worker로 했다. 약 516뉴런(Gemma 실측 토큰 약 76뉴런, FLUX 추정 440뉴런)이다.
- 검증
  - Gemma 확인: 조작 사례 2/2 검출, 정상 10장 중 거짓 경고 1장(구도가 바뀐 결과)
  - 방식 1 실측: 붙인 렌더가 모델보다 L\* +2~15 밝고 이중 윤곽이 보임 → 제거
  - 3-2a 마스크를 넣은 상태에서 render-realism 45장·room-viewer-render 9장이 2단계와 픽셀 차 0이었다. 제거 뒤 렌더러·합성기는 main과 같다.
  - 관련 e2e 41개 통과(17.0분): flux-export 4, reconstruction-cloud-browser, reconstruction-analysis-profile, model-loading-progress, reconstruction
  - 단위·정적 검사 결과는 결과 문서의 "검증"에 있다.

## 2026-09-26 — 사실감 2단계: 편집 화면 설비 그림자·저사양 기기 내보내기·기존 e2e 실패 정리

- 무엇: 1단계 남은 한계 중 렌더러에서 고칠 수 있는 것을 마무리했다. 상세는 [결과](export-realism-stage-2-results-20260926.md)에 있다. 여러 장 사진 입력은 하지 않기로 했다(사용자 결정).
  - 2-1 편집 화면·시안 미리보기에도 설비 그림자가 생긴다. 실시간과 내보내기가 한 그림자 규칙(방에 맞춘 화각, 1024² 맵, 고정 32점 원판 필터)을 쓴다. 미리보기 캐시 키를 올렸다.
  - 2-2 GPU 없는 기기의 사진 다운로드가 가로 타일로 나눠 그려져 화면이 멈추지 않고 취소가 바로 반영된다. 적은 장 수의 그림자 점무늬도 없어졌다.
  - 2-3 좁은 화면 e2e 3개는 "더보기" 메뉴로 옮겨진 버튼을 찾지 못하던 옛 테스트였다. 메뉴를 여는 공용 도우미로 고쳤다(화면은 문제없음).
    - 전체 실행에서 드러난 테스트 문제 2개도 고쳤다. 진행률 값 세 개를 차례로 읽던 경합과, 격리 도우미가 서버 진단 보관함 API를 막던 것이다.
    - 게임·방송으로 CPU가 74~85%일 때 시간 초과가 난 e2e 6개와 vitest 11개는 한가할 때 다시 돌려 모두 통과했다. e2e 실패 0, 건너뜀 19개(옵트인 검증), vitest는 알려진 환경 실패 6개만 남았다.
- 검증
  - render-realism 45장: 2D 합성 10장·설비 없는 3D 28장 픽셀 차 0, 설비 있는 3D 7장만 어두워짐(밝아진 픽셀 0). room-viewer-render 9장 차 0.
  - Iris Xe D3D11 편집 화면 프레임 1536×1024 17.2→17.0ms, 1024×683 9.8→10.2ms(전원 연결, 번갈아 3회 중간값).
  - SwiftShader 내보내기 최장 막힘 1024·2048·3600 = 1,503·6,096·14,037ms → 183·150·179ms, 취소 반응 850·2,515·11,645ms → 76·28·96ms. D3D11 32장 시간 +1%.
  - 자원 순환·flux-grounding 통과, 1단계 측정 스크립트(재현성 단언) D3D11·SwiftShader 통과.
  - 단위·e2e·정적 검사 결과는 결과 문서의 "검증"에 적었다.

## 2026-09-26 — 내보내기 사실감 1단계: 방 안 시점·여러 장 겹쳐 찍기·사진 효과

- 무엇: After를 방 안 눈높이 건축 사진 구도로 보고, 사진처럼 내려받게 했다. 상세는 [결과](export-realism-stage-1-results-20260926.md)에 있다.
  - 1-1 방 안 시점(`projection: 'room-eye'`, 1,500mm·74°·피치 0, 앞벽 미포함 yaw 제한)과 방 안에서만 보이는 천장·평판 등
  - 1-2 사진 다운로드 전용 여러 장 겹쳐 찍기(기본 32장·예산 10초, 진행률 %·취소). 이때만 SpotLight 그림자를 보정해 설비 그림자가 생긴다.
  - 1-3 사진 효과(빛 번짐·가장자리 어두움·입자감·톤 곡선, 기본 켬, 브라우저에 기억). FLUX 입력·시안 미리보기에는 넣지 않는다.
- 바꾸지 않은 것: 실시간 편집 렌더, 시안 미리보기, 2D 합성, 저장된 시점·프로젝트. 이전 시점 형식은 그대로 읽는다.
- 검증
  - render-realism 45장·room-viewer-render 9장이 변경 전 main 기준선과 픽셀 차 0이다. 자원 순환·flux-grounding 통과.
  - Iris Xe D3D11 3600×2400 32장 2.5초, 64장 3.7초. 평탄 영역 ΔE2000 0.56·0.36, 변기 그림자 반영 폭 23→84px, 사진 효과 가운데 60% ΔE2000 최대 1.15, 반복 내보내기 자원 증가 없음.
  - 전체 vitest 3,242개 통과(알려진 환경 실패 6개). e2e 40개 중 37개 통과, 1개 건너뜀, 실패 2개는 main에서도 같은 `base-room` 390·320px `공간 크기` 버튼 문제다.
  - typecheck·lint·변경 파일 Prettier 통과. AI·유료 호출 없음.
- 한계: 실시간 화면 그림자는 그대로 없다. GPU 없는 기기에서 4096 다운로드는 첫 장이 수 초라 1~2장으로 끝나고, 취소도 그 뒤에 반영된다.

## 2026-09-26 — AI 모델 로딩 진행률(%) 표시

- 무엇: 브라우저가 AI 모델을 준비하는 모든 화면에 전체 %·받은 MB·단계를 보이는 공용 표시를 넣었다(`src/components/model-loading-progress.tsx`, 계산은 `src/lib/ai-progress.ts`).
  - 화면: 배경 제거, 360° 입체화, 사진으로 시작, 사진 다시 분석, 편집기 사진 자동 분석(토스트 안 compact), `/reconstruction-performance`.
  - 사진 분석은 "AI 모델 준비 1/2(DeepLab) → 2/2(MoGe)"를 보이고, 모델 준비가 끝나면 기존 단계 문구로 돌아간다.
- 계산 규칙: 단계 가중치(실측 문서 근거), bytes 단계는 실제 비율, 신호 없는 단계는 경과 시간으로 몫의 90%까지 추정, 뒤로 가지 않음, 완료 전 99% 상한, 재시도는 남은 구간에서 이어 감, 100ms·1%p 갱신 제한.
- 신호 추가: DeepLab 워커 `model-progress`(`loadGraphModel` onProgress), 배경 제거·입체화 캐시 읽기 0→100% 이벤트, 입체화 `part`, CPU 재시도 `retry`, 캐시 저장 실패 `cacheNotice`. 모델 URL·무결성·캐시 정책·다운로드 방식은 그대로다.
- 검증
  - 새 단위 `tests/ai-progress.test.ts` 12개, `tests/segmentation-model-progress.test.ts` 2개, 보강한 `product3d-cache`·`background-removal-fallback-client` 통과.
  - 전체 vitest 3,228개 통과, 1개 건너뜀. 실패 6개는 알려진 환경 실패(`reconstruction-corpus` 해시, `reconstruction-source-plane-mapping` 기준 파일)다.
  - 새 e2e `e2e/model-loading-progress.spec.ts` 8개 통과(모의 Worker, 모델 다운로드·추론 없음): % 증가, aria 값, 완료 뒤 사라짐, 취소, 390px 넘침 없음. 캡처는 `test-results/ai-model-loading-progress/`.
  - 관련 기존 e2e(배경 제거 실패·적용, product3d, reconstruction, auto-apply, cloud-browser): 29개 통과, 13개 건너뜀(실모델 옵트인·입체화 fixture 없음). 실패 1개는 `reconstruction.spec` 391px 직접 구성의 `내보내기` 버튼 찾기다. 09-18 모바일 더보기 메뉴 이동 이후의 기존 문제이고 AI 모델을 쓰지 않는 흐름이다.
  - typecheck·lint·변경 파일 Prettier 통과. 실제 모델 다운로드·AI 호출은 하지 않았다.

## 2026-09-26 — 내보내기 경로 추적 시험 결과: 보류

- 무엇: `three-gpu-pathtracer@0.0.24`로 내보내기 전용 경로 추적을 시험했다(0–1단계, 1b단계). 코드는 main에 넣지 않았다. 원격 `claude/pathtracer-spike`(`8005b51`)에 보존했다. 요약은 [보류 결정](pathtracer-decision.md)에 있다.
- 된 것: 동적 청크 분리(204KB, gzip 58KB, 기존 번들 +877B는 시험용 메서드분이며 main에는 없다), 카메라 행렬 차이 0, 실루엣 IoU 0.99, 추가 해제로 GPU 텍스처 누수를 막음, 자가 검사로 오동작 감지.
- 막힌 것: Iris Xe의 ANGLE D3D11·D3D11on12에서 물체 픽셀이 0이다(최소 장면, 0.0.23도 같다). 첫 컴파일은 3–4분이다. 같은 GPU의 Vulkan은 정상이다(초당 10–15샘플, 첫 컴파일 7.5초).
- 검증(스파이크 브랜치): typecheck·lint 통과, 렌더러 회귀 이미지 45장 픽셀 차이 0, flux-grounding·room-viewer-render 통과. 전체 vitest는 돌리지 않았다.

## 2026-09-25 — AI 현장 사진 변환에 배치 제품 정보 전달

- 증상: 사용자 테스트에서 FLUX 변환이 바닥의 양변기를 스테인리스 쓰레기통으로 바꿨다. 모델은 긴 변 496px로 줄인 After 한 장(변기는 20~30px)과 "설비를 유지하라"는 고정 지시문만 받았다.
- 수정: 편집기가 아는 배치 정보를 글로 함께 보낸다. 클라이언트는 enum·숫자·색만 있는 장면 JSON을 보낸다. 담는 것은 설비 종류·형태·면·색·마감·mm 치수·입력 이미지 기준 상자와 타일 면이다. 서버는 zod로 검증하고 영어 프롬프트를 직접 만든다. 모델에는 지금처럼 After 이미지 한 장만 넘긴다. 사용자가 입력한 글과 제품 사진은 모델로 가지 않는다. 3D 렌더러에 `fixtureBounds`를 추가해 3D 내보내기에서도 같은 카메라로 상자를 구한다. 변환 창에 "변환에 전달한 제품"을 보여 준다. 상세는 [FLUX 현장 사진 변환](flux-export.md#제품-정보-전달)에 있다.
- 실제 비교(사용자 승인, 6회 호출, 로컬 임시 Worker에서 운영 `AI` 바인딩): 같은 장면·seed 2개로 세 방식을 비교했다. A는 기존, B는 제품 정보 문장, C는 문장과 제품 참조 이미지 3장이다.
  - B는 설비 세 개를 두 번 모두 같은 자리·크기로 유지했고 추가된 물건이 가장 적었다.
  - C는 구도를 다시 잡아 변기를 1.5배 넘게 키우고 없던 문을 넣었다. 응답도 27~29초로 느렸다.
  - 그래서 참조 이미지 코드를 걷어내고 B만 남겼다. 비교표는 [제품 사진을 보내지 않는 이유](flux-export.md#제품-사진참조-이미지을-보내지-않는-이유)에 있다.
  - 이 장면에서는 쓰레기통 현상이 기존 방식에서도 재현되지 않았다. 실제 프로젝트에서 다시 확인해야 한다.
- 사용량·시간: 모델 입력 이미지가 그대로 한 장이라 호출당 사용량은 기존과 같다(약 110뉴런 추정). 실측 응답은 약 9초였다.
- 검증:
  - `tests/flux-prompt.test.ts` 5개, `tests/flux-scene.test.ts` 9개(새 파일)와 `tests/flux-export.test.ts` 26개, `tests/reconstruction-cloud-gemma.test.ts` 56개, 합계 96개가 통과했다. `flux-export`에는 장면 거부 5가지, `input_image_0`만 전달, 진단에 크기만, 필드 순서를 추가했다.
  - 새 코드로 비교 장면의 프롬프트를 만들면 실제로 호출한 B 프롬프트(1,889자)와 글자 하나까지 같다.
  - `tests/flux-grounding-browser.ts`(실제 WebGL, AI 호출 없음): 2D 합성·3D 렌더러 모두 변기→세면대→샤워 순서로 스키마를 통과했다. 참조 필드는 없다. 496px 입력에 그린 상자가 설비와 맞는 것을 눈으로 확인했다.
  - `e2e/flux-export.spec.ts` 2개(모의 응답) 통과: 전송 필드 `image`·`scene`·`seed`, 기본 방의 빈 장면, 제품 목록 문구.
  - typecheck·lint 통과.

## 2026-09-25 — 관리자 AI 사용량(남은 뉴런) 화면

- 관리자 메뉴에 **AI 사용량**(`/admin/ai-usage`)을 추가했다. 서버(`/api/admin/ai-usage`, 관리자 전용·no-store)가 Cloudflare GraphQL Analytics로 계정 전체의 오늘 뉴런·호출 수, 모델별 사용, 최근 7일을 읽는다. 화면은 무료 10,000 뉴런 대비 남은 양과 한국 09:00 초기화까지 시간을 보여 준다.
- 설정: `CLOUDFLARE_ACCOUNT_ID`와 `CLOUDFLARE_ANALYTICS_TOKEN`("Account Analytics: 읽기" 권한만 부여)을 서버에 등록한다. 토큰은 브라우저로 보내지 않는다. 상세는 [AI 사용량](cloudflare-ai-usage.md)에 있다.
- 검증:
  - `tests/admin-ai-usage.test.ts` 9개 통과: 남은 양·초과 계산, 모델별·7일 집계, 설정 없음, 403·429·GraphQL 오류·계정 없음, 7일 실패 시 오늘 값 유지, 응답에 토큰 미포함.
  - `e2e/admin-ai-usage.spec.ts` 3개 통과: 관리자 화면(데스크톱·390px 넘침 없음·새로고침), 설정 안내, 일반 회원 화면·API 403.
  - typecheck·lint 통과.
- 실제 Cloudflare 조회는 토큰이 없어 하지 않았다. 필드 이름과 7일 범위는 미확인이다.

## 2026-09-25 — 렌더러 조명·재질 사실감 개선

- 3D 렌더러의 바깥 햇빛·강한 환경광을 방 좌표에 고정한 천장 조명과 절차적 환경맵으로 바꾸고 Neutral 톤 매핑을 넣었다.
- 추가한 표현: 타일 마감별 광택, 줄눈 입체(오목·모서리 경사), 방 모서리·설비 접지 그림자.
- 2D 합성에는 줄눈 입체와 유광 하이라이트를, 새 기본 방 배경에는 구석 그림자를 넣었다. 상세·수치는 [결과 문서](render-realism-results-20260925.md)에 있다.
- 색 정확도(ΔE2000): 3D 네 영역 모두 기준선보다 좋아졌다(0.65/4.01/2.32/4.21 → 0.43/0.65/0.81/0.98). 2D는 0.2~1.0 올랐고 모두 2 미만이다.
- 성능: SwiftShader에서 설비 장면 준비가 +약 225ms, 렌더가 +약 140ms(환경맵 몫)다. 실제 기기 성능은 미확인이다.
- 검증:
  - `tests/finish-appearance.test.ts` 4개와 WebGL 7종 통과(회전 픽셀 복귀·비교 카드 차이·자원 해제·사진 영역 보존 포함), typecheck 통과.
  - E2E 14개 중 9개 통과, 1개 건너뜀. 실패 4개는 main에도 있던 모바일 '공간 크기' 버튼 문제 2개와 로컬 포트 고갈로 인한 D1/R2 연결 실패 2개다.

## 2026-09-24 — AI 현장 사진 변환에서 FLUX.2 klein 9B 제거

- 내보내기의 AI 현장 사진 변환을 `flux-2-klein-4b` 하나로 줄였다. 서버는 4B만 호출하고, 요청에 모델 선택 필드(`model`)가 있으면 추론 전에 400으로 거부한다. 화면은 기준 원본과 4B 결과 두 칸이다.
- 두 모델 비교용으로 고정하던 seed를 클릭마다 새로 만든다. 다시 만들기는 같은 기준 PNG에서 다른 결과를 낸다. 상세는 [FLUX 현장 사진 변환](flux-export.md)에 있다.
- 검증: `tests/flux-export.test.ts` 18개와 `tests/reconstruction-cloud-gemma.test.ts` 56개, `e2e/flux-export.spec.ts` 2개(모의 응답) 통과, typecheck 통과. 실제 Cloudflare AI 호출은 하지 않았다. E2E 1번은 모바일 도구 막대에서 내보내기가 더보기 안으로 옮겨진 뒤 다시 열기 단계에서 실패하던 것을 데스크톱 폭으로 되돌려 고쳤다.

## 2026-09-24 — 이미지 끌어 놓기 업로드

- 모든 사진 입력(홈 시작 카드, 홈 직접 편집 줄, 비교 창 사진 상자, 사진 재구성 테스트, 자재 폼 텍스처·제품 이미지)에 끌어 놓기를 추가했다. 한 장 칸은 여러 장을 받지 않고 안내하며, 자재 폼은 여러 장을 한꺼번에 받고 이미지가 아닌 파일·25MB 초과를 빼고 알려 준다. 목록 합계는 100장까지다. 규칙은 [자재 이미지 정책](material-images.md#이미지-올리기-한-장--여러-장)에 있다.
- 올릴 수 없는 곳에 떨어뜨린 파일은 앱 전체에서 막아 브라우저가 파일을 열며 페이지를 떠나지 않는다.
- 검증: `tests/file-drop.test.ts` 4개, `e2e/file-drop.spec.ts` 6개(실제 `DataTransfer` 드롭·끄는 중 강조·여러 장 거절·혼합 파일 안내·빈 곳 드롭 차단) 통과.

## 2026-09-24 — 운영에서 AI 현장 사진 변환(FLUX) 실패 수정

- 증상: 결과 이미지 저장 → AI로 현장 사진처럼에서 변환이 "Cloudflare AI 요청을 완료하지 못했어요"로 실패했다.
- 원인: FLUX 호출이 AI Gateway를 거쳤는데, 게이트웨이는 multipart 스트림 본문을 받지 않는다(`AI Gateway does not support ReadableStreams yet.`). 실제 FLUX 호출은 이전에 검증된 적이 없었다(E2E는 모의 응답).
- 수정: FLUX만 게이트웨이 없이 `AI` 바인딩으로 직접 호출한다. 실패 원인이 요약 문구에 묻히지 않도록 응답 `diagnostics`에 제공자 오류를 남긴다. 사용자 승인 후 실제 호출 2회로 확인했다(게이트웨이 포함 → 스트림 오류, 게이트웨이 없음 → 200·992×672 JPEG). `tests/flux-export.test.ts`가 게이트웨이 미사용과 진단 보존을 확인한다.

## 2026-09-24 — 운영에서 AI 정밀 분석(MoGe) 모델 다운로드 실패 수정

- 증상: 운영(`sjn.gyulbbe.workers.dev`)에서 MoGe 모델 다운로드가 0.3초 만에 "Failed to fetch"로 끝났다. 콘솔에는 CORS 헤더 없음 오류가 찍혔다.
- 원인: Hugging Face는 Referer가 `*.workers.dev`인 요청에 CORS 헤더 없는 404를 돌려준다(`example.com`·`*.pages.dev`·Referer 없음은 정상 302). 배경 제거·360° 입체화 다운로드는 이미 `referrerPolicy: 'no-referrer'`였고 MoGe만 빠져 있었다.
- 수정: MoGe 모델 요청에 `referrerPolicy: 'no-referrer'`를 넣었다. 운영 페이지에서 같은 요청을 비교했더니 수정 전은 "Failed to fetch", 수정 후는 200·140,852,051 bytes였다. `tests/moge-browser-cache.test.ts`가 요청 옵션을 확인한다.

## 2026-09-07 — 수동 영역 도구 제거와 기본 면 보호

- 사용자 요청에 따라 캔버스의 면 만들기·다각형·경계/원근점·브러시·지우개·보호/가림 그리기를 제거했습니다. 수동 벽/바닥 경계 재지정, 사진 면 4점 보정, 수동 배경 복원/도기 추출 창도 진입점과 실행 컴포넌트에서 제거했습니다. 자재 등록의 타일 한 장 자르기와 제품 이미지 배경 지우기는 자재 준비 기능으로 유지합니다.
- 오른쪽 레이어 목록과 공통 선택 항목 삭제를 제거했습니다. 화면이나 적용 위치에서 기본 벽/바닥을 선택해 타일 속성을 바꾸고, 제품은 화면에서 선택해 이동·복제·잠금·제품 삭제를 수행합니다. 제품 앞뒤 순서·접지 그림자·색감·방 크기·견적·비교·출력은 유지합니다.
- Tool은 select/pan 두 가지로 제한했습니다. 같은 방 치수·원본·화면에서 기존 roomFace와 벽 구간 ID가 일반 편집에서 빠지면 보존합니다. 자재 해제는 허용하며 방 크기 변경·사진 재분석의 새 배경은 정당한 면 교체로 처리합니다. 기존 문서·원본·사용자 자재·undo/redo 기록을 읽을 때 초기화하지 않습니다.
- 제품 전용 삭제 명령은 없는 ID/기본 면/잠금/미확정 드래그/Before 비교 열람 중에는 변경하지 않습니다. 실제 삭제는 현재 편집 장면에만 한 번의 undo 명령으로 적용합니다. Before 비교 화면에서 속성 편집도 비활성화합니다.
- 단위 **30개 파일/235개 테스트 통과**, 기본 면과 벽 구간 보호·제품 삭제 관련 신규 16개 포함. 프로덕션 빌드/TypeScript 단계 및 전체 ESLint 통과했습니다.
- 집중 Playwright 2개(simple-editor/fixture-tiling)는 **2/2 통과, 57.2초**. 기본 네 면 각각에서 자재 적용/해제·Delete/Backspace 뒤 ID/geometry 보존, 제품 삭제·undo/redo·재진입 뒤 Before 전체 PNG 일치를 확인했습니다. 제품 이동 전 자리 151,790픽셀 변화량 0, 모든 새 제품 삭제 뒤 전체 타일 PNG 일치, 선택 유무의 출력 RGBA 일치도 확인했습니다. 결과는 test-results/simple-editor-focused와 test-results/fixture-tiling-qa/fixture-tiling-report.json입니다.
- 최종 활성 Playwright **전체 29개 통과, 5.2분**. 자동 타일 적용·모델 실패/취소·기본 공간·제품 방향/이미지 읽기 실패/지연 취소·견적·사진 재구성·공간 치수·저장/읽기 전용·내보내기와 신규 간소화 편집을 함께 실행했습니다. 최종 전체 ESLint·TypeScript·프로덕션 빌드도 통과했습니다. 실행: npx playwright test --output=test-results/simple-editor-all. 데스크톱 결과 화면과 320/390/391px 모바일 흐름을 확인했습니다.
- 삭제한 기능만 검사하던 E2E 원문과 이전 UI 진단 스크립트는 docs/retired-tests에 .txt로 보관하며 현재 통과 항목에 포함하지 않습니다. 계속 제공하는 견적·공간 치수·제품 방향·재구성 검사는 이전에 저장된 수동 면의 테스트 fixture로 호환성 검증을 유지합니다. test:ui는 현재의 간소화 편집기와 규격 제품 브라우저 검사로 갱신했습니다.

## 2026-09-06 — Before 보관, After에서 바로 작업

- 사진 비교 프로젝트는 사진의 재구성 결과를 Before에 보관하고, 생성·재진입 때 빈/저장된 After 편집 화면을 엽니다. Before 보정이나 확인은 After 작업의 필수 단계가 아닙니다. 사용자가 Before를 편집하던 중에도 상단 After 또는 After 꾸미기로 돌아가기 버튼으로 전환할 수 있습니다.
- 사진 없는 새 프로젝트는 Before·After 모두 빈 방으로 시작합니다. 기존 기본 공간의 원본 배경이 Before이며, After 자재를 추가해도 그 배경은 바뀌지 않습니다. 기존 프로젝트의 디자인을 초기화하거나 자동 변환하지 않습니다.
- 홈에는 사진으로 비교 공간 만들기와 기본 공간으로 시작을 두고, 사진 드롭도 참고 사진이 선택된 비교 생성창으로 연결했습니다. 기존 사진 합성 진입은 펼침 항목 사진 위에 직접 편집에 유지했습니다. 프로젝트 썸네일은 초안 상태와 관계없이 After를 기준으로 만듭니다.
- 단위 **29개 파일/219개 테스트**, 전체 ESLint와 Next.js 프로덕션 빌드/TypeScript 단계 통과. 추가 상태 회귀는 draft/confirmed 모두 After 진입, 저장 내용 보존, 확인 상태 undo/redo가 편집면을 임의로 바꾸지 않는 것을 검증했습니다.
- 관련 Playwright **7개 시나리오 확인 완료**. 첫 전체 실행 6개 통과, 드롭 1개는 실행 시작 이후 바뀐 테스트의 펼침 메뉴 처리를 반영하기 전이라 실패했습니다. 수정된 테스트로 해당 시나리오를 재실행해 통과했습니다. 앱 코드 추가 변경이나 허용 오차 완화는 없었습니다. 산출물: test-results/reconstruction-after-entry, test-results/reconstruction-after-entry-drop.
- 실제 사진 생성 후 빈 After 작업, Before 수정/After 복귀의 revision 불변, 비교 출력·저장·재진입·취소·재분석, 391px 모바일, 사진 드롭과 기본 빈 방을 검증했습니다. 사진 없는 방은 After 타일 적용 전후·새로고침 뒤에도 Before의 검사 위치 RGB가 초기 빈 방과 같았습니다.
- 홈 1440px/390px 캡처를 직접 검토했고 가로 넘침은 없었습니다. 산출물: test-results/after-first-home. 개발 모드에서 기존 favicon.ico 404와 첫 화면 이미지 LCP 안내가 관찰됐으며, 기능 오류로 분류하지 않았습니다.

## 2026-09-06 — 사진 재구성 품질 우선 개선

사용자가 제공한 447×447 민트색 욕실 사진에서 세면대 하부장을 욕조로, 휴지통을 두 번째 변기로 배치하고 창·거울과 타일을 놓친 결과를 재현했습니다. 처리 시간보다 원본 특징과 배치 보존을 우선하도록 분석·모형·원근·표면 구간을 수정했습니다. 이 아래의 이전 187개/36개 기록과 5.83초 수치는 개선 전 구현의 기록입니다.

- 최종 Vitest **29개 파일, 216개 테스트 통과**. 추가 회귀는 복합 세면대 분류·모호한 후보 보류·반전 좌표 복구, 관측 창/거울 정면 보정, 밝고 어두운 줄눈·반 높이 타일 구간, 부피 투영과 방 내부 배치, 벽 구간의 크기 변경·면적·입력 검증을 확인합니다.
- Next.js 16.3.4 **프로덕션 빌드와 TypeScript 단계, 전체 ESLint 통과**. 새로운 의존성이나 원격 분석 서비스는 추가하지 않았습니다.
- 전체 Playwright 최초 실행에서 **37개 중 36개 통과**했습니다. 새 재구성 5개 시나리오는 모두 통과했으며, 사진 재분석이 현재 Before만 바꾸고 After·견적을 유지하는지, undo/redo·재진입까지 확인했습니다. 실패한 기존 벽 보호 검사는 원인과 집중 재검증을 아래에 기록합니다. 전체 최초 산출물은 test-results/reconstruction-quality-regression에 있습니다.
- 기존 벽 보호 실패는 앱/분할 코드 변경 없이 집중 실행에서 먼저 통과했습니다. 실패 기록은 문뿐 아니라 바닥·기존 제품까지 모두 크게 달랐으나 첨부 결과 이미지는 정상이었고, 최초 원본 캡처가 첫 GPU 렌더보다 앞서는 검사 동기화 문제로 확인했습니다. e2e/wall-refit.spec.ts가 원본 PNG에서 읽은 문·거울·창의 3×3 기대 RGB와 배치 제품의 #e8275d를 확인한 뒤 기준 캡처를 잡도록 수정했습니다. 기존 허용차 ≤3은 유지합니다. 수정 후 해당 시나리오 **1개 통과(총 23.0초)**, 보호 확인점 14곳의 RGB 변화가 모두 0이고 세 벽은 38/36/52로 변경됐습니다. 재검증 산출물은 test-results/wall-regression-synchronized, 읽기 쉬운 보고서는 test-results/wall-refit-qa/automatic-wall-coverage.json입니다. 전체 37개 중 최초 통과 36개와 이 집중 재검증으로 37개 시나리오를 확인했으며, 수정 후 전체를 다시 실행한 것으로 표시하지 않습니다.
- 사용자 사진을 실제 로컬 모델로 재생성하고 PNG를 직접 확인했습니다. 변기·세면대 하부장·창·거울이 각각 한 개이며 욕조는 없고, 세 벽의 민트색 상부/작은 하부 타일, 베이지색 바닥/밝은 줄눈을 보존했습니다. 창과 거울은 해당 원본 자산에서 만든 정면 보정 이미지를 참조하고, After는 적용 자재·제품이 없는 같은 방입니다. 이 확인은 해당 사진의 주요 특징에 대한 검사이며 모든 사진의 인식 정확도 보장은 아닙니다.
- 원본 전체·반전·확대 후보 5곳을 실제로 분석했습니다. 생성부터 자산 준비까지 **약 54.1초**였으며, 같은 Windows 호스트에서 단위/E2E 검사를 함께 실행하던 Chrome/SwiftShader 측정입니다. 독립 성능 벤치마크나 FPS로 해석하지 않습니다. 오류 및 외부 요청 0건을 확인했고, 디버그 마스크를 얻기 위한 두 번째 분석은 생성 시간에 포함하지 않았습니다.
- 실제 결과는 test-results/reconstruction-quality-final의 before.png, after.png, masks.png, result.json입니다. 개인 사진을 public 예시로 복사하거나 서버로 전송하지 않았습니다. 재현 스크립트는 RECONSTRUCTION_PHOTO에 로컬 경로를 지정한 뒤 npm run test:reconstruction:quality로 실행합니다. RECONSTRUCTION_OUTPUT으로 출력 디렉터리를 지정할 수 있고, RECONSTRUCTION_EXPECT=mint-bathroom은 이 사진의 주요 특징만 별도로 검사합니다.
- 기존 욕실 회귀 이미지에서도 품질 분석·저장·빈 After·캐시·외부 요청 없음 검증을 통과했습니다. 기존 사진 타일 편집은 단일 분석 경로를 유지합니다. 조작 FPS 및 이전 GPU 비교 23개는 이번 품질 변경에서 새로 측정하지 않았습니다.

품질 한계: 원본 447×447 사진의 없는 디테일은 복원하지 않습니다. 창·거울은 촬영 당시 모습을 유지하며, 도기는 실제 제품 형상 대신 편집 가능한 기본 모형입니다. 러그·조명·액자·샤워 커튼 등의 장식과 가려진 면을 모두 복원하지 않으며, 타일 규격·방 안 상대 위치는 추정입니다. 이동에 따라 반사·그림자·숨은 면을 물리적으로 다시 계산하는 기능은 아닙니다. 결과를 실사 복원이나 실측으로 표시하지 않습니다. Supabase 실제 연결·마이그레이션 적용·사용자 격리·배포는 미실행입니다.

## 2026-09-06 사진 재구성 Before / After 추가

- 홈의 **사진으로 비교 공간 만들기**에서 사진과 방 치수를 입력하고, 브라우저 분석으로 기존 공간의 Before 초안을 만듭니다. After는 같은 방 치수·카메라·화면 비율의 빈 방으로 시작합니다. 기존 사진 편집과 기본 공간 프로젝트는 유지합니다. 사용 흐름과 추정 기준은 [재구성 안내](reconstructed-comparison.md)에 있습니다.
- Vitest 최종 **24개 파일, 187개 테스트 통과**. Before/After 편집 분리, 견적의 After 전용 집계, 공유 치수 변경과 단일 undo, 전환의 revision 불변, v1 읽기/v2 조건부 저장, 원근 배치와 잘못된 입력, 자재 버전과 양쪽 이력 참조를 검증했습니다. 프로젝트 복제 후 공유 자산 보존, 24시간 미참조 내부 캐시 정리 및 일반/수정 자재 보존도 포함합니다.
- 새 Playwright 4개 시나리오는 실제 욕실 사진의 로컬 모델 분석, 사진 면 네 점·깊이 구간·도기 규격 수정, 후보 제외/undo, Before 확정 후 빈 After와 빈 견적, 공유 치수/undo, 재진입/복제, 4096px 비교 출력, 391px 모바일 생성/확정, 잘못된 파일/치수와 취소를 검증했습니다. 실제 모델 응답을 지연한 뒤 취소하고 다른 프로젝트를 생성해도 늦은 결과가 저장되지 않는지 확인했습니다.
- Playwright 최종 전체 **36개 시나리오 통과, 6.0분**. 시스템 Chrome/SwiftShader에서 새 재구성 4개와 기존 편집·견적·공간 치수·벽/바닥 보정 32개를 함께 재실행했습니다. 결과는 test-results/comparison-final-pass에 있습니다. 검사 중 발견한 기존 제품 undo/redo 선택 해제 문제도 수정했습니다. 복원한 장면에 제품이 남아 있으면 선택을 유지하고, 삭제되었거나 편집 대상이 바뀌면 해제합니다. 별도 회귀 시나리오와 상태 테스트 4개도 통과했습니다.
- 최종 npm run typecheck, npm run lint, npm run build 모두 통과했습니다. Next.js 16.3.4 프로덕션 빌드에서 페이지와 API 경로가 정상 생성되었습니다. 새 코드의 Prettier 형식 검사도 통과했습니다.
- 실제 GPU 비교 렌더 검증 **23개 통과**: NVIDIA GeForce RTX 4070 Ti / ANGLE Direct3D11 / 시스템 Chrome 152. Before의 타일·기구·색감, 각 장면 색감 분리, 같은 UV의 슬라이더, 원근 사각형 기구, PNG/JPG 비교 출력, 출력 성공/실패 후 화면 복원을 확인했습니다. After를 여섯 번 편집하는 동안 변경되지 않은 Before의 재합성은 0회였습니다. 기존 렌더러 11개 검사와 4096px 출력 품질 복원도 통과했습니다. 재현 명령은 npm run test:comparison 및 npm run test:webgl입니다.
- 별도 실제 모델·저장·렌더 통합 검증은 시스템 Chrome의 SwiftShader에서 통과했습니다. 욕실 사진 한 장에서 바닥과 세 벽, 거울·변기·창·세면대를 배치하고 근거가 약한 문 후보는 미배치로 남겼습니다. Before에는 자재 면 4개/기구 4개, After에는 적용 자재와 기구가 각각 0개였습니다. 6종 기본 모형 생성, 내부 캐시 재사용, 저장/재진입/복제, 취소와 외부 HTTP 요청 0건을 확인했습니다. 결과와 화면은 test-results/reconstruction-engine에 있습니다.
- 해당 사진의 콜드 분석·재구성 전체 소요 시간은 약 **5.83초**였습니다. 이 수치는 한 장면의 실행 시간이며 일반적인 인식 정확도나 FPS가 아닙니다. 이번 기능에서 조작 FPS를 새로 측정하지 않았습니다. 기존 성능 측정은 아래 각 기록의 장면 조건에만 해당합니다.
- 타일 격자 근거가 부족한 면은 대표색과 줄눈 0mm로 시작하고, 사용자가 규격/줄눈을 지정합니다. 사진에 보이는 깊이의 기본 대응값 65%는 추정입니다. 기구는 단순 2D 레이어이며 숨은 면·반사·조명을 이동마다 물리적으로 복원하지 않습니다. 입력 사진 한 장으로 모든 배치나 치수를 정확히 복원했다고 표시하지 않습니다.
- 서버 입력 검증과 참고 사진 참조를 포함하는 202609060001_comparison_references.sql을 준비했습니다. Supabase 실계정 연결·마이그레이션 실행·사용자 격리, 외부 배포는 미실행입니다. 로컬 자료의 자동 업로드는 없습니다.

## 2026-09-06 공간 치수 기반 기본 공간 추가

- 새 프로젝트와 기본 공간 시작에서 가로·깊이·높이를 입력합니다. 기본값은 각각 2.4m이며, 가로·깊이는 0.5–20m, 높이는 1–6m 범위를 검증합니다. Three.js로 생성한 배경과 바닥·세 벽의 투영 좌표가 같은 카메라를 사용합니다. 기존 사진과 이전 기본 공간은 자동 변환하지 않습니다.
- 최종 Vitest 전체 **21개 파일, 157개 테스트 통과**. 새 테스트 28개는 방 투영·유효 범위·면적·타일 반복, 제품의 실제 규격·투명 여백·원근 크기·상대 위치, 수동 면의 연결 해제/복원, 견적 연동, 저장 검증·충돌·공유 자산 참조를 확인합니다.
- 최종 Playwright 전체 **32개 시나리오 통과, 5.1분**. 시스템 Chrome과 SwiftShader에서 실행했으며 결과는 `test-results/parametric-final-e2e`에 있습니다. 기존 사진의 자동 타일 적용·바닥/벽 경계 수정·수동 편집·제품·견적 흐름도 포함합니다.
- 기본 공간 생성·입력 검증·취소·중복 실행 방지·지연 결과 무시, WebGL 생성 실패 후 재시도, 읽기 전용 탭, 320px/390px에서 생성과 크기 변경을 확인했습니다. 생성 배경의 기본형·넓은 방·깊은 방·높은 방 캡처는 `test-results/room-background-check`에 있습니다.
- 2.4×2.4m 바닥의 견적 4박스가 가로 3.6m 적용 후 6박스로 갱신되고, 수정한 단가가 유지됨을 확인했습니다. 직접 입력한 면적·수량은 유지되며 실행 취소/다시 실행, 새로고침, 복제와 PDF의 공간 설정 치수 안내도 검증했습니다.
- 제품을 직접 등록하고 설치 면에서 앞뒤 이동할 때 원근 크기가 달라지는지 확인했습니다. 실제 드래그 후 이전 위치의 픽셀에 잔상이 없고, 방 크기 변경 후 상대 위치와 130% 배율이 유지됩니다. 실행 취소/다시 실행·새로고침 및 4096×2731 PNG 출력도 통과했습니다.
- 수동 보정이 있는 공간의 크기를 바꿀 때 초기화 항목과 확인 체크를 표시합니다. 적용 시 새 배경·면·제품 배치를 한 명령으로 확정하고, 실행 취소로 이전 배경과 보정을 함께 복원합니다. Before는 현재 공간 치수의 빈 배경을 사용합니다.
- `npm run typecheck`, `npm run lint`, `npm run build` 모두 통과했습니다. 이번 추가 검증은 기능 검증이며 FPS를 새로 측정하지 않았습니다. 아래 성능 기록은 해당 기록에 명시된 기존 장면의 측정값입니다.
- 서버 입력 스키마는 공간 치수와 제품 배치 정보를 보존하도록 준비했습니다. Supabase 실계정 저장·사용자 격리, 외부 배포, 실제 프린터 출력은 미실행입니다. 제품은 2D 이미지이므로 설치 면 변경이 제품의 촬영 방향이나 3D 형태를 자동으로 바꾸지는 않습니다.

## 2026-09-06 자재 가격 및 프로젝트 견적 추가

- 자재 폼에서 판매 단위·단가·포장 정보·여유율을 등록하고, 공간에 적용한 버전의 값을 견적에 복사합니다. 견적에서 수정해도 자재 버전은 유지됩니다.
- Vitest 전체 **17개 파일, 129개 테스트 통과**. 신규 계산 테스트 19개와 저장 통합 테스트 4개에는 박스 환산·올림 경계·가격 미등록/0원·도기 단위별 수량·긴 상품 정보·버전 보존·견적 복제·저장 충돌·오래된 저장 응답·장면 undo 보존이 포함됩니다.
- Playwright 시스템 Chrome에서 견적 3개 시나리오를 검증했습니다: 실제 자재 등록과 적용 → 견적 기본값 → 실측 12㎡·여유 10%·1.44㎡/박스에서 10박스 → 견적 단가 수정 → 새로고침 → 자재 새 버전 추가에도 기존 견적 유지 → 추가 비용과 PDF 출력. 도기 수량 확인·제외·수동 수량·단위 변경 재확인·공간 변경 감지 및 명시적 다시 가져오기도 포함합니다.
- 견적 저장에 한 번의 QuotaExceededError를 주입하여 기존 저장본과 현재 입력 보존, 재시도 성공을 확인했습니다. 두 번째 탭에서 견적 열기와 읽기 전용도 확인했습니다. 실제 저장 장치를 채우지 않았습니다.
- 고객명에 HTML처럼 보이는 문자열을 넣어 인쇄창에 문자 그대로 표시되고 이미지 요소가 생기지 않는지 검증했습니다. PDF 파일과 화면 캡처는 test-results/quote-final-e2e에 생성됩니다.
- 기존 편집 핵심 흐름 3개(타일·보호·색감·출력, 도기 이동·undo·가림·배경 복원, 저장 직전 이동 후 복귀)도 통과했습니다. 결과는 test-results/quote-editor-regression에 있습니다.
- 편집기 상단은 390px와 320px에서 견적 버튼 직접 열기를 확인했습니다. 320px에서 뒤쪽 버튼이 넘치던 문제를 좁은 화면 간격 조정으로 수정한 뒤 모든 상단 버튼이 화면 안에 들어오는 것을 확인했습니다.
- 별도 UI 검증에서 1440×1000 및 390×844 견적 모달을 확인했습니다. 2×150,000원에서 10,000원 할인 후 세율 10%를 적용한 319,000원이 화면/인쇄에서 일치했고 처리되지 않은 페이지 오류와 모바일 가로 넘침은 0건이었습니다. 캡처는 test-results/quote-ui-review에 있습니다.
- TypeScript, ESLint, 프로덕션 빌드를 실행했습니다. 서버 모드의 견적/가격 스키마 전달 경로는 준비됐지만 Supabase 실계정 저장·권한 격리 및 외부 배포는 실행하지 않았습니다. 브라우저 PDF 생성은 확인했으며 실제 프린터 출력은 미실행입니다.

## 빌드와 단위 테스트

| 명령                | 실행 결과                                                                     |
| ------------------- | ----------------------------------------------------------------------------- |
| `npm run build`     | Next.js 16.3.4 프로덕션 빌드 성공, 페이지와 API 경로 생성                     |
| `npm run typecheck` | TypeScript 오류 없음                                                          |
| `npm run lint`      | ESLint 오류·경고 없음                                                         |
| `npm test`          | Vitest 6개 파일, 58개 테스트 통과 (자동 적용 추가 후)                         |
| `npm audit`         | 설치 시 알려진 취약점 0개. 향후 결과는 보안 데이터 갱신에 따라 달라질 수 있음 |

단위 테스트 구성:

- `tests/render-math.test.ts`: 12개. 원근 정·역변환, 교차/오목/퇴화 네 점 거절, 실제 규격과 줄눈, 반장 엇갈림, 회전·시작점, seed 재현, 브러시 순서, 다중 보호 영역, 원형 브러시 좌표, 출력 크기.
- `tests/editor-state.test.ts`: 5개. 비교·선택·줌의 편집 revision 불변, 연속 조작을 한 명령으로 확정, 50개 undo/redo 한도, 오래된 저장 응답과 최신 편집 보존.
- `tests/image-validation.test.ts`: 8개. 이미지 바이트·MIME·크기·해상도 및 손상 입력 검증.
- `tests/storage.test.ts`: 7개. 두 연결의 조건부 저장 충돌, 불변 자재 버전, 복제·history 공유 자산 정리, 24시간 업로드 유예와 원본 참조, 참조 오류·용량 오류 시 롤백, 공용 예시와 자산 ID 보호.
- `tests/storage-validation.test.ts`: 15개. 서버 입력 스키마의 유효/잘못된 좌표·치수·history·기준점, 클라이언트 소유권 제거, 다중 마스크와 내부 구멍 직렬화, 경계점 총수 제한.
- `tests/auto-surfaces.test.ts`: 11개. 실제 분할 픽셀에서 경계 추출, 내부 구멍 보존, 겹친 벽/바닥 픽셀 제외, 작은 잡음 제거, 잘못된 입력과 복잡한 경계 제한. 무작위 마스크도 픽셀 단위로 대조합니다.

용량 테스트는 `QuotaExceededError`를 주입합니다. 실제 디스크나 브라우저 저장 공간을 채우지 않았습니다.

## 사용자 흐름과 실제 렌더링

`npm run test:e2e`는 Playwright Chromium에서 실제 업로드·등록·UI 입력·IndexedDB·WebGL·다운로드 경로를 실행합니다. 재현성을 위해 이 테스트의 WebGL은 SwiftShader를 사용하며 성능 수치로 사용하지 않습니다.

초기 수동 편집 실행: **6개 통과, 41.2초**. 자동 적용 추가 후 전체 재검증은 아래 추가 기록을 참고하세요. 기본 테스트 출력은 `test-results/e2e/`를 사용해 별도 Chrome 검증 보고서를 보존합니다. 수동 편집 흐름:

1. 사진 → 바닥·벽 → 직접 등록한 타일 → 보호 영역·색감 → Before/After·슬라이더 → 저장·새로고침 → PNG 다운로드. 픽셀과 문서 상태를 비교합니다.
2. 투명 제품 직접 등록 → 배치·드래그 → 실행 취소·다시 실행 → 가림 → 가져온 배경 복원 → 두 번째 읽기 전용 탭 → 새로고침.
3. JPG 확장자를 붙인 비이미지 파일 거절.
4. 자동 저장 500ms 전에 뒤로 이동해도 다시 들어오면 마지막 편집 복원.
5. 경계점 드래그 중 Escape 후 추가 포인터 이벤트가 와도 취소 유지.
6. 비동기 배경 적용 중 취소하면 뒤늦은 이미지 인코딩 결과가 프로젝트에 적용되지 않음.

최종 확장 검증에서는 200×200 정면과 400×200 측면 제품 이미지를 실제 등록했습니다. 방향을 바꾸면 폭·위치를 유지하고 높이에 새 이미지 비율을 적용하며, 새 기준점·undo/redo·잠금도 확인했습니다. 이미지 메타데이터 오류와 지연 응답 중 Escape·다른 방향 선택·삭제에 대한 회귀 검증을 통과했습니다. JPEG 좌우 비교도 실제 다운로드해 형식, 800×300 크기(전체 긴 변 800px 원본 한도), Before/After 양쪽 픽셀을 확인했습니다.

`npm run test:webgl`은 시스템 Chrome의 실제 앱 렌더러와 shader를 실행합니다. 원본·불투명 타일·보호·분할 비교·제품 투명도·이동 잔상·가림의 실제 픽셀, 네 점 텍스처 정면 보정, 비교 출력의 전체 크기 제한을 확인했습니다. 미리보기에서 원본을 미리 읽지 않는 점, 4096×3072 출력과 4096px 마스크/2048px 텍스처 atlas, 내보내기 성공·실패 후 이전 화면/품질 복원도 통과했습니다.

`npm run test:images`는 시스템 Chrome에서 7개 검증을 통과했습니다. EXIF 6 이미지의 방향 정리와 원본 바이트 보존, 직접 올린 타일의 네 점 보정, 자재 버전 2 추가, 수동 제품 배경 지우기와 undo, 원본 알파 보존, 새로고침, 두 번째 탭의 등록 금지를 확인했습니다.

`npm run test:ui`는 실제 편집 화면에서 수동 복제 도장 영역 지정·Alt 원점 선택·미리보기·취소·재적용을 검증했습니다. 취소 시 장면이 동일하며, 적용 시 별도 배경 자산이 생기고 원본 ID 및 마스크 밖 픽셀이 유지됩니다. 모바일 390×844에서 자재·속성 드로어와 슬라이더, 닫기 동작을 확인했습니다. JS pageerror는 0개입니다.

모바일 헤더는 최종 수정 후 390px와 320px에서 다시 검증했습니다. 프로젝트 정보와 작업 버튼을 두 줄로 표시하며, 헤더와 문서의 너비가 화면 너비와 같고 모든 버튼이 안쪽에 위치합니다. 도움말과 양쪽 패널 열기/닫기도 통과했습니다. 이후 전체 UI 재검증에서도 390px 헤더 너비와 드로어 동작을 확인했습니다.

`npm run test:failure`는 임시 Chrome 컨텍스트에 실패를 주입합니다. WebGL2 컨텍스트 생성을 실패시키면 오류 안내가 나타나고 무한 로딩 없이 프로젝트/원본이 유지되며, 실패를 해제한 뒤 재진입하면 렌더링됩니다. 프로젝트 저장에 한 번 `QuotaExceededError`를 주입해 이전 IndexedDB 문서와 현재 입력이 유지되는 것을 확인했습니다. 명시적 저장 재시도 후 오류 알림이 사라지고 새로고침으로 마지막 편집을 복원했습니다. 실제 디스크 공간은 변경하지 않았습니다. 처리되지 않은 페이지 오류는 없었습니다. WebGL 실패 컨텍스트에서 출처를 식별하지 못한 콘솔 404 메시지 한 건이 기록됐으며, 캡처된 HTTP 실패는 없었습니다. 보고서와 화면은 `test-results/failure-qa/`에 생성됩니다.

Codex의 실제 브라우저 화면에서도 가상 욕실 BEFORE 사진을 일반 업로드 흐름으로 열고 바닥 네 점, 타일, 변기·세면대 보호 영역, 비교 슬라이더를 직접 조작했습니다. 같은 위치의 원본과 변경된 바닥, 보호된 물체, 비교 시 숨겨지는 편집 핸들을 시각적으로 확인하고 저장했습니다. 미리 만든 After 이미지는 사용하지 않았습니다.

## 요구사항 A–L 대응

| 시나리오                      | 검증 근거 및 상태                                                                            |
| ----------------------------- | -------------------------------------------------------------------------------------------- |
| A 신규 타일 즉시 선택         | E2E의 직접 등록·적용, 통과                                                                   |
| B 바닥 변경 시 다른 영역 유지 | E2E/실제 WebGL 보호 픽셀·독립 벽, 가상 욕실 화면 확인, 통과                                  |
| C 300×600과 600×600 반복 구분 | mm 반복·줄눈 단위 테스트 및 다른 규격의 벽/바닥 적용, 통과                                   |
| D Before/After 상태 유지      | 장면·history·revision·화면 bounds·원본 픽셀 비교, 통과                                       |
| E 비교 전환에 AI 호출 없음    | 비교는 로컬 상태/렌더러만 사용. AI 서비스 호출 구현 자체가 없으며 AI는 미연결 안내만 표시    |
| F 제품 이동 잔상 없음         | E2E 및 실제 WebGL 이전 위치 픽셀 검증, 통과                                                  |
| G 색감이 원본/UI에 영향 없음  | E2E Before 원본 픽셀과 상태, 실제 화면 확인. 보정은 WebGL 이미지에만 적용                    |
| H 새로고침 복원               | 장면·자재 버전·위치·마스크·색감·history 비교, 통과                                           |
| I AI 처리 실패                | 후속 범위, 미실행                                                                            |
| J 오래된 AI 결과              | 후속 범위, 미실행                                                                            |
| K 출력에서 편집 도구 제외     | 실제 PNG 다운로드 후 경계 픽셀과 렌더러 결과 비교, 통과                                      |
| L 서버 사용자 격리            | Supabase 연결·SQL 실행 환경 없음. 마이그레이션/정책/SQL 검증 시나리오 준비, 실제 검증 미실행 |

## 조작 성능

성능은 E2E의 소프트웨어 WebGL과 별도로 측정했습니다.

| 조건/지표                 | 측정값                                                    |
| ------------------------- | --------------------------------------------------------- |
| 브라우저                  | Chrome 152.0.7977.76, headless, `next dev`                |
| GPU                       | NVIDIA GeForce RTX 4070 Ti, ANGLE Direct3D11              |
| 브라우저 논리 프로세서 수 | 16                                                        |
| 작업 화면                 | 1920×1080                                                 |
| 사진/렌더 크기            | 1536×1024, 표시 크기 1254×836                             |
| 장면                      | 타일 면 1, 2D 제품 1, 접지 그림자 1, 보호 다각형 1        |
| 준비/측정 시간            | 자재 캐시 준비 후 1.5초 준비, 5.011초 측정                |
| 입력                      | 약 16ms 간격으로 실제 React 슬라이더에 307개 input 이벤트 |
| 최종 캔버스 draw 제출     | 255회, **50.89회/초**                                     |
| 입력→draw 제출 지연 p95   | **10.9ms**                                                |
| long task                 | 1개, 최대 56ms                                            |

이 장면에서 30fps 목표를 넘는 렌더 제출 속도를 확인했습니다. 표는 최초 로컬 완성 시점의 재실행 값입니다. 물리 디스플레이에 표시된 프레임 수나 실제 휴대폰 성능을 측정한 값은 아닙니다. rAF 호출 횟수를 제품 FPS로 사용하지 않았습니다. 더 많은 면·큰 마스크·큰 자재에서 같은 속도를 보장하지 않습니다. 원본 보고서는 실행 시 `test-results/ui-qa/report.json`에 생성되며, 최초 기록은 [UI 검증 JSON](local-ui-verification.json)과 [실패 복구 검증 JSON](local-failure-verification.json)에도 보관했습니다. 바닥 합성 수정 후 측정은 아래 추가 기록을 참고하세요.

## 미실행과 품질 한계

- Supabase 실제 인증, 마이그레이션 적용, RLS/Storage 차단, 두 사용자 분리, 서버 업로드·정리 재시도는 연결 후 검증해야 합니다. `supabase/README.md`와 `supabase/tests/security.sql`의 절차를 참고하세요.
- AI I/J, 자동 배경 제거·3D 배치는 완료로 표시하지 않습니다. 벽·바닥 자동 감지는 아래 추가 범위로 구현했습니다.
- 실제 저사양 GPU, Safari/Firefox, 모바일 기기, 브라우저 강제 종료 순간의 전원 장애 복구는 검증하지 않았습니다. 진행 중인 미확정 드래그는 자동 저장되지 않습니다.
- 복원 배경은 긴 변 2048px 한도입니다. 원본을 사용한 최대 4096px 출력에서도 복원 배경의 세부 묘사는 확대됩니다.
- 명암 보존은 저주파 추정이며 사진에 따라 기존 무늬가 남을 수 있습니다. 값을 0으로 낮출 수 있습니다. 2D 방향·설치 크기·그림자는 수동 합성의 추정이며 실제 시공 가능성 검증이 아닙니다.

## 구현 시 확인한 공식 문서

설치 및 App Router 구조는 [Next.js 설치 문서](https://nextjs.org/docs/app/getting-started/installation), 입력 색상/마스크와 출력 변환은 [Three.js 색상 관리](https://threejs.org/manual/en/color-management.html), 캔버스/렌더 타깃/출력 한도는 [WebGLRenderer API](https://threejs.org/docs/pages/WebGLRenderer.html)를 참고했습니다. 저장 완료 표시는 [IndexedDB 트랜잭션](https://developer.mozilla.org/en-US/docs/Web/API/IDBTransaction), 서버 파일 접근 정책은 [Supabase Storage 정책](https://supabase.com/docs/guides/storage/security/access-control)에 맞춰 작성했습니다. 실제 설치 버전은 `package-lock.json`에 고정되어 있습니다.

## 추가 구현: 자재 클릭으로 벽·바닥 자동 적용

최종 검사: **프로덕션 빌드·타입 검사·린트 통과, 단위 테스트 58개 통과, 전체 E2E 9개 통과(1.2분)**. 마지막 E2E는 병렬 검증 간 산출물 충돌을 피하기 위해 `npx playwright test --output=test-results/final-e2e`로 단독 실행했습니다. 앞선 동시 실행의 trace 파일 경로 충돌은 앱 기능 실패와 구분해 처리했습니다.

후속 사용자 요청에 따라 **벽 타일 → 차콜 스톤** 두 번의 클릭만으로 실제 사진의 벽을 찾아 적용하도록 변경했습니다. 사진에 지정된 면이 없다면 Google DeepLabV3 MobileNetV2 ADE20K 모델을 실행합니다. 이미 면이 있으면 바로 자재만 바꾸며, 처음 분석할 때 다른 종류의 면도 함께 준비해 후속 바닥 적용에 분석을 반복하지 않습니다. 기존 수동 면과 보호 영역은 유지합니다.

- 분할 결과는 실제 모델의 픽셀에서 정확한 윤곽선과 내부 구멍으로 변환합니다. 임의 사각형이나 예시 사진 전용 마스크를 적용하지 않습니다.
- 전체/개별 적용 대상을 선택할 수 있습니다. 생성과 자재 적용을 한 편집 명령으로 저장하므로 undo/redo가 가능합니다.
- 모델 파일과 WASM 실행 파일 약 3.66MB가 앱에 포함됩니다. 사진은 Web Worker에 전달하며 원격 서버로 업로드하지 않습니다. 모델 요청도 같은 로컬 출처의 정적 파일 GET만 허용합니다.
- `npm run test:segmentation`에서 실제 모델 실행을 검증했습니다. Chrome 152, 단일 스레드 WASM CPU, 1536×1024 입력 → 512×341 분할. 최초 3.90초, 모델 재사용 3.34초였습니다. 편집기는 결과를 별도로 캐시하므로 단순 재질 변경 시 추론을 다시 하지 않습니다.
- 가로/세로 사진 비율, 벽 세 지점·바닥, 변기·세면대·거울·창 중심의 제외를 확인했습니다. 메인 스레드가 응답했고 외부 요청과 처리되지 않은 오류는 0건이었습니다. [실제 추론 보고서](local-segmentation-verification.json).
- `e2e/auto-apply.spec.ts`의 실제 자동 적용·바닥 캐시·undo/redo, 모델 로드 실패 후 재시도, Escape 취소 뒤 늦은 결과 무시와 캐시 재사용 3개 흐름이 통과했습니다. 저장된 문서 크기는 예시 검증에서 history 포함 약 113KB였습니다.
- 벽 적용 시 확인 지점 RGB는 (209,207,206) → (85,92,90)으로 변경됐고, 바닥·변기·거울 확인 지점은 같았습니다. 후속 바닥 적용은 바닥만 (148,146,152) → (180,165,142)로 바뀌었습니다. 이 측정은 확인 지점에 대한 검증이며 모든 사진/픽셀의 정확도 보장은 아닙니다.

실제 브라우저에서도 기존 예시 프로젝트를 열어 **벽 타일 → 차콜 스톤**만 눌러 결과를 확인했습니다. 문/문틀과 작은 수전의 일부는 벽으로 오분류될 수 있습니다. 맞닿은 여러 벽은 RGB 코너 근거 없이 임의로 분할하지 않으며, 원근/실제 치수는 추정입니다. 경계 브러시·지우개, 별도 수동 면, 원근점으로 수정할 수 있습니다. 고화질 생성형 AI 보정과 자동 제품 배경 제거는 이번 추가 범위에도 포함하지 않았습니다.

모델 API 및 출력 형식은 [TensorFlow 공식 DeepLab 문서](https://github.com/tensorflow/tfjs-models/tree/master/deeplab)를 확인했습니다. 고정된 모델/라이선스/해시와 런타임 고지는 `public/models/`에 포함합니다.

## 추가 수정: 바닥 가장자리·원근·명암

2026-09-06 사용자 비교 이미지에서 기존 수동 바닥 영역이 왼쪽 벽에 닿지 않는 문제를 확인했습니다. 기존 면이 있으면 자재만 바꾸는 동작이 과거의 좁은 경계를 계속 사용했습니다. 큰 보호 다각형은 제품 주변에 기존 바닥을 남겼고, 항상 표시되던 보호 오버레이는 제품을 노랗게 보이게 했습니다.

- `바닥 경계 다시 맞추기`는 저장된 사진을 다시 분석합니다. 자재 버전·시공·색감·입력 치수는 유지하며 변경된 원근은 추정으로 표시합니다. 기본값은 보호 영역 유지이며, `보호 경계도 함께 다듬기`를 선택해야 바닥 내부의 과도한 보호 영역을 줄입니다. 물체 인접 한 픽셀은 보수적으로 유지합니다. 한 번의 undo로 이전 장면을 복원합니다.
- 바닥 원근은 문틀의 잘린 끝점 대신 관측된 좌우 바닥 경계와 뒷벽 접점에 맞춥니다. 실제 예시의 분할 마스크 31,124픽셀은 바뀌지 않았으며, 경계선 중앙 오차가 왼쪽 11.79→0.45px, 오른쪽 3.78→0.32px로 줄었습니다(512×341 분할 기준). 이는 실측 치수/모든 사진의 정확도를 보장하지 않습니다. [원근 검증](local-floor-geometry-verification.json).
- 선택하지 않은 면과 평소 보호 영역은 색상 오버레이를 표시하지 않습니다. 보호 편집 도구에서만 보호 표시를 보여줍니다.
- 명암은 각 면 내부의 선형 휘도에서 계산하고 보호 물체·구멍·다른 면을 통계와 필터에서 제외합니다. 유효 면의 70% 밝기 분위수는 그림자와 반사광의 영향을 줄이려는 휴리스틱이며 물리 조명 복원이 아닙니다. 줄눈은 픽셀 면적에 대한 실제 폭을 보존하도록 계산합니다.
- 마스크의 0.75px 내측 안티앨리어싱은 기존 coverage보다 커지지 않습니다. 밖으로 추가된 픽셀 0, 경계 완화 1,092픽셀을 확인했습니다. 모델의 큰 계단형 윤곽 자체를 정밀 복원하는 기능은 아닙니다. [명암·줄눈·경계 검증](local-floor-shading-verification.json).

최종 프로덕션 빌드·타입 검사·린트 통과, **단위 67개 / 전체 E2E 11개 통과**. 전체 E2E는 `npx playwright test --output=test-results/floor-fix-final-e2e`로 1.2분 걸렸습니다. 신규 경계 회귀는 실제 사진의 왼쪽 접점 4곳·사진 아래 끝 9곳·제품 발밑 5곳에서 각 3×3 픽셀 적용을 확인하고 제품/벽 7곳에서 원본 RGB 차이 0을 확인했습니다. 기본 보호 유지, 선택적 다듬기, 설정/undo/redo/reload 보존과 모델 실패 시 원문서 보존도 통과했습니다. [경계 검증](local-floor-refit-verification.json). 전체 픽셀의 시각적 정확도 보장은 아닙니다.

명암/줄눈 수정 후 같은 RTX 4070 Ti·Chrome 152·1920×1080·1면/1제품 장면의 UI 성능을 다시 측정했습니다. 5.010초 동안 입력 313개, 최종 draw 제출 262회(**52.30회/초**), 입력→draw p95 **10.2ms**, long task 0이었습니다. 마지막 마스크 AA 추가 직전 측정이며 AA는 마스크 변경 때의 캐시 생성에만 적용됩니다. 매 프레임 셰이더 샘플 수는 늘리지 않았지만, 이 수치를 큰 마스크를 드래그하는 성능으로 해석하면 안 됩니다. [성능 재측정](local-floor-ui-verification.json).

고해상도 실제 내보내기에서도 자동 분할의 작은 계단형 경계와 일부 회색 테두리가 남는 것을 확인했습니다. `tests/floor-lightstone-capture.ts`는 같은 마스크·원근·텍스처에서 명암 0.25와 0.65만 비교하는 시각 진단 스크립트입니다. 자동 경계가 모든 사진에서 매끈하게 맞는다고 주장하지 않으며, 정밀 마감은 경계 수동 보정이 필요합니다.

현재 열려 있던 사용자 예시 욕실에는 추가로 **사진별 수동 보정**을 적용했습니다. 원본을 확대해 벽 접점과 제품의 실제 발·설치 테두리를 따라 42점 경계를 UI로 지정하고, 제품은 경계의 오목한 부분으로 제외했습니다. 기존의 거친 보호 다각형을 정리했으며 명암 보존은 0.65로 조정했습니다. 원본과 같은 화면 위치에서 Before/After를 확인하고 프로젝트·썸네일을 저장했습니다. 이 사진별 편집을 자동 감지 성능이나 범용 예시 전용 코드로 취급하지 않습니다. 제안 좌표는 [수동 보정 참고 데이터](local-example-floor-manual-reference.json)이며 자동 적용 코드에서 읽지 않습니다.

## 추가 수정: 벽의 원근과 물체 보호

2026-09-06 클라우드 화이트 비교에서 문·문틀이 벽으로 칠해지고 세 벽이 하나의 평면처럼 보이는 문제를 보완했습니다.

- 같은 로컬 모델의 작은 logits 출력과 RGB 경계 근거를 함께 사용해 문틀·수전·선반 등 보호를 보완했습니다. 예시의 기존 바닥 분할은 바이트 단위로 동일합니다. 최초/반복 실행 약 3.6~4.0초, 벽 후처리 약 154ms였으며 외부 사진 전송은 없습니다. [보호 검증](local-wall-protection-verification.json).
- 바닥 뒷모서리, 천장 접점, 세로 경계가 함께 지지하는 경우 정면·왼쪽·오른쪽 벽으로 분할합니다. 예시는 경계 2개와 벽 3개가 생성됐고 전체 벽 마스크의 합은 원래 분할과 동일했습니다. 화면 밖으로 연장되는 옆 벽은 사진 안의 부분 높이를 원근 기준으로 사용하고 타일을 위로 연장합니다. [원근 검증](local-wall-geometry-verification.json).
- `벽 경계 다시 맞추기`는 자재 버전·시공·색감·다른 면·제품·보호를 유지합니다. 반복 적용으로 치수가 계속 바뀌지 않고 한 번의 undo로 복구됩니다. 모델 실패와 취소 뒤 늦은 응답도 확인했습니다. [재지정 검증](local-wall-refit-verification.json).
- 벽별로 오염을 제외한 명암을 구하되 공통 기준 밝기를 사용합니다. 합성된 세 벽 R값 201/155/121은 하나로 계산한 기준과 같았고, 이웃 벽의 자재를 해제해도 다른 벽의 밝기는 바뀌지 않았습니다. 바닥은 기존 독립 기준을 유지합니다. 새 벽 명암 기본값은 0.55이며 기존 설정은 보존합니다. [명암 검증](local-wall-shading-verification.json).
- 실제 예시 자동 적용 E2E에서 세 벽 확인 지점이 변경됐고 문·문틀·거울·창·수전·선반·휴지걸이·기존 제품 등 확인 지점은 원본 RGB와 같았습니다. 확인 지점 밖의 모든 윤곽 정확도를 뜻하지 않습니다. 확대하면 작은 계단과 회색 테두리가 남을 수 있습니다.
- 선택된 면의 SVG 조절점을 마지막에 그려 인접 면의 투명 클릭 영역이 조절점을 덮지 않도록 수정했습니다. 실제로 겹치는 정면 벽 q0을 드래그해 해당 점만 바뀌고 선택·다른 면·레이어 순서가 유지되는 회귀를 통과했습니다.
- 치수 입력은 추정/실측 상태를 자동으로 바꾸지 않습니다. `실측 치수로 확인`을 명시적으로 선택·해제하며 상태와 숫자의 저장·재진입을 Chrome에서 확인했습니다.

최신 벽 합성 코드의 실제 UI 성능은 RTX 4070 Ti·Chrome 152, 1920×1080 화면, 1536×1024 렌더, 타일 적용 벽 3개·미적용 바닥 1개·제품 0개에서 측정했습니다. 1.5초 캐시 준비 후 5.016초 동안 입력 310회, 최종 캔버스 제출 258회(**51.43회/초**), long task·페이지 오류 0건입니다. 물리 화면 표시 FPS는 아니며, 복잡한 복원 마스크나 여러 도기를 포함한 결과로 확대 해석하지 않습니다. [벽 작업 성능](local-wall-ui-verification.json).

벽 사진별 수동 윤곽 제안은 `docs/test-results/wall-manual-qa/`에 참고용으로 남겼습니다. 전체 제안을 현재 프로젝트에 적용했다고 주장하지 않으며, 자동 처리에서는 이 좌표를 읽지 않습니다. 이후 요청의 중심인 도기 추가·삭제·이동과 타일 연결을 일반 편집 기능으로 처리했습니다.

## 추가 구현: 도기 이동·삭제 뒤의 타일 연결

새 2D 제품은 벽·바닥의 타일 좌표·seed·마스크를 변경하지 않습니다. 제품·그림자를 별도 합성하므로 이동하거나 삭제하면 아래 타일이 드러납니다. 제품별 가림은 장면 위치의 가리는 물체를 의미하며 타일에 영구적인 구멍을 만들지 않습니다.

기존 사진의 도기는 먼저 가려진 배경을 복원해야 합니다. `사진 속 도기 분리·제거`에서 수동 다각형/브러시로 윤곽을 정하고 복제 도장 또는 가져온 배경을 사용합니다. 실제 복원된 픽셀과 명시적으로 선택한 면의 교집합에서만 타일 제외/보호를 해제합니다. 면의 외곽·원근 옆선·벽과 바닥의 접점으로 연결 범위를 나누고, 다른 영역의 기존 마스크는 재래스터하지 않습니다. 복원 픽셀의 알파 255만 타일 연결에 사용하므로 반투명 경계는 보수적으로 남을 수 있습니다. 바깥 윤곽과 원근이 틀리면 해당 면부터 보정해야 합니다.

`기존 제품을 이동 가능한 도기로 분리`를 선택하면 복원 전 이미지에서 같은 수동 윤곽을 오려 개인 자재와 제품 레이어를 만듭니다. 원본 RGB, 투명 구멍, 이미지 좌표의 위치·크기를 보존하고 배경·타일 복구·도기 추가를 한 undo 명령으로 확정합니다. 제거 영역만 지정하고 복원하지 않은 상태는 적용할 수 없고, 제품 분리 시 영역 전체를 복원하지 않으면 오류로 안내합니다. 생성형 배경 복원이나 자동 제품 윤곽 감지로 표시하지 않습니다.

단위 검사에서는 복원 영역 밖 100×100 표본의 마스크 포함 여부, 미선택 바닥/다른 벽, 기존 polygon·hole·stroke, 타일 설정·fixture, undo/redo와 서버 문서 파싱을 확인했습니다. 도기 추출은 alpha 1/128/0/255를 포함한 PNG에서 원본 RGB 바이트, bbox, 기준점, 독립된 개인 자재 버전, 원본 자산 보존을 실제 Chrome/IndexedDB와 PNG 디코딩으로 확인했습니다. 이 추가 이후 단위 테스트 **100개**가 통과했습니다. 서버 접속과 사용자 격리 L은 여전히 미실행입니다.

`e2e/fixture-tiling.spec.ts`는 실제 욕실의 벽 3개·바닥 1개에 자재를 적용하고 직접 제작한 투명 제품을 UI로 등록했습니다. 제품 이동 후 옛자리 151,790픽셀의 RGB 차이가 0이었고, 모든 새 제품을 삭제하면 전체 1536×1024 타일 이미지가 추가 전과 같았습니다. 가림·그림자·복제·삭제·undo/redo·저장·재진입을 거쳐도 타일 설정과 마스크가 유지됐습니다. 선택 핸들을 켜고 끈 두 PNG 출력도 모든 RGBA 바이트가 같았습니다. 출력은 더 높은 자재 품질을 사용하므로 미리보기와의 완전 동일 해시는 요구하지 않습니다. [새 도기 이동 검증](local-fixture-tiling-verification.json).

`e2e/original-fixture.spec.ts`는 원래 사진에 들어 있는 빨간 도기를 직접 만든 테스트 이미지로 검증합니다. 벽/바닥 제외 브러시와 보호를 설정한 뒤, 수동 윤곽·부분 복원 거부·배경 가져오기·도기 분리를 실제 UI로 실행했습니다. 원래 위치는 빨강을 유지하고, 제품을 이동·삭제하면 옛자리의 벽과 바닥 모두 파란 타일이 이어졌습니다. 한 번의 history 확정, undo/재진입, Before의 빨강·회색과 원본 PNG 바이트 보존, 페이지 오류 0을 확인했습니다. [원래 도기 분리 검증](local-original-fixture-verification.json).

복원 마스크를 저장할 때 사용하는 닫힌 다각형 작업은 97×71, 333×249, 4096×3072에서 내부 틈과 선택 밖 변경 픽셀 모두 0이었습니다. 실제 Canvas 외곽 1px 안티앨리어싱의 양자화 차이는 있을 수 있습니다. [복원 타일 연결 검증](local-restored-tile-coverage-verification.json).

적용 도중 취소하면 비동기 이미지 저장과 자재 버전 읽기가 뒤늦게 끝나더라도 장면에 반영하지 않도록 복원 세션을 다시 확인합니다. 취소/실패 전에 이미 등록된 새 개인 자재는 비활성화해 활성 목록에 남기지 않습니다. 불변 버전과 이미지 자체는 저장소의 복구·참조 보존 정책에 따라 남습니다. 복원 UI의 수동 도장·취소와 모바일 드로어도 `npm run test:ui` 재실행을 통과했습니다.

최종 결과: **프로덕션 빌드·TypeScript·전체 ESLint 통과, 단위 100개, 전체 E2E 18개 통과(3.1분)**. 마지막 전체 명령은 `npx playwright test --output=test-results/wall-fixture-complete-e2e`입니다. 초기 전체 실행에서 기존 취소 테스트가 실제 복원 없이 영역만 선택해도 적용 가능하다고 기대해 실패했습니다. 새 동작에 맞게 실제 복제 도장을 칠한 뒤 비동기 저장을 취소하도록 수정했으며, 별도의 자재 읽기 지연·취소 회귀와 함께 전체 재실행을 통과했습니다. [늦은 도기 응답 취소 검증](local-original-fixture-cancel-verification.json). 기능 검증을 모든 사진의 자동 경계 품질이나 물리적인 시공 정확도 보장으로 해석하지 않습니다.

## 2026-09-06 — 기본 예시 없는 시작 화면

- 홈의 욕실 사진과 예시 시작 버튼, 자재 관리·편집기의 예시 타일 자동 생성을 제거했습니다. 사진 업로드 및 직접 자재 등록으로 시작합니다.
- 이전 순정 예시 타일 네 개는 선택 목록에서만 숨깁니다. 이름만으로 사용자 자재를 숨기지 않으며 개인 복제·수정 버전·실제 공용 자재는 유지합니다. 기존 프로젝트와 실행 취소에서 사용하는 자재 버전·이미지는 삭제하지 않습니다.
- 새 Chrome 152 테스트 프로필에서 홈·자재 라이브러리의 빈 화면, 390px 모바일 가로 넘침 없음, 사용자 사진 업로드 후 면·제품·히스토리 0개, 자재·버전 자동 생성 0개, 새로고침 복원, 브라우저 오류 없음 등을 확인했습니다. [검증 결과](local-empty-start-verification.json). 스크린샷은 `test-results/empty-start/`에 보관합니다.
- 단위 테스트 **103개 통과**, TypeScript·전체 ESLint·프로덕션 빌드 통과. 예시 식별 회귀 3개는 이전 네 상품을 숨기면서 개인 복제와 수정된 자재를 유지하는지 확인합니다.
- 회귀 테스트의 욕실 사진은 실제 업로드 입력으로 넣고, 필요한 자재는 `tests/helpers/catalog-fixtures.mjs`에서 테스트 브라우저에만 명시적으로 준비합니다. 운영 코드에서 이 helper를 가져오지 않습니다.
- 전체 Playwright E2E **18개 통과(3.2분)**: 사진·직접 등록 자재·자동 벽/바닥 적용·제품 이동/가림/복제/삭제·원본 제품 분리·보호·Before·저장/재진입·내보내기·분석 실패/취소 회귀. 실행: `npx playwright test --output=test-results/empty-default-e2e`.

## 2026-09-06 — 업로드 없이 기본 공간으로 시작

- 홈의 **기본 공간으로 시작**과 **새 프로젝트**는 앱에 포함된 빈 방에서 바로 편집을 시작합니다. **내 사진으로 시작하기**와 드래그 업로드는 유지합니다. 기본 방에는 도기·거울·문·창·가구나 적용 자재가 없습니다.
- 기본 방의 세 벽·바닥을 수동 지정한 마스크와 원근으로 준비합니다. 마스크와 기준 네 점을 분리해 측벽 상단과 화면 하단까지 타일을 이어 붙입니다. 치수는 추정값이며 사용자 사진에는 이 전용 경계를 사용하지 않습니다.
- 이미지 생성은 개발 중 내장 imagegen 도구로 한 번 수행했습니다. 앱 실행 시 생성형 API·외부 키·업로드가 필요하지 않습니다. [배경과 생성 프롬프트](base-room-asset.md).
- 기존 단위 103개와 새 기본 공간 단위 3개 통과(총 106개), 관련 ESLint·TypeScript·프로덕션 빌드 통과.
- 전체 Playwright 실행에서 19개 통과. 새 재시도 테스트 한 개가 Next 안내 요소까지 선택하는 테스트 선택자 오류로 실패해 메시지로 범위를 좁힌 뒤 해당 테스트를 재실행하여 통과했습니다. 앱 코드 수정 없이 총 20개 시나리오 확인 완료. 최초 기록 `test-results/base-room-e2e/`, 재검증 `test-results/base-room-retry-e2e/`.
- 새 기본 공간의 업로드 없는 생성·빈 자재 목록·독립 면·저장/재진입, 세 벽과 바닥 타일 적용/변경, Before 정렬과 문서 불변, 1536×1024 PNG 출력 및 캔버스 픽셀 비교를 확인했습니다. 모델 요청을 차단한 상태에서도 기본 면 적용이 작동했고 모델 요청은 0개였습니다.
- 배경 503 실패 후 재시도, 연속 클릭으로 프로젝트 1개만 생성, 자재 자동 생성 0개를 확인했습니다. Chrome에서 홈 1440/1024/768/390px 가로 넘침이 없었고 데스크톱·모바일 및 실제 합성 전후 캡처를 시각 검토했습니다. 홈 캡처는 `test-results/base-room-start-ui/`, 합성 캡처와 출력은 위 E2E 기록에 보관합니다.
