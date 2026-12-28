# Working on Prod.io

## Git workflow (set by the project owner)
- Every update gets its own feature branch off `main`: `feature/<short-name>`
  (or `fix/<short-name>` for bug fixes).
- When the update is done and checks pass, merge it into `main` with
  `git merge --no-ff` and push both the branch and `main`.
- **After every merged update, ask the owner whether to tag it as a release** and propose
  the next version number. Never tag without asking.
- Release tags live on `main`. During the beta: `v1-beta`, `v1-beta.2`, `v1-beta.3`, ...
  When tagging, also bump `version` in `package.json` (`1.0.0-beta.2` displays as
  `v1-beta.2`) and add a section to `CHANGELOG.md`.

## Release notes (format set by the project owner)
With every release, give the owner notes to paste into the GitHub release, in exactly this shape:

```
## Prod.io v1-beta.N: Short catchy name

One or two plain sentences: the main thing that changed, for players.

### What's new
- **Feature name.** What it does for the player, in one or two short sentences.

### On the website
- **Change name.** What changed about the site itself (address, hosting, installing).

### Updating
How players get this version, and anything they need to do, such as moving a save.

More about Prod.io: https://prod-io-game.vercel.app
```

- Write for players: friendly, short, no code or file names. Put a bold name first in each bullet.
- Leave out "On the website" when nothing about the site changed. Always keep "Updating".
- Only list what is really in that release.

## Hosting (Vercel)
- Project `prod-io-game` on the owner's Hobby team, linked to this GitHub repo: https://prod-io-game.vercel.app
- **Every push to `main` deploys by itself**; there is no manual step. After merging, check that the
  production deployment is ready and that the live site shows the change (Vercel MCP).
- Other branches don't deploy (`git.deploymentEnabled` in `vercel.json`). The free plan allows 100
  deployments a day.
- Build settings and cache headers live in `vercel.json`. Visitor access is the owner's call; don't
  change it unasked.
- The old site, https://prod-io-game.netlify.app, no longer gets updates. Saves are stored per web
  address, so leave it up: players need it to export theirs. Never delete it unasked.

## Checks before merging
`npm test`, `npm run typecheck`, `npm run lint`, `npm run build`, and play the change
in a browser (Playwright screenshots) when it touches the game or UI: on desktop **and** on an
emulated iPhone in landscape (`devices['iPhone 15 landscape']`, 734×343, the tightest case).
Avoid generic class names (`.actions`, `.ghost`, `.row`...): two have collided already.

## Project rules
- Read `docs/GAME_DESIGN.md`, `docs/ARCHITECTURE.md` and `docs/ROADMAP.md` first.
- `src/sim` stays free of Phaser, DOM, UI and save code (enforced by ESLint).
- Money is integer cents. Brand names are parodies and live in one content file.
- UI follows the "studio hardware" design system in `docs/ARCHITECTURE.md`.
- The owner playtests and decides direction; ask about anything not settled in the docs.
