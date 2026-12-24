// 온라인 접속 클라이언트: 같은 서버(/ws)에 붙어 내 위치·채팅·같이타기 요청을 주고받는다.
// 연결이 없거나 실패하면 조용히 혼자 놀기로 돌아간다(오프라인에서도 게임은 그대로 동작).
import { tr } from '../i18n';
import { BALANCE } from '../config/balance';
import { MODELS, type ModelId } from '../models';
import { syncRemotes, type NetPlayer, type RemoteAnim } from '../systems/online';
import type { Chat } from '../ui/chat';
import { replyFromNearbyNpc, startRideById, type Game, type GameEvent } from '../world/game';

export interface Net {
  /** 매 프레임 호출: 상태 전송·재접속 관리 */
  update(dtSec: number): void;
}

/** 게임 이벤트 구독 최소 인터페이스(systems/eventBus 의 일부) */
export interface NetBus {
  on(ev: string, cb: (e: GameEvent) => void): void;
}

interface Msg {
  readonly t?: string;
  readonly players?: readonly NetPlayer[];
  readonly [k: string]: unknown;
}

const ANIMS: readonly RemoteAnim[] = ['idle', 'walk', 'sit'];

const asAnim = (v: unknown): RemoteAnim => (ANIMS.includes(v as RemoteAnim) ? (v as RemoteAnim) : 'idle');
const asModel = (v: unknown): ModelId => (typeof v === 'string' && v in MODELS ? (v as ModelId) : 'visitorA');
const asText = (v: unknown): string => String(v ?? '');

/** 내 머리 위에 말풍선을 띄운다 */
const say = (g: Game, text: string): void => {
  g.say = { text: text.slice(0, BALANCE.net.chatTextMax), t: BALANCE.net.saySec };
};

/** 이 프레임에 다른 사람에게 보여 줄 내 모습 */
function myPose(g: Game): RemoteAnim {
  if (g.mode.kind === 'riding' || g.mode.kind === 'eating') return 'sit';
  if (g.player.moving) return 'walk';
  return 'idle';
}

