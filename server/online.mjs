// 온라인 서버: 빌드된 게임(dist)을 서빙하고 /ws 로 같은 방 사람들의 위치를 중계한다.
// 실행: bun server/online.mjs   (환경변수 PORT, 기본 5190)
// 게임 규칙은 각 클라이언트가 계산하고, 서버는 "누가 어디에 있는지"만 나눠 준다.
import { readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join, normalize, extname } from 'node:path';

const HERE = dirname(fileURLToPath(import.meta.url));
const DIST = join(HERE, '..', 'dist');
/** PORT 환경변수가 비어 있거나 잘못된 경우 기본 포트를 쓴다 */
const PORT = Number(process.env.PORT || 0) || 5190;
const MAX_NAME = 12;
const MAX_PLAYERS = 24;
const TICK_MS = 100;
const STALE_MS = 8000;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
};

/** id → { ws, room, name, state, last } */
const clients = new Map();
let nextId = 1;

const safeName = (v) => String(v ?? '게스트').slice(0, MAX_NAME).replace(/[\r\n<>]/g, '');

const roomOf = (room) => {
  let n = 0;
  for (const c of clients.values()) if (c.room === room) n++;
  return n;
};

const othersIn = (room, id) => {
  const out = [];
  for (const c of clients.values()) {
    if (c.room !== room || c.id === id) continue;
    out.push({ id: c.id, ...c.state });
  }
  return out;
};

const sendJson = (ws, obj) => {
  try {
    ws.send(JSON.stringify(obj));
  } catch {
    /* 끊긴 소켓은 close 이벤트에서 정리된다 */
  }
};

const serveStatic = async (pathname) => {
  const rel = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
  const file = normalize(join(DIST, rel));
  if (!file.startsWith(normalize(DIST))) return new Response('forbidden', { status: 403 });
  if (!existsSync(file)) return new Response('not found', { status: 404 });
  const body = await readFile(file);
  return new Response(body, { headers: { 'content-type': MIME[extname(file)] ?? 'application/octet-stream' } });
};

Bun.serve({
  port: PORT,
  hostname: '0.0.0.0',
  fetch(req, srv) {
    const url = new URL(req.url);
    if (url.pathname === '/ws') {
      if (roomOf(url.searchParams.get('room') ?? 'main') >= MAX_PLAYERS) {
        return new Response('room full', { status: 503 });
      }
      const ok = srv.upgrade(req, {
        data: {
          room: (url.searchParams.get('room') ?? 'main').slice(0, 24),
          name: safeName(url.searchParams.get('name')),
        },
      });
      return ok ? undefined : new Response('upgrade failed', { status: 400 });
    }
    if (url.pathname === '/api/status') {
      const rooms = {};
      for (const c of clients.values()) rooms[c.room] = (rooms[c.room] ?? 0) + 1;
      return Response.json({ players: clients.size, rooms });
    }
    return serveStatic(url.pathname);
  },
  websocket: {
    open(ws) {
      const id = `p${nextId++}`;
      ws.data.id = id;
      clients.set(id, {
        id,
        ws,
        room: ws.data.room,
        name: ws.data.name,
        last: Date.now(),
        state: { name: ws.data.name, model: 'visitorA', x: 500, y: 900, yaw: 0, lift: 0, anim: 'idle', ride: '' },
      });
    },
    message(ws, raw) {
      const c = clients.get(ws.data.id);
      if (!c) return;
      c.last = Date.now();
      let msg;
      try {
        msg = JSON.parse(String(raw));
      } catch {
        return;
      }
      if (msg.t === 'chat') {
        const text = String(msg.text ?? '').slice(0, 80).replace(/[\r\n<>]/g, '');
        if (text.length === 0) return;
        for (const o of clients.values()) {
          if (o.room === c.room) sendJson(o.ws, { t: 'chat', from: c.id, name: c.name, text });
        }
        return;
      }
      if (msg.t === 'invite') {
        const target = clients.get(String(msg.to));
        if (!target || target.room !== c.room) return;
        sendJson(target.ws, {
          t: 'invite',
          from: c.id,
          fromName: c.name,
          rideId: String(msg.rideId ?? '').slice(0, 32),
          rideName: String(msg.rideName ?? '').slice(0, 24),
        });
        return;
      }
      if (msg.t === 'accept' || msg.t === 'decline') {
        const target = clients.get(String(msg.to));
        if (!target || target.room !== c.room) return;
        sendJson(target.ws, {
          t: msg.t,
          from: c.id,
          name: c.name,
          rideId: String(msg.rideId ?? '').slice(0, 32),
        });
        return;
      }
      if (msg.t !== 's') return;
      c.state = {
        name: c.name,
        model: typeof msg.model === 'string' ? msg.model.slice(0, 24) : 'visitorA',
        x: Number(msg.x) || 0,
        y: Number(msg.y) || 0,
        yaw: Number(msg.yaw) || 0,
        lift: Number(msg.lift) || 0,
        anim: ['idle', 'walk', 'sit'].includes(msg.anim) ? msg.anim : 'idle',
        ride: typeof msg.ride === 'string' ? msg.ride.slice(0, 32) : '',
      };
    },
    close(ws) {
      clients.delete(ws.data.id);
    },
  },
});

// 같은 방 사람들에게 현재 상태를 나눠 준다
const timer = setInterval(() => {
  const now = Date.now();
  for (const c of clients.values()) {
    if (now - c.last > STALE_MS) {
      clients.delete(c.id);
      continue;
    }
    sendJson(c.ws, { t: 'state', players: othersIn(c.room, c.id) });
  }
}, TICK_MS);
timer.unref?.();

console.log(`🌐 스택 파크 온라인: http://localhost:${PORT}/  (WebSocket /ws)`);
