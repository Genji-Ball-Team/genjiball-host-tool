# Genji Ball Host Tool

The desktop app ranked hosts run next to Overwatch: it watches the Workshop log folder, uploads ranked matches to the ranked server and builds the ranked Workshop code. Tauri 2: the work happens in Rust (`src-tauri/`), the window is a small TypeScript frontend (`src/`) built with Vite. Windows first, since Overwatch runs on PC.

## Commands

| Command               | Use                                                                                                                                                                                                                                                           |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm ci`              | Install                                                                                                                                                                                                                                                       |
| `npm run dev`         | Run the app with hot reload                                                                                                                                                                                                                                   |
| `npm run check`       | Typecheck (TypeScript 7), lint (Prettier, Oxlint, the file-size check), the frontend's tests (Vitest, `test/`), the parser check, `cargo fmt --check`, clippy (warnings are errors) and `cargo test`. What CI runs. **It must pass before a change is done.** |
| `npm run format`      | Format with Prettier                                                                                                                                                                                                                                          |
| `npm run sync:parser` | Copy the ranked server's parser into `src/parser/` from genjiball-ranked `main` (see "Match view / parser")                                                                                                                                                   |
| `npm run build`       | Build the installer (`src-tauri/target/release/bundle/nsis/`)                                                                                                                                                                                                 |
| `npm run icons`       | Regenerate `src-tauri/icons/` from `app-icon.svg`                                                                                                                                                                                                             |

You need Node.js 22+ and Rust stable (MSVC toolchain on Windows). CI runs `npm run check` and builds the installer on Windows for every push and PR (`.github/workflows/build.yml`).

The style is the team's ([STYLE.md](https://github.com/Genji-Ball-Team/.github/blob/main/STYLE.md)), from `@genji-ball-team/style`: Prettier (`package.json` `prettier`), Oxlint (`oxlint.config.ts`, checked by `tsc` too; `scripts/` get Node's globals) and `gb-size`. `npm ci` installs its pre-commit hook (`gb-hooks install`), an early warning only. Files already over the size limit are listed in `.size-exceptions`, each with its split issue; the list only shrinks. `src/parser/` is left out of Prettier and Oxlint, since it's a copy. The shared clippy settings (`rust/clippy.toml`) aren't adopted yet: they'd fail on the `.lock().unwrap()`s outside tests.

## Read before you change a part

[docs/internals.md](docs/internals.md) says how each part works and why. Read its section first, and update it in the same PR:

| Changing                                                                             | Section                     |
| ------------------------------------------------------------------------------------ | --------------------------- |
| Views, Home, the title bar, effects, the Settings panes                              | The window and its views    |
| Log lines, the dry run, the debug panel, the diagnostics export                      | Logging and diagnostics     |
| `settings.json`, `tokens.json`, `uploads.json`, retries, regions, the status refresh | Settings, token and uploads |
| The upload API, host AFK, the live lobby, the ranked and tourney codes, tourneys     | The server and the game     |
| The overlay, its hotkeys, feed and ratings, the stream page                          | The overlay                 |

## Where code goes

- **Rust** does the work that must keep running with the window closed or in the tray: watching files, parsing, the upload queue, talking to the server and GitHub, the credential store. Keep logic in small pure modules with unit tests, apart from the Tauri glue.
- **The frontend** only shows state and sends what the host typed. It calls Rust through `#[tauri::command]`s; mirror each command's return type as a TypeScript interface next to the call. No framework: plain TypeScript and DOM until there's a reason.
- Give the window only the permissions it uses (`src-tauri/capabilities/`), and keep the CSP in `tauri.conf.json` tight. Add a Tauri plugin only when a feature needs it.
- The app's look comes from the team's UI library, `@genji-ball-team/ui` (genjiball-ui; brand rules in its `docs/brand.md`): `main.ts` imports its `base.css` (tokens, the bundled Saira font, base styles) before `src/style.css`, and `src/ui.ts` loads the components the window uses (`gb-button`, `gb-field`, `gb-tabs`, `gb-chip`, `gb-toast`, `gb-icon`). Use a library component where one fits, and the library's tokens (`var(--panel)`, `var(--down)`, ...) for what stays local; no colour literals (but Windows' red behind the close button). The overlay keeps its own styles. Everything is bundled by Vite: the CSP allows no fonts or styles from the network.

