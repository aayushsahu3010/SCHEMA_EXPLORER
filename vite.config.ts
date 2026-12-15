import { defineConfig } from "vite";
import tailwind from "@tailwindcss/vite";
export default defineConfig({
  base: "./",
  server: {
    fs: {
      deny: ["**/*.csv", "**/*.xls", "**/*.xlsx", "**/.env*", "**/.git/**"],
    },
  },
  plugins: [tailwind()],
  build: { chunkSizeWarningLimit: 2500 },
});
