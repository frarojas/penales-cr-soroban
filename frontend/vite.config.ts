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
    rollupOptions: {
      output: {
        manualChunks: {
          stellar: ["@stellar/stellar-sdk"],
          wallets: ["@creit-tech/stellar-wallets-kit"],
        },
      },
    },
  },
});
