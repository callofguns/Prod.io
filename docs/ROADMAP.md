# Prod.io — Roadmap

Built in small, playable increments. Each milestone ends with something you can
open in a browser and playtest. UI design uses the `frontend-design` skill.

## Milestone 0 — Foundation (no gameplay yet) ✅ done
- Vite + TypeScript + Phaser 4 + Preact project, lint, Vitest.
- Simulation core: clock (pause / 1x / 2x / 4x), event bus, command dispatcher,
  seeded RNG, money-in-cents helpers, world state types.
- Single autosaved save with versioning (each in-game day and on quit).
- A placeholder Phaser scene: a walkable top-down room with a character, plus a debug panel.
- **Playtest:** walk around a room, watch the clock run, quit and resume from the autosave.

## Milestone 1 — Bedroom Producer (first vertical slice) ✅ done
Shipped as six updates, each its own feature branch:
1. Character creation ✅  2. Phone + bank ✅  3. Needs, sleep, food, rent and debt ✅
4. Beat maker (sequencer + synthesized sounds) ✅  5. Beat quality + skills ✅  6. BeatHub selling ✅

- Character creation: name, alias, looks, background.
- Player apartment interior: bed, computer, fridge, door.
- Needs: energy, hunger, happiness; rent due weekly.
- In-game DAW v1: step sequencer with real drum sounds and a few loops; genre/BPM/key.
- Beat quality scoring (pattern + skills + gear + needs).
- Skills with XP from producing.
- BeatHub v1: list beats with license tiers, NPC buyers purchase over time.
- Phone v1: Bank, BeatHub stats, Messages.
- **Playtest:** make beats, sell leases, pay rent, level up skills, go broke or not.

## Milestone 2 — The City and Social Media ✅ done
Shipped as one update (owner's choice). Downtown moved to a later milestone; Eastside and Midtown first.
- Bayport city map with 2–3 districts to start (Eastside, Midtown, Downtown).
- Enter buildings: gear store, grocery store, café.
- Transport: walk, bus, rideshare.
- Gear purchases that change production quality.
- LoopVault: subscription, credits, buying loops.
- InstaSnap + ViewTube type-beat channel: posting, followers, views driving BeatHub traffic.
- **Playtest:** a full early-game loop across the city.

## Milestone 3 — The Living Industry ✅ done
Three updates: 1. The industry: artists, rivals, Top 50, Chirp ✅  2. Songs on your beats: streams, credits, royalties ✅
3. DMs, relationships, sessions at home and Midtown Sound, your own releases ✅

- NPC artists/producers with career state machines and daily abstract simulation.
- Trend system with charts; Chirp news feed.
- Relationships and collabs: DMs, studio sessions, features, placements.
- Songs and releases: NPCs release songs using your beats; Streamly / Pear Music /
  CloudSound / ViewTube stats and delayed royalty payouts.
- Distribution via a third-party distributor (the player's own comes later).
- **Playtest:** an industry that moves without you; a lease that blows up.

## Milestone 4 — Studio Owner ✅ (v1-beta.12)
- ✅ Real estate: the Arts District, and three studio buildings to rent or buy.
- ✅ Ready-made studios with equipment to upgrade (instead of a room builder, owner's choice).
- ✅ Studio bookings from NPC artists, hourly rates, engineer sessions.
- ✅ Hiring employees and wages (no morale, owner's choice); a manager as the first automation.
- ✅ Sample packs and drum kits, sold on BeatHub.

## Milestone 5 — Record Label ✅ (v1-beta.12)
- ✅ Register a label with its own account and books (profit and loss by month).
- ✅ Scouting, tips, meetings and three kinds of record deals (traditional, 50/50, 360).
- ✅ Artists who record by themselves or with you, and who can get unhappy and leave.
- ✅ Release campaigns: music video, playlist pitching, ads and radio.
- ✅ Recoupment and monthly royalty statements.
- ✅ Label staff: talent scout, marketer, artist manager.

## Milestone 6 — Distribution and Empire ✅ (v1-beta.12)
- ✅ Two new districts: Downtown with your headquarters, and The Strip with three clubs.
- ✅ Own distribution company; publishing with songwriting money and briefs from movies, shows, games and ads.
- ✅ Artist management with jobs, and merch.
- ✅ Your own club: upgrades, shows you plan and attend, and a festival.
- ✅ A dashboard for all businesses, and directors who run them by your rules.

## Milestone 7 — Polish and Release Prep
- Replace placeholders with real pixel art, music and SFX.
- Tutorial / onboarding (first version shipped early, after Milestone 2), balance passes using headless economy runs.
- Desktop packaging.
