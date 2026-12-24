// 언어 상태와 저장. 화면에 낼 글은 모두 tr() 로 읽는다. DOM 을 모른다(systems·world 에서도 쓴다).
import { en } from './en';
import { ko, type Strings } from './ko';

export type Lang = 'ko' | 'en';
export type { Strings };

const TABLES: Readonly<Record<Lang, Strings>> = { ko, en };

export const LANG_STORAGE = { key: 'stack-park.lang', version: 1 } as const;

let current: Lang = 'ko';
const listeners: (() => void)[] = [];

export const lang = (): Lang => current;
export const tr = (): Strings => TABLES[current];

/** 언어가 바뀔 때 글자를 다시 그린다. 등록 즉시 한 번 부른다 */
export function onLang(fn: () => void): void {
  listeners.push(fn);
  fn();
}

export function setLang(next: Lang): void {
  if (next === current) return;
  current = next;
  for (const fn of listeners) fn();
}

const isLang = (v: unknown): v is Lang => v === 'ko' || v === 'en';

export const serializeLang = (l: Lang): string => JSON.stringify({ v: LANG_STORAGE.version, lang: l });

/** 형식·버전이 맞지 않으면 null (G-16) */
export function parseLang(raw: string | null): Lang | null {
  if (raw === null) return null;
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return null;
  }
  if (typeof data !== 'object' || data === null) return null;
  const rec = data as Record<string, unknown>;
  return rec['v'] === LANG_STORAGE.version && isLang(rec['lang']) ? rec['lang'] : null;
}

/** 시작 언어: ?lang= → 저장한 선택 → 브라우저 언어(한국어가 아니면 영어) */
export function detectLang(query: string | null, saved: string | null, browser: string): Lang {
  if (isLang(query)) return query;
  return parseLang(saved) ?? (browser.toLowerCase().startsWith('ko') ? 'ko' : 'en');
}

/** {act}·{ask} 자리를 지금 기기의 조작 이름으로 바꾼다 */
export function keys(text: string, touch: boolean): string {
  const k = tr().keyName;
  return text.replaceAll('{act}', touch ? k.actTouch : k.actDesktop).replaceAll('{ask}', touch ? k.askTouch : k.askDesktop);
}
