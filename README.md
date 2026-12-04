# Coy Discover

Coy Discover is a mobile-first swipe demo built with Next.js. It starts with 32 fictional adult profiles, local illustrations, and a demo user. Open Discover and start swiping without signing in.

## Run locally

Use Node.js 20.9 or later. Run these commands from the directory containing `package.json`.

```sh
npm ci
npm run dev
```

Open http://localhost:3000.

## Try a match

1. In Discover, drag right to like or left to pass. You can also use the buttons or the arrow keys while a card is in view.
2. On a fresh run, like up to four cards. At least one will open the “It’s a match!” dialog.
3. Select **View matches**, reload, and open **Matches** again. The match is still there. In **Discover**, the deck picks up where you left off.
4. **Home** is a blank placeholder. After the last swipe, Discover shows “You're all caught up.”

## API

| Method and path | Request | Response |
| --- | --- | --- |
| `GET /feed` | — | `profiles` with unswiped public profiles |
| `POST /swipe` | `{"profileId":"p1","direction":"like"}` or `"pass"` for direction | `createdMatch` plus the public `match` profile when a match is created |
| `GET /matches` | — | `matches` with mutually matched public profiles |

The first valid swipe is final. Repeating the same decision returns `{"createdMatch":false}`. Trying the opposite decision returns HTTP 409. The UI locks the current card while saving. If the response fails, it reloads the feed to find out whether the swipe went through. API responses disable caching.

## Privacy and storage

- Incoming likes are generated on the server and stored outside the public folder. Only reciprocal likes appear in Matches. Every pass returns the same payload, regardless of incoming likes.
- Decisions are persisted in the git-ignored `.data/state.json`, updated with an atomic file replacement. To start a fresh demo, stop the server and remove that file, or point `COY_DATA_FILE` to a new writable path.
- Local JSON storage supports one server process with a writable disk. Everyone using the same instance shares the single demo user. Restarts preserve decisions and matches when they reuse the same file. Multi-instance hosting would need shared transactional storage, and ephemeral filesystems can lose the demo state.

## Test and run the production build

```sh
npm test
npm run build
npm start
```

Stop the development server first if it's using port 3000. The optional browser suite starts its own production server and uses a temporary data file.

```sh
npx playwright install chromium
npm run test:browser
```

With Edge already installed, PowerShell users can run the suite this way.

```powershell
$env:COY_BROWSER_CHANNEL = 'msedge'
npm run test:browser
```
