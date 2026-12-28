// 부트: 렌더 루프(requestAnimationFrame 은 여기서만 — G-04), 탭 숨김 일시정지(G-09), 창 크기.
import { createAudio } from './audio';
import { linkAudio } from './audioLink';
import './metrics.js';
import { linkMetrics } from './metricsLink';
import { BALANCE } from './config/balance';
import { Renderer } from './render/renderer';
import { createAdGate } from './systems/adGate';
import { createClock } from './systems/clock';
import { createEventBus } from './systems/eventBus';
import { createChat } from './ui/chat';
import { bindHold } from './ui/Button';
import { createTimeSelect } from './ui/timeSelect';
import { createGoalBar } from './ui/goal';
import { createHud } from './ui/hud';
import { heldOnly, noIntent } from './systems/intent';
import { createInput } from './ui/input';
import { createTitle } from './ui/title';
import { createTutorial } from './ui/tutorial';
import { createTouch, isTouchDevice, mergeIntent } from './ui/touch';
import type { Phase } from './systems/dayCycle';
import { beginTitleScene, createGame, drainEvents, endTitleScene, updateGame, type GameEvent } from './world/game';
import { connectOnline } from './net/online';
import { LANG_STORAGE, detectLang, lang, onLang, setLang, tr } from './i18n';
import { panelOpen } from './ui/panel';
import { createSettings } from './ui/settings';
import { createStampBook } from './ui/stampBook';
import { createToasts } from './ui/toasts';

