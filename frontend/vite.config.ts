import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: { cors: false },
  build: { reportCompressedSize: false },
  test: {
    hookTimeout: 60000,
    environment: "jsdom",
    include: ["tests/*.test.*"],
    fileParallelism: false,
  },
});
