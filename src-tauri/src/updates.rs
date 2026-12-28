//! The tool updating itself from GitHub releases (`tauri-plugin-updater`): looks for a newer
//! signed installer at startup and every `UPDATE_CHECK_SECS` (unless the host switched that off),
//! and installs it when the host asks. The checks run here, not in the window, so they go on from
//! the tray. On the `prerelease` channel the newest release counts, pre-releases too.

use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Mutex;
use std::time::{Duration, Instant};

use serde::Serialize;
use tauri::{AppHandle, Emitter, Manager};
use tauri_plugin_updater::{Update, UpdaterExt};

use crate::{config, github, Store};

/// What the window shows about updates.
#[derive(Debug, Clone, Default, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateStatus {
    /// The version waiting to be installed, as the last check found it.
    pub available: Option<String>,
    /// When the last check ended (ISO 8601), whether or not it worked.
    pub checked_at: Option<String>,
    /// Why the last check failed (offline, no release published yet). Never stops the tool: the
    /// window shows it quietly.
    pub error: Option<String>,
}

/// The status after a check. A check that fails keeps the update an earlier one found: being
/// offline now doesn't make it go away.
fn after_check(
    before: &UpdateStatus,
    result: Result<Option<String>, String>,
    now: String,
) -> UpdateStatus {
    match result {
        Ok(available) => UpdateStatus {
            available,
            checked_at: Some(now),
            error: None,
        },
        Err(error) => UpdateStatus {
            available: before.available.clone(),
            checked_at: Some(now),
            error: Some(error),
        },
    }
}

/// Whether the next check is due: never checked, or `interval` has passed since the last one.
fn due(last_check: Option<Instant>, now: Instant, interval: Duration) -> bool {
    match last_check {
        None => true,
        Some(last) => now.saturating_duration_since(last) >= interval,
    }
}

#[derive(Default)]
struct State {
    status: UpdateStatus,
    /// The update the last check found, for `install`.
    update: Option<Update>,
    last_check: Option<Instant>,
    /// Goes up each time the host picks another channel: a check under way checks again before committing.
    switches: u64,
}

#[derive(Default)]
pub struct Updates {
    state: Mutex<State>,
    /// A check or an install is running: a second one waits for it.
    busy: AtomicBool,
}

impl Updates {
    pub fn status(&self) -> UpdateStatus {
        self.state.lock().unwrap().status.clone()
    }

    /// The host picked another channel: the update the other one offered is dropped, and a check
    /// under way checks again for this one. The status, for the window.
    pub fn switched(&self) -> UpdateStatus {
        let mut state = self.state.lock().unwrap();
        state.switches += 1;
        state.update = None;
        state.last_check = None;
        state.status = UpdateStatus::default();
        state.status.clone()
    }

    /// Takes `busy` until the guard is dropped, or `None` if something else holds it.
    fn begin(&self) -> Option<Busy<'_>> {
        (!self.busy.swap(true, Ordering::AcqRel)).then(|| Busy(&self.busy))
    }
}

struct Busy<'a>(&'a AtomicBool);

impl Drop for Busy<'_> {
    fn drop(&mut self) {
        self.0.store(false, Ordering::Release);
    }
}

/// Looks for an update now and tells the window the result. Returns the status as it stands if a
/// check or install is already running (a running check checks again if the channel changed).
pub async fn check(app: &AppHandle) -> UpdateStatus {
    let updates = app.state::<Updates>();
    let Some(_busy) = updates.begin() else {
        return updates.status();
    };
    let status = loop {
        let switches = updates.state.lock().unwrap().switches;
        let settings = app.state::<Store>().get();
        let timeout = settings.request_timeout();
        let prerelease = settings.update_channel() == "prerelease";
        // The timeout wraps the check rather than going on the updater: there it would also cut
        // the download of the installer short.
        let found = match tokio::time::timeout(timeout, look(app, prerelease, timeout)).await {
            Ok(result) => result,
            Err(_) => Err("the update server didn't answer in time".to_string()),
        };
        let version = found
            .as_ref()
            .map(|update| update.as_ref().map(|u| u.version.clone()))
            .map_err(Clone::clone);
        let now = chrono::Local::now().to_rfc3339();
        // Check channel switches and commit atomically under the state lock so a channel switch
        // mid-flight can never be overwritten by the old channel's result.
        let committed = {
            let mut state = updates.state.lock().unwrap();
            if state.switches != switches {
                None
            } else {
                state.status = after_check(&state.status, version.clone(), now);
                if let Ok(update) = found {
                    state.update = update;
                }
                state.last_check = Some(Instant::now());
                Some(state.status.clone())
            }
        };
        if let Some(status) = committed {
            match &version {
                Ok(Some(v)) => log::info!("Update check: version {v} is available"),
                Ok(None) => log::info!("Update check: up to date"),
                Err(e) => log::warn!("Update check failed: {e}"),
            }
            break status;
        }
        log::debug!("The update channel changed during the check: checking again");
    };
    let _ = app.emit("update-status", &status);
    status
}

