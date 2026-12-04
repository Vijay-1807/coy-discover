# Coy Discover

An independent, mobile-first take-home prototype made with Next.js, React, and a local server-side JSON data store. The demo uses 32 fictional adult profiles with local illustrations and one demo account with no sign-in.

## Run locally

Requires Node.js 20.9+ and npm. Run these commands from the repository root (the `coy-discover` folder in the ZIP).

```sh
npm ci
npm run dev
```

Open http://localhost:3000. Stop the dev server before starting production on the same port.

```sh
npm test
npm run build
npm start
```

The optional Chromium browser suite starts its own production server with isolated test data. Run it after the build.

```sh
npx playwright install chromium
npm run test:browser
```

To use an installed Edge instead, set `COY_BROWSER_CHANNEL=msedge` for the test command (PowerShell example below).

```powershell
$env:COY_BROWSER_CHANNEL = 'msedge'
npm run test:browser
```

## Demo

1. Discover opens on a single profile card. Drag right to like or left to pass. With a keyboard, tab to Pass or Like and press Enter, Space, or the corresponding arrow key.
2. On a fresh datastore, like the first four profiles until the mutual-match dialog appears; at least one of these four has already liked the demo user.
3. Open Matches from the dialog, then reload. Open Matches again: the mutual match is still there. Return to Discover: already-swiped profiles stay out of the deck.
4. Home is a blank placeholder. Once all profiles are swiped, Discover shows an empty state.

## API

| Method and path | Request | Response |
| --- | --- | --- |
| GET /feed | None | `{ profiles: [...] }` with unswiped public profile fields |
| POST /swipe | `{ profileId: "p1", direction: "like" }` (`pass` also supported) | `{ createdMatch: false }` or `{ createdMatch: true, match: {...} }` |
| GET /matches | None | `{ matches: [...] }` with mutually matched public profiles |

The server validates IDs and choices. An identical retry reports no new match. A conflicting retry returns 409. The UI pauses navigation and additional decisions while a swipe is pending. If the response fails, it checks the feed before deciding whether to advance or keep the card. API responses disable caching.

## Privacy and storage

- Incoming likes are generated on the server and stored outside the public folder. Only reciprocal likes appear in Matches. Every pass returns the same payload, regardless of incoming likes.
- Decisions are persisted in the git-ignored `.data/state.json`, updated with an atomic file replacement. To start a fresh demo, stop the server and remove that file, or point `COY_DATA_FILE` to a new writable path.
- Local JSON storage supports one server process with a writable disk. Everyone using the same instance shares the single demo user. Restarts preserve decisions and matches when they reuse the same file. Multi-instance hosting would need shared transactional storage, and ephemeral filesystems can lose the demo state.
