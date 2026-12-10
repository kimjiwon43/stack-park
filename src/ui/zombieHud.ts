// 한밤의 소동 HUD(DOM): 하트·새벽까지 진행 바(+파)·정화/구한 방문객/충전된 기구·힌트 한 줄·기절 카드·새벽 결과 카드·피격 번쩍임·대피소 말풍선.
import { BALANCE, RIDE_LABEL } from '../config/balance';
import { PALETTE } from '../config/palette';
import type { Renderer } from '../render/renderer';
import { MODELS } from '../models';
import { waveAt } from '../systems/zombieMode';
import { readyCount } from '../systems/zombieUlt';
import { savedCount, scaredTotal } from '../systems/zombieVisitors';
import type { Game, GameEvent } from '../world/game';
import { SHELTERS, startZombieNow } from '../world/zombieWorld';
import { createButton } from './Button';

const Z = BALANCE.zombie;

const div = (id: string, cls = ''): HTMLDivElement => {
  const e = document.createElement('div');
  e.id = id;
  if (cls) e.className = cls;
  return e;
};

export interface ZombieHud {
  update(g: Game, r: Renderer): void;
  /** 배너로 보여 줄 문구(없으면 null) */
  bannerText(e: GameEvent): string | null;
  /** 월드 공간 플로팅 팝업(+100 · ★ CRIT! · 🍬 3연발 등) 생성 */
  onEvent(e: GameEvent): void;
}

const WAVE_LABEL = ['', '1파', '2파', '3파', '보스'];

