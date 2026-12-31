# Prod.io — Game Design Document

> Living document. Decisions marked **[LOCKED]** were confirmed by the project owner.
> Anything marked **[OPEN]** still needs a decision before it is built.

## 1. Vision

A 2D top-down business/tycoon sim set in the music industry, in the spirit of
*Big Ambitions*. You start as a broke bedroom producer and grow, at your own pace,
into a studio owner, label boss, distributor and finally an entertainment empire,
inside a living city where artists, producers, labels and trends move on without you.

Pillars:

1. **Hands-on first, management later.** Early game you make beats yourself; late
   game you run companies that make them for you. Automation is earned.
2. **Real-industry realism.** Money, contracts, royalties and platform payouts are
   modeled on the real music business, lightly tuned for fun.
3. **A living industry.** NPC artists release music, labels sign people, trends shift
   and competitors grow whether or not the player is involved.
4. **Interconnected systems.** Social media feeds beat sales, beat sales feed
   relationships, relationships feed placements, placements feed royalties, and so on.

## 2. Locked decisions

| Topic | Decision |
|---|---|
| Platform / tech | **[LOCKED]** Web, TypeScript + Phaser 4. Desktop packaging later. |
| Camera | **[LOCKED]** Top-down 3/4 view, walkable city and interiors. |
| Music production | **[LOCKED]** Hybrid: a playable simplified step-sequencer with real sounds, scored by skills, gear, loops, trend fit and the pattern itself. |
| Time | **[LOCKED]** Real-time with pause and 1x / 2x / 4x speeds. |
| Brands | **[LOCKED]** Fictional parodies (see §9). |
| Life sim | **[LOCKED]** Light needs: energy, hunger, happiness, rent and living costs. |
| City | **[LOCKED]** One fictional US-inspired city (Atlanta / LA / NYC mix). |
| Art | **[LOCKED]** Code-drawn placeholders first, real pixel art swapped in later. |
| UI style | **[LOCKED]** Retro pixel world with a UI drawn in the same pixels: a "studio hardware" look (see `docs/ARCHITECTURE.md`, UI design system). |
| Launch genres | **[LOCKED]** Hip-hop / Trap / Drill and R&B / Pop. |
| Economy | **[LOCKED]** Real-world based numbers. |
| Owner's role | **[LOCKED]** Playtesting and direction; Claude writes the code. |
| Title | **[LOCKED]** Prod.io |
| Player career | **[LOCKED]** Producer / executive only. The player never becomes a recording artist. |
| Character creation | **[LOCKED]** Name, producer alias, pixel-art appearance and a starting background. |
| NPC music | **[LOCKED]** NPC songs are data only; only the player's beats are audible. |
| Devices | **[LOCKED]** Desktop (keyboard + mouse) and iPhone. Changed from "desktop only" after Milestone 1. |
| Phone orientation | **[LOCKED]** Landscape only; a rotate notice covers portrait. |
| Touch controls | **[LOCKED]** Tap the ground to walk, tap things to walk over and use it; optional on-screen joystick in Settings. |
| Install | **[LOCKED]** Installable web app (Add to Home Screen): full screen, offline play. App Store not planned for now. |
| Difficulty | **[LOCKED]** One fixed start; only the chosen background changes starting conditions. |
| Saves | **[LOCKED]** One autosaved save per playthrough (saved each in-game day and on quit). |
| Sounds | **[LOCKED]** All instruments are synthesized in code (Web Audio); no sample files. |
| Food before the city | **[LOCKED]** A delivery app on the phone: groceries (cheap, cook at home) or takeout (instant, pricey). |
| Going broke | **[LOCKED]** Never game over: unpaid bills become debt with late fees and interest; loans exist. |
| Sleep | **[LOCKED]** Choose how long to sleep; the clock fast-forwards and energy refills. |
| Beat ratings | **[LOCKED]** 0-100 score with a letter grade (S/A/B/C/D/F), a part breakdown, tips and XP gained. |
| Pattern vs skills | **[LOCKED]** Skills first: each part is 30% pattern, 70% skill execution. |
| Learning | **[LOCKED]** XP from finishing beats, free tutorials (capped at skill 35) and paid MasterMix courses. |
| Trends | **[LOCKED]** Arrive with BeatHub (Milestone 1, update 6): they affect sales (appeal), not quality. BeatHub shows ranks and directions, not numbers. |
| BeatHub prices | **[LOCKED]** Store-wide price per lease tier, overridable per beat; higher prices sell less often. |
| Exclusives | **[LOCKED]** Offers arrive by phone; accept, decline or counter once (Business skill improves odds). |
| BeatHub plans | **[LOCKED]** Free: 30% fee, 10 listings. Pro: $19.99/month, 0% fee, unlimited listings. |
| Sales pace | **[LOCKED]** "Tight": steady work (2-3 beats a day) covers rent and food around weeks 3-4. |
| Selling tools | **[LOCKED]** Paid promotion only for now (free downloads and tags/SEO not planned yet). |
| City layout | **[LOCKED]** Separate walkable district maps (streets) with enterable buildings; travel between districts takes game time. Milestone 2 ships Eastside and Midtown. |
| Getting around | **[LOCKED]** Bus ($2.75, every 15 min, 6:00-0:00), Ryda rideshare from the phone (about $12-17, evening surge) or walking (40 min, a little tiring). |
| Gear | **[LOCKED]** Bought in person at Noise Depot (no online orders yet). Raises beat quality (×0.95 starter, up to about ×1.09) and makes beats faster. |
| Loops | **[LOCKED]** LoopVault credits plan; one loop slot per beat. A loop lifts the melody part; overused loops lower BeatHub uniqueness. |
| InstaSnap | **[LOCKED]** Beat snippet posts and paid boosts; followers and link taps send buyers to BeatHub. |
| ViewTube | **[LOCKED]** Type-beat uploads with an artist tag; views, subscribers and BeatHub link clicks. Ads only after 1,000 subscribers and 4,000 watch hours, paid monthly over $100. |
| Tutorial | **[LOCKED]** Mentor Mo Lavelle guides one step at a time; targets glow (an arrow in the world) and steps tick off when you do them. Offered on a new game, skippable, replayable from the pause menu. Covers basics, a guided first trap beat, the report, BeatHub, going outside and social media. |
| Industry size | **[LOCKED]** About 120 people: 15 hand-written artists and producers, the rest generated. |
| DMs | **[LOCKED]** Chat threads where you pick from 2-4 written replies; what works depends on the artist's personality. |
| Who you can DM | **[LOCKED]** Anyone, but they may ignore you: bigger names leave you on read until you have credits, a hit or a friend in common. |
| Showing relationships | **[LOCKED]** A word and a small bar (Stranger, Warm, Friend, Close, or Cold and Beef), never a number. |
| Studio sessions | **[LOCKED]** Small artists come to your apartment; bigger ones want Midtown Sound, rented by the hour. You handle 3-4 moments by choice; choices, skills and personality decide how good the song is. |
| Royalties | **[LOCKED]** Depend on the deal: leases pay a credit and a small writer's share, exclusives and collabs a bigger, negotiable one. Collected through a new app, BeeMI (a BMI parody), which you join for a one-time fee; plays from before you join don't pay. |
| Exclusive deals | **[LOCKED]** Pick one of three: more cash with a small royalty, balanced, or less cash with a big royalty. You can still counter for more cash. |
| A lease that blows up | **[LOCKED]** The artist comes to you: sell a bigger license, sell the exclusive, or refuse and the song comes down. |
| Your own releases | **[LOCKED]** After a collab you can release the song through a distributor (small yearly fee), pick the date and split royalties. Credited as producer, never as performer. |
| Where you release | **[LOCKED]** In BeeMI: a Releases tab next to Songs and Payouts, not a separate app. |
| Starting beef | **[LOCKED]** Both ways: artists can come for you and you choose how to answer (clap back, joke, settle privately, stay quiet), and you can call people out on Chirp yourself for attention. |
| Beat names | **[LOCKED]** You type a name or press a button for a random one that fits the genre. |
| Conflict | **[LOCKED]** Real consequences: ghosting, missing credits, grudges and public beef on Chirp, which can hurt your name or bring attention. |
| Milestone 3 shipping | **[LOCKED]** Three updates: 1) the industry, 2) songs on your beats, 3) relationships, sessions and releases. |
| Where your studio is | **[LOCKED]** The Arts District, a third walkable street with cheap warehouses and an agency (Keystone Realty) where you rent or buy. |
| Your studio building | **[LOCKED]** Ready-made layouts: pick one of three finished studios and only upgrade the equipment. No room builder. |
| How many studios | **[LOCKED]** One at a time, and you move up. Equipment, staff and reviews come with you. |
| Studio bookings | **[LOCKED]** You set the hourly price and opening hours; engineers run the sessions. You can step in and run one yourself. |
| Employees | **[LOCKED]** Simple: a skill and a weekly wage, hire and fire. No moods. |
| Running the studio | **[LOCKED]** One phone app, RoomBoss (prices, hours, staff, bookings, money), and a desk in the studio that opens it. |
| Sample packs | **[LOCKED]** Cut from your own finished beats in an afternoon; quality comes from the beats and Sound Design. |
| Selling packs | **[LOCKED]** A Packs tab in your BeatHub store: you set the price and keep the money minus the usual fee. |
| Milestone 4 shipping | **[LOCKED]** One update, together with Milestone 3's last one, as v1-beta.12. |
| Where your label is | **[LOCKED]** In your own studio: you need one to start a label. You run it from the desk there and from a phone app, SignHere. |
| Signing artists | **[LOCKED]** Scout, then meet: browse artists and numbers or get tips from people you know, then sit down with them. Relationships help. |
| Record deals | **[LOCKED]** Pick one of three (traditional, 50/50 split, 360) and push once, on the advance or the share. |
| Songs on your label | **[LOCKED]** Both ways: artists record on their own, and you can produce for them in a session (better song plus your producer share). |
| Roster size | **[LOCKED]** Two artists at first, up to about eight with staff and Management skill. |
| Label releases | **[LOCKED]** Plan a campaign: a Friday and a budget, split between music video, playlist pitching, ads and radio. What works depends on the song and the artist. |
| Your artists' feelings | **[LOCKED]** They can be unhappy: they want releases, attention and fair money. Ignored artists complain, slow down or leave when the contract ends. No bigger drama. |
| Label money | **[LOCKED]** A company account you put money into and take out of yourself. The label pays its own bills; if it runs dry, releases stop but you don't go broke. |
| Milestone 5 shipping | **[LOCKED]** One update, also inside v1-beta.12. |
| Milestone 6 shipping | **[LOCKED]** One update, also inside v1-beta.12. |
| Empire districts | **[LOCKED]** Both: Downtown (an office as your headquarters) and The Strip (clubs). |
| Your distribution company | **[LOCKED]** Labels and independent artists apply and you choose: see their numbers, agree on a cut, maybe pay an advance. Your own label stops paying BeeMI's 15%. |
| Film and ad deals | **[LOCKED]** Briefs: movies, shows, games and ads say what they want and you pitch one of your songs or beats. A good match wins the fee. |
| Your club | **[LOCKED]** One at a time, and you move up: rent or buy one of three clubs and upgrade it, like your studio. |
| Events | **[LOCKED]** Plan the show (date, lineup, ticket price, promo), then be there and make a few choices. A festival is the big version later on. |
| Managing artists | **[LOCKED]** A few artists, also from other labels, for 15-20% of what they earn. You get them shows and brand deals and order merch for them and your label. |
| Running it all | **[LOCKED]** One dashboard app with every company's money and problems, plus a director per company who does the daily work by your rules. No ranking or end goal. |
| World generation | **[LOCKED]** Mixed: a fixed cast of landmark NPCs/businesses plus seeded random NPCs and companies. |

