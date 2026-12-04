// 꼬마 방문객과 퍼레이드 인형 탈. 큰 머리(2.5등신), 정면 = +y, 큰 반짝 눈 + 볼터치.
// 동작 프레임(idle/walk/cheer/sit)은 "포즈 값 → 복셀" 함수로 만든다. 발 위치(z=0)와 크기는 모든 프레임에서 같다.
// 움직임 원리: 숨쉬기 squash&stretch, 앞뒤 다리 교차 + 반대 팔, 머리카락·귀·모자가 한 박자 늦게 흔들림(sway/hatLag).
import type { VoxelColor } from '../../config/palette';
import { createBuilder, still, type ModelDef, type VoxelModel } from '../voxel';
import type { AnimState } from '../anims';

export type CharacterId = 'player' | 'visitorA' | 'visitorB' | 'mascotBunny' | 'mascotBear' | 'mascotCat' | 'mascotPenguin' | 'mascotAlien';
export type CharacterAnims = Partial<Record<AnimState, ModelDef>>;

const frames = (fps: number, ms: VoxelModel[]): ModelDef => ({ frames: ms, fps });

// ───────────────────────── 꼬마 방문객 ─────────────────────────
const KW = 10;
const KD = 8;
const KH = 16;

type KidArm = 'down' | 'fwd' | 'back' | 'up';
interface Leg {
  /** 앞(+)/뒤(-)로 내민 칸 수 */
  dy: number;
  /** 들어 올린 칸 수 */
  dz?: number;
}
interface KidPose {
  /** 전체 점프 높이 */
  j?: number;
  /** 몸통·머리 높이 변화(숨쉬기: +1 늘어남, -1 눌림) */
  oz?: number;
  /** 모자가 한 박자 늦게 내려오는 칸 수 */
  hatLag?: number;
  /** 머리 좌우 기울임 */
  hx?: number;
  legL?: Leg;
  legR?: Leg;
  armL?: KidArm;
  armR?: KidArm;
  blink?: boolean;
  open?: boolean;
  /** 머리카락·더듬이·리본의 늦은 흔들림(-1 뒤, +1 앞) */
  sway?: number;
  /** 양갈래 끝이 바깥으로 튕김 */
  flick?: boolean;
  sit?: boolean;
}

interface KidStyle {
  shirt: VoxelColor;
  stripe: VoxelColor;
  pants: VoxelColor;
  shoe: VoxelColor;
  hair: VoxelColor;
  /** 머리 윗면 반짝임·가르마 색 */
  hi: VoxelColor;
  hat?: VoxelColor;
  band?: VoxelColor;
  pigtails?: boolean;
  bow?: boolean;
  ahoge?: boolean;
  part?: boolean;
}

function kidArm(b: ReturnType<typeof createBuilder>, left: boolean, pose: KidArm, zt: number, s: KidStyle): void {
  const ax = left ? 2 : 7;
  const ox = left ? 1 : 8;
  switch (pose) {
    case 'down':
      b.box(ax, 3, zt, ax, 4, zt + 2, s.shirt).box(ax, 3, zt, ax, 4, zt, 'skin');
      break;
    case 'fwd':
      b.box(ax, 3, zt + 2, ax, 4, zt + 2, s.shirt).box(ax, 4, zt + 1, ax, 5, zt + 1, s.shirt).box(ax, 5, zt, ax, 6, zt, 'skin');
      break;
    case 'back':
      b.box(ax, 3, zt + 2, ax, 4, zt + 2, s.shirt).box(ax, 2, zt + 1, ax, 3, zt + 1, s.shirt).box(ax, 1, zt, ax, 2, zt, 'skin');
      break;
    case 'up':
      b.box(ax, 4, zt + 2, ax, 5, zt + 2, s.shirt).box(ox, 4, zt + 2, ox, 5, zt + 4, s.shirt).box(ox, 4, zt + 5, ox, 5, zt + 5, 'skin');
      break;
  }
}