export function createZombieHud(app: HTMLElement): ZombieHud {
  const root = document.documentElement.style;
  root.setProperty('--z-heart', PALETTE.zombie.heart);
  root.setProperty('--z-heart-empty', PALETTE.zombie.heartEmpty);
  root.setProperty('--z-hurt', PALETTE.zombie.hurtEdge);
  root.setProperty('--z-bar', PALETTE.zombie.barFill);
  root.setProperty('--z-boss', PALETTE.zombie.barBoss);
  root.setProperty('--z-star', PALETTE.zombie.star);
  root.setProperty('--z-star-empty', PALETTE.zombie.starEmpty);

  const hud = div('zhud');
  hud.hidden = true;
  const hearts = div('zhearts');
  const heartEls: HTMLSpanElement[] = [];
  for (let i = 0; i < Z.player.hearts; i++) {
    const h = document.createElement('span');
    h.textContent = '♥';
    hearts.appendChild(h);
    heartEls.push(h);
  }
  const bar = div('zbar');
  const fill = div('zfill');
  bar.appendChild(fill);
  // 파 경계 눈금(2파·3파·보스)
  for (const w of Z.waves.slice(1)) {
    const m = div(`zmark${w.id}`, 'zmark');
    m.style.left = `${(w.from / Z.nightSec) * Z.hud.percent}%`;
    bar.appendChild(m);
  }
  const waveLabel = div('zwave');
  const stats = div('zstats');
  const buffs = div('zbuffs');
  const bossWrap = div('zboss');
  bossWrap.hidden = true;
  const bossTitle = div('zbossTitle');
  bossTitle.textContent = '🧸 거대 곰 인형 좀비';
  const bossBar = div('zbossBar');
  const bossFill = div('zbossFill');
  bossBar.appendChild(bossFill);
  bossWrap.append(bossTitle, bossBar);
  hud.append(hearts, bar, waveLabel, stats, buffs, bossWrap);

  const combo = div('zcombo');
  combo.hidden = true;
  let latestGame: Game | null = null;
  // 한밤의 소동 버튼: 꺼져 있으면 시작, 켜져 있으면 게이지 패널을 숨기거나 다시 보여 준다(화면을 덜 가리게)
  let gaugeHidden = false;
  const startBtn = createButton(app, '🧟 한밤의 소동', {
    onTap: () => {
      if (latestGame) {
        if (latestGame.zombie.flow.mode === 'off') startZombieNow(latestGame);
        else gaugeHidden = !gaugeHidden;
      }
      startBtn.el.blur();
    },
  });
  startBtn.el.id = 'zstart';

  const hint = div('zhint');
  hint.hidden = true;
  const card = div('zcard');
  card.hidden = true;
  const flash = div('zflash');
  const feverEdge = div('zfever');
  const bubbles = div('zbubbles');
  const popupsLayer = div('zpopups');
  app.append(hud, combo, hint, card, flash, feverEdge, bubbles, popupsLayer);

  interface PopupItem {
    el: HTMLDivElement;
    active: boolean;
    x: number;
    y: number;
    t: number;
  }
  const popups: PopupItem[] = Array.from({ length: Z.score.popupMax }, () => {
    const el = div('', 'zpop');
    el.hidden = true;
    popupsLayer.appendChild(el);
    return { el, active: false, x: 0, y: 0, t: 0 };
  });
  const pushPopup = (x: number, y: number, text: string, cls: string): void => {
    const slot = popups.find((p) => !p.active) ?? popups[0];
    if (!slot) return;
    slot.active = true;
    slot.x = x;
    slot.y = y;
    slot.t = 0;
    slot.el.textContent = text;
    slot.el.className = `zpop ${cls}`;
    slot.el.hidden = false;
  };
  let lastTime = 0;

  const pool: HTMLDivElement[] = [];
  let heartsSig = '';
  let statsSig = '';
  let buffsSig = '';
  let comboSig = '';
  let cardSig = '';
  let hintSig = '';
  let waveSig = '';
  const playerH = MODELS.player.frames[0]?.h ?? 0;

  const setText = (el: HTMLElement, sig: string, txt: string): string => {
    if (sig !== txt) el.textContent = txt;
    return txt;
  };

  return {
    onEvent(e) {
      if (e.type === 'purify') {
        const pts = e.pts ?? Z.score.purify;
        pushPopup(e.x, e.y, `+${pts}`, 'pts');
      } else if (e.type === 'crit') {
        pushPopup(e.x, e.y, '★ CRIT!', 'crit');
      } else if (e.type === 'pickup' && e.x !== undefined && e.y !== undefined) {
        const lbl = e.kind === 'spread' ? '🍬 3연발!' : e.kind === 'speed' ? '🎈 스피드!' : '🍦 회복!';
        pushPopup(e.x, e.y, lbl, 'item');
      } else if (e.type === 'relight' && e.x !== undefined && e.y !== undefined) {
        pushPopup(e.x, e.y, `💡 +${Z.score.relight}`, 'crit');
      } else if (e.type === 'dash' && e.x !== undefined && e.y !== undefined) {
        pushPopup(e.x, e.y, '⚡ DASH!', 'item');
      } else if (e.type === 'fever' && e.x !== undefined && e.y !== undefined) {
        pushPopup(e.x, e.y, '🌟 FEVER!', 'crit');
      } else if (e.type === 'rescue') {
        pushPopup(e.x, e.y, '💛 구출! 놀이기구로!', 'item');
      } else if (e.type === 'rideSave') {
        pushPopup(e.x, e.y, `🎢 탑승 대피! +${e.pts}`, 'crit');
      }
    },
    bannerText(e) {
      if (e.type === 'zombieStart') return '🧟 한밤의 소동!';
      if (e.type === 'waveStart') return `🌙 ${e.wave}파 시작!`;
      if (e.type === 'bossSpawn') return '🧸 거대 곰 인형 좀비 등장!';
      if (e.type === 'dawn') return '☀ 새벽이 밝았어요';
      if (e.type === 'ultimate') return `⚡ ${RIDE_LABEL[e.ride]} 정화 파동 탑승!`;
      if (e.type === 'fever') return '🌟 시티팝 피버 타임!';
      if (e.type === 'twist') {
        return e.kind === 'shower'
          ? '🌟 돌발 이벤트: 럭키 별사탕 비! (기구 충전 UP)'
          : e.kind === 'rush'
            ? '🎪 돌발 이벤트: 깜짝 폭탄·고양이 좀비 러시!'
            : '⚡ 돌발 이벤트: 네온 블랙아웃! (가로등 재점화 주의)';
      }
      return null;
    },
    update(g, r) {
      latestGame = g;
      const z = g.zombie;
      const mode = z.flow.mode;
      const on = mode !== 'off';
      if (!on) gaugeHidden = false;
      hud.hidden = !on || gaugeHidden;
      startBtn.setHidden(g.netOn);
      startBtn.setLabel(!on ? '🧟 한밤의 소동' : gaugeHidden ? '🧟 게이지 보기' : '🧟 게이지 숨기기');
      hint.hidden = !on || mode === 'dawn';
      document.body.classList.toggle('zmode', on); // 소동 중에는 기본 조작 힌트를 숨겨 겹치지 않게
      flash.style.opacity = on && z.fighter.hurtFlashT > 0 ? String(Math.min(1, z.fighter.hurtFlashT / Z.player.hurtFlashSec) * Z.fx.flashMax) : '0';
      feverEdge.classList.toggle('on', on && z.fighter.feverT > 0);
      const dt = lastTime > 0 ? Math.max(0, Math.min(1, g.timeSec - lastTime)) : 0;
      lastTime = g.timeSec;
      for (const pop of popups) {
        if (!pop.active) continue;
        pop.t += dt;
        if (!on || pop.t >= Z.score.popupSec) {
          pop.active = false;
          pop.el.hidden = true;
          continue;
        }
        const frac = pop.t / Z.score.popupSec;
        const pt = r.project(g, pop.x, pop.y, playerH);
        pop.el.style.left = `${pt.x}px`;
        pop.el.style.top = `${pt.y - frac * Z.score.popupRisePx}px`;
        pop.el.style.opacity = String(1 - frac * frac);
      }
      if (!on) {
        combo.hidden = true;
        comboSig = '';
        bossWrap.hidden = true;
        card.hidden = true;
        cardSig = '';
        for (const b of pool) b.hidden = true;
        return;
      }

      // 하트
      const hs = `${z.fighter.hearts}`;
      if (hs !== heartsSig) {
        heartsSig = hs;
        heartEls.forEach((h, i) => h.classList.toggle('off', i >= z.fighter.hearts));
      }
      // 진행 바 + 파
      const prog = mode === 'warning' ? 0 : mode === 'dawn' ? 1 : Math.min(1, z.flow.t / Z.nightSec);
      fill.style.width = `${prog * Z.hud.percent}%`;
      const boss = z.flow.t >= Z.bossAtSec && mode === 'night';
      fill.classList.toggle('boss', boss);
      const wl = mode === 'warning' ? '경고!' : mode === 'dawn' ? '새벽' : (WAVE_LABEL[waveAt(z.flow.t).id] ?? '');
      waveSig = setText(waveLabel, waveSig, wl);
      // 숫자들
      const st = `🏆 ${z.stats.score.toLocaleString()}  ✨ ${z.stats.purified}  🙋 ${savedCount(z)}/${scaredTotal(z)}  ⚡ ${readyCount(z)}`;
      statsSig = setText(stats, statsSig, st);

      // 대시 & 버프 칩
      const f = z.fighter;
      const parts: string[] = [];
      parts.push(f.dashCd <= 0 ? '⚡ 대시 준비 [Shift]' : `⚡ 대시 ${f.dashCd.toFixed(1)}s`);
      if (f.feverT > 0) parts.push(`🌟 피버 ${Math.ceil(f.feverT)}s`);
      if (f.spreadT > 0) parts.push(`🍬 3연발 ${Math.ceil(f.spreadT)}s`);
      if (f.speedT > 0) parts.push(`🎈 스피드 ${Math.ceil(f.speedT)}s`);
      buffsSig = setText(buffs, buffsSig, parts.join('  ·  '));

      // 보스 체력바
      const bossEnt = z.bossIdx >= 0 ? z.enemies[z.bossIdx] : undefined;
      const showBoss = Boolean(bossEnt && bossEnt.alive && bossEnt.phase !== 'cheer');
      bossWrap.hidden = !showBoss;
      if (showBoss && bossEnt) {
        const hpFrac = Math.max(0, Math.min(1, bossEnt.hp / Math.max(1, bossEnt.maxHp)));
        bossFill.style.width = `${hpFrac * Z.hud.percent}%`;
      }

      // 콤보 / 피버 배지
      const cTxt = f.feverT > 0 ? `🌟 FEVER! ${z.stats.combo} COMBO` : z.stats.combo > 1 ? `🔥 ${z.stats.combo} COMBO` : '';
      if (cTxt !== comboSig) {
        comboSig = cTxt;
        combo.textContent = cTxt;
        combo.hidden = cTxt.length === 0;
        combo.classList.toggle('fever', f.feverT > 0);
      }

      // 힌트 한 줄
      const first = z.flow.runs <= 1 && z.flow.t < Z.hint.firstSec && mode === 'night';
      const touch = document.body.classList.contains('touch');
      const ht = touch
        ? mode === 'warning'
          ? '🧟 곧 좀비가 출몰해요! 오른쪽 「쏘기」를 누르고 있는 동안 별사탕이 나가요'
          : '쏘기 꾹: 별사탕 · 대시 · ⚡충전된 놀이기구에서 타기: 정화 파동 · 위기 방문객에게 다가가면 구출'
        : mode === 'warning'
          ? '🧟 곧 좀비가 출몰해요! 클릭 / X / K 로 별사탕을 쏴요 — 가만히 있으면 쏘지 않아요!'
          : first
            ? '클릭 / X / K: 별사탕 발사 · Shift: 대시 · ⚡충전된 놀이기구 Space: 정화 파동 탑승 · 위기 방문객 구출!'
            : '클릭/X/K 발사 · Shift 대시 · ⚡놀이기구 Space: 정화 파동 탑승 · 꺼진 가로등 Space: 재점화';
      hintSig = setText(hint, hintSig, ht);

      // 카드: 기절 / 새벽 결과
      let ct = '';
      if (mode === 'dawn' && z.result && z.flow.t >= Z.dawn.cardAfterSec) {
        const res = z.result;
        const stars = Array.from({ length: Z.result.starAt.length + 1 }, (_, i) => `<span class="${i < res.stars ? 'on' : ''}">★</span>`).join('');
        const dismiss = z.flow.t >= Z.dawn.cardMinSec ? (document.body.classList.contains('touch') ? '타기 버튼' : 'Space') + ': 낮으로 돌아가기' : '';
        ct = `<b>☀ 새벽이 밝았어요</b><div class="zstars">${stars}</div><div>구한 방문객 ${res.saved}/${res.total} · 정화 ${res.purified} · 기절 ${res.faints}회${res.bossDown ? ' · 보스 정복!' : ''}</div><small>${dismiss}</small>`;
      } else if (z.fighter.faintT > 0) {
        ct = `<b>😵 기절!</b><div>${Math.ceil(z.fighter.faintT)}초 뒤 정문 앞에서 일어나요</div>`;
      }
      if (ct !== cardSig) {
        cardSig = ct;
        card.innerHTML = ct;
        card.hidden = ct.length === 0;
      }

      // 대피소 말풍선: 숨은 방문객 수 / 달리는 방문객
      let n = 0;
      const put = (x: number, y: number, lift: number, text: string): void => {
        let b = pool[n];
        if (!b) {
          b = div(`zb${n}`, 'zb');
          bubbles.appendChild(b);
          pool.push(b);
        }
        n++;
        b.hidden = false;
        if (b.textContent !== text) b.textContent = text;
        const p = r.project(g, x, y, lift);
        b.style.left = `${p.x}px`;
        b.style.top = `${p.y}px`;
      };
      const counts = new Map<number, number>();
      z.vis.forEach((vz, i) => {
        const v = g.visitors[i];
        if (vz.state === 'hidden') counts.set(vz.shelter, (counts.get(vz.shelter) ?? 0) + 1);
        else if (vz.state === 'flee' && v) put(v.x, v.y, playerH + Z.visitors.bubbleLift * BALANCE.render.layerStep, '🆘 도와줘요!');
        else if (vz.state === 'escort' && v) put(v.x, v.y, playerH + Z.visitors.bubbleLift * BALANCE.render.layerStep, '💛 놀이기구로!');
        else if (vz.state === 'safeRide' && v) put(v.x, v.y, Z.visitors.safeRideLift + playerH + Z.visitors.bubbleLift * BALANCE.render.layerStep, '🎉 안전!');
      });
      for (const [si, c] of counts) {
        const s = SHELTERS[si];
        if (s) put(s.x, s.y, Z.visitors.bubbleLift, c > 1 ? `💦×${c}` : '💦');
      }
      for (let i = n; i < pool.length; i++) (pool[i] as HTMLDivElement).hidden = true;
    },
  };
}
