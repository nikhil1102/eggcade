# Eggcade

**Turn any TV into a party arcade. Every phone is a controller.**

Open one link on the big screen, scan the code, and up to 8 phones become motion controllers. There is nothing to install, no accounts, no console, and it's free.

**[Play it now](https://nikhil1102.github.io/eggcade/)** on the biggest screen you have.

![Eggcade in play with one player's phone beside the big screen: friends join the lobby, Party Mode deals five games, then Pan Rumble, Tomato Tennis, Hot Pepper, Crumb Grab and the scoreboard](docs/screenshots/demo.webp)

**Playing alone?** Open any game cover and select **Practice with bots**. All eight games work on one screen without creating a room. Use the joystick, arrow keys or WASD to move. Tap the action button or press Space to dash, swing or lock your throw. Practice tennis goes to three points and you serve first. **Try a solo round** goes straight to Chef’s Looking. Hold the button or Space to run and release when the chef turns around.

## Why people like it

- **You swing your phone like a racket.** Tomato Tennis reads a real swing, so people stand up to play.
- **Every phone is a secret screen.** In Rotten Egg, one player's phone quietly tells them they're the rotten one. The TV never gives it away.
- **Quick setup.** Scan the code, type a name, go. Nobody downloads an app.
- **Never short of players.** Bots fill the empty seats and give them up when a real person joins.
- **One champion for the night.** Party Mode deals a run of different games and keeps score between them.
- **3D arenas, music and sound.** Every game has its own place: a hot pan on the hob, a dustbin lid in the alley, a barbecue, a picnic plate. The music is soft and follows the round, and phones make their own sounds.
- **Static hosting.** Serve the game over HTTPS. You don’t need to run a game server. Players need internet access to connect.

## The games

| Game | How it plays | Phone |
|---|---|---|
| Pan Rumble | Bump the other eggs off the hot pan. Last egg standing wins. | Tilt to roll, tap to dash |
| Tomato Tennis | Two teams rally a tomato over the net. Your egg runs to the ball; you swing when it says SWING! First team to 5 points. | Swing the phone, or tap |
| Rotten Egg | Your phone tells you in secret if you are fresh or rotten. Rotten eggs bump the others to spoil them, and spoiled eggs join in. Fresh eggs win if one lasts until the clock runs out. | Tilt to roll, and keep your screen to yourself |
| Chef's Looking | Race across the counter while the chef's back is turned. When the chef looks, anyone still moving goes back to the start. | Tilt to run, hold flat to freeze |
| Egg Curling | Take turns sliding your egg toward the plate and knocking the others off it. Closest to the middle wins. | Swing to aim, swing again for power |
| Butter Ball | Two teams knock the butter into the other goal. First to two goals wins. If overtime ends level, the team that pushed the butter into the other half wins. A dead center finish is a draw. | Tilt to roll, tap to dash |
| Hot Pepper | Bump someone to pass a burning pepper. Four or more eggs start with two peppers. Holding one when it pops puts you out. | Tilt to roll, tap to dash |
| Crumb Grab | Grab the most crumbs in 45 seconds. Bump the others to make them spill. | Tilt to roll, tap to dash |

### Night Heist

A separate game with no eggs in it. Open [Night Heist](https://nikhil1102.github.io/eggcade/heist.html) on the TV and scan the code. The screen is a dark 3D museum and every phone, up to 8, is a torch. Point it at the raccoons and keep the light on one to catch it before it leaves with a treasure. Press and hold for a narrow beam that catches faster. A night lasts 90 seconds. It needs a browser with WebGL 2 on the big screen; phones can aim by motion or by finger.

![Night Heist: eight coloured torch beams cross a dark museum with a dinosaur skeleton, paintings and a raccoon](docs/screenshots/night-heist.jpg)

Pick **Party Mode**, the default, for a night with one champion. It plays 3, 5 or 8 different games, every place scores points and the last game counts double.

Two optional twists are in the lobby under **Extras**, and both are off until you turn them on. In Party Mode, **Secret missions** gives each phone a private job for the next game, worth bonus points. **Revenge** lets players who are knocked out throw food at the ones still playing.

Pick **Shuffle** to cycle through the full lineup in random order before repeating a game. A match is first to 3 round wins (first to 2 with six or more players); a button in the lobby changes that.

| | |
|---|---|
| ![Pan Rumble: two scared eggs at the glowing edge of a flat pan, with three fried eggs in the flames where others fell](docs/screenshots/pan-rumble.jpg) **Pan Rumble** | ![Tomato Tennis: the tomato drops towards a player waiting to swing](docs/screenshots/tomato-tennis.jpg) **Tomato Tennis** |
| ![Rotten Egg: the TV says to check your phone, and shows what fresh and rotten eggs have to do](docs/screenshots/rotten-egg.jpg) **Rotten Egg** | ![Chef's Looking: the chef has turned round and sent a moving egg back to the start](docs/screenshots/chefs-looking.jpg) **Chef's Looking** |
| ![Egg Curling: three eggs thrown at the target and three waiting](docs/screenshots/egg-curling.jpg) **Egg Curling** | ![Butter Ball: two teams chasing the butter](docs/screenshots/butter-ball.jpg) **Butter Ball** |
| ![Hot Pepper: two eggs holding burning peppers on a barbecue](docs/screenshots/hot-pepper.jpg) **Hot Pepper** | ![Crumb Grab: eggs racing for crumbs on a picnic plate](docs/screenshots/crumb-grab.jpg) **Crumb Grab** |

**Party Mode** keeps score between games and ends with one champion.

| | |
|---|---|
| ![The Party Mode scoreboard with points, places and the next game](docs/screenshots/scoreboard.jpg) | ![The party champion on the podium](docs/screenshots/winner.jpg) |

## Host your own copy (about 5 minutes, free)

Eggcade is a folder of plain web files. There is no server to run and nothing to build. It only needs an **https** address, because phones refuse to share tilt, motion and the camera with anything else.

### Option 1: GitHub Pages

1. Click **Fork** at the top of this repository (you need a free GitHub account).
2. In your fork, open **Settings → Pages**.
3. Under "Build and deployment", set **Source** to "Deploy from a branch", pick the **main** branch and the **/ (root)** folder, and click **Save**.
4. Wait about a minute. Your game is at `https://YOUR-USERNAME.github.io/REPO-NAME/`.

### Option 2: Netlify Drop (no GitHub account needed)

1. Download this repository: **Code → Download ZIP**, then unzip it.
2. Go to https://app.netlify.com/drop and drag the unzipped folder onto the page.
3. You get an https link straight away. Sign in to Netlify to keep it.

### Option 3: Cloudflare Pages

1. Fork this repository.
2. In the Cloudflare dashboard: **Workers & Pages → Create → Pages → Connect to Git**, and pick your fork.
3. Leave the build command empty and set the output directory to `/`. Deploy.

## Get it on the TV

**Easiest: a laptop plugged into the TV.** Open your Eggcade address on the laptop and connect it to the TV with an HDMI cable, or mirror it (AirPlay to an Apple TV, or Chrome's "Cast…" menu to a Chromecast or Google TV). Press `F` for full screen. A cable has the least delay.

**No laptop: the TV's own browser.** On a Fire TV (Silk browser), Android or Google TV, or a recent Samsung or LG, open your Eggcade address and choose **Host a game**. Press a key on the TV remote to enable sound. After that the remote can rest: the first player to join picks the game, adds bots and starts from their phone. Some older TV browsers can't run it; if no room code appears, use the laptop route.

## Play

1. Open Eggcade on the big screen and select **Host a game**. You can also open a game cover to read the rules and host that game directly.
2. Scan the QR code with each phone or choose **Join a game** and enter the four letters. Select the small QR code on the TV to enlarge it again.
3. Type a name and tap **Join game**. If prompted, choose **Enable tilt** and allow motion, or choose **Use a thumb joystick**.
4. Pick a game on the big screen or on the first player's phone.
5. Everyone taps **I'm ready**, or press **Start**. Short on players? Add bots.
6. To stop early, select **Exit** on the big screen (or press Escape), or open the menu on a phone to leave. If you leave mid-game, a bot takes your egg.
7. At the podium, start a rematch, change games or share the winner card. Browsers without file sharing offer a PNG download.

## If something doesn't work

| Problem | What to do |
|---|---|
| The QR code opens nothing on the phone | The big screen is on a `localhost` address. Open it from your https address instead. |
| An iPhone doesn't tilt or swing | Safari remembers a "no" until the whole app is closed. Swipe Safari away in the app switcher, scan the code again, then tap **Enable tilt** and **Allow**. Open it in Safari itself, not inside another app. `motion.html` on your address shows what the phone's sensors report. |
| A phone has no motion at all | It still plays: there is an on-screen joystick, and the swing games (Tomato Tennis, Egg Curling) can be played by tapping. |
| A phone loses the screen | Bring the big screen tab to the front. The phone retries automatically. Tap **Retry** to reconnect immediately or **Edit room code** to join another room. |
| Game paused | Rejoin from the same phone tab. If the round cannot continue, the screen returns to the lobby after 30 seconds. Add a bot or wait for a friend. |
| Laggy controls | Put the phones and the big screen on the same Wi-Fi. |

## Connections and privacy

- The big screen runs the game and keeps the current match in memory. Closing or reloading it ends the match.
- Phones use PeerJS signaling to connect over WebRTC. A connection can go directly to the host or through a relay. Internet access is required for multiplayer setup. The fonts load from your own copy of the game.
- The winner card is generated on your device. It shows winning nicknames, the game, wins and rounds. It omits the room code and join link. Saving or sharing requires a tap.
- The phone sends a display name and player identifier when it joins, then controller inputs during play. The built-in scanner reads camera frames on the device. Use a nickname and share the room code only with your group.
- Your browser can save a name, preferred controls and mute setting. Tab storage remembers the room code, player ID and game selection. If storage is blocked you can still play, but refreshing may lose your seat.
- Keep the phone tab open to reconnect. Disconnected eggs cannot earn new points. Lost seats are held for up to a minute in the lobby and at match end, and the big screen can remove them sooner in the lobby.

### Checking a phone connection

Tap **Connection details** on the join or retry screen, or the signal bars on a connected controller. **Copy report** copies only fixed labels and measurements. It excludes names, room codes, addresses, player IDs and links. Nothing is sent to a reporting service. The last 100 attempts live in page memory and disappear on reload. Ask affected players for the copied text instead of a screenshot.

- Each submitted join or automatic recovery counts once across retries. Cancelled attempts are separate. Rejected rooms count as failed joins. Successful timings run from the start of the attempt to the screen's acceptance, excluding hidden time. A silent connection can take additional time to detect before recovery starts.
- Automatic waits end after 14 visible seconds for a join or 24 for recovery. Retry keeps the original deadline. A timeout is a bounded failure. It does not prove an infinite wait.
- Round trip shows the latest and highest WebRTC control-channel samples from up to 60 readings at five-second intervals. A dash means unavailable. This measures network delay only. Input fallback means the controller switched from a stalled movement channel to its reliable channel.
- Repeated screen timeouts after reaching the room service warrant testing another network and a TURN relay. Room service failures need a signaling check. A room code error or full room has a separate remedy.
- Targets are over 99% successful joins, median join under two seconds, median recovery under three seconds, no unbounded waits and zero monthly infrastructure cost. This page cannot establish population-wide rates or provider charges.

### Multiplayer on restricted networks

GitHub Pages serves the files. PeerJS Cloud introduces the devices. If a network blocks direct WebRTC traffic, both devices need access to a working TURN relay. The default PeerJS servers have no availability guarantee. For a quick test, keep both tabs visible and use the same non-guest Wi-Fi.

For Metered Open Relay, follow the [Worker setup and forced relay test](tools/relay/README.md). The browser refreshes the free plan settings periodically. Rotate the credential in Metered.

For a managed relay with expiring credentials, set `TURN_ENDPOINT` in `js/net.js` to a trusted HTTPS credential service. Leave it empty to use the bundled defaults. GitHub Pages cannot run this service. Keep the provider secret server-side, limit request rates and usage, allow the site's origin via CORS, and return uncached JSON with a lifetime in seconds of at least 60. For example:

```json
{"ttl":3600,"iceServers":[{"urls":["turn:relay.example.org:3478?transport=udp","turns:relay.example.org:443?transport=tcp"],"username":"temporary-user","credential":"temporary-password"}]}
```

The client renews credentials before expiry. If the service fails, clients can still try a direct connection. Before releasing, test with a phone on cellular and a screen on Wi-Fi, then force relay-only ICE in a test build and verify controller input and rejoin.

## Change it

Test on one computer with no phones:

```
python3 -m http.server 8765
```

Open `http://localhost:8765/host.html?local=1` and press start. Open `http://localhost:8765/play.html?local=1` in a second window of the same browser profile and type the room code. Local mode works only on this computer. Arrow keys or WASD roll, space dashes or swings, shift+space swings hard. Keep the tabs visible, because browsers pause hidden tabs.

- `index.html`, `js/home.js` and `js/illustrations.js` contain the home screen, rules and illustrated covers. `hosting.html` is the hosting guide linked from the footer.
- `js/solo.js` handles one-button controls. `js/results.js` renders the podium and share image.
- `host.html`, `js/host.js`: the big screen (room, lobby, match flow, egg physics, drawing)
- `js/games/*.js`: one file per game, listed in `js/games/index.js`. Copy one to make a new game.
- `play.html`, `js/play.js`: the phone controller
- `js/net.js`: connection (PeerJS, plus a local test mode)
- `js/party.js`: Party Mode's game plan, points and scoreboard
- `js/art3d.js` draws the 3D arenas, eggs and props from the pictures in `art/`. The models are in `tools/art/studio.js` (arenas, tables, covers) and `tools/art/cast.js` (characters and props). After changing one, run `python3 tools/art/bake.py`, or add names to bake only those, such as `bake.py pan lid`.
- `js/music.js`: the music, played by code and driven by what is happening in the round
- `js/icons.js`: the game icons · `js/shared.js`: the egg drawing · `js/audio.js`: all sound, generated in code
- `css/base.css`: colours, type and buttons shared by every page
- `vendor/`: PeerJS 1.5.4, qrcode-generator 1.4.4 and jsQR 1.4.0 plus Titan One and Nunito, bundled so the game has no build step

Shake Sprint (a shake-your-phone race) is in the code but switched off, because shaking was unreliable on iPhones. Add `'sprint'` to `ORDER` in `js/games/index.js` to try it.

## Browser tests

The game itself needs no build tools. For the optional regression suite, install Python Playwright and its Chromium browser in your development environment.

```sh
python3 -m pip install playwright
python3 -m playwright install chromium
python3 -m unittest discover -s tests -v
```

The tests serve local files inside Chromium and simulate signaling between tabs for WebRTC checks. They do not need a public room. Before a public release, also try real phones on your network, including motion permission, QR scanning, screen lock and reconnecting.

## Licence

MIT. Use it, change it, host it, share it. Bundled libraries and fonts keep their [own licences and notices](vendor/README.md).
