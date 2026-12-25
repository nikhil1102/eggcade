# Pan Rumble — original spec

> The collection is now called Eggcade. This describes its first game, Pan Rumble, and the shared connection and controller behaviour. The four games added later are specified in `docs/superpowers/specs/2026-12-12-party-pack-design.md`.

A party game for 2–12 friends in one room. A TV or laptop shows the arena; every phone becomes a tilt controller. No app install, no accounts.

## The game
- Each player is an egg on a hot frying pan, seen from above.
- **Tilt** the phone to roll. **Tap anywhere** (or flick the phone) to **dash**, with a 1.2 s cooldown.
- Bump the other eggs off the edge of the pan. The last egg left wins the round.
- After 20 s the pan starts shrinking, so rounds can't stall.
- The first player to win 3 rounds wins the match. Then: rematch, or back to the lobby.

## How it connects
- The host screen opens `host.html` and shows a 4-letter room code and a QR code.
- Phones scan the QR code and open `play.html?room=CODE`.
- Devices use PeerJS signaling to establish WebRTC data channels. Connections can be direct or relayed. The host runs the game in either case.
- Inputs travel at about 30 Hz on an unordered channel. The host ignores older sequence numbers. Events and fallback inputs use a reliable channel.
- The host runs physics at a fixed 60 Hz step, so play is fair at any screen refresh rate. The host is the only authority.
- `?local=1` uses BroadcastChannel so the game can be tested in browser tabs on one machine.

## Must be served over HTTPS
iOS only shares motion data with HTTPS pages, and only after the player taps a permission button. Deploy the folder to any static HTTPS host (Netlify Drop, GitHub Pages, Vercel). There's no server code.

## Edge cases covered
| Case | Behaviour |
|---|---|
| iOS motion permission | A big "Enable tilt" button calls `requestPermission()` on tap |
| Permission denied / no sensor / laptop | Falls back to an on-screen thumb joystick automatically |
| Page opened over plain HTTP | Warns and uses the joystick |
| Phone held at a different angle | Neutral tilt is captured at Ready, with a "Recalibrate" button; dead-zone 3°, full speed at 25° |
| Phone rotated to landscape | Axes are remapped with `screen.orientation.angle` |
| Screen dims or locks | Wake Lock on phones and the host, re-acquired when the tab comes back |
| Phone refreshes or drops Wi-Fi | Same-tab rejoin restores the egg when tab storage is available. A dropped egg stops steering and cannot earn points. A round that loses its minimum roster pauses for 30 s, then returns to the lobby. Lost seats expire after 60 s in the lobby or on the results screen. |
| Input packets stop arriving | After 250 ms with no input the egg coasts to a stop and nothing is replayed |
| Host tab hidden or host leaves | A hidden screen pauses play. Phones retry a lost connection. Closing or reloading the host ends the match. |
| Late joiner mid-round | Joins the lobby list and plays from the next round |
| 9th player | Told the room is full |
| Empty or duplicate names | Auto-named ("Egg 3"); duplicates get a number |
| Wrong or expired room code | Clear message and a field to retype the code |
| Sound blocked until a tap | Audio starts on the first tap; a mute toggle is shared |
| Vibration | Used on Android when you're hit or knocked out; iOS has no web vibration |
| Reduced-motion setting | Screen shake and particles are switched off |

## Design
- The host screen is a warm kitchen: a cast-iron pan on a stove ring, and eggs tinted in each player's colour with faces that react (calm, dashing, scared at the edge, cracked when out).
- The phone controller is one full-screen colour matching the player's egg, so nobody has to look down. The whole screen is the dash button. A ring shows the cooldown.
- All sounds are synthesised in the browser (sizzle, bonk, crack, win jingle), so there are no asset downloads.