/// The update on offer, if any: from `tauri.conf.json`'s endpoint (the latest release), or with
/// `prerelease` from the newest release's `config::UPDATE_MANIFEST`.
async fn look(
    app: &AppHandle,
    prerelease: bool,
    timeout: Duration,
) -> Result<Option<Update>, String> {
    let updater = if prerelease {
        let manifest = newest_manifest(timeout).await?;
        log::debug!("Pre-release channel: reading {manifest}");
        let url = url::Url::parse(&manifest).map_err(|e| e.to_string())?;
        if url.scheme() != "https" {
            return Err("The update manifest URL must use https://".into());
        }
        app.updater_builder()
            .endpoints(vec![url])
            .and_then(|b| b.build())
            .map_err(|e| e.to_string())?
    } else {
        app.updater().map_err(|e| e.to_string())?
    };
    updater.check().await.map_err(|e| e.to_string())
}

type Semver = (u64, u64, u64, bool, Vec<PreId>);

/// Parses a `vX.Y.Z[-pre]` tag for ordering prerelease channel releases so a stable patch released
/// after a higher beta doesn't hide the beta.
fn parse_semver(tag: &str) -> Option<Semver> {
    let tag = tag.strip_prefix('v').unwrap_or(tag);
    let (core, pre) = match tag.split_once('-') {
        Some((c, p)) => (c, Some(p)),
        None => (tag, None),
    };
    let mut nums = core.split('.');
    let major = nums.next()?.parse().ok()?;
    let minor = nums.next()?.parse().ok()?;
    let patch = nums.next()?.parse().ok()?;
    if nums.next().is_some() {
        return None;
    }
    let pre_ids = match pre {
        None => Vec::new(),
        Some(p) => p
            .split('.')
            .map(|part| match part.parse::<u64>() {
                Ok(n) => PreId::Num(n),
                Err(_) => PreId::Text(part.to_string()),
            })
            .collect(),
    };
    // `is_stable` (`pre.is_none()`) sorts higher than any prerelease of the same X.Y.Z.
    Some((major, minor, patch, pre.is_none(), pre_ids))
}

#[derive(Debug, Clone, PartialEq, Eq, PartialOrd, Ord)]
enum PreId {
    Num(u64),
    Text(String),
}

/// The `config::UPDATE_MANIFEST` of the highest-version published release in a
/// `GET /repos/{repo}/releases` answer, pre-release or not (falling back to newest-first order
/// when release tags aren't semver).
fn pick_manifest(status: u16, body: &str) -> Result<String, String> {
    let candidates: Vec<(Option<Semver>, String)> =
        github::read_releases(status, body, config::APP_REPO)?
            .into_iter()
            .filter(|r| !r.draft)
            .filter_map(|r| {
                let version = parse_semver(&r.tag_name);
                let url = r
                    .assets
                    .into_iter()
                    .find(|a| a.name == config::UPDATE_MANIFEST)?
                    .browser_download_url;
                Some((version, url))
            })
            .collect();
    if candidates.is_empty() {
        return Err("No release has an update to offer yet".to_string());
    }
    // Prefer highest semver among tagged releases; otherwise keep GitHub's newest-first pick.
    if let Some((_, url)) = candidates
        .iter()
        .filter(|(v, _)| v.is_some())
        .max_by(|(a, _), (b, _)| a.cmp(b))
    {
        return Ok(url.clone());
    }
    Ok(candidates.into_iter().next().unwrap().1)
}

/// The newest release's `config::UPDATE_MANIFEST` URL, asked of GitHub.
async fn newest_manifest(timeout: Duration) -> Result<String, String> {
    let url = github::releases_url(config::APP_REPO, config::UPDATE_RELEASES_SEARCHED)?;
    let (status, body) = github::get(url, timeout).await?;
    pick_manifest(status, &body)
}

/// Downloads the update the last check found, checks its signature and runs the installer, which
/// ends the tool and starts the new version. Only returns when that didn't work.
pub async fn install(app: &AppHandle) -> Result<(), String> {
    let updates = app.state::<Updates>();
    let _busy = updates
        .begin()
        .ok_or("An update check or install is already running")?;
    let update = updates
        .state
        .lock()
        .unwrap()
        .update
        .clone()
        .ok_or("There's no update to install: check for updates first")?;
    log::info!("Installing version {}", update.version);
    update
        .download_and_install(|_, _| {}, || {})
        .await
        .map_err(|e| {
            log::error!("Couldn't install version {}: {e}", update.version);
            format!("Couldn't install the update: {e}")
        })?;
    // Windows' installer ends the tool; elsewhere the new version needs a start.
    app.restart();
}

