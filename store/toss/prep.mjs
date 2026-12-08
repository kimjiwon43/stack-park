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
let h = fs.readFileSync(OUT + '/index.html', 'utf8');
h = h.replace('</body>', '<script src="toss-ui.js"></script>\n<script src="toss-bridge.js"></script>\n</body>');
fs.writeFileSync(OUT + '/index.html', h);
console.log('prep ok');
