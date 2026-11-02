# Scoreboard: project design and progress

Read this first when picking the project back up. Last updated 2026-11-02.

## What it is

A fast, minimal cricket scoring app for casual matches, so teams stop losing track of runs and
overs. One person taps each ball; the app keeps the score. Built with Expo for iOS, Android and web
from one codebase. The owner currently runs it in a browser.

## Current status

**Working (tests pass, not yet tried on a real phone):**

- Match setup: team names, overs per side, players per side
- Ball-by-ball scoring: runs 0-6, wicket, wide, no ball, bye, leg bye, +5 penalty
- Undo for any ball, including one that ended an innings or the match
- Automatic innings end (overs, all out, target reached), target, required rate and result
- Current over and past overs shown below the score
- Saved after every ball, and the screen stays awake while scoring
- QR sharing: live link, plus an offline text snapshot
- Match history: last 50 matches with date and time

**Last test results:** 62 unit tests and 43 browser checks passed on the production web build; type
check and lint clean; iOS and Android bundles build; `expo-doctor` 18/18.

## Next steps

1. **Publish the web app (owner must do this; it needs their free Expo account).** The live QR does
   not open on other phones until then. In `E:\Claude\Scoreboard`:
   ```
   npx eas-cli@latest login
   npm run deploy:web
   ```
   Then confirm on the published site: start a match, reload the page, scan the live QR from another
   phone. Not yet verified on EAS Hosting itself, only with `npx expo serve` locally.
2. **Expo Go failure is undiagnosed.** Waiting for the owner to send the error message or a
   screenshot. A likely cause is an Expo Go version that doesn't support SDK 58.
3. **Test on real phones:** vibration, keep-awake, and scanning both QR types with a phone camera.
4. **Commit the work.** Everything since the template's initial commit is uncommitted on `master`.
   The owner has not asked for a commit yet, so ask first.

**Later, if wanted:**

- Android APK or iOS build for fully offline use, via EAS. iOS needs the $99/year Apple Developer
  account. Set `EXPO_PUBLIC_VIEWER_URL` to the published address for these builds, or the live QR
  will not appear.
- App icon, app ID and store listings (it still has the default Expo icon).
- Move live scores to a dedicated service if ntfy.sh limits become a problem.

**Not built, by choice so far:** batter and bowler stats, free hits, "last man stands".

## Decisions made with the owner

- Colours: Team 1 green `#34D058`, Team 2 blue `#4DA3FF`, replacing an earlier lemon yellow and lemon
  green. Dark text on the team colour, with a dark panel for the scoring buttons.
- "How out" was removed on request. W asks only for delivery type and runs completed.
- Team 1 always bats first; there is no toss screen.
- Scoring must work with no internet. Nothing goes online until the scorer taps **Start live score**.
- Minimal animation only: a score pulse, a rising "+2" / "FOUR" / "SIX" / "OUT", and a colour fade.

## Design

**Stack:** Expo SDK 58, React Native 0.88, Expo Router, TypeScript. No state library.

**Scoring model:** a match is a list of events (`ball`, `penalty`, `end`, `next`), and every number on
screen is derived from that list by `score(match)`. Undo just removes the last event. Keep the engine
pure, with no React or storage imports, so it stays easy to test.

**Cricket rules in the engine:**

- A wide or no ball adds 1 plus runs taken and does not use up a ball.
- Byes and leg byes are extras on a legal ball.
- All out is `players - 1` wickets.
- Target is the first innings total + 1.
- A chase win is by wickets remaining; otherwise by runs, or a tie.

**Storage (AsyncStorage):**

- `scoreboard/v1`: the current match and last setup, rewritten every ball.
- `scoreboard/history/v1`: history, kept separate because it can be large.
- Data stays on one device or browser. Nothing syncs.
- `upgrade()` in `MatchContext.tsx` fills in fields missing from older saved matches.

**History rules:**

