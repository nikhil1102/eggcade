# Eggcade

Party games for one room. Your TV is the arcade machine, and every phone is a controller you tilt, tap and swing. 2 to 8 players, nothing to install, no accounts.

![The lobby, with Tomato Tennis picked](docs/screenshots/lobby.jpg)
![A match being won](docs/screenshots/winner.jpg)

## The games

| Game | How it plays | Phone |
|---|---|---|
| Pan Rumble | Bump the other eggs off the hot pan. Last egg standing wins. | Tilt to roll, tap to dash |
| Tomato Tennis | Two teams rally a tomato over the net. Your egg runs to the ball; you swing when the ring closes. First team to 5 points. | Swing the phone, or tap |
| Butter Ball | Two teams knock the butter into the other goal. First team to 2 goals takes the round. | Tilt to roll, tap to dash |
| Hot Pepper | Bump someone to pass the burning pepper. Holding it when it pops puts you out. | Tilt to roll, tap to dash |
| Crumb Grab | Grab the most crumbs in 45 seconds. Bump the others to make them spill. | Tilt to roll, tap to dash |

Pick **Shuffle** for a different game every round. A match is first to 3 round wins; a button in the lobby changes that to 1 or 5.

## Host your own copy (about 5 minutes, free)

Eggcade is a folder of plain web files. There is no server to run and nothing to build. It only needs an **https** address, because phones refuse to share tilt, motion and the camera with anything else.

### Fastest: one click

[![Deploy to Netlify](https://www.netlify.com/img/deploy/button.svg)](https://app.netlify.com/start/deploy?repository=https://github.com/nikhil1102/eggcade)

1. Click the button and sign in to Netlify (free).
2. Click **Save & Deploy**. About a minute later your copy is live.
3. In **Site configuration → Change site name**, pick something short like `smith-arcade`. Your address becomes `smith-arcade.netlify.app`, which is easy to type on a TV remote. Bookmark it on the TV and you never type it again.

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

**No laptop: the TV's own browser.** On a Fire TV (Silk browser), Android or Google TV, or a recent Samsung or LG, open your Eggcade address and choose "Start on this screen", then "Press start" with the remote. After that the remote can rest: the first player to join picks the game, adds bots and starts from their phone. Some older TV browsers can't run it; if no room code appears, use the laptop route.

## Play

1. On the big screen, open your address and press start.
2. On each phone, point the camera at the QR code. (Or open the address, tap "Scan the QR code", or type the 4-letter room code.)
3. Type a name and tap **Enable tilt**. iPhones ask for permission: tap **Allow**.
4. Pick a game on the big screen or on the first player's phone.
5. Everyone taps **I'm ready**, or press **Start**. Short on players? Add bots.

## If something doesn't work

| Problem | What to do |
|---|---|
| The QR code opens nothing on the phone | The big screen is on a `localhost` address. Open it from your https address instead. |
| An iPhone doesn't tilt or swing | Close the Safari tab, open the link again and tap **Allow**. Open it in Safari itself, not inside another app. `motion.html` on your address shows what the phone's sensors report. |
| A phone has no motion at all | It still plays: there is an on-screen joystick, and Tomato Tennis can be played by tapping. |
| "Waiting for the screen" on phones | The big screen's tab is hidden or asleep. Bring it to the front. |
| Laggy controls | Put the phones and the big screen on the same Wi-Fi. |

## How it works

- The big screen runs the whole game. Phones only send what the player is doing.
- Phones talk straight to the big screen over WebRTC. The free public PeerJS service is used only to introduce them to each other.
- No data is stored anywhere. A room disappears when the big screen's tab closes.

## Change it

Test on one computer with no phones:

```
python3 -m http.server 8765
```

Open `http://localhost:8765/host.html?local=1` and the join link in other tabs. Arrow keys or WASD roll, space dashes or swings, shift+space swings hard. Keep the tabs visible, because browsers pause hidden tabs.

- `host.html`, `js/host.js`: the big screen (room, lobby, match flow, egg physics, drawing)
- `js/games/*.js`: one file per game, listed in `js/games/index.js`. Copy one to make a new game.
- `play.html`, `js/play.js`: the phone controller
- `js/net.js`: connection (PeerJS, plus a local test mode)
- `js/icons.js`: the game icons · `js/shared.js`: the egg drawing · `js/audio.js`: all sound, generated in code
- `css/base.css`: colours, type and buttons shared by every page
- `vendor/`: PeerJS 1.5.4, qrcode-generator 1.4.4 and jsQR 1.4.0, bundled so the game has no build step

Shake Sprint (a shake-your-phone race) is in the code but switched off, because shaking was unreliable on iPhones. Add `'sprint'` to `ORDER` in `js/games/index.js` to try it.

## Licence

MIT. Use it, change it, host it, share it. Bundled libraries keep their own licences (PeerJS: MIT, qrcode-generator: MIT, jsQR: Apache 2.0).