export function boot(): void {
  const query = new URLSearchParams(window.location.search);
  setLang(detectLang(query.get('lang'), localStorage.getItem(LANG_STORAGE.key), navigator.language));
  onLang(() => {
    document.documentElement.lang = tr().code;
    document.title = tr().docTitle;
  });
  const canvas = document.getElementById('game');
  if (!(canvas instanceof HTMLCanvasElement)) throw new Error('#game 캔버스 없음');
  const renderer = new Renderer(canvas);
  const game = createGame();
  // 스토어 캡처용: ?shot=day|dusk|night 이면 시작 연출을 건너뛰고 그 시간대로 시작한다
  const shotParam = new URLSearchParams(window.location.search).get('shot');
  let shotPhase: Phase | undefined = shotParam === 'day' || shotParam === 'dusk' || shotParam === 'night' ? shotParam : undefined;
  if (shotPhase) {
    game.player.x = BALANCE.camera.overviewX;
    game.player.y = BALANCE.camera.overviewY;
    document.body.classList.add('shot');
  }
  const chat = createChat();
  const input = createInput(window, chat.isOpen);
  // 모바일: 조이스틱 + 행동 버튼
  const app = document.getElementById('app') ?? document.body;
  const touch = isTouchDevice() ? createTouch(app, () => chat.openInput(), { el: canvas, origin: () => renderer.project(game, game.player.x, game.player.y, 0) }) : null;
  document.body.classList.toggle('touch', touch !== null);
  const toasts = createToasts(app);
  const hud = createHud(toasts);
  const corner = document.createElement('div');
  corner.id = 'corner';
  app.appendChild(corner);
  const timeSel = createTimeSelect(app);
  const promptEl = document.getElementById('prompt');
  if (touch && promptEl) touch.attachPrompt(promptEl);
  const clock = createClock(BALANCE.clock.maxFrameMs);
  // 이벤트는 한 곳(bus)으로 모은다. 오디오 등은 bus.on(...) 으로 붙인다.
  const bus = createEventBus<GameEvent>();
  bus.on('*', (e) => hud.onEvent(e));
  const audio = createAudio();
  // 익명 플레이 지표: key 가 비어 있으면 아무것도 보내지 않는다. 촬영·디버그로 연 판은 세지 않는다
  const metrics = createMetrics({ game: 'stack-park', key: 'G-YJ2WB3Q6NX', version: '4', lang, muted: () => query.has('shot') || query.has('debug') });
  const metricsFrame = linkMetrics(metrics, bus, game);
  // 튜토리얼: 이벤트로 완료를 판정한다. 시작은 「시작하기」 이후(또는 ?notitle 이면 바로)
  const tutorial = createTutorial(app, { touch: touch !== null, onClick: () => audio.sfx('interact'), onStep: (step, result) => metrics.log('tutorial', { step, result }) });
  bus.on('*', (e) => tutorial.onEvent(e));
  const audioFrame = linkAudio(audio, bus, game, window);
  const net = connectOnline(game, bus, chat);
  const book = createStampBook(app, corner, { game, toasts, sfx: (k) => audio.sfx(k), today: () => new Date() });
  bus.on('*', (e) => book.onEvent(e));
  const settings = createSettings(app, corner, {
    muted: () => audio.isMuted(),
    toggleMute: () => void audio.toggleMute(),
    canReplay: () => game.zombie.flow.mode === 'off' && !game.netOn && !document.body.classList.contains('title-open'),
    replay: () => tutorial.replay(),
    metrics,
    click: () => {
      audio.unlock();
      audio.sfx('uiTap');
    },
  });
  const goalBar = createGoalBar(app, { book, click: () => audio.sfx('uiTap') });
  let mouseFire = false;
  bindHold(canvas, (held) => {
    if (held) audio.unlock();
    mouseFire = held;
  });

  const fit = (): void => {
    renderer.resize(window.innerWidth, window.innerHeight, window.devicePixelRatio || 1);
    game.view.w = renderer.w;
    game.view.h = renderer.h;
  };
  fit();
  window.addEventListener('resize', fit);
  // 모바일 더블탭·핀치로 페이지가 확대되어 돌아오지 않는 문제 방지
  for (const ev of ['gesturestart', 'dblclick'] as const) document.addEventListener(ev, (e) => e.preventDefault(), { passive: false });

  // 시작 화면: 「시작하기」를 누르기 전에는 시간·입력이 멈춘다(?shot= 캡처에서는 건너뜀)
  const search = new URLSearchParams(window.location.search);
  const title = shotPhase || search.has('notitle') ? null : createTitle(app, touch !== null, book.titleNote, () => {
        audio.unlock();
        endTitleScene(game);
        tutorial.begin();
      });
  if (title) beginTitleScene(game, BALANCE.title.zoom);
  else if (!shotPhase) tutorial.begin();

  let paused = document.hidden;
  let last = -1;
  let lastThreat = game.threat;
  const adGate = createAdGate(Date.now());
  // 원스토어 앱이 보내는 일시정지/재개(index.html 의 H5 SDK 연결)
  window.addEventListener('os-pause', () => {
    paused = true;
    audio.setPaused(true);
  });
  window.addEventListener('os-resume', () => {
    paused = document.hidden;
    audio.setPaused(paused);
    last = -1;
  });
  document.addEventListener('visibilitychange', () => {
    paused = document.hidden;
    audio.setPaused(paused);
    last = -1; // 복귀 시 큰 delta 를 만들지 않는다
  });

  const frame = (ts: number): void => {
    if (last < 0) last = ts;
    // 설정·스탬프북이 열려 있는 동안은 게임이 멈춘다(온라인은 남들이 기다리므로 계속 흐른다)
    const held = panelOpen() && !game.netOn;
    const rawMs = ts - last;
    const dtMs = clock.tick(rawMs, !paused && !held);
    last = ts;
    const dtSec = dtMs * BALANCE.time.msToSec;
    const touchIntent = touch ? touch.read() : null;
    // 키보드의 Space/J 소리는 audioLink 가 내고, 화면 버튼은 여기서 같은 소리를 낸다
    if (touchIntent?.interact) audio.sfx('interact');
    const merged = mergeIntent(input.read(), touchIntent);
    const picked = timeSel.take() ?? shotPhase;
    shotPhase = undefined;
    const titleOpen = title?.isOpen() ?? false;
    const live = titleOpen ? noIntent() : merged;
    const raw = picked ? { ...live, phase: picked } : live;
    timeSel.update(game.cycle.phase, game.zombie.flow.mode !== 'off');
    if (!held) {
      const step = BALANCE.clock.maxDeltaMs * BALANCE.time.msToSec;
      let intent = mouseFire && !chat.isOpen() ? { ...raw, fire: true } : raw;
      let left = dtSec;
      // 긴 프레임은 나눠서 계산한다. 한 번 누른 입력은 첫 조각에만 넣는다
      do {
        updateGame(game, Math.min(left, step), intent);
        intent = heldOnly(intent);
        left -= step;
      } while (left > 0);
      tutorial.update(game, dtSec);
      book.update(game);
    }
    settings.update();
    toasts.update(Math.min(rawMs, BALANCE.clock.maxFrameMs) * BALANCE.time.msToSec);
    net.update(dtSec);
    if (adGate.step(game.zombie.flow.mode, Date.now())) {
      void window.oneStoreAd?.().then((ok) => {
        metrics.log('ad', { kind: 'interstitial', result: ok ? 'shown' : 'none', place: 'dawn' });
        if (ok) adGate.shown(Date.now());
      });
    }
    if (game.threat !== lastThreat) {
      lastThreat = game.threat;
      audio.setThreat(lastThreat);
    }
    for (const e of drainEvents(game)) bus.emit(e);
    audioFrame();
    metricsFrame();
    audio.update();
    renderer.render(game);
    hud.update(game, renderer);
    goalBar.update(game, renderer, !titleOpen && !shotParam && !tutorial.guiding(), tutorial.target());
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);

  // 개발 모드나 ?debug=1 로 열면 콘솔에서 상태를 볼 수 있다
  const debug = import.meta.env.DEV || new URLSearchParams(location.search).has('debug');
  if (debug) Object.assign(window, { __stackPark: { game, renderer, clock, bus, net, tutorial } });
}
