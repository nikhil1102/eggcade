# Metered Open Relay for Eggcade

Use the free Open Relay plan. Leave the game on GitHub Pages. The small Cloudflare Worker fetches a credential from Metered and returns only the browser's TURN settings. No paid plan or custom domain is needed for this configuration.

## Setup

1. In [Metered](https://dashboard.metered.ca/), choose the free TURN service, then **TURN Server → Credentials**. Create a credential for Eggcade. Allow up to two minutes for propagation. Get the app domain ending in metered.live under **Developers**. Use the API key for the individual TURN credential. Never use the account secret.
2. From this directory, use Wrangler with a Cloudflare Workers Free account. Confirm the account and the GAME_ORIGIN in wrangler.toml before deploying. Enter values in Wrangler's hidden prompts. Keep secrets out of source, chat, command arguments and screenshots.

```sh
npx wrangler login
npx wrangler whoami
npx wrangler deploy
npx wrangler secret put METERED_DOMAIN
npx wrangler secret put METERED_TURN_KEY
```

3. Run the tests below from the repository root. Set TURN_ENDPOINT in js/net.js to the public Worker URL ending in /ice only after the relay test passes. The normal browser configuration lets WebRTC select a direct path when possible. Leave the setting empty to roll back to PeerJS defaults.

## Validation

```sh
node --test tools/relay/test.mjs
python3 -B tools/relay/smoke.py --direct --phones 8
python3 -B tools/relay/smoke.py --endpoint https://eggcade-relay.YOUR-SUBDOMAIN.workers.dev/ice
```

The Playwright script serves local files under the allowed origin using intercepted requests. It uses in-browser signaling. Only the credential request and TURN traffic leave the machine in relay mode. Relay mode forces both peers through TURN, checks the selected route, tests movement, drops a phone and verifies its seat, score and movement after rejoining. It uses real relay bandwidth. Also test the normal build with a physical phone on cellular and a host on Wi-Fi, then test both devices on home Wi-Fi. Check Metered usage before and after.

## Limits

The Worker does not log requests in application code. The provider can process request metadata. The origin check and per-location request limit reduce unwanted requests. They cannot prevent copying a browser-visible TURN password or guarantee a billing cap. Check the account is on the free plan without paid overages. The Eggcade global free trial stops at 500 MB each month, counting ingress and egress. Monitor usage and revoke a credential if abused. Confirm the current allowance in the TURN dashboard for your workspace. The Worker returns a ten-minute refresh interval, not an expiry. To rotate, provision a new credential in advance, update the Worker secret, verify new joins and retire the previous credential after active games finish. A provider outage leaves direct connections available.

[Metered free plan](https://www.metered.ca/pricing) · [Credential setup](https://www.metered.ca/docs/turn-server-service/creating-turn-credentials/) · [Worker rate limits](https://developers.cloudflare.com/workers/runtime-apis/bindings/rate-limit/)

To include the public PeerJS room service, add `--live-signaling`. To measure traffic, add `--measure 25`. The test counts the selected WebRTC candidate pair bytes at one end of both channels and samples network round trips. Provider usage can be higher because it counts ingress and egress, including forwarding between two relay endpoints. Use the Metered dashboard for actual quota consumption.
