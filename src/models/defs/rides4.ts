// 놀이기구 4: 워터 슬라이드(타워 · 물길 조각 · 튜브 보트). 전부 오리지널 디자인.
import { createBuilder, still, type ModelDef } from '../voxel';
import { ring } from './util';

const TAU = Math.PI * 2;

/** 물길 한 칸: 가운데 물길 + 양옆 벽. 진행 방향 = +y */
export const slideChute = (): ModelDef => {
  const b = createBuilder(10, 8, 4);
  for (let y = 0; y < 8; y++) {
    // 바닥판
    b.box(1, y, 0, 8, y, 0, 'blue');
    b.box(1, y, 1, 8, y, 1, 'sky');
    // 물(밤에 너무 밝지 않게 발광 없이)
    b.box(3, y, 2, 6, y, 2, 'cyan');
    b.box(4, y, 2, 5, y, 2, 'sky');
    // 양옆 벽
    for (const x of [0, 9]) b.box(x, y, 1, x, y, 3, 'white');
    for (const x of [1, 8]) b.box(x, y, 1, x, y, 2, 'sky');
  }
  // 이음매 고리
  for (const y of [0, 7]) {
    b.box(0, y, 3, 9, y, 3, 'cream');
    b.set(2, y, 3, 'cyanGlow');
    b.set(7, y, 3, 'cyanGlow');
  }
  return still(b.build());
};

/** 튜브 보트: 가운데가 뚫린 도넛 + 좌석 + 노젓는 손잡이 */
export const slideRaft = (): ModelDef => {
  const b = createBuilder(16, 18, 7);
  const cx = 7.5;
  const cy = 8.5;
  // 도넛 몸통
  for (let z = 0; z <= 3; z++) ring(b, cx, cy, z, z === 3 ? 3.2 : 2.6, 7.2, z === 3 ? 'white' : 'yellow');
  b.paint((x, y, z) => z === 2 && Math.floor(((Math.atan2(y - cy, x - cx) + TAU) / TAU) * 8) % 2 === 0, 'hotPink');
  // 물에 잠긴 아래
  ring(b, cx, cy, 0, 0.5, 6.4, 'blue');
  // 좌석 + 등받이
  b.box(4, 4, 3, 11, 8, 3, 'pink');
  b.box(4, 3, 4, 11, 3, 5, 'hotPink');
  b.box(4, 9, 4, 11, 9, 4, 'white');
  // 손잡이 두 개
  for (const x of [3, 12]) {
    b.box(x, 5, 4, x, 8, 4, 'silver');
    b.set(x, 5, 5, 'cyanGlow');
    b.set(x, 8, 5, 'cyanGlow');
  }
  return still(b.build());
};

/** 워터 슬라이드 타워: 나선 계단 + 꼭대기 발판 + 깃발 */
export const waterSlideTower = (): ModelDef => {
  const b = createBuilder(44, 44, 58);
  const c = 21.5;
  // 물놀이장 바닥과 발판
  b.cylinder(c, c, 0, 0, 18, 'sand');
  b.cylinder(c, c, 1, 1, 16, 'sky');
  ring(b, c, c, 1, 13, 16, 'white');
  // 중앙 기둥
  b.cylinder(c, c, 2, 44, 5.5, 'white');
  b.paint((_x, _y, z) => z >= 2 && z <= 44 && z % 6 < 3, 'pink');
  b.cylinder(c, c, 2, 8, 8, 'sky'); // 아래 물동이
  ring(b, c, c, 8, 6.5, 8, 'cyan');
  // 나선 계단: 기둥을 감아 올라간다
  const steps = 44;
  for (let i = 0; i <= steps; i++) {
    const a = (i / steps) * TAU * 2;
    const z = 3 + Math.round((i / steps) * 40);
    const rx = Math.cos(a);
    const ry = Math.sin(a);
    for (let r = 7; r <= 12; r += 1) b.set(c + rx * r, c + ry * r, z, i % 4 === 0 ? 'cream' : 'sand');
    // 난간
    if (i % 4 === 0) {
      b.set(c + rx * 12, c + ry * 12, z + 1, 'white');
      b.set(c + rx * 12, c + ry * 12, z + 2, 'white');
    }
  }
  // 꼭대기 발판 + 난간
  b.cylinder(c, c, 44, 45, 14, 'sky');
  ring(b, c, c, 45, 11, 14, 'white');
  for (let k = 0; k < 16; k++) {
    const a = (k / 16) * TAU;
    b.set(c + Math.cos(a) * 13.5, c + Math.sin(a) * 13.5, 46, 'cream');
    b.set(c + Math.cos(a) * 13.5, c + Math.sin(a) * 13.5, 47, 'cream');
  }
  // 깃대 + 깃발
  b.box(c - 0.5, c - 0.5, 46, c + 0.5, c + 0.5, 56, 'silver');
  b.box(c + 1, c, 53, c + 7, c + 3, 56, 'pink');
  b.box(c + 1, c, 56, c + 7, c + 3, 56, 'white');
  b.set(c + 7, c + 1, 55, 'pinkGlow');
  // 타워 옆 물 분수(아래에서 뿜어 오르는 줄기)
  for (let z = 2; z <= 9; z += 1) {
    b.set(c + 14, c + 6, z, z === 9 ? 'skyGlow' : 'sky');
  }
  return still(b.build());
};