function kid(s: KidStyle, p: KidPose = {}): VoxelModel {
  const b = createBuilder(KW, KD, KH);
  const J = p.j ?? 0;
  const oz = p.oz ?? 0;
  const hx = p.hx ?? 0;
  const sway = p.sway ?? 0;
  const zt = 3 + oz + J; // 몸통 바닥
  const zh = zt + 3; // 머리 바닥
  const legL = p.legL ?? { dy: 0 };
  const legR = p.legR ?? { dy: 0 };

  // 다리 + 신발
  if (p.sit) {
    for (const [x0, leg] of [[3, legL], [5, legR]] as const) {
      const dz = leg.dz ?? 0;
      b.box(x0, 3, 1, x0 + 1, 6, 1, s.pants);
      b.box(x0, 6, dz, x0 + 1, 7, dz, s.shoe);
    }
  } else {
    for (const [x0, leg] of [[3, legL], [5, legR]] as const) {
      const zf = J + (leg.dz ?? 0);
      b.box(x0, 3 + leg.dy, zf + 1, x0 + 1, 4 + leg.dy, Math.max(zf + 2, zt - 1), s.pants);
      b.box(x0, 3 + leg.dy, zf, x0 + 1, 5 + leg.dy, zf, s.shoe);
    }
  }

  // 몸통(줄무늬 티)
  for (let i = 0; i < 3; i++) b.box(3, 2, zt + i, 6, 5, zt + i, i % 2 === 0 ? s.stripe : s.shirt);
  kidArm(b, true, p.armL ?? 'down', zt, s);
  kidArm(b, false, p.armR ?? 'down', zt, s);

  // 머리: 모서리를 깎은 둥근 상자 + 머리카락
  for (let rz = 0; rz <= 4; rz++)
    for (let y = 1; y <= 6; y++)
      for (let x = 2; x <= 7; x++) {
        const edgeX = x === 2 || x === 7;
        const edgeY = y === 1 || y === 6;
        if ((rz === 0 || rz === 4) && edgeX && edgeY) continue;
        const hair =
          rz === 4 ||
          (rz >= 2 && y <= 2) ||
          (rz === 3 && edgeX) ||
          (rz === 2 && edgeX && y <= 3) ||
          (rz === 3 && y === 6 && (x === 4 || x === 5));
        let c: VoxelColor = hair ? s.hair : 'skin';
        if (rz === 4 && !s.hat) {
          if ((y === 5 && (x === 3 || x === 4)) || (s.part && x === 5 && y >= 4)) c = s.hi;
        }
        b.set(x + hx, y, zh + rz, c);
      }

  // 얼굴: 2x2 반짝 눈(왼쪽 위 흰 하이라이트) + 볼터치 + 입
  for (const ex of [2, 6]) {
    if (p.blink) {
      b.box(ex + hx, 6, zh + 2, ex + 1 + hx, 6, zh + 2, 'outline');
    } else {
      b.box(ex + hx, 6, zh + 2, ex + 1 + hx, 6, zh + 3, 'outline').set(ex + hx, 6, zh + 3, 'white');
    }
    b.box(ex + hx, 6, zh + 1, ex + 1 + hx, 6, zh + 1, 'blush');
  }
  if (p.open) b.box(4 + hx, 6, zh, 5 + hx, 6, zh + 1, 'red');
  else b.box(4 + hx, 6, zh + 1, 5 + hx, 6, zh + 1, 'red');

  // 양갈래: 끝이 늦게 흔들리고(sway) 뛸 때 바깥으로 튕김(flick)
  if (s.pigtails) {
    for (const [tx, out] of [[1, 0], [8, 9]] as const) {
      const X = tx + hx;
      const O = out + hx;
      b.box(X, 2, zh + 3, X, 3, zh + 3, 'hotPink'); // 리본
      b.box(X, 2, zh + 2, X, 3, zh + 2, s.hair);
      if (p.flick) {
        b.box(O, 2 + sway, zh + 1, O, 3 + sway, zh + 1, s.hair);
        b.box(O, 2 + sway, zh + 2, O, 3 + sway, zh + 2, s.hair);
      } else {
        b.box(X, 2 + sway, zh + 1, X, 3 + sway, zh + 1, s.hair);
        b.box(X, 2 + sway * 2, zh, X, 3 + sway * 2, zh, s.hair);
      }
    }
  }
  // 정수리 리본
  if (s.bow) {
    b.set(6 + hx, 3, zh + 5, 'hotPink').set(5 + hx, 3, zh + 5, 'pink').set(7 + hx, 3, zh + 5, 'pink');
    b.set(5 + hx, 3, zh + 6, 'pink').set(7 + hx, 3, zh + 6, 'pink');
  }
  // 아호게(삐죽 머리): 한 박자 늦게 휘청
  if (s.ahoge) {
    b.box(4 + hx, 3, zh + 5, 4 + hx, 4, zh + 5, s.hair);
    b.box(4 + hx + sway, 3, zh + 6, 4 + hx + sway, 4, zh + 6, s.hair);
    b.box(5 + hx + sway, 3, zh + 7, 5 + hx + sway, 4, zh + 7, s.hair);
  }
  // 모자: 둥근 챙 + 앞 챙 + 엠블럼
  if (s.hat) {
    const lag = p.hatLag ?? 0;
    if (lag > 0) b.box(2 + hx, 1, zh + 5, 7 + hx, 6, zh + 5, s.hair);
    const hz = zh + 5 + lag;
    for (let y = 0; y <= 7; y++)
      for (let x = 1; x <= 8; x++) {
        const cornerX = x === 1 || x === 8;
        const cornerY = y === 0 || y === 7;
        if (cornerX && cornerY) continue;
        b.set(x + hx, y, hz, s.hat);
      }
    b.box(3 + hx, 2, hz + 1, 6 + hx, 5, hz + 1, s.band ?? 'pink');
    b.box(3 + hx, 2, hz + 2, 6 + hx, 5, hz + 2, s.hat);
    // 별 엠블럼(십자)
    b.box(4 + hx, 2, hz + 2, 5 + hx, 5, hz + 2, 'red').box(3 + hx, 3, hz + 2, 6 + hx, 4, hz + 2, 'red');
    b.set(4 + hx, 3, hz + 2, 'white');
  }
  return b.build();
}

