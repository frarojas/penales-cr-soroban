import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  base: "./",
  plugins: [react()],
  resolve: {
    alias: {
      "@creit.tech/stellar-wallets-kit": "@creit-tech/stellar-wallets-kit",
    },
  },
  build: {
    target: "esnext",
    // `@stellar/stellar-sdk` is strictly lazy-loaded via dynamic `import()` after first paint,
    // so initial Práctica Libre loads without waiting for the ~145 kB gzipped Stellar chunk.
    chunkSizeWarningLimit: 720,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (
            id.includes("node_modules/react/") ||
            id.includes("node_modules/react-dom/")
          ) {
            return "react-vendor";
          }
          return undefined;
        },
      },
    },
  },
});
