import { describe, expect, it } from 'vitest';
import { BALANCE, FOOD_SPOTS, LAYOUT, RIDES, RIDE_MOTION, ZOO, type DriveRide, type DropRide, type FoodSpotDef, type RideKind } from '../../src/config/balance';
import { queueSlots, rideSeats } from '../../src/systems/queue';
import { createCamera, updateCamera } from '../../src/systems/camera';
import { aliveCount, createParticles, pop } from '../../src/systems/particles';
import { createRng } from '../../src/systems/rng';
import { noIntent, type Intent } from '../../src/systems/intent';
import { syncRemotes } from '../../src/systems/online';
import { beginTitleScene, createGame, endTitleScene, updateGame, type Game } from '../../src/world/game';
import { PARK } from '../../src/world/layout';

const step = (g: Game, sec: number, intent: Partial<Intent> = {}, first: Partial<Intent> = {}): void => {
  const n = Math.round(sec / 0.02);
  for (let i = 0; i < n; i++) updateGame(g, 0.02, { ...noIntent(), ...intent, ...(i === 0 ? first : {}) });
};

const teleportTo = (g: Game, id: string): void => {
  const o = PARK.objects.find((x) => x.id === id);
  if (!o) throw new Error(id);
  g.player.x = o.x;
  g.player.y = o.y + o.r + 4;
};

