// HUD(DOM): 시간대 아이콘, 조작 안내 한 줄, 상호작용 말풍선, 퍼레이드 배너.
import { BALANCE, FOOD_SPOTS, RIDE_LABEL, type InteractKind, type RideKind } from '../config/balance';
import { PALETTE } from '../config/palette';
import type { Phase } from '../systems/dayCycle';
import { rideSeats } from '../systems/queue';
import type { Renderer } from '../render/renderer';
import { MODELS } from '../models';
import { buddyOf, nearestVisitor, type BuddyState, type Game, type GameEvent } from '../world/game';
import { chargeFrac, chargeReady } from '../systems/zombieUlt';
import { nearestDarkLamp } from '../systems/zombieLamps';
import { escortCount } from '../systems/zombieVisitors';
import { createZombieHud } from './zombieHud';

const PHASE_LABEL: Readonly<Record<Phase, { icon: string; name: string }>> = {
  day: { icon: '☀️', name: '낮' },
  dusk: { icon: '🌇', name: '노을' },
  night: { icon: '🌙', name: '저녁' },
};

const PROMPT_TEXT: Readonly<Record<InteractKind | 'alight', string>> = {
  ...Object.fromEntries((Object.keys(RIDE_LABEL) as RideKind[]).map((k) => [k, `Space: ${RIDE_LABEL[k]} 타기`])),
  balloon: 'Space: 풍선 받기',
  cottonCandy: 'Space: 솜사탕 받기',
  iceCream: 'Space: 아이스크림 먹기',
  cafe: 'Space: 주문하기',
  truck: 'Space: 사 먹기',
  picnic: 'Space: 앉아서 먹기',
  animal: 'Space: 동물과 놀기',
  feed: 'Space: 먹이 받기',
  alight: 'Space: 내리기',
} as Record<InteractKind | 'alight', string>;

/** 모바일: 키보드 안내를 화면 조작 안내로 바꾼다(말풍선을 눌러도 되고 「타기/받기」 버튼도 된다) */
function touchify(s: string): string {
  return s.replace(/^Space: /, '👆 ').replace('C: 🙋 같이 탈래요? 물어보기', '⋯ 메뉴 › 🙋 같이 탈래요?').replace(' · C 같이 타기', ' · ⋯ 같이 탈래요?').replace(/Space 로/g, '타기 버튼으로').replace(/Space 또는 C/g, '타기 버튼');
}

/** 지금 타고 있는 인원(나 + 온라인 친구들) */
function ridersOn(g: Game, rideId: string): number {
  let n = g.mode.kind === 'riding' && g.mode.rideId === rideId ? 1 : 0;
  for (const r of g.remotes) if (r.ride === rideId) n++;
  return n;
}

/** 상호작용 말풍선 문구: 놀이기구는 정원과 재실 인원을 함께 보여 준다 */
function promptText(g: Game, kind: InteractKind | 'alight'): string {
  if (g.mode.kind === 'queuing') return 'Space: 줄에서 나가기';
  // 한밤의 소동 중 놀이기구: 구출 방문객 태우기 · 필살 탑승 · 일반 안전 탑승(무적)
  const ch = g.zombie.flow.mode !== 'off' ? g.zombie.charges.find((c) => c.id === g.nearest?.id) : undefined;
  if (ch) {
    const esc = escortCount(g.zombie);
    if (esc > 0) return `Space: 🎢 구출한 ${esc}명 ${RIDE_LABEL[ch.kind]}에 태우기!`;
    return chargeReady(ch)
      ? `Space: ⚡ ${RIDE_LABEL[ch.kind]} 필살 탑승!`
      : `Space: 🎢 ${RIDE_LABEL[ch.kind]} 안전 탑승 (무적 · 충전 ${Math.floor(chargeFrac(ch) * BALANCE.zombie.hud.percent)}%)`;
  }
  if (kind === 'truck') {
    const spot = FOOD_SPOTS.find((s) => s.id === g.nearest?.id);
    const menu = spot?.menu ?? [];
    const item = menu[(g.menuIndex[spot?.id ?? ''] ?? 0) % Math.max(1, menu.length)];
    if (item) return `Space: ${item.icon} ${item.name} 사 먹기`;
  }
  if (kind === 'animal' && g.feed > 0) return `Space: 먹이 주기 (남은 먹이 ${g.feed})`;
  const ride = kind in RIDE_LABEL ? g.rides.find((r) => r.id === g.nearest?.id) : undefined;
  if (!ride) return PROMPT_TEXT[kind];
  const seats = rideSeats(ride.kind);
  const n = ridersOn(g, ride.id);
  const label = RIDE_LABEL[ride.kind];
  const party = g.party.length;
  if (party > 0 && n < seats) {
    // 정원에서 이미 타고 있는 사람과 나를 뺀 만큼만 동행이 탄다
    const wait = Math.max(0, party - (seats - n - 1));
    return `Space: ${label} 타기 · 동행 ${party}명 (정원 ${seats})${wait > 0 ? ` · ${wait}명은 기다려요` : ''}`;
  }
  return n >= seats ? `Space: ${label} 줄 서기 (만원 ${n}/${seats})` : `Space: ${label} 타기 (${n}/${seats}) · C 같이 타기`;
}