## Config: no magic numbers

Every tunable lives in `src-tauri/src/config.rs` with its default and a comment saying what it does: server URL, timeouts, retry counts and backoff, poll intervals, how long a log must be quiet, cache times, feature flags. Code reads the config, never a literal.

- A number a host can change is a `config::Tunable` (key, label, help, default, range) listed in `config::TUNABLES`: the window builds its Advanced field from it, and `settings.rs` checks the range when it's saved and when the file is read. Code reads it with `settings.get(&config::QUIET_SECS)` (or `.secs()`), never the default directly, and takes it from the settings each time it's used, so a change counts from the next poll or request. Tests may use `.default`.
- A setting that isn't a number (the log level, the pinned release) is its own `Option` field in `Settings`, `null` at its default, with a `normalize_*` function in `settings.rs` used both when it's saved and when the file is read.
- Unfinished features ship behind a flag, off by default.

## Logging and diagnostics

- **Never log a token**, a request's headers or a request body. Log a `TokenCheck` with `summary()`, not `{:?}` of something that holds the token.

## Settings and the host token

- A `settings.json`, `tokens.json` or `uploads.json` that can't be read pauses uploads: never read it as empty or as the defaults. The uploader never writes over an unreadable `tokens.json` or `uploads.json`.
- The token never goes in a plain file, a log, an error message, the window's state or a diagnostics export.
- Requests to the ranked server go through `server::client`, which follows no redirect, so the token never goes to another address. Only public downloads (GitHub) use `server::download_client`.
- Each server only gets the logs written after the tool first had a token for it (`started` in `uploads.json`, set when a token for it is first saved, folder or not). So a host who tested on test.genjiball.us and switches to genjiball.us doesn't send the test matches to the real leaderboard. Matches from before that go to a server by hand (genjiball-ranked `npm run upload`) or, for v1.3.2 logs, through the admin's legacy import.
- Credential Manager can't be reached from a non-interactive session (SSH, some agent shells: `cmdkey` fails there too), so the tool uses the DPAPI file there. Test the Credential Manager path from a normal desktop session.

## Contracts with the other repos

