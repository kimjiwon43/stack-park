import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import ts from 'typescript';
import { afterEach, describe, expect, it } from 'vitest';
import { FOOD_SPOTS, ZOO } from '../../src/config/balance';
import { detectLang, keys, parseLang, serializeLang, setLang } from '../../src/i18n';
import { en } from '../../src/i18n/en';
import { ko } from '../../src/i18n/ko';

const HANGUL = /[\u1100-\u11ff\u3130-\u318f\uac00-\ud7af]/;

/** 표의 모든 글(함수는 예시 값으로 불러 본다)을 모은다 */
function leaves(v: unknown, path: string, out: [string, string][]): [string, string][] {
  if (typeof v === 'string') out.push([path, v]);
  else if (typeof v === 'function') {
    for (const flag of [true, false, 3, 0]) out.push([`${path}(${String(flag)})`, String((v as (...a: unknown[]) => unknown)(...Array(v.length).fill(flag)))]);
  } else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) leaves(x, `${path}.${k}`, out);
  return out;
}

const sources = (dir: string): string[] =>
  readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? sources(p) : p.endsWith('.ts') ? [p] : [];
  });

describe('한국어·영어', () => {
  afterEach(() => setLang('ko'));

  it('영어 표에는 한글이 한 글자도 없다(함수 결과 포함)', () => {
    const bad = leaves(en, 'en', []).filter(([, s]) => HANGUL.test(s));
    expect(bad).toEqual([]);
  });

  it('두 표의 키와 배열 길이가 같다', () => {
    const shape = (t: unknown): string[] => leaves(t, '', []).map(([p]) => p).filter((p) => !p.includes('.words.') && !p.includes('.buddy.'));
    expect(shape(en)).toEqual(shape(ko));
  });

  it('src 의 문자열에는 i18n/ko.ts 말고는 한글이 없다(영어 화면에 남지 않게)', () => {
    const bad: string[] = [];
    for (const file of sources('src')) {
      if (file.replaceAll('\\', '/').endsWith('i18n/ko.ts')) continue;
      const src = ts.createSourceFile(file, readFileSync(file, 'utf8'), ts.ScriptTarget.ES2022, true);
      const walk = (n: ts.Node): void => {
        const literal = ts.isStringLiteralLike(n) || ts.isTemplateHead(n) || ts.isTemplateMiddle(n) || ts.isTemplateTail(n) || ts.isRegularExpressionLiteral(n);
        // 화면에 나가지 않는 개발자용 오류 문구는 뺀다
        const thrown = ts.findAncestor(n, ts.isThrowStatement) !== undefined;
        if (literal && !thrown && HANGUL.test(n.getText(src))) bad.push(`${file}: ${n.getText(src)}`);
        n.forEachChild(walk);
      };
      walk(src);
    }
    expect(bad).toEqual([]);
  });

  it('모든 음식·동물·놀이기구에 이름이 있다', () => {
    for (const t of [ko, en]) {
      for (const s of FOOD_SPOTS) for (const m of s.menu ?? []) expect(t.foods[m.model], m.model).toBeTruthy();
      for (const a of ZOO.animals) expect(t.animals[a.model], a.model).toBeTruthy();
    }
  });

  it('첫 실행은 브라우저 언어, ?lang 이 가장 세고, 저장한 선택이 그 다음', () => {
    expect(detectLang(null, null, 'ko-KR')).toBe('ko');
    expect(detectLang(null, null, 'ja')).toBe('en');
    expect(detectLang(null, serializeLang('en'), 'ko-KR')).toBe('en');
    expect(detectLang('ko', serializeLang('en'), 'en-US')).toBe('ko');
    expect(detectLang('fr', null, 'en-US')).toBe('en');
  });

  it('저장 형식·버전이 다르면 무시한다(G-16)', () => {
    expect(parseLang('{"v":99,"lang":"en"}')).toBeNull();
    expect(parseLang('not json')).toBeNull();
    expect(parseLang(serializeLang('en'))).toBe('en');
  });

  it('조작 이름은 기기에 맞춰 바뀐다', () => {
    setLang('en');
    expect(keys('press {act} or {ask}', false)).toBe('press Space or C');
    expect(keys('press {act}', true)).toBe('press "Ride"');
  });
});
