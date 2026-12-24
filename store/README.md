# 스택 파크 스토어 제출 묶음 (직접 업로드용)

| 스토어 | 낼 것 | 위치 |
|---|---|---|
| 원스토어(웹게임) | 실행 주소 + 소개 문구 + 이미지 | `LISTING.md`, `images/` |
| 앱인토스 | 미니앱 번들 | `toss/stack-park.ait` (모바일 빌드, 뒤로가기→종료 확인) |
| 스토브 | HTML5 zip + 이미지 | `web/stack-park-html5.zip`, `images/` (background-1920x1080, loading-1280x720, icon-512) |
| itch.io | HTML5 zip (「Play in browser」 체크, 해상도 1280×720 이상 권장) | `web/stack-park-html5.zip` |

다시 만들기: `cd toss && npm run build`(앱인토스), `npx vite build --outDir store/web/pkg --emptyOutDir` 후 `pkg` 안을 zip(웹).
대표 이미지·아이콘·스크린샷은 2026-12-24에 실제 게임 화면으로 새로 만들었다.
