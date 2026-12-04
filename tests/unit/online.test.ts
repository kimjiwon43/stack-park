import { describe, expect, it } from 'vitest';
import { BALANCE } from '../../src/config/balance';
import { syncRemotes, tickRemotes, type NetPlayer, type RemotePlayer } from '../../src/systems/online';

const who = (id: string, x: number, y: number): NetPlayer => ({
  id,
  name: id,
  model: 'visitorA',
  x,
  y,
  yaw: 0,
  lift: 0,
  anim: 'idle',
});

describe('온라인 동기화', () => {
  it('말풍선은 시간이 지나면 사라진다', () => {
    const remotes: RemotePlayer[] = [];
    syncRemotes(remotes, [who('a', 100, 200)]);
    const r = remotes[0] as RemotePlayer;
    r.say = '안녕하세요';
    r.sayT = BALANCE.net.saySec;
    tickRemotes(remotes, BALANCE.net.saySec * 0.5);
    expect(r.say).toBe('안녕하세요');
    tickRemotes(remotes, BALANCE.net.saySec);
    expect(r.say).toBe('');
  });

  it('새 사람이 들어오면 추가되고 위치 목표가 갱신된다', () => {
    const remotes: RemotePlayer[] = [];
    syncRemotes(remotes, [who('a', 100, 200)]);
    expect(remotes).toHaveLength(1);
    const r = remotes[0] as RemotePlayer;
    expect(r.x).toBe(100);
    expect(r.tx).toBe(100);

    syncRemotes(remotes, [who('a', 150, 260)]);
    expect(remotes).toHaveLength(1);
    expect(r.tx).toBe(150);
    expect(r.ty).toBe(260);
    // 실제 좌표는 tick 이 따라간다
    expect(r.x).toBe(100);
  });

  it('나간 사람은 목록에서 빠진다', () => {
    const remotes: RemotePlayer[] = [];
    syncRemotes(remotes, [who('a', 10, 10), who('b', 20, 20)]);
    expect(remotes).toHaveLength(2);
    syncRemotes(remotes, [who('b', 20, 20)]);
    expect(remotes.map((r) => r.id)).toEqual(['b']);
  });

  it('tickRemotes 가 목표 쪽으로 부드럽게 다가간다', () => {
    const remotes: RemotePlayer[] = [];
    syncRemotes(remotes, [who('a', 0, 0)]);
    syncRemotes(remotes, [who('a', 100, 0)]);
    const r = remotes[0] as RemotePlayer;
    tickRemotes(remotes, 0.02);
    expect(r.x).toBeGreaterThan(0);
    expect(r.x).toBeLessThan(100);
    for (let i = 0; i < 80; i++) tickRemotes(remotes, 0.02);
    expect(r.x).toBeGreaterThan(99);
  });

  it('최대 인원을 넘지 않는다', () => {
    const remotes: RemotePlayer[] = [];
    const many = Array.from({ length: BALANCE.net.maxRemotes + 6 }, (_, i) => who(`p${i}`, i, i));
    syncRemotes(remotes, many);
    expect(remotes.length).toBeLessThanOrEqual(BALANCE.net.maxRemotes);
  });
});
