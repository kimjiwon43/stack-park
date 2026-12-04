// 정적 빌드(dist)만 서빙하는 Worker. 멀티플레이 릴레이(server/online.mjs)는 여기서 돌지 않는다.
export default {
  async fetch(request, env) {
    const res = await env.ASSETS.fetch(request);
    if (res.status !== 404) return res;
    // SPA: 확장자가 없는 경로는 index.html로 되돌린다
    const url = new URL(request.url);
    if (url.pathname.includes('.')) return res;
    return env.ASSETS.fetch(new Request(new URL('/index.html', url), request));
  },
};
