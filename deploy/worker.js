// 정적 빌드(dist)만 서빙하는 Worker. 멀티플레이 릴레이(server/online.mjs)는 여기서 돌지 않는다.
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    // 릴레이가 없는 호스팅이므로 WebSocket 경로는 HTML 대신 명확히 404로 돌려준다
    if (url.pathname.startsWith('/ws')) return new Response('no websocket relay here', { status: 404 });
    const res = await env.ASSETS.fetch(request);
    if (res.status !== 404) return res;
    // SPA: 확장자가 없는 경로는 index.html로 되돌린다
    if (url.pathname.includes('.')) return res;
    return env.ASSETS.fetch(new Request(new URL('/index.html', url), request));
  },
};
