// 스탬프북 표: 도장 목록(묶음·아이콘)과 선물 단계. 글은 i18n 의 book.stamps.
import { RIDE_MOTION, type RideKind } from './balance';

export type StampId =
  | `ride_${RideKind}`
  | 'cottonCandy' | 'iceCream' | 'balloon' | 'meal' | 'snack'
  | 'deer' | 'sheep' | 'goat' | 'feed'
  | 'friend' | 'together' | 'parade'
  | 'burst' | 'rescue' | 'dawn' | 'boss';

export type StampGroup = 'rides' | 'treats' | 'animals' | 'social' | 'night';

export interface StampDef {
  readonly id: StampId;
  readonly group: StampGroup;
  readonly icon: string;
}

const RIDE_ICON: Readonly<Record<RideKind, string>> = {
  carousel: '🎠', teacups: '🍵', chairSwing: '🪢', starFlyer: '🌟', rocketSpinner: '🚀', airplaneSpinner: '✈️', ferris: '🎡',
  swingShip: '⛵', dropTower: '🗼', coaster: '🎢', kiddieCoaster: '🐛', parkTrain: '🚂', boatRide: '🦢', bumperCars: '🚗', waterSlide: '💦',
};

export const STAMPS: readonly StampDef[] = [
  ...(Object.keys(RIDE_MOTION) as RideKind[]).map((k) => ({ id: `ride_${k}` as const, group: 'rides' as const, icon: RIDE_ICON[k] })),
  { id: 'cottonCandy', group: 'treats', icon: '🍬' },
  { id: 'iceCream', group: 'treats', icon: '🍦' },
  { id: 'balloon', group: 'treats', icon: '🎈' },
  { id: 'meal', group: 'treats', icon: '🍰' },
  { id: 'snack', group: 'treats', icon: '🍔' },
  { id: 'deer', group: 'animals', icon: '🦌' },
  { id: 'sheep', group: 'animals', icon: '🐑' },
  { id: 'goat', group: 'animals', icon: '🐐' },
  { id: 'feed', group: 'animals', icon: '🥕' },
  { id: 'friend', group: 'social', icon: '👋' },
  { id: 'together', group: 'social', icon: '👫' },
  { id: 'parade', group: 'social', icon: '🎪' },
  { id: 'burst', group: 'night', icon: '⚡' },
  { id: 'rescue', group: 'night', icon: '💛' },
  { id: 'dawn', group: 'night', icon: '🌅' },
  { id: 'boss', group: 'night', icon: '🧸' },
];

export type RewardId = 'partyHat' | 'starBalloon' | 'goldFireworks' | 'sparkleTrail' | 'crown';
/** 같은 slot 끼리는 하나만 착용한다 */
export type RewardSlot = 'hat' | 'balloon' | 'fireworks' | 'trail';

export interface RewardDef {
  readonly id: RewardId;
  readonly slot: RewardSlot;
  readonly icon: string;
  /** 도장이 이만큼 모이면 열린다 */
  readonly at: number;
}

export const REWARDS: readonly RewardDef[] = [
  { id: 'partyHat', slot: 'hat', icon: '🥳', at: 4 },
  { id: 'starBalloon', slot: 'balloon', icon: '⭐', at: 9 },
  { id: 'goldFireworks', slot: 'fireworks', icon: '🎆', at: 15 },
  { id: 'sparkleTrail', slot: 'trail', icon: '✨', at: 22 },
  { id: 'crown', slot: 'hat', icon: '👑', at: STAMPS.length },
];

export const STAMP_STORAGE = { key: 'stack-park.stamps', version: 1 } as const;
