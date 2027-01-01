# Genji Ball Host Tool

The desktop app for hosts of [Genji Ball Ranked](https://ranked.genjiball.us). It runs next to Overwatch, watches your Workshop log folder and uploads ranked matches to the ranked server, so hosts don't have to upload anything by hand.

How ranked works end to end:

1. A host runs the **v1.3.3R** version of [Genji Ball: Community Edition](https://github.com/Genji-Ball-Team/GenjiBall-CE). It writes what happens in each match to the Workshop log file ([format](https://github.com/Genji-Ball-Team/GenjiBall-CE/blob/v1.3.3R/docs/ranked-log.md)).
2. This tool watches the log folder and uploads the matches.
3. The [ranked server](https://github.com/Genji-Ball-Team/genjiball-ranked) parses the log, rates each round and shows the results on the website.

**Status:** in use by hosts. The app checks and saves your host token, watches the log folder, uploads ranked matches from the tray as the region you host in (EU or NA), lists what it uploaded, shows the current match and each uploaded one the way the site will (and why one won't count), lets the host go AFK without their rating changing, builds the ranked code, lists the host's lobby on the site while a match is played, and for tourneys lists the lobbies the host is assigned to, builds each lobby's tourney code and uploads the verify screenshot of its final standings. An experimental overlay shows the match over the game (see the [issues](https://github.com/Genji-Ball-Team/genjiball-host-tool/issues) for what's next). Releases are built by CI (see [Install](#install)).

- **Discord:** [discord.gg/sv9VVjh5pT](https://discord.gg/sv9VVjh5pT), the Genji Ball Ranked server

## Install

Download the `.exe` installer from the [Releases page](https://github.com/Genji-Ball-Team/genjiball-host-tool/releases) and run it. Windows only.

Windows SmartScreen will warn that it doesn't know the app, because the installer isn't code-signed. Click "More info", then "Run anyway".

The app updates itself: it looks for a new version when it starts and every few hours, and a notification offers "Install and restart". Settings → Updates has a "Check for updates" button, a switch for the automatic checks and the pre-release channel. v0.1.0 has no updater: install a newer version by hand once.

Then follow the [hosting guide](docs/hosting.md).

## Make a release

1. Bump `version` in `package.json` and in `src-tauri/Cargo.toml` (the app and the installer take it from `package.json`; run a `cargo check` so `Cargo.lock` follows).
2. Merge that to `main`.
3. Tag it `vX.Y.Z` (the same number) and push the tag.

The [release workflow](.github/workflows/release.yml) runs the checks, builds the installer, signs it and attaches it to a GitHub release for the tag, together with `latest.json`, which the installed apps read to find the new version. It fails if the tag and `package.json` disagree, or if the signing key is missing.

**A test version** for a few hosts first: give it a pre-release number (`1.1.0-beta.1`, in both files) and tag it `v1.1.0-beta.1`. The workflow publishes a tag with a hyphen as a GitHub pre-release, which only apps on the pre-release channel (Settings → Updates) are offered. Everyone else gets the next plain version.

**The updater signing key.** Updates are signed, and the app only installs one signed with our key (its public half is in `src-tauri/tauri.conf.json`). The private key and its password are the repo secrets `TAURI_SIGNING_PRIVATE_KEY` and `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`. A backup of the private key is kept by the team outside the repo: whoever holds it can sign releases. If it's lost, installed apps can't update any more: a new key means everyone installs the next version by hand once.

## Build it

You need Node.js 22 or newer and [Rust](https://rustup.rs) stable. On Windows, Rust needs the MSVC build tools ([Tauri's prerequisites](https://tauri.app/start/prerequisites/)).

```sh
npm ci
npm run dev     # run the app with hot reload
npm run build   # build the installer
```

| Command               | Use                                                                                                                                                                    |
| --------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm run dev`         | Run the app with hot reload                                                                                                                                            |
| `npm run check`       | Typecheck, lint (Prettier, Oxlint, file sizes), the frontend's tests, the parser check (needs the network), `cargo fmt --check`, clippy and `cargo test`. What CI runs |
| `npm run format`      | Format with Prettier                                                                                                                                                   |
| `npm run sync:parser` | Copy the server's log parser into `src/parser/` (see AGENTS.md)                                                                                                        |
| `npm run build`       | Build the Windows installer into `src-tauri/target/release/bundle/nsis/`                                                                                               |
| `npm run icons`       | Regenerate the app icons from `app-icon.svg`                                                                                                                           |

CI builds the installer for every push and PR; download it from the run's "installer" artifact.

## Layout

| Path                                                                                                                  | What                                                                                                                                                       |
| --------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/`                                                                                                                | The window: TypeScript and CSS, built with Vite                                                                                                            |
| `src-tauri/`                                                                                                          | The Rust side: file watching, uploads, settings. Tauri config in `tauri.conf.json`                                                                         |
| `src-tauri/src/config.rs`                                                                                             | Every tunable and its default                                                                                                                              |
| `src-tauri/src/settings.rs`, `credentials.rs`, `dpapi.rs`                                                             | The settings file, and the host token (Credential Manager, or a DPAPI-encrypted file)                                                                      |
| `src-tauri/src/server.rs`                                                                                             | Requests to the ranked server                                                                                                                              |
| `src-tauri/src/updates.rs`                                                                                            | The self-update: checks GitHub releases, installs a signed update                                                                                          |
| `src-tauri/src/watcher.rs`, `log_scan.rs`                                                                             | Which log files to upload, and when                                                                                                                        |
| `src-tauri/src/uploader.rs`, `uploads.rs`, `history.rs`                                                               | The upload loop, the record of what was uploaded (`uploads.json`) and the history the window lists                                                         |
| `src-tauri/src/match_log.rs`, `src/match-*.ts`, `src/parser/`                                                         | The match view: a log's complete lines, parsed with the server's own parser (a copy; never edit it)                                                        |
| `src-tauri/src/afk.rs`                                                                                                | Host AFK: the rounds that start while it's on, per match (`afk.json`), sent as `X-Host-Afk`; follows the game's host sit-out                               |
| `src-tauri/src/lobby.rs`, `live_lobby.rs`                                                                             | The live lobby: lists the host's lobby on the site while a ranked match is played                                                                          |
| `src-tauri/src/release.rs`, `github.rs`, `ranked_code.rs`                                                             | The ranked code: the GenjiBall-CE release it's built on, and the rank tags and data center filled in                                                       |
| `src-tauri/src/tourney.rs`, `tourneys.rs`, `src/tourneys-view.ts`                                                     | Tourneys: the host's assigned lobbies and their notifications, the tourney code's rule, the region a tourney log is uploaded as, and the verify screenshot |
| `src-tauri/src/logging.rs`, `diagnostics.rs`                                                                          | The tool's own log, and the diagnostics export for bug reports                                                                                             |
| `src-tauri/src/debug.rs`, `src/debug-view.ts`                                                                         | The debug panel: the latest uploads and dry runs, and the newest log's last events                                                                         |
| `src-tauri/src/overlay.rs`, `overlay_window.rs`, `ratings.rs`, `stream.rs`, `src/overlay/`, `src/overlay-settings.ts` | The overlay (experimental): its window over the game, hotkeys, what it shows, the lobby's ratings, and the stream page for OBS                             |
| `src-tauri/src/log_folder.rs`, `snap.rs`                                                                              | The Workshop log and screenshots folders, and Windows' snap layouts for the custom title bar                                                               |
| `test/`                                                                                                               | The frontend's tests (Vitest)                                                                                                                              |
| `src-tauri/capabilities/`                                                                                             | What each window is allowed to call                                                                                                                        |

## Contributing

Read [AGENTS.md](AGENTS.md) first (it's written for AI agents, but it's the short version of the rules for everyone). Open an issue or a PR; the templates say what to include.

## License

See [LICENSE.md](LICENSE.md). There is no open-source license yet.