- **The log format** is defined in GenjiBall-CE's [`docs/ranked-log.md`](https://github.com/Genji-Ball-Team/GenjiBall-CE/blob/v1.3.3R/docs/ranked-log.md) on the `v1.3.3R` branch. Follow it and never guess past it; if the tool needs a format change, change the spec there first, in its own PR. Its example log (`docs/ranked-log-example.txt`) is the test fixture.
- **Match view / parser** (#16): the window shows a match as the site's match page does, parsed with the server's own parser. `src/parser/parse.ts` and `types.ts` are genjiball-ranked's `src/parser/` files, copied unchanged; `npm run check:parser` (part of `npm run check`, so CI) fails when they differ from genjiball-ranked `main` on GitHub, and needs the network. Never edit the copy: a log format change updates genjiball-ranked's parser first, then `npm run sync:parser` copies it here, and `src/match-model.ts` follows any change to the types (its tests run on the spec's example log, `src-tauri/tests/fixtures/`). The server rules the view needs (accepted formats, minimum players) are mirrored in `src/match-config.ts`. The window only reads: Rust hands it a log's complete lines (`read_match_log`, `match_log.rs`), and ratings stay the server's.

## The overlay (experimental, #49–#55)

- **It must not affect the game.** The overlay is its own window (`overlay_window.rs`, label `overlay`, page `overlay.html`): transparent, always on top, no frame or taskbar button, click-through (`set_ignore_cursor_events`) and passive (`WS_EX_NOACTIVATE`: never takes the focus). It finds Overwatch only by asking Windows about its windows, every `OVERLAY_TRACK_MS`: the window in front is the game's when its class is `config::GAME_WINDOW_CLASS`, or when its title is `config::GAME_WINDOW_TITLE` (`Overwatch`) and it isn't an Explorer window; with another window in front, the game's is looked up by its class. It covers the game window's client area. Never open the game's process, read its memory, send it input, hook or inject into it, or touch its files. Exclusive fullscreen hides it: hosts play borderless, or use the stream page.
- What to check in a custom game before merging a change to it: the overlay shows over borderless Overwatch, clicks and keys reach the game, it hides on Alt+Tab, edit mode drags and saves, and each hotkey works.

## Running it

- Closing the window hides it: the tool keeps uploading from the tray, and quits from the tray menu. Only one copy runs (`tauri-plugin-single-instance`): starting it again shows the running one's window, so two uploaders never share `uploads.json`. A `tauri dev` therefore won't start while the installed tool is running; quit that from the tray first. A `tauri dev` you stop from the shell can leave the app and its `msedgewebview2.exe` processes behind; the next start then fails with "WebView2 error ... requested resource is in use" until they're stopped.
- **Self-update** (`updates.rs`, `tauri-plugin-updater`, Rust API only: the window has no updater permission): checks `latest.json` on the latest GitHub release at startup and every `UPDATE_CHECK_SECS`, installs only when the host clicks "Install and restart". Under Settings → Updates the host can switch the automatic checks off (`autoUpdateCheck`, on by default: `null`; "Check for updates" still works) and pick the channel (`updateChannel`, `config::UPDATE_CHANNELS`): `prerelease` asks GitHub for the newest releases (`config::APP_REPO`) and reads the `latest.json` of the one with the highest version, pre-releases too, through `updater_builder().endpoints(...)`. The release workflow publishes a tag with a hyphen (`v1.1.0-beta.1`) as a GitHub pre-release, which is never "latest", so the stable channel never sees it. A failed check is shown quietly and keeps an update found earlier. Releases are signed by the release workflow with the `TAURI_SIGNING_PRIVATE_KEY` secrets; the public key is in `tauri.conf.json`. `build.yml` builds with `tauri.unsigned.conf.json` since it has no key. Never change the keypair: installed apps would stop updating.
- To test uploads end to end, run genjiball-ranked locally (`npm run dev`) and point the tool at it (Settings → Account → Server URL `http://127.0.0.1:<port>`) with a folder of test logs. Don't test with the detected folder: it holds the host's real logs, and the default server is the live one.

## PR habits

- One topic per PR, branched from `main`. Fill in `.github/PULL_REQUEST_TEMPLATE.md`, and link the issue (`Fixes #12`).
- Match the surrounding code: `snake_case` in Rust, `camelCase` in TypeScript (serde's `rename_all = "camelCase"` between them), a test for each behaviour.
- Say in the PR what you checked in the running app, since the tests don't open a window.
- Commits are made as `GenjiBallTeam`.

## Other repos

Ranked spans three repos in the Genji-Ball-Team org, cloned side by side in the same parent folder:

| Repo                             | What it is                                                                                                   |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| `GenjiBall-CE`                   | The game. Ranked logging and the log format spec are on its `v1.3.3R` branch                                 |
| `genjiball-ranked`               | Cloudflare Worker: upload API, log parser, ratings, website at genjiball.us (test server: test.genjiball.us) |
| `genjiball-host-tool` (this one) | Tauri app: watches the host's Workshop log folder, uploads matches, builds the ranked code                   |

- An issue here may need work in another repo. Check that repo's issues before starting, keep one PR per repo, and link them to each other (`Genji-Ball-Team/genjiball-ranked#39`).
- A sibling repo that isn't cloned yet: use `gh -R Genji-Ball-Team/<repo>` rather than guessing its contents. Each repo has its own `AGENTS.md`; follow it when working there.
