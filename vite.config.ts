import { defineConfig } from "vite";
export default defineConfig({
  base: "./",
  build: {
    target: "chrome120",
    rollupOptions: {
      input: "editor.html",
      output: {
        manualChunks: {
          math: ["katex", "katex/contrib/mhchem"],
          react: ["react", "react-dom/client"],
        },
      },
    },
  },
  esbuild: { jsx: "automatic" },
});