const HINT = 'WASD 이동 · Space 타기/점프 · J 점프 · 클릭/X/K 직접 발사 · Shift 대시 · C 같이 타기 · Enter 대화 · Z 좀비';
const HINT_TOUCH = '왼쪽 조이스틱 이동 · 오른쪽 타기/받기';

const el = (id: string): HTMLElement => {
  const e = document.getElementById(id);
  if (!e) throw new Error(`#${id} 없음`);
  return e;
};

export interface Hud {
  update(g: Game, r: Renderer): void;
  onEvent(e: GameEvent): void;
}

export function createHud(): Hud {
  const root = document.documentElement.style;
  root.setProperty('--ui-text', PALETTE.uiText);
  root.setProperty('--ui-shade', PALETTE.uiShade);
  root.setProperty('--ui-pink', PALETTE.uiPink);
  root.setProperty('--ui-cyan', PALETTE.uiCyan);
  const icon = el('clockIcon');
  const name = el('clockName');
  const prompt = el('prompt');
  const queueBox = el('queue');
  const sayLayer = el('say');
  const feedBox = el('feed');
  const banner = el('banner');
  const eaten = el('eaten');
  const bump = el('bump');
  const online = el('online');
  const invite = el('invite');
  const names = el('names');
  const zh = createZombieHud(el('app'));
  el('hint').textContent = document.body.classList.contains('touch') ? HINT_TOUCH : HINT;
  let phase: Phase | null = null;
  let promptSig = '';
  let queueSig = '';
  let eatenSig = '';
  let bumpSig = '';
  let onlineSig = '';
  let inviteSig = '';
  let feedSig = '';
  const tags = new Map<string, HTMLElement>();
  const bubbles = new Map<string, HTMLElement>();
  /** 동물 놀기 배너를 숨길 시각(게임 시간) */
  let petHideAt = -1;
  let petPending = false;
  const playerH = MODELS.player.frames[0]?.h ?? 0;

  return {
    update(g, r) {
      zh.update(g, r);
      if (petPending) {
        petPending = false;
        petHideAt = g.timeSec + BALANCE.hud.petBannerMs * BALANCE.time.msToSec;
      }
      if (petHideAt > 0 && g.timeSec >= petHideAt) {
        petHideAt = -1;
        banner.hidden = true;
      }
      if (g.cycle.phase !== phase) {
        phase = g.cycle.phase;
        icon.textContent = PHASE_LABEL[phase].icon;
        name.textContent = PHASE_LABEL[phase].name;
      }
      const kind = g.prompt?.kind ?? null;
      const darkLamp = g.zombie.flow.mode === 'night' && !kind ? nearestDarkLamp(g.zombie.lamps, g.player.x, g.player.y) : null;
      const nearNpc = !kind && !darkLamp && g.zombie.flow.mode === 'off' && g.mode.kind === 'walking' ? nearestVisitor(g, BALANCE.visitors.askReach) : null;
      const pRaw = kind ? promptText(g, kind) : darkLamp ? 'Space: 💡 가로등 다시 켜기!' : nearNpc ? `C: 🙋 같이 탈래요? 물어보기${g.party.length > 0 ? ` · 동행 ${g.party.length}명` : ''}` : '';
      const pTxt = document.body.classList.contains('touch') ? touchify(pRaw) : pRaw;
      if (pTxt !== promptSig) {
        promptSig = pTxt;
        prompt.textContent = pTxt;
        prompt.hidden = pTxt.length === 0;
      }
      // 줄 서는 중 안내
      const qm = g.mode.kind === 'queuing' ? g.mode : null;
      // 동행 수: 줄 서는 중이면 줄 안내와 함께, 아니면 탑승 인원·대기 인원과 함께 위쪽 가운데에 보여 준다
      const seated = g.party.reduce((n, b) => n + (b.status === 'seated' ? 1 : 0), 0);
      const waitN = g.party.reduce((n, b) => n + (b.status === 'waiting' ? 1 : 0), 0);
      const partyTxt =
        g.party.length === 0
          ? ''
          : waitN + seated > 0
            ? `👫 동행 ${g.party.length}명 (탑승 ${seated} · 대기 ${waitN})`
            : `👫 동행 ${g.party.length}명`;
      const qTxt = qm ? `⏳ ${RIDE_LABEL[qm.ride]} 차례 대기 중 · 정원 ${rideSeats(qm.ride)}명${partyTxt ? ` · ${partyTxt}` : ''}` : partyTxt;
      if (qTxt !== queueSig) {
        queueSig = qTxt;
        queueBox.textContent = qTxt;
        queueBox.hidden = qTxt.length === 0;
      }
      if (kind || darkLamp || nearNpc) {
        const p = r.project(g, g.player.x, g.player.y, g.player.lift + playerH + BALANCE.render.held.sway * playerH);
        prompt.style.left = `${p.x}px`;
        prompt.style.top = `${p.y}px`;
      }
      // 온라인 접속 표시
      const netSig = g.netOn ? `🌐 ${g.remotes.length + 1}명 접속` : '';
      if (netSig !== onlineSig) {
        onlineSig = netSig;
        online.textContent = netSig;
        online.hidden = netSig.length === 0;
      }

      // 들고 있는 동물 먹이
      const feedTxt = g.feed > 0 ? `🥕 먹이 ${g.feed}` : '';
      if (feedTxt !== feedSig) {
        feedSig = feedTxt;
        feedBox.textContent = feedTxt;
        feedBox.hidden = feedTxt.length === 0;
      }

      // 같이타기 요청/응답 안내
      const inv = g.invite;
      const out = g.inviteOut;
      const inviteText = inv
        ? `🤝 ${inv.fromName}님과 같이 탈까요? (${inv.rideName}) · Y 수락 / N 거절`
        : out
          ? `⌛ ${out.toName}님의 대답을 기다리는 중… (${out.rideName})`
          : '';
      if (inviteText !== inviteSig) {
        inviteSig = inviteText;
        invite.textContent = inviteText;
        invite.hidden = inviteText.length === 0;
      }

      // 다른 사람 이름표(머리 위)
      const live = new Set<string>();
      for (const rp of g.remotes.slice(0, BALANCE.net.tagMax)) {
        live.add(rp.id);
        let tag = tags.get(rp.id);
        if (!tag) {
          tag = document.createElement('div');
          tag.className = 'tag';
          names.appendChild(tag);
          tags.set(rp.id, tag);
        }
        if (tag.textContent !== rp.name) tag.textContent = rp.name;
        const p = r.project(g, rp.x, rp.y, rp.lift + playerH + BALANCE.net.tagLiftPad);
        tag.style.left = `${p.x}px`;
        tag.style.top = `${p.y}px`;
      }
      for (const [id, tag] of tags) {
        if (live.has(id)) continue;
        tag.remove();
        tags.delete(id);
      }

      // 머리 위 말풍선(나·다른 사람 모두)
      const liveSay = new Set<string>();
      const bubble = (key: string, text: string, x: number, y: number, lift: number): void => {
        liveSay.add(key);
        let b = bubbles.get(key);
        if (!b) {
          b = document.createElement('div');
          b.className = 'say';
          sayLayer.appendChild(b);
          bubbles.set(key, b);
        }
        if (b.textContent !== text) b.textContent = text;
        const p = r.project(g, x, y, lift + playerH + BALANCE.net.tagLiftPad + BALANCE.net.sayLift);
        b.style.left = `${p.x}px`;
        b.style.top = `${p.y}px`;
      };
      if (g.say) bubble('me', g.say.text, g.player.x, g.player.y, g.player.lift);
      // 동행 말풍선은 전원이 아니라 가장 최근에 말한 한 명만
      let talker: BuddyState | null = null;
      for (const b of g.party) if (b.sayT > 0 && b.say.length > 0 && (!talker || b.saidAt >= talker.saidAt)) talker = b;
      const bv = talker ? g.visitors[talker.visitorId] : undefined;
      if (talker && bv) bubble('buddy', talker.say, bv.x, bv.y, talker.lift);
      if (g.npcSay && g.npcSay.t > 0 && g.npcSay.text.length > 0) {
        const nv = g.visitors[g.npcSay.visitorId];
        if (nv) bubble('npcSay', g.npcSay.text, nv.x, nv.y, buddyOf(g, nv.id)?.lift ?? 0);
      }
      for (const rp of g.remotes.slice(0, BALANCE.net.tagMax)) {
        if (rp.sayT > 0 && rp.say.length > 0) bubble(rp.id, rp.say, rp.x, rp.y, rp.lift);
      }
      for (const [id, b] of bubbles) {
        if (liveSay.has(id)) continue;
        b.remove();
        bubbles.delete(id);
      }

      // 범퍼카 경기 점수(타고 있는 동안만)
      const rideId = g.mode.kind === 'riding' ? g.mode.rideId : null;
      const inBumper = rideId !== null && g.rides.find((r) => r.id === rideId)?.kind === 'bumperCars';
      const score = inBumper ? `🚗 ${g.bumper.hits} · 💥 ${g.bumper.taken}` : '';
      if (score !== bumpSig) {
        bumpSig = score;
        bump.textContent = score;
        bump.hidden = score.length === 0;
      }
      // 오늘 먹은 것 아이콘 줄
      const today = g.eatenToday.slice(-BALANCE.food.eatenShowMax);
      const sig = today.map((i) => i.icon).join('');
      if (sig !== eatenSig) {
        eatenSig = sig;
        eaten.textContent = sig;
        eaten.title = today.map((i) => i.name).join(', ');
        eaten.hidden = sig.length === 0;
      }
    },
    onEvent(e) {
      zh.onEvent(e);
      const zt = zh.bannerText(e);
      if (zt === null && e.type !== 'paradeStart' && e.type !== 'paradeShow' && e.type !== 'pet' && e.type !== 'feed') return;
      banner.classList.toggle('zombie', zt !== null);
      banner.textContent =
        zt !== null
          ? zt
          : e.type === 'pet'
          ? `🐾 ${e.animal}와(과) 놀았어요!`
          : e.type === 'feed'
            ? `🥕 ${e.animal}에게 먹이를 줬어요! (남은 먹이 ${e.left})`
            : e.type === 'paradeShow'
              ? '🎪 퍼레이드 공연 — 서커스 & 공주님 인사 👑'
              : e.type === 'paradeStart'
                ? `✨ ${e.label} 시작! ✨`
                : '';
      banner.hidden = false;
      banner.classList.remove('show');
      void banner.offsetWidth; // 애니메이션 재시작
      banner.classList.add('show');
      petPending = e.type === 'pet' || e.type === 'feed';
    },
  };
}