export function connectOnline(game: Game, bus: NetBus, chat: Chat): Net {
  if (typeof location === 'undefined' || typeof WebSocket === 'undefined') return { update() {} };

  const params = new URLSearchParams(location.search);
  const name = (params.get('name') ?? tr().net.guest).slice(0, BALANCE.net.nameMax);
  const room = params.get('room') ?? 'main';
  const model = asModel(params.get('model') ?? 'visitorA');

  let ws: WebSocket | null = null;
  let sendT = 0;
  let retryT = BALANCE.net.reconnectSec;
  // 릴레이 서버 없이 정적 호스팅에서만 열렸을 때: 몇 번 실패하면 재접속을 포기한다
  let fails = 0;
  let gaveUp = false;

  // ?relay=wss://어딘가 로 다른 곳에 호스팅한 릴레이에 붙을 수 있다(정적 페이지 + 외부 릴레이)
  const relay = (params.get('relay') ?? '').replace(/\/+$/, '');
  const tail = `?room=${encodeURIComponent(room)}&name=${encodeURIComponent(name)}`;
  const url = (): string => {
    if (relay.length > 0) return `${relay}/ws${tail}`;
    const proto = location.protocol === 'https:' ? 'wss' : 'ws';
    return `${proto}://${location.host}/ws${tail}`;
  };

  const sendRaw = (obj: Record<string, unknown>): void => {
    if (!ws || ws.readyState !== WebSocket.OPEN) return;
    try {
      ws.send(JSON.stringify(obj));
    } catch {
      /* 끊긴 소켓은 onclose 에서 정리된다 */
    }
  };

  const applyState = (players: readonly NetPlayer[]): void => {
    const list: NetPlayer[] = players.map((p) => ({
      id: String(p.id),
      name: String(p.name ?? tr().net.guest).slice(0, BALANCE.net.nameMax),
      model: asModel(p.model),
      x: Number(p.x) || 0,
      y: Number(p.y) || 0,
      yaw: Number(p.yaw) || 0,
      lift: Number(p.lift) || 0,
      anim: asAnim(p.anim),
      ride: asText(p.ride),
    }));
    syncRemotes(game.remotes, list);
  };

  const apply = (raw: string): void => {
    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch {
      return;
    }
    const m = parsed as Msg;
    if (!m || typeof m.t !== 'string') return;
    if (m.t === 'state' && Array.isArray(m.players)) {
      applyState(m.players);
      return;
    }
    if (m.t === 'chat') {
      // 보낸 사람 머리 위에 말풍선으로 띄운다
      const who = asText(m.text).length > 0 ? asText(m.from) : '';
      const r = game.remotes.find((x) => x.id === who);
      if (r) {
        r.say = asText(m.text).slice(0, BALANCE.net.chatTextMax);
        r.sayT = BALANCE.net.saySec;
      }
      return;
    }
    if (m.t === 'invite') {
      // 보낸 사람의 언어와 상관없이 놀이기구 이름은 내 언어로
      const kind = game.rides.find((r) => r.id === asText(m.rideId))?.kind;
      const rideName = kind ? tr().rides[kind] : asText(m.rideName) || tr().net.ride;
      const fromName = asText(m.fromName) || tr().net.friend;
      game.invite = {
        fromId: asText(m.from),
        fromName,
        rideId: asText(m.rideId),
        rideName,
        t: BALANCE.net.inviteSec,
      };
      say(game, tr().net.invite(fromName, rideName));
      return;
    }
    if (m.t === 'accept') {
      const ride = game.rides.find((r) => r.id === asText(m.rideId));
      game.inviteOut = null;
      if (ride) startRideById(game, ride);
      say(game, tr().net.accept(asText(m.name)));
      return;
    }
    if (m.t === 'decline') {
      game.inviteOut = null;
      say(game, tr().net.decline(asText(m.name)));
    }
  };

  const connect = (): void => {
    try {
      ws = new WebSocket(url());
    } catch {
      ws = null;
      retryT = BALANCE.net.reconnectSec;
      return;
    }
    ws.onopen = (): void => {
      game.netOn = true;
      fails = 0;
      send();
    };
    ws.onmessage = (ev): void => apply(String(ev.data));
    ws.onclose = (): void => {
      game.netOn = false;
      game.remotes.length = 0;
      ws = null;
      retryT = BALANCE.net.reconnectSec;
      fails += 1;
      if (fails >= BALANCE.net.retryMax) gaveUp = true;
    };
    ws.onerror = (): void => {
      // onclose 가 뒤따라 온다
    };
  };

  const send = (): void => {
    sendRaw({
      t: 's',
      name,
      model,
      x: Math.round(game.player.x),
      y: Math.round(game.player.y),
      yaw: game.player.yaw,
      lift: Math.round(game.player.lift),
      anim: myPose(game),
      ride: game.mode.kind === 'riding' ? game.mode.rideId : '',
    });
  };

  // 게임에서 만든 요청·안내를 네트워크로 내보낸다
  bus.on('*', (e) => {
    if (e.type === 'netInvite') sendRaw({ t: 'invite', to: e.to, rideId: e.rideId, rideName: e.rideName });
    else if (e.type === 'netAccept') sendRaw({ t: 'accept', to: e.to, rideId: e.rideId });
    else if (e.type === 'netDecline') sendRaw({ t: 'decline', to: e.to });
    else if (e.type === 'notice') say(game, e.text);
  });
  chat.onSend((text) => {
    say(game, text);
    replyFromNearbyNpc(game, text);
    sendRaw({ t: 'chat', text });
  });

  connect();

  return {
    update(dtSec) {
      if (!ws) {
        if (gaveUp) return;
        retryT -= dtSec;
        if (retryT <= 0) {
          retryT = BALANCE.net.reconnectSec;
          connect();
        }
        return;
      }
      sendT += dtSec;
      if (sendT < BALANCE.net.sendEverySec) return;
      sendT = 0;
      send();
    },
  };
}
