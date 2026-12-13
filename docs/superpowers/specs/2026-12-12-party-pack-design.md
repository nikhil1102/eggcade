# Yolk Rumble party pack — design

Status: approved and built on 2026-12-12. Game choices and build approach are Claude's calls; the owner said "build the one which will be fun to play".

## Intent
Yolk Rumble is one game today. The owner wants a set of real-time games to play with friends in one room: TV or laptop as the screen, phones as controllers (tilt, joystick, and other motion), and a faster way to join by scanning a QR code.

## Goals
- Five games selectable from the lobby: the existing Pan Rumble plus Butter Ball, Hot Pepper, Crumb Grab, Shake Sprint.
- A Shuffle mode that plays a different game each round of a match.
- A "Scan QR code" button on the phone join page.
- Works on a TV with no install beyond opening a web page.
- Everything that works today keeps working: reconnect, bots, joystick fallback, `?local=1` testing, reduced motion.

## Non-goals
- Online play with friends in other houses (same room only, as today).
- Accounts, saved stats, app-store apps.
- New art assets or sound files; drawing and sound stay generated in code.

## Anti-goals
- A game that needs players to look down at the phone during play.
- A game where a knocked-out player waits more than about 30 seconds.
- Any server code. It stays a static folder.

## The games
All use the existing egg avatar, colours, and 60 Hz host-side physics.

| Game | Rules | Win | Players | Phone |
|---|---|---|---|---|
| Pan Rumble | Unchanged | Last egg on the pan; first to N rounds | 2–8 | tilt/stick + dash |
| Butter Ball | Rectangular walled griddle, two teams auto-balanced by join order, one butter block (light, low friction), goals at each end. Kick-off reset after each goal. 2-minute cap, then next goal wins. | First team to 3 goals; each member of the winning team gets the round | 2–8 | tilt/stick + dash |
| Hot Pepper | Round walled pan. One random egg holds the pepper with a hidden-ish fuse (12–20 s, shown as a ring that speeds up). Bumping passes it, with a 0.6 s no-pass-back guard. When the fuse ends the holder is out, and a new fuse starts on a random survivor. Holder moves 8% faster. | Last egg left | 3–8 (bots fill to 3) | tilt/stick + dash |
| Crumb Grab | Round walled pan, 60 s. Crumbs spawn continuously; golden crumb worth 5 every ~10 s. A hard bump (the existing hit threshold) makes the victim drop up to 3 crumbs. | Most crumbs; ties share the round | 2–8 | tilt/stick + dash |
| Shake Sprint | Straight lanes, about 15 s. Phone reports shake energy (devicemotion acceleration magnitude, smoothed) at 30 Hz; speed follows energy with a cap so stronger phones do not win automatically. Fallback: tap-mash, tuned so a fast tapper matches a good shaker. | First across the line | 2–8 | shake or tap |

Match structure: unchanged "first to N round wins". In Shuffle, each round picks a game not played in the previous round.

## Rules settled after review (Claude's calls)
- **Hot Pepper pacing:** fuse is 6–10 s while 5 or more eggs survive, 10–16 s at 4 or fewer. While 6 or more survive, two peppers are in play at once. This keeps the first egg out waiting under about 45 s at 8 players; the 30-second anti-goal is relaxed to 45 s for this game only.
- **Several winners at once:** a round can have more than one winner (a Butter Ball team, a Crumb Grab tie). Each gets one round win. If several players reach N on the same round they are co-champions; no tiebreak round. The phone state carries a list of winners rather than one name.
- **Butter Ball teams:** re-drawn at random every round, so individual scores diverge over a match. With an odd count, a temporary bot fills the smaller team.
- **Temporary bots:** a bot added by the game to meet a minimum (Hot Pepper needs 3, Butter Ball needs even teams) is marked temporary, cannot score toward the match, and is removed when the round ends. Shuffle never skips a game.
- **Phone host controls add to today's behaviour:** every phone keeps Start, and all-ready auto-start stays. The first connected player additionally gets "pick game" and "add bot" on their phone, always (not only on TV browsers). If that player drops, the controls pass to the longest-connected player.

