import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  serverExternalPackages: ["playwright", "playwright-core", "@sparticuz/chromium"],
  // playwright-core 는 browsers.json 을 동적 경로로 require 해서 자동 추적에서 빠진다 — 직접 포함한다
  outputFileTracingIncludes: { "/api/admin/orders/**": ["./node_modules/@sparticuz/chromium/bin/**/*", "./node_modules/playwright-core/browsers.json"] },
  cacheComponents: true,
  partialPrefetching: true,
};

export default nextConfig;
