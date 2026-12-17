import { defineConfig } from "vite";

export default defineConfig({
  base: "./",
  optimizeDeps: {
    // The SDK locates its WASM relative to import.meta.url; pre-bundling
    // would move that URL in dev mode.
    exclude: ["@anomaorg/anoma-app-sdk", "@anomaorg/arm-bindings"],
  },
});
