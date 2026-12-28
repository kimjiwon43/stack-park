// 모바일(터치) 빌드를 앱에 넣을 www/ 로 만든다. 원스토어 웹 SDK 와 서비스 워커는 뺀다
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url'; import { execSync } from 'node:child_process';
const HERE = path.dirname(fileURLToPath(import.meta.url)), GAME = path.join(HERE, '../..'), OUT = path.join(HERE, 'www');
execSync('npx vite build --base ./ --outDir store/android/www --emptyOutDir', { cwd: GAME, stdio: 'inherit', env: { ...process.env, FORCE_TOUCH: '1' } });
for (const f of ['sw.js', 'manifest.webmanifest', 'share.jpg']) fs.rmSync(path.join(OUT, f), { force: true });
let h = fs.readFileSync(path.join(OUT, 'index.html'), 'utf8');
const cut = re => { if (!re.test(h)) throw new Error('index.html 에서 못 찾음: ' + re); h = h.replace(re, ''); };
cut(/<script>(?:(?!<\/script>)[\s\S])*h5sdk\.onestore[\s\S]*?<\/script>\s*/);
cut(/<script>(?:(?!<\/script>)[\s\S])*serviceWorker[\s\S]*?<\/script>\s*/);
cut(/<link rel="manifest"[^>]*>\s*/);
if (/h5sdk\.onestore/.test(h)) throw new Error('원스토어 SDK 가 남았다');
fs.writeFileSync(path.join(OUT, 'index.html'), h); console.log('www ok');
