import { fileURLToPath, URL } from "node:url";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },
  build: {
    // 与 CSS 实际基线对齐:全站大量 color-mix()/oklch(需 Chrome 111 / Safari 16.2+),
    // JS 没必要为更老的引擎转译。
    target: ["es2022", "chrome111", "safari16.2", "firefox113"],
    rollupOptions: {
      output: {
        manualChunks(id) {
          const normalized = id.replace(/\\/g, "/");
          if (!normalized.includes("/node_modules/")) return;

          if (
            /\/node_modules\/(?:react|react-dom|react-router|react-router-dom)\//.test(
              normalized,
            )
          ) {
            return "react";
          }
          if (normalized.includes("/node_modules/@tanstack/react-query/")) {
            return "query";
          }
          // 不要给 uplot 单独分块。手动分块会让它在 react 块里被静态 import(react 块因此
          // 反向依赖 charts 块),于是 <link rel="modulepreload"> 把图表库塞进首屏关键路径;
          // 而首页的柱状图是 CanvasStrip 手绘的,只有实例详情页和流量图才用 uplot。
          // 交给打包器处理:它会把 uplot 内联进那两个懒加载块,或生成只被它们引用的共享块。
          if (normalized.includes("/node_modules/zod/")) {
            return "validation";
          }
        },
      },
    },
  },
});
