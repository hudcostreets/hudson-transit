# Dedicated Slack app for HBT, and revive the NYMTC watcher

Written by the `path` session on 2026-12-12. Goal: HBT posts to #hbt-data-bot as its own Slack app instead of borrowing the nj-crashes "Crash Bot" app's token. Along the way, fix the NYMTC 2025-report watcher, which has been silently off since July.

## Why

`scripts/check_nymtc_2025.py` posts with the Crash Bot app's bot token (bot ID `B05HUMG4M35`, the same one #crash-bot posts with) and overrides `username='HBT Data'` / `icon_emoji=':bullettrain_side:'` per message. Slack's mobile Activity feed and push notifications show the *app's* identity, not the override, so HBT posts appear as "NJ Crash Bot" on phones. PATH had the same problem and moved to its own "PATH Data" app (see [PATH's implementation](#reference-paths-implementation)). Ryan's preference: more, more granular bots, one per project.

## Current state (as of `h/main` `f631ad8`)

- `.github/workflows/check-nymtc-2025.yml` runs daily, with secret `SLACK_BOT_TOKEN` and variable `SLACK_CHANNEL_ID` (#hbt-data-bot, `C0B4C1DUJGK`). It self-disables when the report is found.
- `scripts/check_nymtc_2025.py` (`thrds` pinned at `3cb9a0f`) keeps one "Watching NYMTC for 2025 HBT report" thread. `latest_watch_op` finds that thread by **`username == 'HBT Data'`**, then edits the OP's "Polled Nx" count and appends a reply.
- **The workflow is off.** `gh workflow list --all` shows it as `disabled_inactivity`, the state GitHub puts scheduled workflows in after 60 days without repo activity. The last run was 2026-07-30; the thread stopped at 77 polls.
- **NYMTC changed its page.** The watched URL now redirects to `https://www.nymtc.org/hub-bound-travel`. On 2026-12-12 the page had no "2025" anywhere, and `FOUND_RE` matched nothing. But recent report PDFs are named like `2023 Hub Bound Report- 3.18.25.pdf`, with no "Travel", and `FOUND_RE` requires `2025 Hub Bound Travel Report` or `Hub_Bound_Travel_2025`. A "2025 Hub Bound Report…" PDF would be missed.
- Also on the page now: `/sites/default/files/2026-12/DM_TDS_Hub_Bound_Travel_2024.zip`. It's in a 2026-12 upload folder, so it may be a re-upload from the site reorganization rather than new data; worth a look.

## Plan

1. **Manifest**: add `slack-manifest.yml` at the repo root, modeled on PATH's (below). The name is probably "HBT Data", matching today's override; confirm with Ryan.
   - Scopes: `chat:write` (post and edit its own messages); `channels:history` (`conversations.history` for the watch OP, and reading thread replies).
   - Add `chat:write.customize` only if HBT keeps per-message overrides. With no override, posts use the app's own name and icon.
2. **Icon**: an original design (not NYMTC's logo), distinct from PATH's train-and-chart icon. Commit it as SVG plus a 1024px PNG, and check it at 36px on dark and light. The manifest can't set an icon, so it gets uploaded by hand under Basic Information → Display Information.
3. **Create and install**: build a one-click create link, `https://api.slack.com/apps?new_app=1&manifest_yaml=<URL-encoded manifest>`, and give it to Ryan (or `/tee` it in the HCCS Chrome profile). Ryan clicks Create, then Install, then invites the bot to #hbt-data-bot. If thrds has `slck app create` by then (`$c/thrds/specs/slack-app-manifests.md`), use that instead of the link, and commit the header line it writes into `slack-manifest.yml`.
4. **Token rollout**: Ryan puts the new bot token in HBT's `.envrc` (mode 600). Then pipe it, never pass it in argv, into the `hudcostreets/hudson-transit` Actions secret `SLACK_BOT_TOKEN`.
5. **Match on the app, not the name**: change `latest_watch_op` to match the app's own `bot_id` (from `auth.test`; `thrds` `3cb9a0f` exposes it as `client.bot_ids`), as PATH's `latest_bot_message` does.
   - Otherwise it finds the old OP that Crash Bot posted under the same username, and `chat.update` on it fails with `cant_update_message`.
   - With `bot_id` matching, the new app finds no OP of its own and starts a fresh watch thread, which is the right result.
6. **Fix and revive the watcher**:
   - Point `NYMTC_URL` at the new page.
   - Widen `FOUND_RE` so it also matches a `2025 Hub Bound Report` PDF name. Add a test against a saved copy of the current page (no match) and a synthetic hit.
   - Re-enable the workflow with `gh workflow enable`.
   - Decide how to stop the 60-day disable from recurring: a periodic keepalive commit or API call, or a note in the README that it needs re-enabling after quiet stretches.
7. **Verify**: dispatch with `test_post=true`. The post should have the new `bot_id` (`conversations.history`), and the new name and icon on mobile. Then one real scheduled run should start the fresh watch thread.

## Acceptance

- `slack-manifest.yml` is committed and matches the live app.
- The icon source and PNG are committed, and the icon is uploaded.
- No HBT post uses `B05HUMG4M35`.
- The watcher is enabled, points at the current NYMTC URL, and would detect the report under its current naming.
- Its thread lookup matches on `bot_id`.

## Reference: PATH's implementation

- [`slack-manifest.yml`][path-manifest]: the manifest, with comments on scopes and the hand-uploaded icon
- [`3450a11`][path-3450a11]: dedicated app, and the `latest_bot_message` switch from name matching to `bot_id` matching
- [`7c237f2`][path-7c237f2]: icon plus badged per-message `icon_url` variants

[path-manifest]: https://github.com/hudcostreets/path/blob/main/slack-manifest.yml
[path-3450a11]: https://github.com/hudcostreets/path/commit/3450a11
[path-7c237f2]: https://github.com/hudcostreets/path/commit/7c237f2

## Progress (2026-12-13)

Done in the repo (not yet live; the workflow stays disabled until the new token is in):

- `slack-manifest.yml`: "HBT Data", scopes `chat:write` and `channels:history`. No `chat:write.customize`: the script no longer overrides name or icon, so posts use the app's own.
- Icon: `www/public/slack/icon.{svg,png}` (1024px), the site favicon's mode arrows crossing the Hudson, inset on a navy square. Checked at 36px on dark and light.
- `latest_watch_op` matches the app's `bot_id`.
- `NYMTC_URL` is `https://www.nymtc.org/hub-bound-travel` (README and site links too). `FOUND_RE` also matches `&nbsp;`/`%20` separators, "Hub Bound Report|Excel|Tables|Data" names, `HubBound`, and `HUBBOUND2025`; the old regex missed 4 of the 6 shapes in the tests. `find_report` returns the matched text, which the "found" post quotes.
- Tests: `tests/test_check_nymtc_2025.py` (the saved 2026-12-13 page, synthetic hits and misses, `bot_id` matching), run with `pytest` after `uv sync`. Added a `dev` dependency group (`pytest`, the same `thrds` pin), and fixed the hatch wheel target, without which `uv sync` failed to build the project.
- Keepalive: not automated. A self-re-enable API call per run is what `gautamkrishnar/keepalive-workflow` did, and GitHub staff have since disabled that repo for a terms-of-service violation. The README says to re-enable after quiet stretches. A Cloudflare cron trigger on `hbt-www` would avoid the 60-day rule entirely; not done.

Also found: NYMTC re-uploaded the 2024 report on 2026-12-09 (`/sites/default/files/2026-12/2024 Hub Bound Report.pdf`, 5,936,923 bytes; ours in `2024/` is 5,786,891) and the tables (`DM_TDS_Hub_Bound_Travel_2024.zip`, 946,100 bytes). The PDF changed; whether the tables did is unchecked.

## Done (2026-12-13)

- App "HBT Data" created from the manifest by Ryan: app `A0CS559A46N`, bot user `U0CSZMN21PA`, bot ID `B0CRZ42DFFV`. Icon uploaded under Display Information. Bot added to #hbt-data-bot via the channel's "Agents & apps" tab.
- Token: Ryan put it on the clipboard; it went from `pbpaste` into HBT's `.envrc` (replacing the Crash Bot token; mode 600) and, on stdin, into the `SLACK_BOT_TOKEN` Actions secret. `auth.test` confirmed the identity.
- Workflow re-enabled. The `test_post=true` dispatch (run 49133673311) posted as `B0CRZ42DFFV` with no name override and the uploaded avatar.
- Not yet seen: the first scheduled run (12:00 UTC daily), which should start a fresh "Watching NYMTC…" thread, since the old one belongs to Crash Bot.
- Crash Bot is still a member of #hbt-data-bot. The app also shows a "Default HBT Data App Token" (`connections:write`, for Socket Mode), which nothing uses.

## Watcher moved to a Cloudflare cron trigger (2026-12-13)

GitHub's 60-day inactivity disable is what killed the watcher, and the known workaround (re-enabling from inside the run, as `keepalive-workflow` did) got that repo disabled by GitHub. So the check now runs as a daily cron trigger (`0 12 * * *`) on the `hbt-www` Worker. The HCCS account already runs 9 cron triggers, so it's on Workers Paid and one more is free.

- `www/worker/nymtc.ts`: same page check and `bot_id` thread matching as the Python script, in TS, over a small form-encoded Slack `fetch` helper rather than `@open-athena/thrds` (four calls don't need its thread store). The state is all in the channel: the thread's `reply_count` is the poll count, and the bot's own top-level "report published" post stops further checks (replacing the workflow's self-disable).
- New: a reply flags a failed page fetch, or a page that no longer lists the 2024 report (the URL move that went unnoticed this time).
- Tests: `www/worker/nymtc.test.ts` (vitest; the saved page fixture moved to `www/worker/fixtures/`). `deploy-worker.yml` runs `pnpm test` before deploying.
- Removed: `check-nymtc-2025.yml`, `scripts/check_nymtc_2025.py`, its pytest tests, and the `dev` dependency group they needed.
- Token: Worker secret `SLACK_BOT_TOKEN`, set with `wrangler secret put` on stdin; `www/.dev.vars` (mode 600, git-ignored) for `wrangler dev`.
- Verified: fetching the page from a remote preview on Cloudflare's edge returns 200 with the 2024 entry (NYMTC doesn't block Workers IPs). A local `wrangler dev --test-scheduled` run started the new watch thread (`1797181807.779939`, "Polled 1x"), posted as `B0CRZ42DFFV`. In wrangler 4.141 the test endpoint is `/cdn-cgi/handler/scheduled`; `/__scheduled` falls through to the SPA's `index.html`.
- Status avatars (`bc28ade`, per Ryan's note to ctbk that the app's default avatar adds little): a post's status emoji is its `icon_emoji` (⏳ watch OP, 🚀 published, ⚠️ failed or unrecognized check) instead of leading its text; plain replies keep the app icon. Added `chat:write.customize` in the app's OAuth & Permissions and reinstalled; the token stayed the same. Without the scope (read from `auth.test`'s `x-oauth-scopes`), the emoji leads the text.
- Deleted the thread above and the 🧪 smoke-test post, and re-posted the thread with the ⏳ avatar: `1797183781.603139`, "Polled 1x".
- Manifest as code: `slck app link A0CS559A46N` (thrds) wrote the `# thrds-slack-app:` header line into `slack-manifest.yml`; `slck app diff` showed no drift from the live app, scope added in the web UI included. Changes go through `slck app apply` from now on.
- Cron runs on Dec 14, 15 and 16 each replied in the thread, and each reply unfurled NYMTC's page. Per Ryan (2026-12-16), quiet days now append to a running message, and only failures or changes post anew:
  - Each check appends a line ("Dec 17, 7:00 AM · no report") to one log reply in the watch thread, with `chat.update`, and rewrites the OP to "Polled Nx, last …". The log reply is the thread's newest reply (`latest_reply` from `conversations.history`, then `conversations.replies` with `oldest` set to it), when it's this app's and every line is a log line. A reply from someone else, or a log past 3,000 characters, starts a new one.
  - A failed fetch, or a page that no longer lists the 2024 report, posts a new top-level ⚠️ message and logs a line. The 🚀 announcement is unchanged.
  - Every post sets `unfurl_links` and `unfurl_media` to false; log lines have no links. The fetch error no longer includes the URL.
  - Existing thread: stripped the unfurls from the four daily replies (`chat.update` with `attachments: []`) and rewrote the Dec 16 one as the first log line. A local `--test-scheduled` run then appended to it by an edit and bumped the OP to "Polled 5x".