const PLAYER: KidStyle = { shirt: 'cyan', stripe: 'pink', pants: 'blue', shoe: 'white', hair: 'brown', hi: 'orange', hat: 'yellow', band: 'hotPink' };
const VISITOR_A: KidStyle = { shirt: 'mint', stripe: 'white', pants: 'lavender', shoe: 'pink', hair: 'orange', hi: 'yellow', pigtails: true, bow: true };
const VISITOR_B: KidStyle = { shirt: 'purple', stripe: 'lavender', pants: 'navy', shoe: 'sky', hair: 'darkBrown', hi: 'brown', ahoge: true, part: true };

const IDLE_K: KidPose[] = [
  { armL: 'down', armR: 'down' },
  { oz: 1, sway: 1, armL: 'fwd', armR: 'fwd' },
  { blink: true, hx: 1, sway: 0 },
  { oz: -1, hatLag: 1, sway: -1 },
];
const WALK_K: KidPose[] = [
  { legL: { dy: 1 }, legR: { dy: -1 }, armL: 'back', armR: 'fwd', sway: -1 },
  { legL: { dy: 0 }, legR: { dy: 0, dz: 1 }, oz: 1, sway: 1, flick: true },
  { legL: { dy: -1 }, legR: { dy: 1 }, armL: 'fwd', armR: 'back', sway: -1 },
  { legL: { dy: 0, dz: 1 }, legR: { dy: 0 }, oz: 1, sway: 1, flick: true },
];
const CHEER_K: KidPose[] = [
  { oz: -1, hatLag: 1, armL: 'fwd', armR: 'fwd', sway: -1 },
  { j: 1, oz: 1, armL: 'up', armR: 'up', open: true, flick: true, sway: 1, legL: { dy: 1 }, legR: { dy: -1 } },
  { j: 1, armL: 'up', armR: 'up', open: true, flick: true, sway: -1, legL: { dy: -1 }, legR: { dy: 1 } },
  { oz: -1, hatLag: 1, armL: 'up', armR: 'up', open: true, sway: 1 },
];
const SIT_K: KidPose[] = [
  { sit: true, oz: -1, armL: 'fwd', armR: 'fwd' },
  { sit: true, oz: -1, armL: 'fwd', armR: 'fwd', legL: { dy: 0, dz: 1 }, sway: 1, blink: true },
];