describe('플레이 규칙', () => {
  it('시작하면 바로 걸을 수 있다(첫 3초 안에 위치가 바뀐다)', () => {
    const g = createGame();
    const y0 = g.player.y;
    step(g, 1, { moveY: -1 });
    expect(g.player.y).toBeLessThan(y0);
  });

  it('카메라 기준으로 이동 방향이 바뀐다', () => {
    const g = createGame();
    g.camera.yaw = Math.PI / 2;
    g.camera.targetYaw = Math.PI / 2;
    const x0 = g.player.x;
    step(g, 0.5, { moveY: -1 });
    expect(Math.abs(g.player.x - x0)).toBeGreaterThan(5);
  });

  it('Q/E 로 카메라가 부드럽게 돈다', () => {
    const c = createCamera(0, 0);
    updateCamera(c, 0.1, { rotate: 1, followX: 0, followY: 0, autoSpin: 0, zoom: 1 });
    expect(c.yaw).toBeGreaterThan(0);
    expect(c.yaw).toBeLessThan(c.targetYaw);
  });

  it('회전목마: 타기 → 탑승 중 이동 무시 → Space 로 내리기 → 다시 걷기', () => {
    const g = createGame();
    teleportTo(g, 'carousel');
    updateGame(g, 0.02, noIntent());
    expect(g.prompt?.kind).toBe('carousel');
    step(g, 0.1, {}, { interact: true });
    expect(g.mode.kind).toBe('riding');
    step(g, BALANCE.rides.carousel.boardSec + 0.2);
    expect(g.mode).toMatchObject({ kind: 'riding', phase: 'riding' });
    const ride = g.rides.find((r) => r.id === 'carousel');
    const yaw0 = ride?.yaw;
    step(g, 0.5, { moveX: 1 });
    expect(ride?.yaw).not.toBe(yaw0);
    expect(g.prompt?.kind).toBe('alight');
    step(g, 0.1, {}, { interact: true });
    step(g, BALANCE.rides.carousel.alightSec + 0.2);
    expect(g.mode.kind).toBe('walking');
    const x = g.player.x;
    step(g, 0.5, { moveX: 1 });
    expect(g.player.x).not.toBe(x);
  });

  it('찻잔·관람차도 타고 내린다(관람차는 높이가 올라간다)', () => {
    const g = createGame();
    teleportTo(g, 'ferris');
    step(g, 0.1, {}, { interact: true });
    let maxLift = 0;
    for (let i = 0; i < 1600; i++) {
      updateGame(g, 0.02, noIntent());
      maxLift = Math.max(maxLift, g.player.lift);
    }
    expect(maxLift).toBeGreaterThan(30);
    step(g, 5);
    expect(g.mode.kind).toBe('walking');

    teleportTo(g, 'teacups');
    step(g, 0.1, {}, { interact: true });
    expect(g.mode).toMatchObject({ kind: 'riding', ride: 'teacups' });
  });

  it('가판대: 풍선을 들고, 모든 행동에 입자 반응이 있다', () => {
    const g = createGame();
    teleportTo(g, 'balloonStand');
    step(g, 0.1, {}, { interact: true });
    expect(g.player.held).toEqual(['balloon']);
    // 솜사탕도 함께 받을 수 있다(양손)
    teleportTo(g, 'cottonCart');
    step(g, 0.1, {}, { interact: true });
    expect(g.player.held).toEqual(['balloon', 'cottonCandy']);
    expect(aliveCount(g.particles)).toBeGreaterThan(0);
    teleportTo(g, 'iceCart');
    step(g, 0.1, {}, { interact: true });
    expect(g.events.some((e) => e.type === 'stand' && e.stand === 'iceCream')).toBe(true);
  });

  it('T 로 저녁이 되면 일정 시간 뒤 퍼레이드가 시작된다', () => {
    const g = createGame();
    step(g, 0.1, {}, { skipTime: true });
    step(g, 0.1, {}, { skipTime: true });
    expect(g.cycle.phase).toBe('night');
    step(g, BALANCE.parade.themes.electric.delaySec + 1);
    expect(g.parade.state).toBe('active');
    expect(g.events.some((e) => e.type === 'paradeStart')).toBe(true);
    step(g, 5);
    expect(g.paradeMembers.length).toBeGreaterThan(0);
  });

  it('충돌: 분수 안으로 걸어 들어가지 못한다', () => {
    const g = createGame();
    const f = PARK.objects.find((o) => o.id === 'fountain');
    if (!f) throw new Error('fountain');
    g.player.x = f.x;
    g.player.y = f.y + 55;
    step(g, 3, { moveY: -1 });
    expect(Math.hypot(g.player.x - f.x, g.player.y - f.y)).toBeGreaterThanOrEqual(f.r);
  });

  it('확장 공원의 모든 놀이기구를 타고 내릴 수 있다', () => {
    let n = 0;
    for (const it of PARK.interactables) {
      if (!Object.prototype.hasOwnProperty.call(RIDE_MOTION, it.kind)) continue;
      const g = createGame();
      const o = PARK.objects.find((x) => x.id === it.id);
      if (!o) throw new Error(it.id);
      g.player.x = o.x;
      g.player.y = o.y + o.r + 4;
      updateGame(g, 0.02, noIntent());
      expect(g.prompt?.kind, it.id).toBe(it.kind);
      step(g, 0.1, {}, { interact: true });
      expect(g.mode.kind, it.id).toBe('riding');
      const cfg = BALANCE.rides[it.kind as RideKind];
      step(g, cfg.boardSec + 0.2);
      expect(g.mode, it.id).toMatchObject({ phase: 'riding' });
      step(g, cfg.alightSec + 0.4, {}, { interact: true });
      step(g, cfg.alightSec + 0.6);
      expect(g.mode.kind, it.id).toBe('walking');
      n++;
    }
    expect(n).toBeGreaterThanOrEqual(15);
  });

  it('놀이기구에서 내릴 때는 탔던 자리가 아니라 그 자리에서 내린다', () => {
    const g = createGame();
    const o = PARK.objects.find((x) => x.id === 'coaster');
    if (!o) throw new Error('coaster');
    const boardX = o.x;
    const boardY = o.y + o.r + 4;
    g.player.x = boardX;
    g.player.y = boardY;
    step(g, 0.1, {}, { interact: true });
    step(g, BALANCE.rides.coaster.boardSec + 3);
    step(g, 0.1, {}, { interact: true }); // 달리는 중에 내리기
    step(g, BALANCE.rides.coaster.alightSec + 0.8);
    expect(g.mode.kind).toBe('walking');
    // 탑승 지점 근처가 아니라 코스터가 멈춘 자리에서 내렸다
    expect(Math.hypot(g.player.x - boardX, g.player.y - boardY)).toBeGreaterThan(40);
  });

  it('카메라: 세로로 긴 화면에서는 더 당겨서 캐릭터가 작아지지 않는다', () => {
    const wide = createGame();
    const tall = createGame();
    tall.view = { w: 390, h: 844 };
    for (const g of [wide, tall]) {
      endTitleScene(g);
      step(g, 3);
    }
    expect(wide.camera.zoom).toBeCloseTo(BALANCE.camera.playerZoom, 1);
    expect(tall.camera.zoom / wide.camera.zoom).toBeCloseTo(BALANCE.camera.tallGain, 1);
  });

  it('카메라: 시작을 누른 첫 프레임부터 내 캐릭터가 가운데 가까이 보이고, 탈 때는 더 확대', () => {
    const g = createGame();
    beginTitleScene(g, BALANCE.title.zoom);
    step(g, 3);
    endTitleScene(g);
    // 느린 기기에서는 2초에 몇 프레임뿐이다. 첫 프레임만 돌아도 가까워야 한다
    for (let i = 0; i < 40; i++) {
      step(g, 0.05);
      expect(Math.hypot(g.camera.x - g.player.x, g.camera.y - g.player.y)).toBeLessThan(5);
      expect(g.camera.zoom).toBeGreaterThanOrEqual(BALANCE.camera.startZoom - 0.001);
    }
    step(g, 2, { moveY: -1 });
    expect(g.camera.zoom).toBeGreaterThan(0.7);
    expect(g.camera.zoom).toBeLessThanOrEqual(BALANCE.camera.playerZoom + 0.05);

    teleportTo(g, 'carousel');
    step(g, 0.1, {}, { interact: true });
    step(g, 1.2);
    expect(g.camera.zoom).toBeGreaterThan(BALANCE.camera.playerZoom);
  });

  it('동물 목장: 울타리 앞에서 동물과 놀면 하트가 터진다', () => {
    const g = createGame();
    const spot = PARK.interactables.find((i) => i.kind === 'animal');
    if (!spot) throw new Error('animal');
    g.player.x = spot.x;
    g.player.y = spot.y;
    updateGame(g, 0.02, noIntent());
    expect(g.prompt?.kind).toBe('animal');
    step(g, 0.1, {}, { interact: true });
    expect(g.events.some((e) => e.type === 'pet')).toBe(true);
    expect(aliveCount(g.particles)).toBeGreaterThan(0);
    expect(g.mode.kind).toBe('walking');
  });

  it('워터 슬라이드: 타고 나면 물놀이 튜브가 물길을 따라 간다', () => {
    const g = createGame();
    teleportTo(g, 'waterSlide');
    step(g, 0.1, {}, { interact: true });
    expect(g.mode.kind).toBe('riding');
    step(g, BALANCE.rides.waterSlide.boardSec + 1.5);
    expect(g.vehicles.some((v) => v.model === 'slideRaft')).toBe(true);
    step(g, BALANCE.rides.waterSlide.alightSec + 0.6, {}, { interact: true });
    step(g, BALANCE.rides.waterSlide.alightSec + 0.6);
    expect(g.mode.kind).toBe('walking');
  });

  it('탑승 중에는 놀이기구가 움직인다(차량·좌석이 생성된다)', () => {
    const g = createGame();
    teleportTo(g, 'coaster');
    step(g, 0.1, {}, { interact: true });
    step(g, BALANCE.rides.coaster.boardSec + 0.5);
    expect(g.vehicles.length).toBeGreaterThan(0);
    const x0 = g.player.x;
    step(g, 1);
    expect(Math.hypot(g.player.x - x0, g.player.y - g.player.y)).toBeGreaterThan(1);

    const d = createGame();
    teleportTo(d, 'dropTower');
    step(d, 0.1, {}, { interact: true });
    const drop = BALANCE.rides.dropTower as DropRide;
    step(d, drop.boardSec + drop.riseSec + 1);
    let maxLift = 0;
    for (let i = 0; i < 200; i++) {
      updateGame(d, 0.02, noIntent());
      maxLift = Math.max(maxLift, d.player.lift);
    }
    expect(maxLift).toBeGreaterThan(20);
  });

  it('동물 농장: 먹이를 받아 동물에게 직접 먹일 수 있다', () => {
    const g = createGame();
    expect(g.feed).toBe(0);

    const stand = PARK.interactables.find((i) => i.kind === 'feed');
    if (!stand) throw new Error('feed stand');
    g.player.x = stand.x;
    g.player.y = stand.y + stand.reach - 2;
    step(g, 0.1);
    expect(g.prompt?.kind).toBe('feed');
    step(g, 0.1, {}, { interact: true });
    expect(g.feed).toBe(ZOO.feedPerVisit);

    const deer = PARK.interactables.find((i) => i.id === 'animalDeer');
    if (!deer) throw new Error('deer');
    g.player.x = deer.x;
    g.player.y = deer.y + 12;
    step(g, 0.1);
    expect(g.prompt?.kind).toBe('animal');
    step(g, 0.1, {}, { interact: true });
    expect(g.feed).toBe(ZOO.feedPerVisit - 1);
    expect(g.events.some((e) => e.type === 'feed')).toBe(true);
  });

  it('소품 앞에서 막힌다: 카페 테이블을 뚫고 지나갈 수 없다', () => {
    const g = createGame();
    const table = PARK.objects.find((o) => o.model === 'cafeTable' && !o.id.startsWith('outer'));
    if (!table) throw new Error('cafeTable');
    g.player.x = table.x - 20;
    g.player.y = table.y;
    step(g, 1.5, { moveX: 1 });
    expect(g.player.x).toBeLessThan(table.x);
  });

  it('대기 줄: 모든 놀이기구에 줄 칸이 있고, 놀이기구·맵 밖으로 나가지 않는다', () => {
    for (const ride of RIDES) {
      expect(rideSeats(ride.kind)).toBeGreaterThan(0);
      const slots = queueSlots(ride, ride.kind);
      expect(slots.length).toBeGreaterThan(0);
      for (const s of slots) {
        expect(Math.hypot(s.x - ride.x, s.y - ride.y)).toBeGreaterThan(ride.r + 6);
        expect(s.x).toBeGreaterThan(LAYOUT.bounds.x0);
        expect(s.x).toBeLessThan(LAYOUT.bounds.x1);
        expect(s.y).toBeGreaterThan(LAYOUT.bounds.y0);
        expect(s.y).toBeLessThan(LAYOUT.bounds.y1);
      }
    }
  });

  it('정원이 차면 줄을 서고, 자리가 나면 그때 탄다', () => {
    const g = createGame();
    const spot = PARK.interactables.find((i) => i.kind === 'waterSlide');
    if (!spot) throw new Error('waterSlide');
    const seats = rideSeats('waterSlide');
    syncRemotes(
      g.remotes,
      Array.from({ length: seats }, (_, i) => ({
        id: `r${i}`,
        name: `친구${i}`,
        model: 'visitorA' as const,
        x: spot.x + 40,
        y: spot.y,
        yaw: 0,
        lift: 0,
        anim: 'sit' as const,
        ride: 'waterSlide',
      })),
    );
    g.player.x = spot.x;
    g.player.y = spot.y + spot.reach - 2;
    step(g, 0.1);
    expect(g.prompt?.kind).toBe('waterSlide');

    step(g, 0.1, {}, { interact: true });
    expect(g.mode).toMatchObject({ kind: 'queuing', rideId: 'waterSlide' });

    // 정원이 그대로면 타지 않는다
    step(g, 2);
    expect(g.mode.kind).toBe('queuing');

    // 한 명이 내리면 차례가 돌아온다
    g.remotes.pop();
    step(g, 2);
    expect(g.mode).toMatchObject({ kind: 'riding', rideId: 'waterSlide' });
  });

  it('백조 보트: 물길 전체가 호수 안에 있고, 배는 물 위에 떠 있다', () => {
    const pond = LAYOUT.ponds[0] as { x: number; y: number; r: number };
    const track = PARK.tracks.boat;
    for (const p of track.path.pts) {
      expect(Math.hypot(p[0] - pond.x, p[1] - pond.y)).toBeLessThan(pond.r - BALANCE.track.railLen);
    }
    const boat = PARK.objects.find((o) => o.id === 'boatRide');
    if (!boat) throw new Error('boatRide');
    const d = Math.hypot(boat.x - pond.x, boat.y - pond.y);
    // 탑승 지점도 물 위이고, 호숫가에서 손이 닿는다
    expect(d).toBeLessThan(pond.r);
    expect(pond.r - d + BALANCE.player.radius).toBeLessThan(boat.r + BALANCE.player.interactReach);
  });

  it('같이타기: 요청을 보내고, 수락하면 그 놀이기구에 함께 탄다', () => {
    const g = createGame();
    syncRemotes(g.remotes, [{ id: 'friend', name: '친구', model: 'visitorA', x: 500, y: 900, yaw: 0, lift: 0, anim: 'idle' }]);
    g.netOn = true;
    const spot = PARK.interactables.find((i) => i.kind === 'carousel');
    if (!spot) throw new Error('carousel');
    g.player.x = spot.x;
    g.player.y = spot.y + spot.reach - 2;
    updateGame(g, 0.02, noIntent());
    expect(g.prompt?.kind).toBe('carousel');

    updateGame(g, 0.02, { ...noIntent(), invite: true });
    expect(g.inviteOut).toMatchObject({ toId: 'friend', rideId: 'carousel' });
    expect(g.events.some((e) => e.type === 'netInvite')).toBe(true);

    // 친구 쪽: 요청을 받고 Y 로 수락한다
    const f = createGame();
    f.invite = { fromId: 'me', fromName: '나', rideId: 'carousel', rideName: '회전목마', t: 10 };
    updateGame(f, 0.02, { ...noIntent(), accept: true });
    expect(f.mode).toMatchObject({ kind: 'riding', rideId: 'carousel' });
    expect(f.events.some((e) => e.type === 'netAccept' && e.to === 'me')).toBe(true);
    expect(f.invite).toBeNull();

    // 거절하면 타지 않는다
    const n = createGame();
    n.invite = { fromId: 'me', fromName: '나', rideId: 'carousel', rideName: '회전목마', t: 10 };
    updateGame(n, 0.02, { ...noIntent(), decline: true });
    expect(n.mode.kind).toBe('walking');
    expect(n.events.some((e) => e.type === 'netDecline')).toBe(true);
  });

  it('범퍼카: NPC 차량이 움직이고, 부딪히면 서로 튕기며 점수가 기록된다', () => {
    const g = createGame();
    teleportTo(g, 'bumperCars');
    step(g, 0.1, {}, { interact: true });
    const cfg = BALANCE.rides.bumperCars as DriveRide;
    step(g, cfg.boardSec + 0.3);
    expect(g.mode).toMatchObject({ kind: 'riding', phase: 'riding' });
    expect(g.bumper.live).toBe(true);
    expect(g.bumper.npc.length).toBe(cfg.npcCars);

    // 시간이 지나면 차들이 제각기 움직인다
    const before = g.bumper.npc.map((c) => ({ x: c.x, y: c.y }));
    step(g, 1.2);
    const moved = g.bumper.npc.filter((c, i) => {
      const b = before[i] as { x: number; y: number };
      return Math.hypot(c.x - b.x, c.y - b.y) > 1;
    });
    expect(moved.length).toBeGreaterThan(0);

    // 차 위에 겹쳐 놓으면 부딪혀 서로 떨어진다
    const car = g.bumper.npc[0] as (typeof g.bumper.npc)[number];
    const px = g.player.x;
    const py = g.player.y;
    g.player.x = car.x;
    g.player.y = car.y;
    g.player.yaw = Math.atan2(-(car.x - px), car.y - py);
    step(g, 0.1);
    expect(g.bumper.hits + g.bumper.taken).toBeGreaterThan(0);
    expect(Math.hypot(g.player.x - car.x, g.player.y - car.y)).toBeGreaterThanOrEqual(cfg.bumpDist - 1);
    expect(g.events.some((e) => e.type === 'bump')).toBe(true);
    expect(aliveCount(g.particles)).toBeGreaterThan(0);
  });

  it('범퍼카: 경기장 안에서 직접 몰 수 있다', () => {
    const g = createGame();
    teleportTo(g, 'bumperCars');
    step(g, 0.1, {}, { interact: true });
    step(g, BALANCE.rides.bumperCars.boardSec + 0.3);
    expect(g.mode).toMatchObject({ kind: 'riding', phase: 'riding' });
    const x0 = g.player.x;
    step(g, 0.5, { moveX: 1 });
    expect(g.player.x).not.toBe(x0);
    const arena = BALANCE.rides.bumperCars as DriveRide;
    expect(Math.hypot(g.player.x - 700, g.player.y - 660)).toBeLessThanOrEqual(arena.arenaR + 1);
  });

  it('퍼레이드는 저녁에만 열린다(낮·노을에는 없음)', () => {
    const g = createGame();
    step(g, 100);
    expect(g.cycle.phase).toBe('day');
    expect(g.parade.state).toBe('idle');
    // 저녁으로 건너뛰면 잠시 뒤 첫 테마(캔디)가 출발한다
    step(g, 0.1, {}, { skipTime: true });
    step(g, 0.1, {}, { skipTime: true });
    expect(g.cycle.phase).toBe('night');
    step(g, 1);
    expect(g.parade.state).toBe('idle');
    step(g, BALANCE.parade.themes.candy.delaySec + 1);
    expect(g.parade.state).toBe('active');
    expect(g.parade.theme).toBe('candy');
  });

  it('식당: 카운터에서 주문하면 테이블에 앉고 접시가 놓이며, 다음 주문은 다른 메뉴다', () => {
    const spot = (id: string): FoodSpotDef => {
      const s = FOOD_SPOTS.find((x) => x.id === id);
      if (!s) throw new Error(id);
      return s;
    };
    const g = createGame();
    const counter = spot('cakeCafeCounter');
    g.player.x = counter.x;
    g.player.y = counter.y + 8;
    updateGame(g, 0.02, noIntent());
    expect(g.prompt?.kind).toBe('cafe');
    step(g, 0.05, {}, { interact: true });
    expect(g.mode.kind).toBe('eating');
    step(g, BALANCE.food.sitSec + 0.2);
    expect(g.meal?.item.model).toBe('plateCake');
    expect(g.vehicles.some((v) => v.model === 'plateCake')).toBe(true);
    // 앉아 있는 동안에는 이동 입력이 막힌다
    const seatX = g.player.x;
    step(g, 0.4, { moveX: 1 });
    expect(g.player.x).toBeCloseTo(seatX, 1);
    step(g, BALANCE.food.eatSec + BALANCE.food.standSec + 0.6);
    expect(g.mode.kind).toBe('walking');
    expect(g.eatenToday.map((i) => i.model)).toEqual(['plateCake']);

    // 두 번째 주문은 다음 메뉴(순서대로)
    g.player.x = counter.x;
    g.player.y = counter.y + 8;
    step(g, 0.05, {}, { interact: true });
    expect(g.meal?.item.model).toBe('plateParfait');
  });

  it('푸드트럭: 사서 들고 다니다가 피크닉 테이블에서 앉아 먹는다', () => {
    const spot = (id: string): FoodSpotDef => {
      const s = FOOD_SPOTS.find((x) => x.id === id);
      if (!s) throw new Error(id);
      return s;
    };
    const g = createGame();
    const window0 = spot('burgerTruckWindow');
    g.player.x = window0.x;
    g.player.y = window0.y + 4;
    updateGame(g, 0.02, noIntent());
    expect(g.prompt?.kind).toBe('truck');
    step(g, 0.05, {}, { interact: true });
    expect(g.player.held).toEqual(['burger']);

    const picnic = spot('picnic1Seat');
    g.player.x = picnic.x;
    g.player.y = picnic.y;
    step(g, 0.05, {}, { interact: true });
    expect(g.mode.kind).toBe('eating');
    expect(g.player.held).toHaveLength(0);
    step(g, BALANCE.food.sitSec + BALANCE.food.eatSec + BALANCE.food.standSec + 0.6);
    expect(g.mode.kind).toBe('walking');
    expect(g.eatenToday.map((i) => i.model)).toContain('burger');
  });

  it('빈손으로는 피크닉 테이블에 앉지 않는다', () => {
    const g = createGame();
    const s = FOOD_SPOTS.find((x) => x.kind === 'picnic');
    if (!s) throw new Error('picnic');
    g.player.x = s.x;
    g.player.y = s.y;
    step(g, 0.1, {}, { interact: true });
    expect(g.mode.kind).toBe('walking');
    expect(g.meal).toBeNull();
  });

  it('입자 풀은 cap 을 넘지 않는다', () => {
    const pool = createParticles(20);
    const rng = createRng(1);
    for (let i = 0; i < 20; i++) pop(pool, rng, 'confetti', ['x'], 0, 0);
    expect(pool.list).toHaveLength(20);
    expect(LAYOUT.spawn.y).toBeGreaterThan(0);
  });
});
