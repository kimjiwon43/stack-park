// HUD(DOM): 시간대 아이콘, 조작 안내 한 줄, 상호작용 말풍선, 퍼레이드 배너.
import { BALANCE, FOOD_SPOTS, type InteractKind } from '../config/balance';
import { keys, onLang, tr } from '../i18n';
import { hintKeys } from '../systems/hint';
import type { Toasts } from './toasts';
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

const PHASE_ICON: Readonly<Record<Phase, string>> = { day: '☀️', dusk: '🌇', night: '🌙' };

/** 지금 타고 있는 인원(나 + 온라인 친구들) */
function ridersOn(g: Game, rideId: string): number {
  let n = g.mode.kind === 'riding' && g.mode.rideId === rideId ? 1 : 0;
  for (const r of g.remotes) if (r.ride === rideId) n++;
  return n;
}

/** 상호작용 말풍선 문구(앞의 조작 이름은 붙이는 쪽에서): 놀이기구는 정원과 재실 인원을 함께 보여 준다 */
function promptText(g: Game, kind: InteractKind | 'alight', touch: boolean): string {
  const t = tr().prompt;
  if (g.mode.kind === 'queuing') return t.leaveQueue;
  // 한밤의 소동 중 놀이기구: 구출 방문객 태우기 · 필살 탑승 · 일반 안전 탑승(무적)
  const ch = g.zombie.flow.mode !== 'off' ? g.zombie.charges.find((c) => c.id === g.nearest?.id) : undefined;
  if (ch) {
    const name = tr().rides[ch.kind];
    const esc = escortCount(g.zombie);
    if (esc > 0) return t.escort(esc, name);
    return chargeReady(ch) ? t.ult(name) : t.safeRide(name, Math.floor(chargeFrac(ch) * BALANCE.zombie.hud.percent));
  }
  if (kind === 'truck') {
    const spot = FOOD_SPOTS.find((s) => s.id === g.nearest?.id);
    const menu = spot?.menu ?? [];
    const item = menu[(g.menuIndex[spot?.id ?? ''] ?? 0) % Math.max(1, menu.length)];
    if (item) return t.buy(item.icon, tr().foods[item.model] ?? item.model);
  }
  if (kind === 'animal' && g.feed > 0) return t.giveFeed(g.feed);
  const ride = g.rides.find((r) => r.id === g.nearest?.id);
  if (kind === 'alight') return t.alight;
  if (!ride || ride.kind !== kind) return t[kind as 'balloon' | 'cottonCandy' | 'iceCream' | 'cafe' | 'truck' | 'picnic' | 'animal' | 'feed'];
  const seats = rideSeats(ride.kind);
  const n = ridersOn(g, ride.id);
  const label = tr().rides[ride.kind];
  const party = g.party.length;
  if (party > 0 && n < seats) {
    // 정원에서 이미 타고 있는 사람과 나를 뺀 만큼만 동행이 탄다
    return t.rideParty(label, party, seats, Math.max(0, party - (seats - n - 1)));
  }
  return n >= seats ? t.queueFull(label, n, seats) : `${t.rideSeats(label, n, seats)} · ${touch ? t.togetherTouch : t.together}`;
}

const el = (id: string): HTMLElement => {
  const e = document.getElementById(id);
  if (!e) throw new Error(`#${id} 없음`);
  return e;
};

export interface Hud {
  update(g: Game, r: Renderer): void;
  onEvent(e: GameEvent): void;
}

