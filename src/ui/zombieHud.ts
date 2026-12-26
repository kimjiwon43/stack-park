// 한밤의 소동 HUD(DOM): 하트·새벽까지 진행 바(+파)·정화/구한 방문객/충전된 기구·힌트 한 줄·기절 카드·새벽 결과 카드·피격 번쩍임·대피소 말풍선.
import { BALANCE } from '../config/balance';
import { onLang, tr } from '../i18n';
import { PALETTE } from '../config/palette';
import type { Renderer } from '../render/renderer';
import { MODELS } from '../models';
import { waveAt } from '../systems/zombieMode';
import { readyCount } from '../systems/zombieUlt';
import { savedCount, scaredTotal } from '../systems/zombieVisitors';
import type { Game, GameEvent } from '../world/game';
import { SHELTERS, leaveDawn, retryZombie, startZombieNow } from '../world/zombieWorld';
import { MAYHEM_BEST } from '../config/goal';
import { parseRecord, recordRun, serializeRecord, type RecordResult } from '../systems/zombieRecord';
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
  onLang(() => (bossTitle.textContent = tr().zombie.boss));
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
  const startBtn = createButton(app, '', {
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
  const cardText = div('zcardText');
  const cardRow = div('zcardRow');
  cardRow.hidden = true;
  card.append(cardText, cardRow);
  const storage = typeof localStorage === 'undefined' ? null : localStorage;
  const best = parseRecord(storage?.getItem(MAYHEM_BEST.key) ?? null);
  /** 이번 판의 기록(카드가 뜰 때 한 번만 센다) */
  let recorded: RecordResult | null = null;
  const again = (): void => {
    if (latestGame) retryZombie(latestGame);
  };
  const againBtn = createButton(cardRow, '', { onTap: again }, 'small');
  againBtn.el.classList.add('zagain');
  const dayBtn = createButton(cardRow, '', { onTap: () => latestGame && leaveDawn(latestGame) }, 'small');
  onLang(() => {
    const keysOn = !document.body.classList.contains('touch');
    againBtn.setLabel(`${tr().zombie.cardAgain}${keysOn ? ' (R)' : ''}`);
    dayBtn.setLabel(`${tr().zombie.cardDay}${keysOn ? ' (Space)' : ''}`);
  });
  window.addEventListener('keydown', (e) => {
    if (e.code === 'KeyR' && !e.repeat && !(e.target instanceof HTMLInputElement)) again();
  });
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
        if (pts > 0) pushPopup(e.x, e.y, `+${pts}`, 'pts');
      } else if (e.type === 'crit') {
        pushPopup(e.x, e.y, '★ CRIT!', 'crit');
      } else if (e.type === 'pickup' && e.x !== undefined && e.y !== undefined) {
        const lbl = e.kind === 'spread' ? tr().zombie.popSpread : e.kind === 'speed' ? tr().zombie.popSpeed : tr().zombie.popHeal;
        pushPopup(e.x, e.y, lbl, 'item');
      } else if (e.type === 'relight' && e.x !== undefined && e.y !== undefined) {
        pushPopup(e.x, e.y, `💡 +${Z.score.relight}`, 'crit');
      } else if (e.type === 'dash' && e.x !== undefined && e.y !== undefined) {
        pushPopup(e.x, e.y, '⚡ DASH!', 'item');
      } else if (e.type === 'fever' && e.x !== undefined && e.y !== undefined) {
        pushPopup(e.x, e.y, '🌟 FEVER!', 'crit');
      } else if (e.type === 'rescue') {
        pushPopup(e.x, e.y, tr().zombie.popRescue, 'item');
      } else if (e.type === 'rideSave') {
        pushPopup(e.x, e.y, tr().zombie.popRideSave(e.pts), 'crit');
      }
    },
    bannerText(e) {
      const s = tr().zombie;
      if (e.type === 'zombieStart') return s.bannerStart;
      if (e.type === 'waveStart') return s.bannerWave(e.wave);
      if (e.type === 'bossSpawn') return s.bannerBoss;
      if (e.type === 'dawn') return s.bannerDawn;
      if (e.type === 'ultimate') return s.bannerUlt(tr().rides[e.ride]);
      if (e.type === 'fever') return s.bannerFever;
      if (e.type === 'twist') return e.kind === 'shower' ? s.twistShower : e.kind === 'rush' ? s.twistRush : s.twistBlackout;
      return null;
    },
    update(g, r) {
      latestGame = g;
      const z = g.zombie;
      const mode = z.flow.mode;
      const on = mode !== 'off';
      if (!on) gaugeHidden = false;
      // 결과 카드가 뜨면 게이지는 비켜 준다(낮은 화면에서 겹친다)
      hud.hidden = !on || gaugeHidden || (mode === 'dawn' && z.flow.t >= Z.dawn.cardAfterSec);
      startBtn.setHidden(g.netOn);
      startBtn.setLabel(!on ? tr().zombie.start : gaugeHidden ? tr().zombie.showGauge : tr().zombie.hideGauge);
      if (!on) hint.hidden = true;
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
        recorded = null;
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
      const Zt = tr().zombie;
      const wl = mode === 'warning' ? Zt.warn : mode === 'dawn' ? Zt.dawnShort : (Zt.waves[waveAt(z.flow.t).id] ?? '');
      waveSig = setText(waveLabel, waveSig, wl);
      // 숫자들
      const st = `🏆 ${z.stats.score.toLocaleString()}  ✨ ${z.stats.purified}  🙋 ${savedCount(z)}/${scaredTotal(z)}  ⚡ ${readyCount(z)}`;
      statsSig = setText(stats, statsSig, st);

      // 대시 & 버프 칩
      const f = z.fighter;
      const parts: string[] = [];
      const touchUi = document.body.classList.contains('touch');
      parts.push(f.dashCd <= 0 ? (touchUi ? Zt.dashReadyTouch : Zt.dashReady) : Zt.dashCd(f.dashCd.toFixed(1)));
      if (f.feverT > 0) parts.push(Zt.fever(Math.ceil(f.feverT)));
      if (f.spreadT > 0) parts.push(Zt.spread(Math.ceil(f.spreadT)));
      if (f.speedT > 0) parts.push(Zt.speed(Math.ceil(f.speedT)));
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
      const cTxt = mode === 'dawn' ? '' : f.feverT > 0 ? Zt.comboFever(z.stats.combo) : z.stats.combo > 1 ? Zt.combo(z.stats.combo) : '';
      if (cTxt !== comboSig) {
        comboSig = cTxt;
        combo.textContent = cTxt;
        combo.hidden = cTxt.length === 0;
        combo.classList.toggle('fever', f.feverT > 0);
      }

      // 힌트 한 줄: 시작할 때와 첫 판 초반에만 길게 보여 주고 치운다(화면을 덜 가리게)
      const touch = document.body.classList.contains('touch');
      const early = mode === 'warning' || (z.flow.runs <= 1 && z.flow.t < Z.hint.firstSec);
      hint.hidden = !early || mode === 'dawn';
      const ht = touch ? (mode === 'warning' ? Zt.hintWarnTouch : Zt.hintTouch) : mode === 'warning' ? Zt.hintWarn : Zt.hint;
      hintSig = setText(hint, hintSig, ht);

      // 카드: 기절 / 새벽 결과
      let ct = '';
      if (mode === 'dawn' && z.result && z.flow.t >= Z.dawn.cardAfterSec) {
        const res = z.result;
        const stars = Array.from({ length: Z.result.starAt.length + 1 }, (_, i) => `<span class="${i < res.stars ? 'on' : ''}">★</span>`).join('');
        if (!recorded) {
          recorded = recordRun(best, z.stats.score);
          storage?.setItem(MAYHEM_BEST.key, serializeRecord(best));
        }
        const pts = recorded.score.toLocaleString();
        const scoreLine = recorded.isFirst ? Zt.cardFirst(pts) : recorded.isNew ? Zt.cardNew(pts) : Zt.cardScore(pts, recorded.best.toLocaleString());
        ct = `<b>${Zt.cardTitle}</b><div class="zstars">${stars}</div><div>${Zt.cardStats(res.saved, res.total, res.purified, res.faints, res.bossDown)}</div><div class="zscore${recorded.isNew ? ' new' : ''}">${scoreLine}</div>`;
      } else if (z.fighter.faintT > 0) {
        ct = `<b>${Zt.faintTitle}</b><div>${Zt.faintBody(Math.ceil(z.fighter.faintT))}</div>`;
      }
      if (ct !== cardSig) {
        cardSig = ct;
        cardText.innerHTML = ct;
        card.hidden = ct.length === 0;
      }
      if (mode !== 'dawn') recorded = null;
      cardRow.hidden = mode !== 'dawn' || z.flow.t < Z.dawn.cardMinSec;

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
        else if (vz.state === 'flee' && v) put(v.x, v.y, playerH + Z.visitors.bubbleLift * BALANCE.render.layerStep, Zt.helpShout);
        else if (vz.state === 'escort' && v) put(v.x, v.y, playerH + Z.visitors.bubbleLift * BALANCE.render.layerStep, Zt.toRide);
        else if (vz.state === 'safeRide' && v) put(v.x, v.y, Z.visitors.safeRideLift + playerH + Z.visitors.bubbleLift * BALANCE.render.layerStep, Zt.safe);
      });
      for (const [si, c] of counts) {
        const s = SHELTERS[si];
        if (s) put(s.x, s.y, Z.visitors.bubbleLift, c > 1 ? `💦×${c}` : '💦');
      }
      for (let i = n; i < pool.length; i++) (pool[i] as HTMLDivElement).hidden = true;
    },
  };
}