/// Checks at startup and then every `UPDATE_CHECK_SECS`, read from the settings each time, while
/// the host has the automatic checks on.
pub fn start(app: AppHandle) {
    tauri::async_runtime::spawn(async move {
        loop {
            let settings = app.state::<Store>().get();
            let interval = settings.secs(&config::UPDATE_CHECK_SECS);
            let last = app.state::<Updates>().state.lock().unwrap().last_check;
            if settings.auto_update_check_on() && due(last, Instant::now(), interval) {
                check(&app).await;
            }
            tokio::time::sleep(Duration::from_secs(config::UPDATE_TICK_SECS)).await;
        }
    });
}

#[cfg(test)]
mod tests {
    use super::*;

    fn status(available: Option<&str>) -> UpdateStatus {
        UpdateStatus {
            available: available.map(String::from),
            checked_at: Some("then".into()),
            error: None,
        }
    }

    #[test]
    fn a_found_update_replaces_the_old_status() {
        let after = after_check(&status(None), Ok(Some("0.3.0".into())), "now".into());
        assert_eq!(
            after,
            UpdateStatus {
                available: Some("0.3.0".into()),
                checked_at: Some("now".into()),
                error: None
            }
        );
    }

    #[test]
    fn an_up_to_date_check_clears_the_update_and_the_error() {
        let before = UpdateStatus {
            error: Some("offline".into()),
            ..status(Some("0.2.0"))
        };
        let after = after_check(&before, Ok(None), "now".into());
        assert_eq!(after.available, None);
        assert_eq!(after.error, None);
    }

    #[test]
    fn a_failed_check_keeps_the_update_found_before() {
        let after = after_check(&status(Some("0.3.0")), Err("offline".into()), "now".into());
        assert_eq!(after.available.as_deref(), Some("0.3.0"));
        assert_eq!(after.error.as_deref(), Some("offline"));
        assert_eq!(after.checked_at.as_deref(), Some("now"));
    }

    #[test]
    fn a_check_is_due_at_the_start_and_once_the_interval_has_passed() {
        let start = Instant::now();
        let interval = Duration::from_secs(config::UPDATE_CHECK_SECS.default);
        assert!(due(None, start, interval));
        assert!(!due(Some(start), start, interval));
        assert!(!due(
            Some(start),
            start + interval - Duration::from_secs(1),
            interval
        ));
        assert!(due(Some(start), start + interval, interval));
    }

    #[test]
    fn the_prerelease_channel_reads_the_newest_release_with_a_manifest() {
        let body = serde_json::json!([
            { "draft": true, "assets": [{ "name": "latest.json", "browser_download_url": "https://x/draft/latest.json" }] },
            // Still being built: no manifest yet.
            { "assets": [] },
            { "prerelease": true, "assets": [
                { "name": "genjiball-host-tool_1.1.0-beta.1_x64-setup.exe", "browser_download_url": "https://x/setup.exe" },
                { "name": "latest.json", "browser_download_url": "https://x/v1.1.0-beta.1/latest.json" }
            ] },
            { "assets": [{ "name": "latest.json", "browser_download_url": "https://x/v1.0.0/latest.json" }] }
        ])
        .to_string();
        assert_eq!(
            pick_manifest(200, &body),
            Ok("https://x/v1.1.0-beta.1/latest.json".into())
        );
        assert!(pick_manifest(200, "[]").is_err());
        assert!(pick_manifest(403, "")
            .unwrap_err()
            .contains("limiting requests"));
    }

    #[test]
    fn the_prerelease_channel_picks_highest_semver_over_newer_patch() {
        let body = serde_json::json!([
            { "tag_name": "v1.4.1", "prerelease": false, "assets": [
                { "name": "latest.json", "browser_download_url": "https://x/v1.4.1/latest.json" }
            ] },
            { "tag_name": "v1.5.0-beta.1", "prerelease": true, "assets": [
                { "name": "latest.json", "browser_download_url": "https://x/v1.5.0-beta.1/latest.json" }
            ] }
        ])
        .to_string();
        assert_eq!(
            pick_manifest(200, &body),
            Ok("https://x/v1.5.0-beta.1/latest.json".into())
        );
    }

    #[test]
    fn only_one_check_or_install_runs_at_a_time() {
        let updates = Updates::default();
        let first = updates.begin();
        assert!(first.is_some());
        // Turned down without letting go of the first one's hold.
        assert!(updates.begin().is_none());
        assert!(updates.begin().is_none());
        drop(first);
        assert!(updates.begin().is_some());
    }

    #[test]
    fn another_channel_drops_the_update_the_old_one_offered() {
        let updates = Updates::default();
        {
            let mut s = updates.state.lock().unwrap();
            s.status = status(Some("1.1.0-beta.1"));
            s.last_check = Some(Instant::now());
        }
        let after = updates.switched();
        assert_eq!(after, UpdateStatus::default());
        assert_eq!(updates.status(), UpdateStatus::default());
        // The loop checks the new channel at its next tick.
        let s = updates.state.lock().unwrap();
        assert_eq!(s.last_check, None);
        assert_eq!(s.switches, 1);
    }
}
