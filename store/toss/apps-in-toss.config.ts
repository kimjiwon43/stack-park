import { defineConfig } from "@apps-in-toss/web-framework/config";

export default defineConfig({
  appName: "stack-park",
  webView: { bounces: false, pullToRefreshEnabled: false, overScrollMode: "never", allowsBackForwardNavigationGestures: false },
  permissions: [],
  webBundleDir: "dist",
});
