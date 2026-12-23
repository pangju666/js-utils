import { defineConfig } from "vite";
import { fileURLToPath } from "node:url";
import { globSync } from "node:fs";
import { isAbsolute, relative, resolve, sep } from "node:path";
import dts from "unplugin-dts/vite";
import { createRequire } from "node:module";

const r = (p: string) => fileURLToPath(new URL(p, import.meta.url));

const packageConfig = createRequire(import.meta.url)("./package.json") as {
  dependencies?: Record<string, string>;
  peerDependencies?: Record<string, string>;
};

const external = (id: string) => {
  if (/^node:/.test(id)) return true;
  return externalPackages.some((p) => id === p || id.startsWith(`${p}/`));
};

const externalPackages = [
  ...Object.keys(packageConfig.dependencies ?? {}),
  ...Object.keys(packageConfig.peerDependencies ?? {}),
];

const SRC_DIR = r("src");

const toEntryName = (file: string): string => {
  const abs = isAbsolute(file) ? file : resolve(file);
  return relative(SRC_DIR, abs).split(sep).join("/").replace(/\.ts$/, "");
};

const entries = Object.fromEntries(
  globSync("src/**/*.ts", {
    exclude: (file) => file.endsWith(".test.ts"),
  }).map((file) => [toEntryName(file), r(file)]),
);

export default defineConfig({
  plugins: [
    dts({
      include: ["src"],
      exclude: ["**/*.test.ts"],
      outDirs: "dist/types",
      tsconfigPath: "./tsconfig.build.json",
    }),
  ],
  build: {
    outDir: "dist",
    emptyOutDir: true,
    target: "es2022",
    minify: false,
    sourcemap: true,
    lib: {
      entry: entries,
      formats: ["es", "cjs"],
      fileName: (format, entryName) =>
        format === "es" ? `${entryName}.js` : `${entryName}.cjs`,
    },
    rolldownOptions: {
      external,
      output: {
        preserveModules: true,
        preserveModulesRoot: "src",
        exports: "named",
        dynamicImportInCjs: false,
      },
    },
  },
});
