// 이벤트 버스: 게임 이벤트(시간대 변경·탑승·가판대·퍼레이드 시작 …)를 한 곳으로 모은다.
// 오디오·추가 연출은 on() 으로 구독만 하면 된다(sound-designer 가 나중에 연결).
export interface BusEvent {
  readonly type: string;
}

type Handler<E> = (e: E) => void;

export interface EventBus<E extends BusEvent> {
  /** 특정 type 또는 '*'(전부) 구독. 해제 함수를 돌려준다 */
  on<T extends E['type'] | '*'>(type: T, fn: Handler<T extends '*' ? E : Extract<E, { type: T }>>): () => void;
  emit(e: E): void;
}

export function createEventBus<E extends BusEvent>(): EventBus<E> {
  const table = new Map<string, Set<Handler<never>>>();
  return {
    on(type, fn) {
      const set = table.get(type) ?? new Set<Handler<never>>();
      set.add(fn as Handler<never>);
      table.set(type, set);
      return () => set.delete(fn as Handler<never>);
    },
    emit(e) {
      for (const key of [e.type, '*']) for (const fn of table.get(key) ?? []) (fn as Handler<E>)(e);
    },
  };
}
