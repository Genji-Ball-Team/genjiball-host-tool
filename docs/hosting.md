# Hosting a ranked lobby

For hosts of Genji Ball Ranked. You run the host tool next to Overwatch; it uploads your ranked matches by itself.

## Set up (once)

1. **Install the tool.** Download the `.exe` from the [Releases page](https://github.com/Genji-Ball-Team/genjiball-host-tool/releases) and run it. Windows will warn about an unknown app (the installer isn't code-signed): click "More info", then "Run anyway".
2. **Get a host token.** Ask a ranked.genjiball.us admin for one. Admins make them at <https://ranked.genjiball.us/admin>. The token is like a password for your uploads: don't share it.
3. **Paste the token.** The first time, Home shows a short setup: **Add token** opens **Settings → Account**. Paste it into the "Host token" box and click "Check and save". The tool checks it with the server and keeps it on your PC, encrypted for your Windows account. Once it's accepted you'll see your host name.
4. **Pick your region**, EU or NA, under **Settings → Game**. Ranked keeps the two apart, so pick the one you're about to host in. If you host in the other region another night, switch it first. Home shows the region you upload as.
5. **Turn on the Workshop log file in Overwatch.** Overwatch only writes the log the tool reads if **Enable Workshop Inspector Log File** is on (Options, Gameplay, General). Without it, nothing is uploaded.
6. **Check the log folder** under **Settings → Game**. The tool looks in `Documents\Overwatch\Workshop` and says "Found automatically". If it says the folder isn't there yet, that's normal until Overwatch has written its first log. If your Documents folder is somewhere else, or the logs go elsewhere, click "Choose folder..." and pick it.

The tool updates itself: when a new version is out, a notification in the corner offers "Install and restart" ("Later" hides it until the next version; **Settings → Updates** has "Check for updates"). Under **Settings → Updates** you can stop it looking by itself, or switch to the **Pre-release** channel if an admin asks you to try a test version.

## The window

The sidebar has five views: **Home**, **Match**, **Uploads**, **Tourneys** and **Settings** (Ctrl+1 to Ctrl+5). A red dot on one means something there needs you. **Home** shows whether uploads are going, your host name, region and data center, the newest log, anything that's wrong with a button to fix it, **Copy ranked code** (or Ctrl+Shift+C from any view), the AFK and live lobby switches, and your last upload. The title bar shows the same state in short, and **AFK** while it's on. The status dot pulses while a ranked match is being played.

You can close the window afterwards: the tool keeps uploading from the tray (next to the clock). Quit it from the tray icon's menu.

## Every time you host

1. Open the tool. On Home, check the region is the one you're hosting in and nothing is listed as wrong.
2. Click **Copy ranked code** on Home. The tool builds the code for the latest ranked version of Genji Ball and copies it. The top 10 players of your region are tagged with their place and rating, and everyone else with their rank tier. The tags are as new as the code, so copy a fresh one each time you host.
   The code also puts the lobby on your region's data center: **Netherlands** for EU and **USA - Central** for NA. Pick another one for each region under **Settings → Game → Data center**, or "Best available" to let the game pick the best ping for you.
3. In Overwatch, create a new custom game, open Settings and import the code with the "Import / paste settings" button (top right), as in the [Genji Ball setup steps](https://github.com/Genji-Ball-Team/GenjiBall-CE#readme). Importing on top of an existing custom game can fail. Start the lobby as usual and host the game.
4. Play. Ranked matches are uploaded when they end. If you move to spectator, close the lobby or Overwatch crashes mid-match, the tool uploads what's in the log once it stops growing.

Only matches played after you first saved a token for a server are uploaded to that server.

## Hosting a tourney lobby

An admin assigns hosts to tourney lobbies. Yours are in the **Tourneys** view: the tourney's name, the lobby (like "Lobby 1/2"), its region, when it starts in your time with a countdown, and how many rounds it lasts. If you aren't assigned to any, it says so. The tool checks with the server every few minutes; "Check again" checks now.

The tool shows a Windows notification when a lobby's code becomes available, shortly before it starts, and when its screenshot is due.

1. **Copy the code.** About an hour before the start, **Copy tourney code** works. It's the ranked code with the lobby's tourney rule turned on: the tourney's name and lobby on the HUD, its round limit, the rank tags of the tourney's region, and that region's data center. The tool shows what it put in. Before the code is available, the button says when it will be.
2. **Import it** into a new custom game as usual, then set **00 - Preset** to **Tournament** in the Workshop settings. Any other preset makes the match unranked.
3. **Play.** The match lasts the round limit, then the game shows the **final standings** for 30 seconds. **Take a screenshot** of them (Overwatch's screenshot key, or any capture tool).
4. **Upload the screenshot.** Once the match is uploaded, the lobby asks for it. The tool offers the newest picture in your Overwatch screenshots folder and updates the offer when you take a new one. You can also click "Choose image…", drop an image on the window, or paste one (Ctrl+V). Check the preview, then click **Upload**. Until an admin has verified it you can replace or delete it.

**Region.** A tourney is played in its region, whatever yours is. If a lobby is in the other region, the tool warns you, and uploads that lobby's match as the tourney's region anyway; your other matches still go as the region you picked.

**Screenshots folder.** The tool looks in `Documents\Overwatch\ScreenShots\Overwatch`. If your screenshots go elsewhere, choose that folder under Tourneys → Screenshots folder.

In the upload list, a tourney match says "Tourney match" with its lobby.

## Your lobby on the site

While you host a ranked match, the tool lists your lobby on ranked.genjiball.us, under your region, with the players in it (their in-game names), so players can find it. It's also shown in the Discord server. While your **AFK** is on, you're left off the list. The **Live lobby** switch on Home turns it off or on, and says whether it's listed right now. Give it a name (optional, shown next to your host name) under **Settings → Lobby**.

It's taken off the list when the match ends, when the log stops growing (you closed the lobby or Overwatch closed), and when you quit the tool. If the tool can't tell the server (you went offline, say), the site drops it by itself after a few minutes. A match the game marks UNRANKED isn't listed.

## Going AFK

If you have to step away but want to keep the lobby going, turn on the **AFK** switch on Home. You keep your slot, and your rating doesn't change in rounds that start while AFK is on: the server leaves you out of them, as if you had left. Other players still count, and are rated on their order without you.

- A round already under way when you switch it on still counts for you. AFK starts with the next round.
- AFK stays on across matches, and when you restart the tool, until you switch it off. While it's on, a red edge runs round the window and the title bar says **AFK**.
- The AFK rounds go up with the match's upload. The tool shows which rounds of the latest match weren't rated for you so far.

### Sitting out in the game

In a ranked lobby you play the first round, then sit out: you stay in your slot, dead, and the lobby plays on without you. **Crouch + Interact** in the game plays again from the next round, and sits out again. The tool reads this from the match log and turns AFK on while you sit out. It turns AFK off when you play again, the match ends, you leave the lobby or move to spectator, or your next game starts. If the match stops without ending (you closed the lobby or Overwatch), AFK stays on until your next game starts or you switch it off, but no more rounds count as AFK. Only your own sit-out counts: while you're in spectator, another player can sit out as the game's host, and that doesn't turn your AFK on. Home and the overlay say when AFK is on because you sit out. While you sit out, your name is left off the lobby's player list on ranked.genjiball.us, as with AFK.

The switch still works by hand. Turn AFK on yourself and it stays on until you switch it off, whatever happens in the game. Switch it off while you sit out and it stays off until you next start sitting out. A tool too old to read the sit-out loses nothing: you're not in the rounds you sit out, so they don't count for you anyway, and you can still switch AFK by hand.

## The overlay (experimental)

Settings → **Overlay** puts the tool's status, the lobby's ranks and the match over the game, in its own see-through window. It's off until you switch it on.

- **It never touches the game.** It's a separate window that Windows draws over Overwatch: it lets every click through and never takes the focus. It reads your Workshop logs and the ranked site, like the rest of the tool, and nothing of the game's.
- Play in **borderless windowed** (or windowed). Exclusive fullscreen hides every other window, the overlay too.
- Pick the widgets you want: logging and upload status, AFK, how many files the match is split over, how old your ranked code is, the lobby with each player's tier and rating, eliminations, standings, the kill feed with the deflects that led to each kill, the last round's result, the match summary with each player's rating change once the server has rated it, your session, and a tourney panel that reminds you to take the verify screenshot.
- **Edit layout** (or its hotkey, Ctrl+Alt+L) lets you drag the widgets anywhere; **Done** keeps them there, at any resolution.
- Hotkeys, each one changeable: **Ctrl+Alt+O** shows or hides the overlay, **Ctrl+Alt+L** edits the layout, **Ctrl+Alt+A** turns AFK on or off. Windows hands them to the tool before the game sees them, so they need Ctrl, Alt or the Windows key: pick keys you don't use in Overwatch.
- **Stream page for OBS**: the same widgets, with their own choice, as a page on your PC. In OBS add a Browser source with the address Settings shows (`http://127.0.0.1:47623/`) and your canvas's size. It works with exclusive fullscreen, since nothing is drawn over the game, and only your PC can open it. With the round result and match summary widgets on, it shows each round's and match's winner large for a few seconds.

## The upload list

In the **Uploads** view each log file is listed with the players in it and what happened to it.

| It says                                                             | What it means                                                                                                                                                                                           |
| ------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Being played: uploaded when the match ends or the log stops growing | The game is still writing this file                                                                                                                                                                     |
| Waiting to upload                                                   | Ready, will go in the next moments                                                                                                                                                                      |
| Upload failed: ... Retrying automatically                           | No connection or the server had a problem. It tries again by itself; "Retry now" tries at once                                                                                                          |
| Accepted                                                            | The match is stored and counts. "View on the site" opens its page                                                                                                                                       |
| Waiting for an admin                                                | An admin has to check it before it counts. Either you're an untrusted host (every match waits; ask an admin to make you trusted) or the match has something odd, such as two players with the same name |
| Rejected: ...                                                       | The server didn't take the match; the reason is shown                                                                                                                                                   |
| Voided by an admin                                                  | An admin removed it from the ratings                                                                                                                                                                    |
| Already uploaded                                                    | The server already has this match, nothing more to do                                                                                                                                                   |
| No match in it                                                      | The file has no ranked match (for example a different game mode)                                                                                                                                        |

The status can change later: an admin may accept, reject or void a match after you uploaded it. The tool asks the server every couple of minutes; "Check again" next to your host token (Settings → Account) asks straight away.

## Watching a match

The **Match** view shows the match in your newest log while you play, laid out like its page on the site: the map, the players, the round in progress (who's still in, who's out and who got them), round wins and kills so far, and a grid of every finished round. "Show match" on a file in the upload list shows the same for that file.

It also says, before you upload, whether the match will count the way the server reads it: **Won't count** with the reasons the game logged (a bot, the wrong map or preset, add-ons on) or no rated round, and **two players with the same name**, which sends it to an admin. Ratings aren't shown: only the server works them out, from every host's matches. Once a match is accepted, "View on the site" shows them.

## The line above the list

At the top of the Uploads view. Home lists the same problems, each with a button to the place that fixes it.

| It says                                       | What to do                                                                                                                                 |
| --------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| Watching for ranked matches                   | Nothing, all good                                                                                                                          |
| Watching. N ranked logs to upload             | They're on their way                                                                                                                       |
| Paused: there's no host token for this server | Paste a token                                                                                                                              |
| Paused: the server doesn't know this token    | Check you pasted all of it, or ask an admin for a new one                                                                                  |
| Paused: this token was revoked                | Ask an admin for a new one                                                                                                                 |
| Paused: you have no home region yet           | Pick your region                                                                                                                           |
| Paused until the settings file is fixed       | The tool couldn't read `settings.json`, or it holds a value the tool won't take. Change a setting in the window, or fix or delete the file |
| Can't read the log folder: ...                | Check the folder exists and your Windows account can open it, or choose another                                                            |
| Waiting for the Workshop log folder           | Choose the log folder, or turn on the log file in Overwatch and play a game                                                                |

If something else is wrong, ask in the [Discord](https://discord.gg/sv9VVjh5pT).

## Reporting a problem

Under **Settings → Advanced → Debug**:

- **Export diagnostics...** saves one file (offered in your Downloads folder) to attach to a bug report or send to an admin. It holds the tool's version, its settings, what it uploaded, its recent log and the names of the files in your Workshop log folder (not the logs themselves). It never holds your host token.
- If the problem is hard to catch, set **Log level** to **debug** first, make it happen again, then export. Set it back to **info** afterwards.
- **Open log folder** shows the tool's own log files, if you'd rather look yourself.
- **Dry run** stops uploads without stopping the tool: ranked logs are picked as usual, but nothing is sent. Use it to check what the tool would upload. Turn it off when you're done: the logs it held back are uploaded then.
- **Debug panel** lists the logs waiting to upload, the latest uploads (and dry runs) with what was sent and what the server answered, and the last events in your newest log. "Show match" shows an upload's matches as the server reads them.

Under **Settings → Advanced → Ranked code release** you can build the ranked code on an older Genji Ball release by its tag (like `1.3.2R`). Leave it empty unless an admin asks: empty always uses the latest ranked release.
