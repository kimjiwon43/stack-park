/** vite.config.ts define: 빌드 시 기본 조작 고정('1' 모바일 · '0' 컴퓨터 · '' 자동) */
declare const __FORCE_TOUCH__: string;

/** 원스토어 앱 안에서만 index.html 이 넣어 주는 전면 광고. 보여 줬으면 true */
interface Window {
  oneStoreAd?: () => Promise<boolean>;
}
