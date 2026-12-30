import { build } from "esbuild";
import { loadEnv } from "vite";
import { readFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { readFile, writeFile } from "node:fs/promises";
const { GOOGLE_CLIENT_ID, EXTENSION_KEY } = loadEnv(
  "production",
  process.cwd(),
  "",
);
const manifest = {
  manifest_version: 3,
  name: "ChatGPT Exporter",
  version: JSON.parse(await readFile("package.json", "utf8")).version,
  minimum_chrome_version: "120",
  description:
    "Export scientific responses to Google Docs, Word or print-ready PDF. Copy equations and customize type locally.",
  action: { default_title: "ChatGPT Exporter settings" },
  icons: Object.fromEntries(
    [16, 32, 48, 128].map((size) => [size, "icon" + size + ".png"]),
  ),
  permissions: ["storage", ...(GOOGLE_CLIENT_ID ? ["identity"] : [])],
  background: { service_worker: "worker.js" },
  content_scripts: [
    {
      matches: ["https://chatgpt.com/*"],
      js: ["content.js"],
      run_at: "document_idle",
    },
  ],
  content_security_policy: {
    extension_pages:
      "script-src 'self'; object-src 'none'; img-src 'self' data: blob: https:; connect-src 'self' https://www.googleapis.com https://docs.googleapis.com; base-uri 'none'",
  },
};
if (GOOGLE_CLIENT_ID) {
  if (!/^[\w-]+\.apps\.googleusercontent\.com$/.test(GOOGLE_CLIENT_ID))
    throw Error("Expected a Chrome extension OAuth client ID");
  manifest.oauth2 = {
    client_id: GOOGLE_CLIENT_ID,
    scopes: ["https://www.googleapis.com/auth/drive.file"],
  };
  manifest.host_permissions = [
    "https://docs.googleapis.com/*",
    "https://www.googleapis.com/*",
  ];
}
if (EXTENSION_KEY) {
  if (!/^[A-Za-z0-9+/]+=*$/.test(EXTENSION_KEY))
    throw Error("Expected a base64 public extension key");
  manifest.key = EXTENSION_KEY;
}
await writeFile("dist/manifest.json", JSON.stringify(manifest, null, 2));
const modules = [
  "react",
  "react-dom",
  "scheduler",
  "katex",
  "fflate",
  "lucide-react",
];
const notices = await Promise.all(
  modules.map(
    async (name) =>
      name +
      "\n" +
      (await readFile("node_modules/" + name + "/LICENSE", "utf8")),
  ),
);
for (const file of ["NOTICES", "OFL-1.1", "Apache-2.0"]) {
  notices.push(await readFile("licenses/" + file + ".txt", "utf8"));
}
await writeFile("dist/LICENSE.txt", await readFile("LICENSE"));
await writeFile("dist/THIRD_PARTY.txt", notices.join("\n\n"));
await build({
  entryPoints: ["src/content.tsx", "src/worker.ts"],
  outdir: "dist",
  format: "iife",
  bundle: true,
  target: "chrome120",
  jsx: "automatic",
  minify: true,
  define: { "process.env.NODE_ENV": '"production"' },
  plugins: [
    {
      name: "inline-style",
      setup(builder) {
        builder.onResolve({ filter: /\.css\?inline$/ }, (args) => ({
          path: args.path.startsWith(".")
            ? resolve(args.resolveDir, args.path.split("?")[0])
            : resolve("node_modules", args.path.split("?")[0]),
        }));
        builder.onLoad({ filter: /\.css$/ }, async ({ path }) => {
          let contents = await readFile(path, "utf8");
          if (path.endsWith("katex.css"))
            contents = contents.replace(
              /src: url\(([^)]+\.woff2)\)[^;]+;/g,
              (_, font) =>
                "src:url(data:font/woff2;base64," +
                readFileSync(resolve(dirname(path), font)).toString("base64") +
                ");",
            );
          return { contents, loader: "text" };
        });
      },
    },
  ],
});
console.log(
  "Built dist • Google OAuth " +
    (GOOGLE_CLIENT_ID ? "configured" : "requires .env.local"),
);