function kidAnims(s: KidStyle): CharacterAnims {
  return {
    idle: frames(3, IDLE_K.map((p) => kid(s, p))),
    walk: frames(8, WALK_K.map((p) => kid(s, p))),
    cheer: frames(6, CHEER_K.map((p) => kid(s, p))),
    sit: frames(2, SIT_K.map((p) => kid(s, p))),
  };
}

export const player = (): ModelDef => still(kid(PLAYER));
export const visitorA = (): ModelDef => still(kid(VISITOR_A));
export const visitorB = (): ModelDef => still(kid(VISITOR_B));

// ───────────────────────── 퍼레이드 인형 탈 ─────────────────────────
const MW = 12;
const MD = 10;

type MArm = 'down' | 'out' | 'upA' | 'upB';
interface MPose {
  j?: number;
  oz?: number;
  hx?: number;
  legL?: Leg;
  legR?: Leg;
  armL?: MArm;
  armR?: MArm;
  blink?: boolean;
  open?: boolean;
  /** 귀 끝이 앞뒤로 늦게 휘는 정도(-2..2) */
  ear?: number;
  /** 귀가 바깥으로 벌어지는 칸 수 */
  earOut?: number;
}

interface MascotStyle {
  body: VoxelColor;
  belly: VoxelColor;
  snout: VoxelColor;
  nose: VoxelColor;
  inner: VoxelColor;
  bow: VoxelColor;
  tall: boolean;
}

function mascotArm(b: ReturnType<typeof createBuilder>, left: boolean, pose: MArm, zt: number, s: MascotStyle): void {
  const sg = left ? 1 : -1; // 안쪽 방향
  const o = left ? 0 : MW - 1; // 가장 바깥 열
  const at = (d: number) => o + sg * d; // 바깥에서 d칸 안쪽
  const lo = (a: number, c: number) => [Math.min(a, c), Math.max(a, c)] as const;
  const row = (d0: number, d1: number, y0: number, y1: number, z: number, c: VoxelColor) => {
    const [x0, x1] = lo(at(d0), at(d1));
    b.box(x0, y0, z, x1, y1, z, c);
  };
  switch (pose) {
    case 'down':
      row(0, 1, 4, 5, zt + 2, s.body);
      row(0, 1, 4, 5, zt + 3, s.body);
      row(0, 1, 4, 5, zt + 4, s.body);
      b.set(at(0), 5, zt + 2, s.belly);
      break;
    case 'out':
      row(0, 2, 4, 5, zt + 3, s.body);
      row(0, 0, 4, 5, zt + 3, s.belly);
      break;
    case 'upA':
      row(0, 2, 4, 5, zt + 4, s.body);
      for (let z = zt + 5; z <= zt + 7; z++) row(0, 0, 4, 5, z, s.body);
      row(0, 0, 4, 5, zt + 8, s.belly);
      break;
    case 'upB':
      row(0, 2, 5, 6, zt + 3, s.body);
      for (let z = zt + 4; z <= zt + 6; z++) row(0, 0, 5, 6, z, s.body);
      row(0, 0, 5, 6, zt + 7, s.belly);
      break;
  }
}

