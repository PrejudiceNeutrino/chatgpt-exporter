import { defineConfig } from "vite";
export default defineConfig({
  base: "./",
  build: {
    // The offline equation-image fallback draws a self-contained SVG.
    // Its font faces cannot load relative files from inside a data URL.
    assetsInlineLimit: (file) => (file.endsWith(".woff2") ? true : undefined),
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
