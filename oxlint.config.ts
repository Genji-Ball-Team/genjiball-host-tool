import { styleConfig } from "@genji-ball-team/style/oxlint";

// `src/parser/` is genjiball-ranked's parser, copied unchanged (`npm run check:parser`): it's linted
// there. `src-tauri/target/` is Cargo's build output.
const config = styleConfig({
  root: import.meta.dirname,
  ignores: ["src/parser/", "src-tauri/target/"],
});

// `scripts/` are plain Node scripts: Node's globals (`process`, `console`, `fetch`, `URL`).
config.overrides.push({ files: ["scripts/**/*.mjs"], env: { node: true } });

export default config;