- A match is listed when it gets a result.
- Undoing the final ball removes it again until it finishes.
- Abandoned matches are listed only if a ball was bowled.
- The date and time shown are the match start.

**Live scores:**

- The scorer posts a compact snapshot to `https://ntfy.sh/<liveId>`; the viewer subscribes with
  `EventSource` at `/<liveId>/sse?since=latest`. No account is needed.
- The QR link is `<site>/?m=<liveId>`. `index.tsx` shows `LiveViewer` when `m` is present. The link
  deliberately uses the home address so viewers don't depend on how a host handles other paths.
- ntfy.sh allows 250 messages a day per IP, and messages must be under 4 KB (messages are kept 12
  hours). `liveGapSeconds()` spaces updates to fit: about 10s up to 15 overs, 53s for 20, 132s for 50.
  A new innings or a result goes out immediately. On HTTP 429 it retries every 5 minutes.
- Anyone with the link can read the channel, and could technically post a fake score. The share sheet
  tells the scorer the data goes through ntfy.sh.

## File map

| Path | Purpose |
| --- | --- |
| `src/engine/match.ts` | Scoring rules, labels, share text |
| `src/engine/history.ts` | Last-50 history rules |
| `src/engine/live.ts` | Live snapshot, update spacing, reading relay messages |
| `src/engine/*.test.ts` | Unit tests |
| `src/state/MatchContext.tsx` | App state and saving |
| `src/live/relay.ts` | ntfy.sh calls, live IDs, viewer link |
| `src/live/useLivePublisher.ts` | When to send updates, retries, status |
| `src/app/index.tsx` | Setup screen; also opens the viewer for `?m=` links |
| `src/app/match.tsx` | Scoring, innings break and result screens |
| `src/app/history.tsx` | Match history screen |
| `src/components/sheets.tsx` | Wicket, extras, share, overs and confirm sheets |
| `src/components/ui.tsx` | Shared sheet, buttons, ball chips, over row |
| `src/components/LiveViewer.tsx` | Read-only live score page |
| `src/components/QrCode.tsx` | QR drawn on the device, works offline |
| `src/theme.ts` | Colours |

## Commands

```
npm test                  # unit tests
npx tsc --noEmit          # type check
npx expo lint             # lint (needs Node 22.13+)
npx expo start --web      # run in a browser
npx expo export --platform web && npx expo serve    # try the production web build
npm run deploy:web        # publish (needs Expo login)
```

## Pitfalls already hit

- **Node version:** this PC has Node 22.11, but Expo 58 wants 22.13+. `expo lint` refuses to run on
  it; start and export still work, with a warning. The owner should update Node.
- **Test the production web build, not only the dev server.** `web.output: "single"` made reloading
  `/match` return 404, which is why it is now `"static"`. Because pages are pre-built, nothing may
  depend on saved data or the URL until `hydrated` is true.
- **Type checks can miss library problems.** The `qrcode-generator` types list `stringToBytesFuncs`,
  but its ES module build doesn't have it, and that crashed the whole app. `QrCode.tsx` converts text
  to UTF-8 itself instead.
- **Don't rewrite source files with PowerShell `Get-Content`/`WriteAllText`.** It corrupted `·` into
  `Â·`. Use an editor tool or Node.
- **Restart the dev server between browser test runs.** A stopped background server can survive and
  keep serving an old bundle on the same port; check what owns the port and clear the cache.
- **`Alert.alert` does nothing on web,** so confirmations use the app's own `ConfirmSheet`.

## Browser test script

The end-to-end script (Playwright using installed Chrome, plus jsQR to read QR codes from screenshots)
is not in this repo. It was in a temporary session folder and may be gone:
`C:\Users\Kamal\AppData\Local\Temp\claude\E--Claude\90e4ccc5-d85b-44ca-9a7a-62e8b50516fe\scratchpad\e2e\run.mjs`
