import { resolve } from "node:path";
import { defineConfig } from "vite";

// Two pages on one site: the landing page at / and the dashboard at /dashboard/.
export default defineConfig({
  build: {
    rollupOptions: {
      input: {
        site: resolve(import.meta.dirname, "index.html"),
        dashboard: resolve(import.meta.dirname, "dashboard/index.html"),
      },
    },
  },
});
