// 모델 레지스트리. 게임플레이는 MODELS[id] 로만 모델을 쓴다. ModelId 는 이 표의 키(G-08).
// 크기 기준: 1 복셀 = 월드 1 단위. 사람 키 ≈ 12, 나무 ≈ 20, 관람차 ≈ 64.
// 모델의 정면(앞)은 y 가 큰 쪽(+y). 회전 중심은 (w/2, d/2).
import { mascotBear, mascotBunny, player, visitorA, visitorB } from './defs/characters';
import { floatCake, floatStar } from './defs/floats';
import { castle, gate } from './defs/landmarks';
import { bench, bush, balloon, cottonCandy, feedBucket, fence, flowerBed, fountain, lamp, tree } from './defs/props';
import { carousel, ferrisWheel, teacups } from './defs/rides';
import { balloonStand, cottonCandyCart, iceCreamCart } from './defs/stands';
import { coasterCar, coasterCarBack, coasterRail, coasterPillar, trainEngine, trainCar, trainStation, swingShipBase, swingShipBoat, dropTowerBase, dropTowerSeats, chairSwing, rocketSpinner, bumperArena, bumperCarPink, bumperCarMint, bumperCarYellow, boatSwan, tunnelArch } from './defs/rides2';
import { cakeCafe, neonDiner, shellGrill, mushroomTea, cafeTable, picnicTable, burgerTruck, churroTruck, bobaTruck, hotdogTruck, crepeTruck, takoyakiTruck, burger, churro, bobaTea, hotdog, crepe, takoyaki, plateCake, plateParfait, plateBurgerSet, plateMilkshake, plateShrimp, plateClam, plateTea, plateMushroomPie, iceCreamCone, taco, donut, popcorn } from './defs/food';
import { floatCandyCastle, floatWhale, floatShell, floatRocket, floatCircus, floatPrincess, mascotCat, mascotPenguin, mascotAlien } from './defs/parade2';
import { lollipopTree, candyCaneLamp, palmTree, neonPalm, neonSign, planetLamp, giantMushroom, lanternPost, shellFountain, buoy, stringLightPole, landArchCandy, landArchGalaxy, landArchHarbor, landArchForest } from './defs/themes';
import { airplaneSpinner } from './defs/rides3';
import { slideChute, slideRaft, waterSlideTower } from './defs/rides4';
import { deer, goat, sheep } from './defs/animals';
import { zombieVisitorA, zombieVisitorB, zombieCat, zombieBear, zombieBoss, candyShot, gravestone } from './defs/zombies';
import { crown, partyHat, starBalloon } from './defs/rewards';
import type { ModelDef } from './voxel';

