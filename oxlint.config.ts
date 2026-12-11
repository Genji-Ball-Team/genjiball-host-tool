// `.ts`, not the `.js` the style package's README shows: Oxlint 1.97 only finds `oxlint.config.ts`
// (or `.oxlintrc.json`) by itself, and the pre-commit hook runs it without `-c`. The package is plain
// JS with no type declarations, so its import has no type here:
// oxlint-disable typescript/no-unsafe-assignment, typescript/no-unsafe-call
import { styleConfig } from "@genji-ball-team/style/oxlint";

// `src/parser/` is genjiball-ranked's parser, copied unchanged (`npm run check:parser`): it's linted
// there. `src-tauri/target/` is Cargo's build output.
export default styleConfig({
  root: import.meta.dirname,
  ignores: ["src/parser/", "src-tauri/target/"],
});