## 3. Player

### 3.1 Needs (light)
- **Energy**: drains while awake and working; restored by sleep, coffee, energy drinks. Low energy reduces production quality and speed.
- **Hunger**: restored by food (groceries cheaper than takeout). Starving drains happiness and energy.
- **Happiness**: affected by success, social life, living conditions, overwork. Affects creativity (a production quality modifier).
- Living costs: rent (weekly), phone plan, subscriptions (DAW, LoopVault), food.

### 3.2 Skills
Skills rise with practice (XP from doing), tutorials (time and money), courses, and mentors
(an NPC with a high relationship). Each skill is 0–100 with diminishing returns.

| Skill | Affects |
|---|---|
| Drum Programming | Drum quality, bounce, genre authenticity |
| Melody & Composition | Melody/chord quality, hook potential |
| Sound Design | Sound selection quality, uniqueness, sample-pack quality |
| Mixing | Clarity, balance; big factor in a beat's sellable quality |
| Mastering | Loudness/polish; ceiling on commercial quality |
| Vocal Engineering | Recording and mixing artists (studio sessions) |
| Marketing | Social reach, post performance, campaign efficiency |
| Business & Negotiation | Contract terms, prices, deal success |
| Management | Employee efficiency, how many direct reports you can handle |

### 3.3 Reputation
Separate from money: **Producer Rep** (industry respect), **Public Fame** (followers,
audience), and per-genre **Scene Rep**. These unlock opportunities (bigger artists reply
to DMs, labels take meetings, venues book you).

