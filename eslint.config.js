// ESLint = GUARDS 장치 모음. 규칙마다 어느 G-## 를 막는지 적는다.
// no-restricted-syntax 는 규칙 하나라서, 예외 파일은 "전체 목록에서 그 묶음만 뺀 목록"을 다시 지정한다.
import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import globals from 'globals';

const HEX = '#[0-9a-fA-F]{3,8}\\b';

/** G-07: 색은 config/palette.ts 에만. 문자열·템플릿의 HEX, 0x 숫자 색 금지 */
const NO_HEX = [
  {
    selector: `Literal[value=/${HEX}/]`,
    message: 'G-07: HEX 색은 src/config/palette.ts 에만 둔다. PALETTE.<이름> 을 쓴다.',
  },
  {
    selector: `TemplateElement[value.raw=/${HEX}/]`,
    message: 'G-07: HEX 색은 src/config/palette.ts 에만 둔다. PALETTE.<이름> 을 쓴다.',
  },
  {
    selector: 'Literal[raw=/^0[xX]/]',
    message: 'G-07: 0x 숫자 색은 src/config/palette.ts 에만 둔다.',
  },
];

/** G-06: 숫자는 config/ 에만. 0·1 만 허용(-1 은 -(1)). const 선언도 잡는다(no-magic-numbers 는 const 를 놓친다) */
const NO_NUMBER = [
  {
    selector: 'Literal[raw=/^(?!(0|1)$)[0-9.]/]:not(TSLiteralType > Literal)',
    message: 'G-06: 숫자는 src/config/balance.ts 에만 둔다. BALANCE.<키> 를 쓴다(0·1 만 허용).',
  },
];

/** G-11: 클릭·탭 처리는 ui/Button.ts 만 (44px, 연타 잠금) */
const BUTTON_ONLY = [
  {
    selector:
      "CallExpression[callee.property.name='addEventListener'][arguments.0.value=/^(click|dblclick|pointerdown|pointerup|mousedown|mouseup|touchstart|touchend)$/]",
    message: 'G-11: 탭·클릭은 ui/Button.ts 의 createButton / bindTap 으로만 받는다(44px·연타 잠금).',
  },
  {
    selector: "CallExpression[callee.property.name='createElement'][arguments.0.value='button']",
    message: 'G-11: <button> 은 ui/Button.ts 의 createButton 으로만 만든다.',
  },
  {
    selector: "AssignmentExpression[left.property.name=/^on(click|pointerdown|pointerup|touchstart)$/]",
    message: 'G-11: onclick 직접 대입 금지. ui/Button.ts 를 쓴다.',
  },
];

/** G-09: 탭 숨김·오디오 재개는 boot.ts 한 곳에서 */
const BOOT_ONLY = [
  {
    selector: "CallExpression[callee.property.name='addEventListener'][arguments.0.value='visibilitychange']",
    message: 'G-09: visibilitychange 는 src/boot.ts 에서만 처리한다.',
  },
];

const restrict = (...groups) => ['error', ...groups.flat()];

export default tseslint.config(
  // src/metrics.js 는 모든 게임이 같이 쓰는 복사본(studio/metrics). 고치지 않고 그대로 둔다
  { ignores: ['dist', 'node_modules', 'store', 'src/metrics.js'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ['src/**/*.ts'],
    languageOptions: { globals: globals.browser },
    rules: {
      'no-restricted-syntax': restrict(NO_HEX, NO_NUMBER, BUTTON_ONLY, BOOT_ONLY),

      // G-04: 시간은 systems/clock.ts 하나로(일시정지·delta 상한이 함께 걸리도록)
      'no-restricted-globals': [
        'error',
        { name: 'setTimeout', message: 'G-04: clock.after() 를 쓴다(일시정지 시 멈춤).' },
        { name: 'setInterval', message: 'G-04: clock.every() 를 쓴다(일시정지 시 멈춤).' },
        { name: 'requestAnimationFrame', message: 'G-04: boot.ts 의 루프 → clock.tick() 하나만 쓴다.' },
      ],
      'no-restricted-properties': [
        'error',
        { object: 'Date', property: 'now', message: 'G-04: 게임 시간은 clock.nowMs 를 쓴다.' },
        { object: 'performance', property: 'now', message: 'G-04: 게임 시간은 clock.nowMs 를 쓴다.' },
      ],
    },
  },
  // 설정 단일 정보원: 숫자·색이 있어야 하는 곳
  {
    files: ['src/config/**/*.ts'],
    rules: { 'no-restricted-syntax': restrict(NO_HEX, BUTTON_ONLY, BOOT_ONLY) },
  },
  // 모델은 복셀 좌표 데이터: 숫자 허용, 색은 VoxelColor 키만(HEX 금지 유지)
  {
    files: ['src/models/**/*.ts'],
    rules: { 'no-restricted-syntax': restrict(NO_HEX, BUTTON_ONLY, BOOT_ONLY) },
  },
  {
    files: ['src/config/palette.ts'],
    rules: { 'no-restricted-syntax': restrict(BUTTON_ONLY, BOOT_ONLY) },
  },
  {
    files: ['src/ui/Button.ts'],
    rules: { 'no-restricted-syntax': restrict(NO_HEX, NO_NUMBER, BOOT_ONLY) },
  },
  {
    files: ['src/boot.ts'],
    rules: { 'no-restricted-syntax': restrict(NO_HEX, NO_NUMBER, BUTTON_ONLY), 'no-restricted-globals': 'off', 'no-restricted-properties': 'off' },
  },
  // boundary-discipline: systems/ 는 순수 로직. 엔진·DOM 금지
  {
    files: ['src/systems/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        { patterns: [{ group: ['../render/*', '../ui/*', '../scenes/*'], message: 'systems/ 는 순수 로직이다. 엔진·DOM 계층을 import 하지 않는다.' }] },
      ],
      'no-restricted-globals': [
        'error',
        'window',
        'document',
        'setTimeout',
        'setInterval',
        'requestAnimationFrame',
        'performance',
        'localStorage',
      ],
    },
  },
  {
    files: ['tests/**/*.ts', '*.config.ts', '*.config.js'],
    languageOptions: { globals: globals.node },
  },
  // 정적 배포 Worker(Sites): Worker/브라우저 전역(URL·Request)을 쓴다
  {
    files: ['deploy/**/*.js'],
    languageOptions: { globals: globals.browser },
  },
  // 온라인 서버(운영 스크립트): Node + Bun 전역을 쓴다. 게임 수치 규칙은 src/ 에만 적용된다
  {
    files: ['server/**/*.mjs'],
    languageOptions: { globals: { ...globals.node, Bun: 'readonly' } },
  },
);
