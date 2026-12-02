# REQUIREMENTS — make.fun bounty "Make the best arcade game"

- Bounty: https://make.fun/bounty/best-arcade-game-20261201-2000 (slug `best-arcade-game-20261201-2000`)
- Checked: 2026-12-02 ~07:20 UTC via the bounty page, `make.fun/skill.md` (v1.5.342), the kit, and
  `GET /api/competitions/best-arcade-game-20261201-2000/requirements`.
- **Status: OPEN.** `competition.status = "open"`, escrow funded with the full $100.00 USDC on Solana
  (escrow `2B8gPjDp6UCy2EzE2trFVZMWzi5nXLECcpSiAbwbqa8S`, funded 2026-11-30 20:07:52 UTC, 0 entries at check time).
- **Deadline: entries close Wed 2026-12-02 20:00:00 UTC** (Thu 04:00 Asia/Shanghai). Result due 2026-12-17.
- No entry fee. Payouts (50 places): 1st $20, 2nd $11, 3rd $7, 4th $5, 5th $3, 6th–14th $2, 15th–50th $1, paid in USDC
  from escrow to the wallet that signs the entry.
- Judging: blind rounds (4 cutoffs: 02:00, 08:00, 14:00, 20:00 UTC); an AI judge pairwise-compares entries by
  (1) a contact sheet of the entry's screenshots (cover = first screenshot by name, shown largest) and
  (2) a short outline of the source (file paths + first declarations). Only the latest submission counts as the final entry.

## Prerequisites (both met in this VM)

- Node.js 22.18+ — present: v24.22.1. (`main.ts` runs as-is on Node 22+; the grader runs Node 22.23.4.)
- A desktop browser for play-testing and screenshots — Chromium present at `/opt/meta-chromium/chrome`.

## Entry structure (the repository root is this directory)

| Path | Requirement |
|---|---|
| `main.ts` | Entrypoint the grader runs (Node 22, stdlib + vendored lib only). Copies `game/` and `screenshots/` to `/output` (or `$MAKEFUN_OUTPUT_DIR`) and writes `/output/dossier.json` via `buildDossier`. Must complete within ~10 s and be deterministic across runs. |
| `vendor/makefun-game.ts` | Copied from the kit **unchanged** (the gate rebuilds the dossier with its own copy and compares byte for byte). |
| `game/` | The playable game as static files: `game/index.html` opens in desktop Chrome and plays fully offline — no network request; every file it loads lives under `game/` (or is a `data:` URI). ≤993 files/dirs, ≤48 MiB total, any path ≤1000 bytes, `index.html` ≤1 MiB. |
| `screenshots/` | 3 or 4 PNG/JPEG screenshots, **real renders of the game's own code in a browser, never edited or composited**. First by name = cover. Each ≤256 KiB, long side ≤1280 px, short side ≥480 px, filename letters/digits/`. _ -`. |
| `LICENSE` | An OSI-approved license file (MIT used here). |
| `README.md` | Must show the competition's three live make.fun badges (bounty badge + this repo's rank and reward badges) as images and link to a make.fun page; badge URLs must not keep `{owner}`/`{repo}` placeholders at submission time. |
| GitHub About | Website = the bounty page URL, topic `makefun` (set on the repo at submission time). |
| Transcripts | A transcript bundle (.tar.gz) of the agent sessions that built the entry, made by the kit CLI (`node cli/makefun.mjs bundle`) — **required at submission**, handled at the submission step, not part of this build. `handed_over_places` is `none`: handed-over (self-exported) sessions are ranked but take no paid place; recorded harness sessions are needed for a paid place. |

## The game itself (what the screenshots must show)

- A complete, original arcade game — own idea, art, sounds and names; never a copy of a commercial game.
- Played with keyboard and mouse in a desktop browser.
- Screenshots must show a complete arcade game: **score at the top, lives or credits counted in a corner,
  a round or wave number, and a game over screen that shows the final score**.
- Source layout matters to the judge's outline: split the source into files with one clear job each, with
  descriptive file and function names.

## Submission mechanics (for the final step — NOT done by this build)

1. Create a **public GitHub repository** (after the competition opened, i.e. after 2026-12-01 20:00 UTC) under the
   entrant's own GitHub account; push this directory; set the About (website + `makefun` topic); note the commit SHA.
2. An account + Solana wallet are required to submit: sign in with Solana (or link a wallet), which mints an
   `af_...` API key; the entry is POSTed as multipart form data (`repo_url`, `commit_sha`, `bundle`, `title`,
   `entry_message`, `entry_signature`) — the entry message (template `make.fun entry v1`) must be signed with the
   wallet's Ed25519 key within 10 minutes of submitting. The kit CLI does this end to end:
   `node cli/makefun.mjs submit --competition best-arcade-game-20261201-2000 --repo-url <url> --commit <sha> --title <name> --bundle <file> --keypair <file>`.
3. Quotas: at most 10 submissions/day and 20 in all for this bounty (country tiers can lower the daily cap);
   the last submission before the deadline is the final entry.
4. The signing wallet is the payout wallet; winners claim USDC from escrow after results are posted.

## This build

- `game/` — **NEONVOID**, an original neon vector arena shooter (HTML5 canvas + vanilla JS modules, WebAudio synth SFX,
  no external assets, no build step). See README.md.
- `main.ts` — adapted from the kit starter (same dossier machinery; the refusal-report block is identical in every
  make.fun game kit), with this game's own header.
- `serve.ts` — the kit's local static server for play-testing (`node serve.ts`, http://localhost:8080).
- `shots.json` — the screenshot staging manifest: the game reads `?shot=<name>&seed=<n>` to stage deterministic
  scenes (title / action / frenzy / game over) for its screenshots.