## 4. Music production (hybrid)

### 4.1 Making a beat
At a computer (home or studio) the player opens the in-game DAW:
- A **step sequencer** (16 steps x N bars) with drum lanes (kick, snare/clap, hats,
  808, perc) and loop/melody slots filled from owned loops and sound kits.
- Settings: genre / subgenre, BPM, key, mood.
- Time cost: making a beat takes in-game hours, shortened by skill and gear.
- The player can also choose **Quick Produce** (no sequencer, uses skills only) to keep the
  late game from becoming tedious.

### 4.2 Quality score
A beat gets hidden sub-scores which combine into a visible rating:

```
quality = f(pattern score, skills, gear tier, loop/sample quality, energy & happiness)
appeal  = f(quality, trend fit for genre/subgenre/BPM, uniqueness, producer reputation)
```

- **Pattern score** checks the sequencer input against genre heuristics (e.g. trap hi-hat
  rolls and half-time snares; drill sliding 808s and syncopated snares; R&B swing).
- **Trend fit** compares the beat to the current market (§7.3).
- Every beat is saved as an item with its stats, ownership and license history.

**As built (Milestone 1, update 5):** the pattern is scored per part (drums, 808, melody,
mix, genre fit) against genre conventions, e.g. trap's half-time clap on step 9 and
hi-hat rolls, drill's 808 slides and off-beat snares, R&B swing and chords. Grooves that
are nearly identical to a stock starter count as generic. Each part is then 30% pattern +
70% execution from the relevant skills; the total is weighted by genre and multiplied by
needs (energy, food, mood) and gear (starter laptop: ×0.95), with ±3 session variance.