export const MODELS = {
  // 캐릭터 (키 12 안팎, 바닥 8x8 안팎)
  player: player(),
  visitorA: visitorA(),
  visitorB: visitorB(),
  mascotBunny: mascotBunny(),   // 퍼레이드 인형 탈
  mascotBear: mascotBear(),
  // 퍼레이드 꽃차 (바닥 약 20x28)
  floatCake: floatCake(),
  floatStar: floatStar(),
  // 놀이기구
  carousel: carousel(),       // 지름 약 40. 탑승 시 게임이 통째로 yaw 회전시킨다
  teacups: teacups(),      // 받침판 + 찻잔 여러 개. 탑승 시 yaw 회전
  ferrisWheel: ferrisWheel(),     // 바퀴가 도는 애니메이션 frames. 정면 +y 로 바퀴 면이 보이게
  castle: castle(),         // 중앙 랜드마크
  gate: gate(),            // 입구 아치 (가운데로 지나갈 수 있게 비움, 통로 폭 16 이상)
  // 가판대
  balloonStand: balloonStand(),
  cottonCandyCart: cottonCandyCart(),
  iceCreamCart: iceCreamCart(),
  // 소품
  tree: tree(),
  bush: bush(),
  flowerBed: flowerBed(),
  lamp: lamp(),        // 저녁에 켜지는 가로등 (머리는 *Glow 색)
  bench: bench(),
  fence: fence(),          // 가로 12, 깊이 2 정도의 울타리 한 칸
  fountain: fountain(),
  feedBucket: feedBucket(), // 동물 농장 먹이통
  balloon: balloon(),          // 손에 든 풍선(끈 포함)
  cottonCandy: cottonCandy(),  // 손에 든 솜사탕
  // ── rides2 (LANDS.md)
  coasterCar: coasterCar(),
  coasterCarBack: coasterCarBack(),
  coasterRail: coasterRail(),
  coasterPillar: coasterPillar(),
  trainEngine: trainEngine(),
  trainCar: trainCar(),
  trainStation: trainStation(),
  swingShipBase: swingShipBase(),
  swingShipBoat: swingShipBoat(),
  dropTowerBase: dropTowerBase(),
  dropTowerSeats: dropTowerSeats(),
  chairSwing: chairSwing(),
  rocketSpinner: rocketSpinner(),
  bumperArena: bumperArena(),
  bumperCarPink: bumperCarPink(),
  bumperCarMint: bumperCarMint(),
  bumperCarYellow: bumperCarYellow(),
  boatSwan: boatSwan(),
  tunnelArch: tunnelArch(),
  airplaneSpinner: airplaneSpinner(),
  // ── rides4 · 동물 (워터 슬라이드 · 목장)
  slideChute: slideChute(),
  slideRaft: slideRaft(),
  waterSlideTower: waterSlideTower(),
  deer: deer(),
  sheep: sheep(),
  goat: goat(),
  // ── food (LANDS.md)
  cakeCafe: cakeCafe(),
  neonDiner: neonDiner(),
  shellGrill: shellGrill(),
  mushroomTea: mushroomTea(),
  cafeTable: cafeTable(),
  picnicTable: picnicTable(),
  burgerTruck: burgerTruck(),
  churroTruck: churroTruck(),
  bobaTruck: bobaTruck(),
  hotdogTruck: hotdogTruck(),
  crepeTruck: crepeTruck(),
  takoyakiTruck: takoyakiTruck(),
  burger: burger(),
  churro: churro(),
  bobaTea: bobaTea(),
  hotdog: hotdog(),
  crepe: crepe(),
  takoyaki: takoyaki(),
  plateCake: plateCake(),
  plateParfait: plateParfait(),
  plateBurgerSet: plateBurgerSet(),
  plateMilkshake: plateMilkshake(),
  plateShrimp: plateShrimp(),
  plateClam: plateClam(),
  plateTea: plateTea(),
  plateMushroomPie: plateMushroomPie(),
  iceCreamCone: iceCreamCone(),
  taco: taco(),
  donut: donut(),
  popcorn: popcorn(),
  // ── parade2 (LANDS.md)
  floatCandyCastle: floatCandyCastle(),
  floatWhale: floatWhale(),
  floatShell: floatShell(),
  floatRocket: floatRocket(),
  floatCircus: floatCircus(),
  floatPrincess: floatPrincess(),
  mascotCat: mascotCat(),
  mascotPenguin: mascotPenguin(),
  mascotAlien: mascotAlien(),
  // ── themes (LANDS.md)
  lollipopTree: lollipopTree(),
  candyCaneLamp: candyCaneLamp(),
  palmTree: palmTree(),
  neonPalm: neonPalm(),
  neonSign: neonSign(),
  planetLamp: planetLamp(),
  giantMushroom: giantMushroom(),
  lanternPost: lanternPost(),
  shellFountain: shellFountain(),
  buoy: buoy(),
  stringLightPole: stringLightPole(),
  landArchCandy: landArchCandy(),
  landArchGalaxy: landArchGalaxy(),
  landArchHarbor: landArchHarbor(),
  landArchForest: landArchForest(),
  // ── zombies (ZOMBIE.md)
  zombieVisitorA: zombieVisitorA(),
  zombieVisitorB: zombieVisitorB(),
  zombieCat: zombieCat(),
  zombieBear: zombieBear(),
  zombieBoss: zombieBoss(),
  candyShot: candyShot(),
  gravestone: gravestone(),
  // ── 스탬프북 선물
  partyHat: partyHat(),
  crown: crown(),
  starBalloon: starBalloon(),
} as const satisfies Record<string, ModelDef>;

export type ModelId = keyof typeof MODELS;