export function createHud(toasts: Toasts): Hud {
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
  const hintEl = el('hint');
  let hintSig = '';
  const isTouch = (): boolean => document.body.classList.contains('touch');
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
  // 언어가 바뀌면 글자만 다시 쓰도록 기억해 둔 값을 비운다
  let zombieOn = false;
  onLang(() => {
    phase = null;
    promptSig = queueSig = eatenSig = onlineSig = inviteSig = feedSig = hintSig = '';
    banner.hidden = true;
  });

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
        icon.textContent = PHASE_ICON[phase];
        name.textContent = tr().phase[phase];
        // 퍼레이드는 저녁에만 있다. 제목 배경의 저녁 알림이 낮 시작 화면에 남지 않게 지운다
        if (phase !== 'night' && !banner.classList.contains('zombie')) banner.hidden = true;
      }
      const kind = g.prompt?.kind ?? null;
      const darkLamp = g.zombie.flow.mode === 'night' && !kind ? nearestDarkLamp(g.zombie.lamps, g.player.x, g.player.y) : null;
      const nearNpc = !kind && !darkLamp && g.zombie.flow.mode === 'off' && g.mode.kind === 'walking' ? nearestVisitor(g, BALANCE.visitors.askReach) : null;
      const touch = isTouch();
      const act = kind ? promptText(g, kind, touch) : darkLamp ? tr().prompt.relight : '';
      const pTxt = act
        ? touch
          ? `👆 ${act}`
          : tr().prompt.prefixKey(tr().keyName.actDesktop, act)
        : nearNpc
          ? (touch ? tr().prompt.askTouch : tr().prompt.ask)(g.party.length)
          : '';
      // 조작 안내는 지금 쓰는 것만(터치는 화면 버튼이 있으니 숨긴다)
      if (!touch) {
        const near = g.nearest ? (g.rides.some((r) => r.id === g.nearest?.id) ? 'ride' : 'other') : null;
        const ids = hintKeys({ mode: g.mode.kind, near, npcNear: nearNpc !== null, party: g.party.length > 0, invited: g.invite !== null, online: g.netOn, night: g.cycle.phase === 'night' });
        const line = ids.map((id) => tr().hint[id]).join(' · ');
        if (line !== hintSig) {
          hintSig = line;
          hintEl.textContent = line;
        }
      }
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
            ? tr().hud.partyRiding(g.party.length, seated, waitN)
            : tr().hud.party(g.party.length);
      const qTxt = qm ? `${tr().hud.queue(tr().rides[qm.ride], rideSeats(qm.ride))}${partyTxt ? ` · ${partyTxt}` : ''}` : partyTxt;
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
      const netSig = g.netOn ? tr().hud.online(g.remotes.length + 1) : '';
      if (netSig !== onlineSig) {
        onlineSig = netSig;
        online.textContent = netSig;
        online.hidden = netSig.length === 0;
      }

      // 들고 있는 동물 먹이
      const feedTxt = g.feed > 0 ? tr().hud.feed(g.feed) : '';
      if (feedTxt !== feedSig) {
        feedSig = feedTxt;
        feedBox.textContent = feedTxt;
        feedBox.hidden = feedTxt.length === 0;
      }

      // 같이타기 요청/응답 안내
      const inv = g.invite;
      const out = g.inviteOut;
      const inviteText = inv ? tr().hud.inviteIn(inv.fromName, inv.rideName) : out ? tr().hud.inviteOut(out.toName, out.rideName) : '';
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
        const shownText = keys(text, isTouch());
        if (b.textContent !== shownText) b.textContent = shownText;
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
      zombieOn = g.zombie.flow.mode !== 'off';
      // 오늘 먹은 것 아이콘 줄
      const today = g.eatenToday.slice(-BALANCE.food.eatenShowMax);
      const sig = today.map((i) => i.icon).join('');
      if (sig !== eatenSig) {
        eatenSig = sig;
        eaten.textContent = sig;
        eaten.title = today.map((i) => tr().foods[i.model] ?? i.model).join(', ');
        eaten.hidden = sig.length === 0;
      }
    },
    onEvent(e) {
      zh.onEvent(e);
      if (e.type === 'notice') {
        toasts.notice(keys(e.text, isTouch()));
        return;
      }
      const zt = zh.bannerText(e);
      // 소동 중에는 퍼레이드 배너가 게이지를 덮는다
      if (zombieOn && (e.type === 'paradeStart' || e.type === 'paradeShow')) return;
      if (zt === null && e.type !== 'paradeStart' && e.type !== 'paradeShow' && e.type !== 'pet' && e.type !== 'feed') return;
      banner.classList.toggle('zombie', zt !== null);
      banner.textContent =
        zt !== null
          ? zt
          : e.type === 'pet'
            ? tr().hud.pet(e.animal)
            : e.type === 'feed'
              ? tr().hud.fed(e.animal, e.left)
              : e.type === 'paradeShow'
                ? tr().hud.paradeShow
                : e.type === 'paradeStart'
                  ? tr().hud.paradeStart(tr().parades[e.theme])
                  : '';
      banner.hidden = false;
      banner.classList.remove('show');
      void banner.offsetWidth; // 애니메이션 재시작
      banner.classList.add('show');
      petPending = e.type === 'pet' || e.type === 'feed';
    },
  };
}
