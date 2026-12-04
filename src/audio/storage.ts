// 음소거 설정 저장. 버전 필드 + 읽을 때 검사(G-16).
import { AUDIO } from '../config/audio';

export function serializeMuted(muted: boolean): string {
  return JSON.stringify({ v: AUDIO.storage.version, muted });
}

/** 형식·버전이 맞지 않으면 기본값(소리 켬)으로 시작한다 */
export function parseMuted(raw: string | null): boolean {
  if (raw === null) return false;
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return false;
  }
  if (typeof data !== 'object' || data === null) return false;
  const rec = data as Record<string, unknown>;
  return rec['v'] === AUDIO.storage.version && rec['muted'] === true;
}

export function loadMuted(): boolean {
  if (typeof localStorage === 'undefined') return false;
  return parseMuted(localStorage.getItem(AUDIO.storage.key));
}

export function saveMuted(muted: boolean): void {
  if (typeof localStorage === 'undefined') return;
  localStorage.setItem(AUDIO.storage.key, serializeMuted(muted));
}