## Phone controller
- The host tells each phone the current game's control scheme: `roll` (today's tilt/stick + dash) or `shake`.
- `roll` is unchanged, plus a team colour and label in Butter Ball.
- `shake` shows a big SHAKE prompt and a speed meter; the whole screen is a tap target for the fallback.
- Haptics and status text come from the game through the existing message types plus a free-text `big`/`status` pair from the host, so new games do not need phone-side rule code.

## QR scanner
- `play.html` join screen gets a primary "Scan QR code" button above the name and code fields.
- Opens the rear camera (`getUserMedia`, `facingMode: environment`), decodes frames with the native `BarcodeDetector` where present, otherwise a bundled `vendor/jsQR.js` (iOS Safari has no native detector).
- On a code that parses as a join link or a 4-letter room code: fill the room field, stop the camera, and join if a name is saved; otherwise focus the name field.
- Camera denied, missing, or not HTTPS: a plain message and the typed code still works.
- The TV's QR code still opens `play.html?room=CODE` for anyone using the normal camera app.

## Playing on a TV
Documented in the README, easiest first:
1. Laptop to TV with an HDMI cable, or AirPlay / Chromecast tab mirroring. Recommended: no input lag that matters, and the laptop keyboard is there for Start.
2. The TV's own browser (Fire TV Silk, Android TV, Samsung, LG). Works only if the browser supports WebRTC; the lobby must be fully drivable from a phone, so the first player to join gets host controls (pick game, add bot, start) on their phone.
Both need the folder hosted on HTTPS (Netlify Drop, as in the README today).

## Approaches considered
1. **Shared core plus one module per game (chosen).** Split `js/host.js` into a core (room, players, lobby, phases, shared egg physics, camera, particles) and `js/games/*.js`, each exporting a small interface: `setup`, `step`, `draw`, `controls`, `isOver`, `results`, `botBrain`. Costs a refactor of working code first; after that each game is 100–200 lines and cannot break the others.
2. **Add modes inside the existing `host.js`.** Fastest for one game, but rules, physics and drawing are already interleaved there; five games of `if (mode === ...)` would be hard to tune or fix.
3. **A separate page per game.** Simple isolation, but phones would have to reconnect on every game change, which breaks Shuffle and the "stay in the room all night" feel.

## Constraints
- Static files only, no build step, ES modules, vendored libraries (no CDN at play time).
- Host is the only authority; phones send inputs and receive state.
- iOS: motion and camera both need HTTPS and a tap.

## Left to the builder
- Exact tuning numbers (butter mass, fuse lengths, crumb spawn rate, shake cap).
- Bot behaviour per game, as long as bots are beatable and never stall a round.
- Visual detail of each arena within the existing kitchen look.
- Whether tests are plain browser pages or a small script, as long as each game's rules have automated checks runnable with `?local=1`.

## Changed while building
- Butter Ball: a round is first team to 2 goals with a 60 s cap, then 20 s of "next goal wins", then a draw. Three goals with a 2-minute cap made matches too long. Butter pinned against a wall squirts back into play.
- Crumb Grab: rounds are 45 s, not 60 s.
- Shake Sprint: a keyboard and tap fallback exists on every device.
- No automated test files were added; each game was run to match end with bots through the `window.__game` hook in `js/host.js`.

## Added later the same day
- **Shake Sprint switched off.** Shaking did not register on the owner's iPhone. The file stays; it is only removed from `ORDER` in `js/games/index.js`. `motion.html` is a standalone sensor check for diagnosing this.
- **Tomato Tennis** (`js/games/tennis.js`), requested by the owner as a stand-up swing game. Two teams, hitters in rotation, eggs run to the ball automatically. A swing inside the timing window returns the ball; timing quality aims it away from the next receiver, swing strength sets speed, hard swings with poor timing go out, weak mistimed ones hit the net. Each hit speeds the rally up. First team to 5 points takes the round.
  - Input: motion swing detected on the phone at the peak of a movement burst, or a tap (top half hard, bottom half soft when the phone has no motion). Keyboard: space, shift+space for a hard hit.
  - Fairness: one swing per 380 ms on the phone; a swing far too early locks the receiver out for 0.7 s; each player's steady timing lag (TV delay, network) is learned and mostly removed; serves auto-fire after 6 s (1.5 s if the server has dropped); dropped players are skipped in the rotation.
