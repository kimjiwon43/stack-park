// 설정 창: 소리 · 언어 · 튜토리얼 다시 보기를 한곳에서.
import { LANG_STORAGE, lang, onLang, serializeLang, setLang, tr, type Lang } from '../i18n';
import type { Metrics } from '../metrics.js';
import { createButton } from './Button';
import { createPanel, type Panel } from './panel';

export interface SettingsOptions {
  muted(): boolean;
  toggleMute(): void;
  canReplay(): boolean;
  replay(): void;
  click(): void;
  /** 익명 플레이 통계. 켜져 있지 않은 빌드(ready=false)에서는 줄을 만들지 않는다 */
  metrics: Pick<Metrics, 'ready' | 'on' | 'choose'>;
}

export interface Settings {
  readonly panel: Panel;
  /** 열려 있는 동안 표시를 맞춘다(M 키) */
  update(): void;
}

export function createSettings(root: HTMLElement, corner: HTMLElement, opts: SettingsOptions): Settings {
  const gear = createButton(corner, '⚙', { onTap: () => { opts.click(); panel.toggle(); } }, 'small');
  gear.el.id = 'gear';

  const rows: { label: HTMLElement; box: HTMLElement }[] = [];
  const panel = createPanel(root, 'settings', () => render(), () => opts.click());
  const row = (): HTMLElement => {
    const r = document.createElement('div');
    r.className = 'set-row';
    const label = document.createElement('div');
    label.className = 'set-label';
    const box = document.createElement('div');
    box.className = 'set-box';
    r.append(label, box);
    panel.body.appendChild(r);
    rows.push({ label, box });
    return box;
  };
  const sound = createButton(row(), '', { onTap: () => { opts.toggleMute(); opts.click(); render(); } }, 'small');
  sound.el.id = 'setSound';
  const langBox = row();
  const pick = (l: Lang): void => {
    opts.click();
    setLang(l);
    if (typeof localStorage !== 'undefined') localStorage.setItem(LANG_STORAGE.key, serializeLang(l));
    render();
  };
  const koBtn = createButton(langBox, '', { onTap: () => pick('ko') }, 'small');
  koBtn.el.id = 'setKo';
  const enBtn = createButton(langBox, '', { onTap: () => pick('en') }, 'small');
  enBtn.el.id = 'setEn';
  const statsBox = opts.metrics.ready ? row() : null;
  const stats = statsBox ? createButton(statsBox, '', { onTap: () => { opts.click(); opts.metrics.choose(!opts.metrics.on); render(); } }, 'small') : null;
  if (stats) stats.el.id = 'setStats';
  const info = statsBox ? createButton(statsBox, '', { onTap: () => { opts.click(); window.open('privacy.html', '_blank', 'noopener'); } }, 'small') : null;
  const replay = createButton(row(), '', {
    onTap: () => {
      if (!opts.canReplay()) return;
      opts.click();
      panel.close();
      opts.replay();
    },
  }, 'small');
  replay.el.id = 'setReplay';

  let shown = '';
  function render(): void {
    const s = tr().settings;
    const sig = `${lang()}|${opts.muted()}|${opts.canReplay()}`;
    shown = sig;
    panel.setText(s.title, s.close);
    const labels = [s.sound, s.language, ...(stats ? [s.stats] : []), ''];
    rows.forEach((r, i) => (r.label.textContent = labels[i] ?? ''));
    sound.setLabel(opts.muted() ? s.off : s.on);
    stats?.setLabel(opts.metrics.on ? s.statsOn : s.statsOff);
    info?.setLabel(s.statsInfo);
    koBtn.setLabel(s.langKo);
    enBtn.setLabel(s.langEn);
    koBtn.el.classList.toggle('cur', lang() === 'ko');
    enBtn.el.classList.toggle('cur', lang() === 'en');
    replay.setLabel(opts.canReplay() ? s.replay : s.replayOff);
    replay.el.disabled = !opts.canReplay();
    // 제목 화면에서는 다시 볼 것이 아직 없다
    replay.setHidden(document.body.classList.contains('title-open'));
  }
  onLang(() => {
    gear.el.setAttribute('aria-label', tr().settings.open);
    render();
  });

  return {
    panel,
    update() {
      if (panel.isOpen() && shown !== `${lang()}|${opts.muted()}|${opts.canReplay()}`) render();
    },
  };
}