function mascot(s: MascotStyle, p: MPose = {}): VoxelModel {
  const b = createBuilder(MW, MD, s.tall ? 25 : 20);
  const C = 5.5;
  const J = p.j ?? 0;
  const oz = p.oz ?? 0;
  const hx = p.hx ?? 0;
  const ear = p.ear ?? 0;
  const earOut = p.earOut ?? 0;
  const zt = 2 + oz + J;
  const X = (x: number) => x + hx;
  const legL = p.legL ?? { dy: 0 };
  const legR = p.legR ?? { dy: 0 };

  // 꼬리(뒤에서 보이는 동글 꼬리)
  b.sphere(C, 1, zt + 2, s.tall ? 1.7 : 1.3, s.tall ? 'white' : s.body);
  // 발
  for (const [x0, leg] of [[3, legL], [6, legR]] as const) {
    const zf = J + (leg.dz ?? 0);
    b.box(x0, 3 + leg.dy, zf, x0 + 2, 6 + leg.dy, zf + 1, s.body);
    b.set(x0 + 1, 6 + leg.dy, zf, s.inner);
    if (zt - 1 >= zf + 2) b.box(x0, 4, zf + 2, x0 + 2, 5, zt - 1, s.body);
  }
  // 통통한 몸 + 배
  b.cylinder(C, 4.5, zt, zt + 5, 3.6, s.body);
  b.paint((x, y, z) => z >= zt && z <= zt + 4 && y >= 7 && x >= 4 && x <= 7, s.belly);
  // 나비넥타이
  b.set(4, 8, zt + 5, s.bow).set(7, 8, zt + 5, s.bow).set(5, 8, zt + 5, 'white').set(6, 8, zt + 5, 'white');
  mascotArm(b, true, p.armL ?? 'down', zt, s);
  mascotArm(b, false, p.armR ?? 'down', zt, s);

  // 큰 머리
  b.sphere(C + hx, 4.5, zt + 9.5, 4.5, s.body);
  // 귀
  if (s.tall) {
    for (let k = 0; k <= 6; k++) {
      const z = zt + 14 + k;
      const sy = Math.round((k * ear) / 6);
      const sx = Math.round((k * earOut) / 6);
      for (const [x0, dir] of [[3, -1], [7, 1]] as const) {
        const xs = x0 + hx + dir * sx;
        b.box(xs, 4 + sy, z, xs + 1, 5 + sy, z, s.body);
        if (k >= 1 && k <= 5) b.box(xs, 5 + sy, z, xs + 1, 5 + sy, z, s.inner);
      }
    }
    // 이마 리본
    b.set(X(5), 7, zt + 14, 'hotPink').set(X(6), 7, zt + 14, 'hotPink').set(X(4), 7, zt + 14, 'pink').set(X(7), 7, zt + 14, 'pink');
    b.set(X(4), 7, zt + 15, 'pink').set(X(7), 7, zt + 15, 'pink');
  } else {
    const sy = ear * 0.6;
    b.sphere(2.5 + hx - earOut, 4.5 + sy, zt + 13.5, 1.8, s.body).sphere(8.5 + hx + earOut, 4.5 + sy, zt + 13.5, 1.8, s.body);
    b.sphere(2.5 + hx - earOut, 5.5 + sy, zt + 13.5, 1, s.inner).sphere(8.5 + hx + earOut, 5.5 + sy, zt + 13.5, 1, s.inner);
    // 정수리 소용돌이 + 삐죽 머리
    b.set(X(5), 5, zt + 13, 'darkBrown').set(X(6), 5, zt + 13, 'darkBrown').set(X(6), 4, zt + 13, 'darkBrown').set(X(5), 6, zt + 13, 'darkBrown');
    b.set(X(5), 5, zt + 14, 'darkBrown').set(X(6) + Math.sign(ear), 5, zt + 15, 'darkBrown');
  }
  // 얼굴: 주둥이, 코, 2x2 반짝 눈, 볼터치
  b.box(X(5), 8, zt + 7, X(6), 8, zt + 8, s.snout).box(X(4), 8, zt + 7, X(7), 8, zt + 7, s.snout);
  b.set(X(5), 8, zt + 8, s.nose).set(X(6), 8, zt + 8, s.nose);
  if (p.open) b.box(X(5), 8, zt + 6, X(6), 8, zt + 7, 'red');
  for (const ex of [3, 7]) {
    if (p.blink) b.box(X(ex), 8, zt + 10, X(ex) + 1, 8, zt + 10, 'outline');
    else b.box(X(ex), 8, zt + 10, X(ex) + 1, 8, zt + 11, 'outline').set(X(ex), 8, zt + 11, 'white');
  }
  for (const bx of [3, 8]) b.set(X(bx), 8, zt + 8, 'blush').set(X(bx), 8, zt + 7, 'blush');
  return b.build();
}

const BUNNY: MascotStyle = { body: 'white', belly: 'pink', snout: 'cream', nose: 'pink', inner: 'pink', bow: 'hotPink', tall: true };
const BEAR: MascotStyle = { body: 'brown', belly: 'peach', snout: 'peach', nose: 'darkBrown', inner: 'peach', bow: 'sky', tall: false };

