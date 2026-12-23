# 화면에서 실제로 만들 수 있는 장면으로 지금 앱 점검 (step-187, 2026-12-23)

- 가지 `task/real-scenes`(main 115b651 위). 앱 기본은 바꾸지 않는다. 고치지도 않는다.
- 까닭: step-181–186은 표준 샤워가 있는 시험 장면으로 고쳤는데, 사용자는 After 시안에 표준 샤워를 놓을 수 없다(`shower-rest` 8.1절).
- 1·2·3절은 그림을 만들기 전에 적고 커밋했다.

## 1. 만들 수 있는 장면의 규칙

AI 내보내기는 After 시안만 그린다(`editor.tsx` `captureAiInput` → `getActiveScene`). Before는 방 크기를 줄 뿐이다.

| 것               | After에 놓을 수 있는 것                                                                                                                                                                               | 코드                                                   |
| ---------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------ |
| 방               | 가로·깊이 0.5–20 m, 높이 1–6 m의 상자 방                                                                                                                                                              | `room-dialog.tsx`, `room-validation.ts`                |
| 타일             | 용도(벽·바닥·둘 다)가 맞는 등록 타일. 벽 셋과 바닥을 따로 고를 수 있다                                                                                                                                | `editor.tsx` `applyMaterial`                           |
| 부분 타일        | 바닥·벽 셋의 네모 한 곳에 다른 타일. 50 mm 이상, 면 안, 서로 겹치지 않게. "띠로 추가"는 벽만                                                                                                          | `room-surface-regions.ts`, `region-editing.ts`         |
| 사진 제품의 종류 | 변기, 세면대, 하부장, 욕조, 샤워 설비, 수전, 거울, 유리 파티션, 거울 수납장, 벽 선반, 벽 수납장, 낮은 칸막이, 기타, 관리자가 더한 종류. 샤워 커튼·문·창은 고를 수 없다                                | `material-kinds.ts`, `types.ts` `listedCategories`     |
| 사진 제품의 면   | 바닥, 정면 벽, 왼쪽 벽, 오른쪽 벽. 처음에는 바닥 설치면 바닥, 벽 설치면 고른 벽(없으면 첫 벽인 왼쪽)에 놓이고 "제품 설치 면"으로 넷 중 어디로든 옮긴다. 정면·오른쪽·뒤·왼쪽 사진이 하나는 있어야 한다 | `applyMaterial`, `inspector.tsx`, `material-images.ts` |
| 표준 모형        | 놓은 사진 제품의 "표준 모형으로 보기"로만 들어온다. **변기·세면대·욕조뿐이다.** 크기는 제품 규격, 색은 사진에서 읽고 바꿀 수 있다. 고를 수 있는 것은 변기 뚜껑, 세면대 형태·그릇 모양뿐               | `standard-model-view.ts`, `standard-model-switch.tsx`  |
| 벽 구조          | 벽 홈(감실), 바닥까지 뚫린 벽 홈, 젠다이. 왼쪽·정면·오른쪽 벽, 24개까지. 따로 "선반" 구조는 없다. 바닥에서 띄운 젠다이(공중형)가 선반 모양이고, "벽 선반"은 사진 제품이다                             | `wall-features.ts`                                     |
| 천장             | 없음, 또는 SMC 천장(조명 켬·끔)                                                                                                                                                                       | `types.ts` `Scene.ceiling`                             |
| 기본 배치        | 관리자가 등록한 사진 제품 묶음(20개까지)을 한 번에 놓는다. 사진 제품만 들어간다                                                                                                                       | `fixture-layout-contract.ts`                           |
| 시점             | 정면·오른쪽·뒤·왼쪽 넷, 높이 각 0                                                                                                                                                                     | `ai-export/view.ts`                                    |

- **누가 놓는가:** "위생도기" 탭은 지금 관리자에게만 보인다(`fixture-access.ts`). 회원과 손님은 기본 배치로만 제품을 놓는다. 그래서 가장 많은 사람이 만드는 것은 기본 배치 방이다.
- 표준 샤워, 표준 거울·거울장·선반·유리 파티션·수전은 After에 놓을 수 없다.

**확인 함수:** `tests/real-scenes/makeable.ts`. `specProblems`(시험 장면), `designProblems`(앱이 저장한 시안), `assertMakeable`(어긴 설비 이름과 까닭을 말하고 멈춘다). 규칙이 앱에 코드로 있으면 그 함수를 부른다. 단위 시험은 `tests/real-scenes-makeable.test.ts` 7개. 새 나무는 모두 이것을 먼저 통과해야 한다.