### 4.3 Gear
Laptop/PC tier, DAW tier, headphones, studio monitors, audio interface, microphone,
MIDI keyboard, acoustic treatment and plugins. Each item has a price, a quality bonus
and an unlock requirement. Bought at the music-gear store or online.

**As built (Milestone 2):** one item per slot counts (the best you own): computer, software, headphones,
speakers (need an audio interface), audio interface and MIDI keyboard. Quality bonuses add to the
starter ×0.95 (full setup about ×1.085, capped at ×1.10); speed factors multiply the time a beat takes
(full setup about 59%). Prices $89-$1,599.

### 4.4 Loops and samples
- **LoopVault** (Splice-like): monthly subscription for credits; each loop costs credits.
  Loops have a quality, genre, mood and *overuse* level (popular loops lower uniqueness).
- Uncleared samples raise the risk of a takedown or claim when a song blows up.
- Later the player can sell their own **sample packs and drum kits** (Sound Design skill).

**As built (Milestone 2):** Sounds plan $9.99/30 days for 25 credits (roll over up to 75 while
subscribed; credit pack 10 for $5.99). Loops cost 2-8 credits; 10 at launch, 3 new every Monday.
The loop plays in the beat's key; the melody part becomes 45% yours + 55% the loop's quality, and a
loop from another genre costs 10 genre-fit points. Overuse grows with a loop's popularity and age
(0 to its popularity over a few weeks) and cuts BeatHub uniqueness by up to 45%; two of your beats on
the same loop count as similar.

## 5. Beat selling

**BeatHub** (BeatStars-like) marketplace. License tiers with real-world style pricing:

| License | Typical price | Terms |
|---|---|---|
| MP3 Lease | $20–40 | Non-exclusive, stream cap (e.g. 50k) |
| WAV Lease | $40–80 | Non-exclusive, higher cap |
| Trackout Lease | $80–200 | Stems included |
| Unlimited Lease | $200–400 | No caps, still non-exclusive |
| Exclusive | $500–5,000+ | Beat removed from store; producer keeps publishing share and royalties per contract |

- Platform fee or subscription tiers.
- Sales are driven by beat appeal, store traffic, the player's ViewTube "type beat"
  channel, social posts and reputation.
- An NPC artist who leases a beat may release a song with it. If that song blows up,
  the player gains credits, reputation and (for exclusives or negotiated deals) royalties.

**As built (Milestone 1, update 6):** each hour, expected store sales =
0.09 × (Σ listing weights)^0.6 × reputation × marketing, split across listings by
weight. A listing's weight multiplies quality ((score/60)³), genre trend and tempo fit,
uniqueness against your other listings, a price factor (demand peaks for revenue at the
price buyers expect, which rises with quality and Business skill), promotion (×3) and
freshness (new uploads get pushed; listings fade to 40% over about a month). Buyers shop
more in the evening. Exclusive offers are a rare store-wide event aimed at beats scoring
58+, roughly $500-2,000 for an unknown producer. Free plan 30% fee and 10 listings; Pro
$19.99/month. Calibrated headlessly: a steady producer on Pro earns about $350 in week 3
and $450 in week 4 from leases.

**As built (Milestone 3, update 2): songs on your beats.** Some buyers release a song: 18% of MP3 leases up
to 60% of unlimited and 95% of exclusives, more often for bigger artists; your very first buyer always does.
The song drops on a Friday 1-4 weeks after the sale, with your beat's score as the producer's part of its
quality and your name on it (Streamly, Chirp, artist pages).
- Streams are counted on four platforms. Each Streamly stream comes with about 0.3 on Pear Music, 0.5 on
  ViewTube and 0-0.6 on CloudSound (biggest for unknown artists).
- Your share of everything the song earns: leases 2%. Exclusives: more cash (125% of the offer, 2%), balanced
  (100%, 5%) or big royalty (50%, 10%). One counter, on the deal you picked.
- BeeMI collects it: $75 once to join. A month's royalties are paid on the 1st, two months on, so 1-2 months
  after the plays. Songs earn for a year.
- Past its stream limit (50,000 / 250,000 / 500,000 over all platforms), the artist writes to you with two
  ways out: the next license that covers at least twice the streams, at your own price, or a buyout worth 15%
  of what the song should make in 120 days (at least 70% of a normal offer). Refuse, or don't answer within
  5 days, and the song comes down for good. If someone else owns the exclusive, only the license is possible.
