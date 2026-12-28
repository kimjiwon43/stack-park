// 토스 미니앱 번들: 모바일(터치) 빌드를 dist 로 복사하고 토스 연결 코드를 붙인다
import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';
import { build } from 'esbuild';
const ROOT = '../..', OUT = 'dist';
execSync('npx vite build --outDir store/toss/_game --emptyOutDir', { cwd: ROOT, stdio: 'inherit', env: { ...process.env, FORCE_TOUCH: '1' } });
fs.rmSync(OUT, { recursive: true, force: true });
fs.cpSync(path.join(ROOT, 'store/toss/_game'), OUT, { recursive: true });
fs.rmSync(path.join(ROOT, 'store/toss/_game'), { recursive: true, force: true });
await build({ entryPoints: ['bridge-src.js'], bundle: true, format: 'iife', minify: true, outfile: OUT + '/toss-bridge.js', target: 'es2019' });
fs.copyFileSync('toss-ui.js', OUT + '/toss-ui.js');
for (const f of ['sw.js', 'manifest.webmanifest', 'share.jpg']) fs.rmSync(path.join(OUT, f), { force: true });
let h = fs.readFileSync(OUT + '/index.html', 'utf8');
// 토스 안에서는 원스토어 SDK 와 서비스 워커를 쓰지 않는다
const cut = re => { if (!re.test(h)) throw new Error('index.html 에서 못 찾음: ' + re); h = h.replace(re, ''); };
cut(/<script>(?:(?!<\/script>)[\s\S])*h5sdk\.onestore[\s\S]*?<\/script>\s*/);
cut(/<script>(?:(?!<\/script>)[\s\S])*serviceWorker[\s\S]*?<\/script>\s*/);
cut(/<link rel="manifest"[^>]*>\s*/);
h = h.replace('</body>', '<script src="toss-ui.js"></script>\n<script src="toss-bridge.js"></script>\n</body>');
fs.writeFileSync(OUT + '/index.html', h);
console.log('prep ok');
