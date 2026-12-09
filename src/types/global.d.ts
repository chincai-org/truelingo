export {};

declare global {
  const __APP_VERSION__: string;
  const __BUILD_TIMESTAMP__: string;
  const __BUILD_MODE__: "development" | "production";

  interface Window {
    __TRUELINGO_READY__?: boolean;
    __TRUELINGO_RUNTIME__?: "web" | "standalone";
  }
}