- A song people are playing brings buyers to the beat behind it, so keeping a hit beat is worth something.
  Total streams also lift your store's reputation (up to +25%).
- Calibrated over five months for a busy producer: royalties are pocket money at first and about $550-2,200 a
  month by month five, next to roughly $7,000-10,000 from leases; the first lease blows up around day 35-70.
- Some artists leave your name off (3-20% by personality, less for friends): see §7.2.

## 6. Social media and platforms (the phone)

The phone is the main UI hub. Apps:

| App | Parody of | Purpose |
|---|---|---|
| InstaSnap | Instagram | Posts, stories, followers, DMs to artists |
| Chirp | X / Twitter | Industry news, trends, beef, announcements |
| ViewTube | YouTube | Type-beat channel, music videos, views, ad revenue, subscribers |
| BeeMI | BMI | Songs on your beats, royalties, payouts |
| Streamly | Spotify | Streams, monthly listeners, playlists, royalties |
| Pear Music | Apple Music | Streams (higher payout per stream, smaller audience) |
| CloudSound | SoundCloud | Underground discovery, early buzz, reposts |
| BeatHub | BeatStars | Beat store, leases, analytics |
| LoopVault | Splice | Loops, kits, credits |
| Bank | — | Balance, transactions, loans |
| Contacts / Messages | — | Relationships, collab requests, deals |
| Maps | — | City navigation, fast travel |

Each platform shows analytics: streams/views over time, top tracks, audience by city, revenue.

**As built (Milestone 2):** when you post, the post's totals are decided from the beat's score
(quality factor (score/60)³), your audience, trends, Marketing skill and luck, then fill in over time.
- InstaSnap: 22% of followers see a post plus about 70 Explore viewers for an average beat; extra posts
  within a day reach 60% as many each. Boosts: $10/$25/$50 for about 120 people reached per dollar.
  Snippets take 20 minutes. Starting followers depend on background (64 / 112 / 340).
- ViewTube: lifetime views ≈ 90 × quality^1.2 × tag heat × channel size boost + 12% of subscribers;
  most views in the first week, then a search tail for months; about 1% of uploads (more for great
  beats) get picked up by the algorithm for 8-25× the views. Tags are fictional artists whose buzz
  changes weekly; a tag from another genre gets 30% of the traffic. 1.5% of viewers open the BeatHub
  link; RPM $1.30 once in the Partner Program. Uploads take 45 minutes.
- Your total audience also lifts BeatHub traffic: × (1 + log10(1 + audience/100) / 5).
- Calibrated headlessly: a steady producer who posts and uploads every beat earns about 1.7-1.9× the
  BeatHub income of one who doesn't by week 8, with about 500 subscribers; monetization is a months-long goal.

### Approximate payout model (real-world based)
| Platform | Per stream / view |
|---|---|
| Streamly | ~$0.003–0.005 |
| Pear Music | ~$0.007–0.01 |
| CloudSound | ~$0.0025–0.004 (monetized accounts only) |
| ViewTube | ~$0.0005–0.002 per view (ad share) |

Distributors take a cut or a flat fee. Royalties arrive with a 1–2 month delay, like the real industry.

## 7. Living world

### 7.1 NPCs
Every industry NPC is an agent with: name, role (rapper, singer, producer, engineer, A&R,
label exec, manager), genre, skills, fame, money, personality traits, career goals, a
relationship graph and a career state machine (unknown, rising, buzzing, signed, star,
fading). NPCs release songs, sign deals, collaborate with each other and buy beats from
the player *and* from rival producers.

### 7.2 Relationships
Each relationship is a 0–100 stat with history. It rises from good collabs, paying on time,
gifts, studio hangs and shout-outs; it drops from ghosting, bad deals, broken contracts and
beef. It gates collabs, features, placements, rates and introductions (friends of friends).

**As built (Milestone 3, update 3): people, sessions, releases.** You know two people on day one: Mo Lavelle
and Rui Midnight. Everyone else starts as a stranger.
- **DMs** are in InstaSnap. Each line has a tone (honest, hype, funny, direct, relaxed) and each personality likes
  some and hates others. Replies take a while. Artists up to 10 fame above you answer a cold hello about 65-78%
  of the time, 10-20 above about half, stars almost never. Daily good talk makes someone Warm in 4-5 days and a Friend in
  about 25; dinner, shout-outs, sessions and beats speed it up, silence fades it. About 1-6 people write to you a week.
- **Sessions** need Warm. Small unsigned artists come to your place (3 moments); others want Midtown Sound (4 moments,
  Room B $35 or Room A $75 an hour, 3 hours). Quality = artist's talent, your beat, the room, your Vocal Engineering, genre
  fit and how the moments went. The beat leaves the store. Not showing up costs a lot of goodwill; they may flake too. Each
  "not now" makes the next yes more likely. $30 to sit in with an engineer teaches Vocal Engineering.