const IDLE_M: MPose[] = [{}, { oz: 1, ear: 1 }, { blink: true, hx: 1, ear: 0 }, { oz: -1, ear: -1 }];
const WALK_M: MPose[] = [
  { legL: { dy: 1 }, legR: { dy: -1 }, armL: 'out', armR: 'upA', ear: -1 },
  { legR: { dy: 0, dz: 1 }, oz: 1, armL: 'down', armR: 'upB', ear: 2, earOut: 1 },
  { legL: { dy: -1 }, legR: { dy: 1 }, armL: 'out', armR: 'upA', ear: -1 },
  { legL: { dy: 0, dz: 1 }, oz: 1, armL: 'down', armR: 'upB', ear: 2, earOut: 1 },
];
const CHEER_M: MPose[] = [
  { oz: -1, armL: 'out', armR: 'out', ear: -1 },
  { j: 1, oz: 1, armL: 'upA', armR: 'upA', open: true, ear: 2, earOut: 1, legL: { dy: 1 }, legR: { dy: -1 } },
  { j: 1, armL: 'upB', armR: 'upB', open: true, ear: -1, earOut: 1, legL: { dy: -1 }, legR: { dy: 1 } },
  { oz: -1, armL: 'upA', armR: 'upB', open: true, ear: 1 },
];

function mascotAnims(s: MascotStyle): CharacterAnims {
  return {
    idle: frames(3, IDLE_M.map((p) => mascot(s, p))),
    walk: frames(8, WALK_M.map((p) => mascot(s, p))),
    cheer: frames(6, CHEER_M.map((p) => mascot(s, p))),
  };
}

export const mascotBunny = (): ModelDef => still(mascot(BUNNY));
export const mascotBear = (): ModelDef => still(mascot(BEAR));

// ───────────────────────── 새 인형 탈 3종: 고양이 · 펭귄 · 외계인 (오리지널) ─────────────────────────
type CritterKind = 'cat' | 'penguin' | 'alien';
const CRITTER_H: Record<CritterKind, number> = { cat: 22, penguin: 20, alien: 24 };

interface CritterStyle extends MascotStyle {
  kind: CritterKind;
  head: VoxelColor;
}

const CAT: CritterStyle = { kind: 'cat', head: 'orange', body: 'orange', belly: 'white', snout: 'white', nose: 'pink', inner: 'pink', bow: 'red', tall: false };
const PENGUIN: CritterStyle = { kind: 'penguin', head: 'navy', body: 'navy', belly: 'white', snout: 'orange', nose: 'orange', inner: 'orange', bow: 'sky', tall: false };
const ALIEN: CritterStyle = { kind: 'alien', head: 'mint', body: 'silver', belly: 'mint', snout: 'mint', nose: 'mint', inner: 'steel', bow: 'steel', tall: false };

/** 머리 구(반지름 4.5)의 앞면 y — 얼굴 점을 표면에 붙인다 */
const headFront = (dx: number, dz: number): number => Math.round(4.5 + Math.sqrt(Math.max(0, 20.25 - dx * dx - dz * dz)));