**저장 나무 나누기**(`tests/real-scenes/sort-saved.ts`, 목록은 `test-results/real-scenes/sorted.json`):

| - **자리를 옮긴 13방(AI 그림을 보기 전에 정함):** 처음에는 앱이 고른 자리를 그대로 뒀다. 3D 입력만 보니 정면 벽으로 옮긴 세면대가 모두 변기 바로 위에 서 있었다(벽 제품과 바닥 제품의 빈자리를 따로 찾기 때문). 사람이라면 옆으로 옮기므로 02·04·07·11·12·14·17·19·21·25·28·31은 속성의 "면 가로 위치"를 적어 나란히 뒀다. 32는 젠다이를 만든 뒤 놓은 변기가 젠다이 뒤에 숨어 보이지 않아(4절) "면 깊이 위치"를 21 %로 적어 앞으로 꺼냈다.

- 나머지 제품은 앱이 놓은 자리 그대로다.

| 장면 폴더 | 내용이 서로 다른 장면 |
| ----------------- | --------: | --------------------: |
| 쓸 수 있는 장면 | 480 | 120 |
| 만들 수 없는 장면 | 291 | 140 |
| 모두(나무 100개) | 771 | 260 |

- 만들 수 없는 까닭은 291개 모두 표준 샤워다. 다른 까닭은 없다.
- 쓸 수 있는 장면에도 표준 세면대·욕조·변기가 들어 있다. 종류와 설정은 화면에서 되는 것이지만, 그 모형의 바탕이 되는 사진 제품까지 있는지는 시험 장면 파일로는 알 수 없다. 크기와 색이 실제 제품과 같다는 뜻은 아니다.
- 앞으로의 숫자는 쓸 수 있는 장면만으로 낸다.

## 2. 점검 장면 32개 (씨앗 187187)

- 목록은 `tests/real-scenes/scenes.ts`가 씨앗으로 정한다. 만들기는 `tests/real-scenes/make.spec.ts`가 실제 편집 화면을 눌러서 한다: 공간 크기 → 타일 카드 → 제품 카드 → 속성(설치 면, 표준 모형) → 벽 구조·부분 타일·SMC 도구 → 내보내기 창의 시점과 "AI 변환" 단추. 기본 배치 방은 관리자 화면에서 배치를 등록한 뒤 새 방에서 카드를 누른다.
- 앱은 따로 만든 빈 시험 저장소(로컬 D1·R2)에서 돌고, 그 저장소에 이 PC에 이미 있는 시험 제품을 넣는다. 화면이 아니라 파일로 넣는 것은 이 제품 등록뿐이다.
- AI 요청만 가로채 로컬 FLUX(씨앗 187187)로 답한다. 지시문은 앱 서버의 `buildFluxPrompt`가 쓴다. 윤곽 모델은 앱이 쓰는 것과 같은 파일을 디스크에서 준다. 다듬기는 앱 화면이 스스로 한다.
- 저장한 시안마다 `designProblems`를 통과해야 그림을 만든다.
- **비율에서 못 지킨 것:** 이 PC에는 유리 파티션(샤워부스 유리)과 거울 수납장 제품이 하나도 등록돼 있지 않다. 새로 내려받지 않기로 했으므로 "욕조·유리·거울장" 네 방은 욕조로만 채운다. 샤워 사진 제품도 하나(라우치 미스틱 3037N)뿐이다.
- 벽은 여섯 색을 5–6방씩, 나무·돌 5방 말고는 모두 유광·폴리싱이다. 시점은 정면 20, 오른쪽·뒤·왼쪽 4씩.

