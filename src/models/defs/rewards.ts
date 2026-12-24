// 스탬프북 선물(꾸미기): 고깔모자 · 황금 왕관 · 별 풍선. 새 캐릭터가 아니라 플레이어에게 얹는 작은 조각이다.
import { createBuilder, still, type ModelDef } from '../voxel';
import { STAR } from './food';

export function partyHat(): ModelDef {
  const b = createBuilder(7, 7, 8);
  const radius = [3, 3, 2, 2, 1, 1];
  radius.forEach((r, z) => b.cylinder(3, 3, z, z, r, z % 2 === 0 ? 'hotPink' : 'yellow'));
  b.box(2, 2, 6, 4, 4, 7, 'cyanGlow');
  return still(b.build());
}

export function crown(): ModelDef {
  const b = createBuilder(7, 7, 6);
  for (let y = 0; y < 7; y++)
    for (let x = 0; x < 7; x++) {
      const rim = x === 0 || y === 0 || x === 6 || y === 6;
      if (!rim) continue;
      b.box(x, y, 0, x, y, 1, 'yellow');
      if ((x + y) % 3 === 0) b.box(x, y, 2, x, y, 4, 'lampGlow');
    }
  b.set(3, 6, 1, 'redGlow');
  return still(b.build());
}

export function starBalloon(): ModelDef {
  const b = createBuilder(9, 9, 10);
  b.box(4, 4, 0, 4, 4, 5, 'white');
  // 위에서 내려다보는 그림이라 별을 눕혀야 별로 읽힌다
  STAR.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) if (row.charAt(x) === 'X') b.box(x, y, 6, x, y, 8, 'lampGlow');
  });
  return still(b.build());
}
