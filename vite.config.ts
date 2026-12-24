import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes("/node_modules/react/") || id.includes("/node_modules/react-dom/") || id.includes("/node_modules/scheduler/")) {
            return "react-vendor";
          }
          if (id.includes("/node_modules/recharts/") || /\/node_modules\/d3-[^/]+\//.test(id)) {
            return "chart-vendor";
          }
          if (id.includes("/node_modules/posthog-js/")) return "analytics";
          if (
            id.includes("/node_modules/framer-motion/") ||
            id.includes("/node_modules/lucide-react/") ||
            id.includes("/node_modules/react-hook-form/") ||
            id.includes("/node_modules/@hookform/") ||
            id.includes("/node_modules/zod/")
          ) {
            return "ui-vendor";
          }
        },
      },
    },
  },
});