| 장면                           | 벽 / 바닥          | 방 (m)    | 제품(@옮긴 면)                        | 더한 것       |
| ------------------------------ | ------------------ | --------- | ------------------------------------- | ------------- |
| 01-layout-olive-front          | olive / beigeStone | 2.4 × 2.4 | lc3200 + ll802 + shower               |               |
| 02-layout-white-front          | white / beigeStone | 2.1 × 2.1 | smart + wallBasin@back                |               |
| 03-layout-beige-front          | beige / stone      | 3 × 2.4   | lc500s + z01l + shower                |               |
| 04-layout-grey-front           | grey / stone       | 2.4 × 2.4 | hsc606 + wallBasin@back               |               |
| 05-layout-black-front          | black / stone      | 2.4 × 2.4 | lc3100j + z01l + shower               | SMC           |
| 06-layout-natural-front        | wood / stone       | 3 × 2.4   | castello + ll802                      |               |
| 07-layout-black-right          | black / grey       | 2.4 × 2.4 | lc2200 + wallBasin@back + shower      |               |
| 08-layout-beige-left           | beige / stone      | 2.4 × 2.4 | lc2100 + z01l                         |               |
| 09-pair-grey-front             | grey / wood        | 1.8 × 2.4 | lc2100 + ll802                        | 띠 white, SMC |
| 10-pair-olive-front            | olive / beigeStone | 3 × 2.4   | smart + z01l                          | SMC           |
| 11-pair-natural-front          | stone / beigeStone | 2.4 × 2.4 | lc2200 + ll802@back                   |               |
| 12-pair-white-left             | white / beigeStone | 2.1 × 2.1 | lc3200 + wallBasin@back               | SMC           |
| 13-pair-black-right            | black / grey       | 2.1 × 2.1 | hsc606 + wallBasin                    | 띠 white      |
| 14-pair-olive-front            | olive / grey       | 2.4 × 2.4 | lc500s + ll802@back                   |               |
| 15-pair-beige-back             | beige / beigeStone | 3 × 2.4   | lc3100j + z01l                        | SMC           |
| 16-pair-natural-back           | wood / stone       | 1.8 × 2.4 | castello + ll802                      |               |
| 17-shower-white-left           | white / stone      | 3 × 2.4   | hsc606 + wallBasin@back + shower@back |               |
| 18-shower-grey-right           | grey / grey        | 2.4 × 2.4 | lc2200 + shower@left                  |               |
| 19-shower-white-front          | white / stone      | 2.4 × 2.4 | castello + z01l + shower@back         |               |
| 20-shower-natural-front        | stone / beigeStone | 2.4 × 2.4 | lc500s + shower@right                 | 띠 black      |
| 21-shower-grey-right           | grey / wood        | 2.4 × 2.4 | lc2100 + ll802 + shower@back          |               |
| 22-shower-black-front          | black / grey       | 2.4 × 2.4 | smart + shower@right                  | SMC           |
| 23-bath-olive-front            | olive / stone      | 3 × 2.4   | bath + wallBasin                      | SMC           |
| 24-bath-beige-left             | beige / wood       | 3 × 2.4   | bath + lc3100j                        | 띠 black      |
| 25-bath-black-front            | black / grey       | 3 × 2.4   | bath + ll802@back                     |               |
| 26-bath-beige-front            | beige / stone      | 3 × 2.4   | bath + smart                          | SMC           |
| 27-model-olive-back            | olive / beigeStone | 2.1 × 2.1 | lc2200(모형) + wallBasin              |               |
| 28-model-natural-back          | wood / beigeStone  | 1.8 × 2.4 | hsc606 + ll802@back(모형)             |               |
| 29-model-white-front           | white / stone      | 3 × 2.4   | bath(모형) + lc500s                   |               |
| 30-feature-niche-grey-front    | grey / stone       | 3 × 2.4   | lc3100j + wallBasin                   | niche         |
| 31-feature-shelf-natural-front | stone / grey       | 2.1 × 2.1 | castello + ll802@back                 | shelf         |
| 32-feature-ledge-black-front   | black / wood       | 1.8 × 2.4 | lc2100                                | ledge         |

## 3. 볼 것 (결과 전)

장면마다 3D 입력, AI 그림, 최종 그림을 1:1로 나란히 본다. **1:1에서 보이는 것만** 흠으로 센다.

1. 없던 물건이 생김, 있던 제품이 사라지거나 모양·색이 달라짐
2. 줄눈·무늬가 끊기거나 색이 달라짐
3. 유광 타일·도기의 번쩍임, 얼룩, 띠
4. 제품 둘레의 테두리·헤이즈·잘림, 붙인 자국
5. 방 모양·천장·바닥 경계가 어긋남

흠마다 적는 것: 장면, 자리, 정도, 만든 곳.

- **크다**: 그림을 처음 볼 때 바로 눈에 들어온다. **보통**: 그 자리를 보면 보인다. **작다**: 3D 입력과 견줘야 보인다.
- **3D**: 3D 입력에 이미 있다. **AI**: AI 그림에서 생겼고 최종에 남았다. **다듬기**: AI 그림에는 없고 최종에 있다.
- 구도가 바뀌어 다듬지 않은 그림은 그 사실을 따로 적는다.
- 눈으로 하는 평가이고 평가자는 나 하나다.