function critter(s: CritterStyle, p: MPose = {}): VoxelModel {
  const b = createBuilder(MW, MD, CRITTER_H[s.kind]);
  const C = 5.5;
  const J = p.j ?? 0;
  const oz = p.oz ?? 0;
  const hx = p.hx ?? 0;
  const ear = p.ear ?? 0;
  const earOut = p.earOut ?? 0;
  const zt = 2 + oz + J;
  const X = (x: number) => x + hx;
  const legL = p.legL ?? { dy: 0 };
  const legR = p.legR ?? { dy: 0 };
  const zc = zt + 9.5; // 머리 중심 z
  const face = (x: number, z: number, c: VoxelColor) => b.set(X(x), headFront(x - C + 0.5, z - zc), z, c);

  // 꼬리·발·몸
  if (s.kind === 'cat') {
    for (let k = 0; k <= 8; k++) {
      const tx = 5 + Math.round(Math.sin(k * 0.75 + ear * 0.9) * 1.6);
      const c: VoxelColor = k >= 7 ? 'white' : k % 3 === 2 ? 'brown' : s.body;
      b.box(tx, 0, zt + 1 + k, tx + 1, 1, zt + 1 + k, c);
    }
  } else if (s.kind === 'penguin') {
    b.box(5, 0, zt + 1, 6, 1, zt + 2, s.body).set(5, 0, zt, s.body).set(6, 0, zt, s.body);
  } else {
    b.sphere(C, 1, zt + 2, 1.2, 'steel');
  }
  for (const [x0, leg] of [[3, legL], [6, legR]] as const) {
    const zf = J + (leg.dz ?? 0);
    if (s.kind === 'penguin') {
      b.box(x0 - (x0 === 3 ? 1 : 0), 3 + leg.dy, zf, x0 + (x0 === 3 ? 2 : 3), 7 + leg.dy, zf, s.inner);
      b.box(x0, 4, zf + 1, x0 + 2, 5, Math.max(zf + 1, zt - 1), s.body);
    } else {
      b.box(x0, 3 + leg.dy, zf, x0 + 2, 6 + leg.dy, zf + 1, s.body);
      b.set(x0 + 1, 6 + leg.dy, zf, s.inner);
      if (zt - 1 >= zf + 2) b.box(x0, 4, zf + 2, x0 + 2, 5, zt - 1, s.body);
    }
  }
  b.cylinder(C, 4.5, zt, zt + 5, 3.6, s.body);
  if (s.kind === 'alien') {
    b.paint((x, y, z) => z >= zt + 2 && z <= zt + 3 && y >= 7 && x >= 5 && x <= 6, 'cyanGlow');
    b.paint((_x, _y, z) => z === zt + 5, 'steel');
  } else {
    b.paint((x, y, z) => z >= zt && z <= zt + 4 && y >= 7 && x >= 4 && x <= 7, s.belly);
    // 목도리 / 방울 목걸이
    b.paint((_x, _y, z) => z === zt + 5, s.bow);
    b.set(5, 8, zt + 5, s.kind === 'cat' ? 'yellow' : 'white').set(6, 8, zt + 5, s.kind === 'cat' ? 'yellow' : 'white');
  }
  mascotArm(b, true, p.armL ?? 'down', zt, s);
  mascotArm(b, false, p.armR ?? 'down', zt, s);

  // 큰 머리
  b.sphere(C + hx, 4.5, zc, 4.5, s.head);

  if (s.kind === 'cat') {
    // 삼각 귀(끝이 한 박자 늦게 흔들림) + 이마 줄무늬
    for (let k = 0; k <= 3; k++) {
      const z = zt + 13 + k;
      const sy = Math.round((k * ear) / 3);
      const sx = Math.round((k * earOut) / 3);
      const w = 3 - k;
      b.box(2 + hx - sx, 4 + sy, z, 2 + hx - sx + w - 1, 5 + sy, z, s.head);
      b.box(9 + hx + sx - (w - 1), 4 + sy, z, 9 + hx + sx, 5 + sy, z, s.head);
      if (k <= 1) {
        b.box(3 + hx - sx, 5 + sy, z, 2 + hx - sx + w - 1, 5 + sy, z, s.inner);
        b.box(9 + hx + sx - (w - 1), 5 + sy, z, 8 + hx + sx, 5 + sy, z, s.inner);
      }
    }
    b.set(X(5), 8, zt + 12, 'brown').set(X(6), 8, zt + 12, 'brown').set(X(4), 7, zt + 13, 'brown').set(X(7), 7, zt + 13, 'brown');
    // 수염
    for (const dz of [0, 1]) {
      b.set(X(1), 7, zt + 8 + dz, 'white').set(X(0), 7 - dz, zt + 8 + dz, 'white');
      b.set(X(10), 7, zt + 8 + dz, 'white').set(X(11), 7 - dz, zt + 8 + dz, 'white');
    }
    // 주둥이·코
    b.box(X(5), 8, zt + 7, X(6), 8, zt + 8, s.snout).box(X(4), 8, zt + 7, X(7), 8, zt + 7, s.snout);
    b.set(X(5), 8, zt + 8, s.nose).set(X(6), 8, zt + 8, s.nose);
    if (p.open) b.box(X(5), 8, zt + 6, X(6), 8, zt + 7, 'red');
  } else if (s.kind === 'penguin') {
    // 하얀 얼굴 + 부리 + 정수리 깃털
    b.paint((x, y, z) => y >= 7 && z >= zt + 6 && z <= zt + 11 && x >= X(3) && x <= X(8) && !(z === zt + 11 && (x === X(3) || x === X(8))), 'white');
    b.box(X(5), 8, zt + 7, X(6), 8, zt + 8, s.snout).box(X(5), 9, zt + 7, X(6), 9, zt + 7, s.snout);
    if (p.open) b.box(X(5), 8, zt + 6, X(6), 8, zt + 6, 'red');
    b.set(X(5), 5, zt + 14, 'yellow').set(X(6), 5, zt + 14, 'yellow').set(X(6) + Math.sign(ear), 5, zt + 15, 'yellow').set(X(5) + Math.sign(ear), 4, zt + 15, 'yellow');
  } else {
    // 더듬이 + Glow 전구
    for (const [x0, c] of [[4, 'pinkGlow'], [7, 'cyanGlow']] as const) {
      const dir = x0 === 4 ? -1 : 1;
      for (let k = 0; k <= 3; k++) b.set(X(x0) + dir * Math.round((k * earOut) / 3), 4 + Math.round((k * ear) / 3), zt + 14 + k, 'steel');
      b.sphere(X(x0) + dir * earOut + 0.5, 4 + Math.round(ear), zt + 18, 1.3, c);
    }
    // 큰 까만 눈(표면에 붙임) + 하이라이트
    for (const [ex0, ex1] of [[2, 4], [7, 9]] as const)
      for (let x: number = ex0; x <= ex1; x++)
        for (let z = zt + 8; z <= zt + 11; z++) {
          if (p.blink) {
            if (z === zt + 9) face(x, z, 'outline');
            continue;
          }
          if ((x === ex0 || x === ex1) && (z === zt + 8 || z === zt + 11)) continue;
          face(x, z, 'outline');
        }
    if (!p.blink) {
      face(3, zt + 11, 'white');
      face(8, zt + 11, 'white');
    }
    face(5, zt + 6, p.open ? 'red' : 'outline');
    face(6, zt + 6, p.open ? 'red' : 'outline');
    face(3, zt + 7, 'blush');
    face(8, zt + 7, 'blush');
  }
  // 눈(고양이·펭귄): 2x2 반짝 + 볼터치
  if (s.kind !== 'alien') {
    for (const ex of [3, 7]) {
      if (p.blink) b.box(X(ex), 8, zt + 10, X(ex) + 1, 8, zt + 10, 'outline');
      else b.box(X(ex), 8, zt + 10, X(ex) + 1, 8, zt + 11, 'outline').set(X(ex), 8, zt + 11, 'white');
    }
    for (const bx of [3, 8]) b.set(X(bx), 8, zt + 8, 'blush').set(X(bx), 8, zt + 7, 'blush');
  }
  return b.build();
}

function critterAnims(s: CritterStyle): CharacterAnims {
  return {
    idle: frames(3, IDLE_M.map((p) => critter(s, p))),
    walk: frames(8, WALK_M.map((p) => critter(s, p))),
    cheer: frames(6, CHEER_M.map((p) => critter(s, p))),
  };
}

export const catModel = (): ModelDef => still(critter(CAT));
export const penguinModel = (): ModelDef => still(critter(PENGUIN));
export const alienModel = (): ModelDef => still(critter(ALIEN));

/** ANIMS 레지스트리(anims.ts)가 쓰는 캐릭터별 동작 */
export const characterAnims = (): Record<CharacterId, CharacterAnims> => ({
  player: kidAnims(PLAYER),
  visitorA: kidAnims(VISITOR_A),
  visitorB: kidAnims(VISITOR_B),
  mascotBunny: mascotAnims(BUNNY),
  mascotBear: mascotAnims(BEAR),
  mascotCat: critterAnims(CAT),
  mascotPenguin: critterAnims(PENGUIN),
  mascotAlien: critterAnims(ALIEN),
});