- **The split:** unsigned artists offer about 50% when small, 30% at fame 40, 17% at 50 and 3-6% for the famous. Signed
  ones offer 1-2% and an advance, and their label releases the song. You can ask once for more, or give some away.
- **Releases** are a tab in BeeMI: distribution costs $24.99 a year; pick a Friday (a week ahead gets a playlist pitch),
  promo ($0, $60, $180, $500) and a friend as a feature (15% off the top). Artists get impatient after 30 days
  and leak the song after 60, with half your share. Royalties still need the BeeMI membership.
- **Missing credits:** about 1 song in 15. The money is held (if you're a member) until you fix it: a DM, a $40 claim (7-12
  days, they won't like it) or a call-out on Chirp.
- **Beef** lasts up to 3 rounds: clap back (win or lose big), joke, settle in private, stay quiet. It brings followers and
  moves what people think of you, which fades again and moves store traffic by at most 20%. Your own call-outs: every 21 days.
- Calibrated over five months: sessions add about a third to a half on top of beat sales by months 4-5 and almost nothing in
  month 1; a nice player gets 0-2 beefs, a careless one 7-10.

### 7.3 Trends
Each genre and subgenre has a popularity curve that moves via a seeded random walk,
seasonal effects, viral events and the influence of hits (the player's hits included).
Trends also cover BPM ranges, sounds (e.g. sliding 808s, sped-up vocals) and moods.
Trends are visible but only partially, via charts, Chirp and "industry insight" reports
you can pay for.

### 7.4 Competitors
Rival producers sell beats on BeatHub; rival studios and labels compete for artists, studio
bookings and chart space. They grow, merge or go bankrupt.

**As built (Milestone 3, update 1):** 15 fixed characters who never retire plus 86 generated artists and
19 producers. Fame is 0-100 on a log scale of monthly listeners (100 up to 100 million). Each week it moves
toward what talent supports at that point of a career (about 60 weeks to bloom, a prime of 2.5-8 years) and
toward how recent songs are doing. Careers go unknown, rising, buzzing, signed, star, fading; five labels sign
and drop artists; people past their prime may quit and a newcomer takes their place. Songs come out on Fridays,
peak after about ten days, fade over weeks, and 3% go viral later. Streamly's Top 50 comes out every Monday and
pulls genre trends a little. Personality decides how often someone releases and what they post on Chirp.
On BeatHub, rival producers sell too: you're ranked against them weekly, and a genre crowded with rivals sells up
to 10% less (or up to 10% more when it's quiet). Your buyers are real artists who are still coming up, and some
mention you on Chirp. Type-beat tags are now the three biggest artists of each genre. Checked over four simulated
years: 3-18 stars at a time, number ones lasting about two weeks, dozens of new faces.

### 7.5 Simulation detail levels
To keep thousands of NPCs cheap, the simulation runs at two levels:
- **Detailed (per minute)**: the player, NPCs in the current area, the player's businesses.
- **Abstract (per in-game day)**: the rest of the industry (releases, streams, deals).

## 8. Businesses and progression

| Stage | Unlock | Gameplay |
|---|---|---|
| 1. Bedroom producer | Start | Make and sell beats, build socials, buy loops and gear, pay rent |
| 2. Freelance producer | Rep + money | Custom beats, collabs, placements, sample packs, renting studio time |
| 3. Studio owner | Lease/buy a property | Furnish rooms, hourly bookings, hire engineers, maintenance |
| 4. Label owner | Company registration + capital | Sign artists, advances, recoupment, A&R, release campaigns, marketing budgets |
| 5. Distributor / publisher | Large catalog + capital | Distribute other labels, publishing admin, sync licensing |
| 6. Entertainment empire | Multiple companies | Venues, management company, merch, festivals, corporate dashboard |

The player can skip or linger in any stage (e.g. stay an elite independent producer).

### Shared business systems
- **Properties**: rent or buy, location affects price and foot traffic, renovations.
- **Employees**: hire with skills and wages, assign roles, morale, firing.
- **Automation**: employees and managers run routine tasks; the player sets policies
  (prices, budgets, release cadence).
- **Contracts**: a generic contract model used everywhere (leases, producer agreements,
  record deals, employment, distribution) with terms, splits, duration and breach rules.
- **Accounting**: a double-entry style ledger per company, taxes, loans, P&L reports.

### Your studio, as built (Milestone 4)
Numbers live in `src/content/business.ts`, packs in `src/content/packs.ts`.

| Building | Rooms | Rent a week | Price | Artists nearby |
|---|---|---|---|---|
| The Loading Dock | 1 | $325 | $42,000 | few |
| The Brickhouse | 2 | $850 | $125,000 | more |
| The Foundry | 3 | $2,400 | $340,000 | many |

- **Terms**: renting takes two weeks' deposit, back when you leave. Buying is cash or a mortgage (25% down, 15 years,
  credit score 640+). Selling costs 6%. Three missed rents end the lease; the equipment stays yours. Without a studio
  the team leaves with their last pay; moving straight to another one brings them along.
- **Sound** (0-100) is the building plus four things you upgrade in three steps each: microphones, desk, acoustics,
  lounge. It decides who comes, what they'll pay, your reviews, how good your own sessions get (up to +10) and gives
  your beats up to +5% when you make them there. Upgraded things break now and then and need a repair.
- **Bookings**: tomorrow is planned every evening at 20:00. Interest = area × how known you are × price × stars ×
  marketing (and a manager). An engineer works up to nine hours a day; you take one session a day if you want.
  Not showing up costs you a one-star review.
- **Staff**: engineers (two per room) and one manager, who brings in people, gets things repaired and can keep the price
  right. New applicants every Monday, better ones for better studios. Wages go out on Mondays; whoever isn't paid quits.
- **Your own sessions** are free in your studio, for artists who think it's good enough.
- **Money** (steady state, week): the Loading Dock about breaks even bare and makes $300-800 with equipment, the
  Brickhouse $1,200-2,700, the Foundry $5,000-8,000.
- **Packs**: 3-8 beats, four hours. A beat can go into one drum kit and one sample pack. Sales fade over weeks; a few good
  packs bring in hundreds of dollars a month, a big catalog of great ones a few thousand.

### Your label, as built (Milestone 5)
Numbers live in `src/content/label.ts`.

- **Starting**: $350 to register plus $1,000 to $10,000 of your own money. Losing the studio stops new meetings and makes
  recording cost more; the label itself goes on.
- **Scouting**: every artist without a label, with their listeners. How good they could get is a guess (1-5) until you pay
  for a report ($90), work with them or know them well. Friends and your talent scout give tips, sometimes about someone
  nobody has heard of yet. Who comes to a meeting depends on your label's name, your studio, Business and how you get along.
- **Deals**

| Deal | Artist's share of songs | Your part of shows | Advance | Length |
|---|---|---|---|---|
| Traditional | 18% | none | normal | 2 years |
| 50/50 split | 50%, after all costs | none | about a third | 1 year |
| 360 | 20% | 20% | almost double | 1.5 years |

  A normal advance is about $250 for a newcomer and $3,500 at 100K listeners. Personalities prefer different deals. Two
  refusals, or a failed push on a shaky deal, end the meeting. The advance, recording and half of a campaign (all of it in
  a 50/50) come back out of the artist's share first.
- **Songs**: an artist finishes one every few weeks ($80 in your studio) and stops when three are waiting. In a session you
  make it together: your beat, your choices, and 5% for you as the producer through BeeMI. The label owns every song and
  keeps it after the artist leaves.
- **Campaigns**: $0 to $10,000 over four channels. Each shows how well it fits and why. Small artists need little money for a
  full campaign, big ones a lot. The forecast is a range that gets tighter with Marketing and a marketer.
- **Money**: streams pay on the 1st. BeeMI keeps 15% for distribution, then artists get their share on a statement.
- **Moods**: no release for 6-12 weeks, no word from you for 4 weeks, or outgrowing their deal makes them complain. You have
  a week to answer. Unhappy artists don't renew, then record at half speed, then stop.
- **Team**: a talent scout, a marketer and an artist manager, one each. Every hire is room for one more artist.
- **Pace** (headless runs, careful play): about even after 3-6 months, $25-65K made after a year with three or four
  artists. A full team of eight can make a few hundred thousand in the first year and over a million by month 18. Signing people
  and then ignoring them earns next to nothing.

### Your group, as built (Milestone 6)
Numbers live in `src/content/empire.ts`. Everything is run from the TopFloor app.

- **Headquarters**: a floor in Harbor Tower, Downtown. $1,500 to register plus four weeks' deposit ($950 a week), and $10,000 to
  $100,000 to start with. All companies share the group's account; you move money in and out. Your label keeps its own.
  Three missed rents cost you the office and your directors, never the companies.
- **Distribution** ($9,000 to start): small labels and artists without a label apply, two to four a week. You see what they
  earn, how fast they say they grow, and which advance they hope for. You pick a cut (10-30%) and an advance, and get one
  try. You are paid on the 1st, and an advance comes back from their part first. A better platform carries more clients (4 to 34) and
  keeps them happier. Your own label stops paying BeeMI's 15%.
- **Publishing** ($4,000): short films, shows, games, ads and movies say what they need: a genre, a feeling and a quality.
  Songs of your label, songs you made with others, and unsold beats can be pitched. Every song has a fixed feeling. A win
  pays $250 to $48,000, shares it with the artist, and gives a released song new listeners. Bigger clients write once
  you have a name. The song rests for 90 days. It also collects 10% extra songwriting money from your label.
- **Management** ($6,000): two artists at first, more with the Management skill or a director. They can be on any label. You keep
  15% or 20% of everything they earn. Jobs (shows, guest verses, brand deals, TV, tours) come in; say yes, no, or ask once for
  25% more. Jobs tire them out, and every personality likes other jobs.
- **Merch**: T-shirts, hoodies, caps and records, for artists you manage or have signed. You pay for the order, they sell
  over about ten weeks and at your shows. The artist gets 35%.
- **The club**: one of three on The Strip, rented or bought at the door.

| Club | People | Rent a week | Price |
|---|---|---|---|
| The Back Room | 150 | $700 | $120,000 |
| Velvet Hall | 550 | $2,600 | $460,000 |
| The Grand | 1,800 | $14,000 | $2,400,000 |

  Sound, lights and bar have three upgrades each and move along with you. Plan a show 5 to 30 days ahead: date (Thursday to
  Sunday), up to three artists, ticket price and promo. Be there after 20:00 and make four choices, or let it run without
  you. Good nights make people talk about the club, which brings bigger names.
- **The festival**: Bayport Sound on the old pier, after six sold-out shows, twice a year at most. Five artists, one of three
  sizes. A weak lineup loses a lot of money.
- **Directors**: one for each company and one for the label. They do the daily work by one of three rules (careful, normal,
  bold), paid every Monday. Better ones get around to more. Signing artists and moving clubs stay your job.
- **The dashboard** shows what every business made this month and what needs you.
- **Pace** (headless runs, careful play): distribution and publishing make a few thousand a month at first and $20-60K after half
  a year. Management makes $15-45K with four known artists. A club makes $10-25K a month in the Back Room and Velvet Hall, and The Grand
  needs big names to pay for itself. All together about $1-3M after 14 months.

### Contract realism (examples)
- Producer deals: flat fee + 2–5 "points" on the master + a publishing split.
- Record deals: advance recouped from artist royalty (traditional 15–20%, or 50/50 net profit deals), 360 deals, term/album commitments.
- Distribution: the distributor keeps 10–30% or a flat fee.

## 9. Parody names (draft)
InstaSnap (Instagram), Chirp (X), ViewTube (YouTube), Streamly (Spotify),
Pear Music (Apple Music), CloudSound (SoundCloud), BeatHub (BeatStars), LoopVault (Splice), BeeMI (BMI), RoomBoss (your studio), SignHere (your label),
TopFloor (your group), Harbor Tower (the office building).
All names live in a single content file so they can be changed in one place.

## 10. City (draft)
One fictional city. Working name **Bayport**. Districts:
- **Eastside**: cheap apartments, where you start; corner stores, local rappers.
- **Midtown**: music stores, mid-range studios, cafés, CloudSound underground scene.
- **Downtown**: label offices, banks, real estate agency, high rents.
- **The Strip**: clubs, venues, nightlife; artists hang out here at night.
- **Arts District**: warehouses (cheap big spaces for studios), galleries, indie scene.
- **Hillside**: luxury homes and high-end studios (late game).

Getting around: walking, bus (cheap, slow), rideshare (fast, costs money), and later your own car.

**As built (Milestone 2):** Eastside (your building, Kwik Mart, bus stop, the road to Midtown) and
Midtown (Noise Depot, Grindhouse Café, bus stop, closed shops for later). Shops keep hours and send you
out at closing: Kwik Mart 7-23 (groceries cheaper than delivery, into your fridge), Noise Depot 10-20,
Grindhouse Café 7-19 (coffee for energy, food, an hour off for mood). Midtown Sound 10-24 (since Milestone 3, update 3:
sessions, artists in the lounge, an engineer to learn from). The phone's Maps app lists places,
hours and Ryda rides.

**Arts District (Milestone 4):** the next street after Midtown. Keystone Realty 9-19 and the three studio buildings; only
the one you rent or own lets you in. From Eastside it takes longer than Midtown, by bus, Ryda or on foot.

**Downtown and The Strip (Milestone 6):** two more streets after the Arts District, by bus, Ryda or on foot. Downtown has
Harbor Tower with your office. The Strip has the three clubs and the old pier, where the festival takes place.

## 11. Character creation
Name, producer alias, appearance (skin tone, hair, outfit from pixel-art parts) and a
**background** that sets starting skills and money. Draft backgrounds:
- **Self-taught**: higher Drum Programming and Sound Design, little money.
- **Music school dropout**: higher Melody & Composition and Mixing, student debt.
- **Club DJ**: higher Marketing and Scene Rep, contacts at The Strip, weaker production skills.

## 12. Open questions
- None right now. New ones will be added as milestones are planned.
