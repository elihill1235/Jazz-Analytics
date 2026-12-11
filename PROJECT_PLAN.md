# Utah Jazz Analytics Site: Project Plan

*Started December 7, 2026. Give this file to Claude at the start of every new chat so it can pick up where the last one ended.*

## About me (read this first, Claude)

- **I'm completely new to coding.** Walk me through every step in plain language: what each file is for, what each command does, and why we're doing it.
- When you can, run and test the code yourself instead of making me run it. When I do need to run something, give me exact copy-paste commands, one step at a time.
- I'm comfortable with Excel, financial models and statistics concepts. Comparisons to Excel help.
- **Also read `PRIVATE_NOTES.md`** in this folder: personal context kept on my Mac only (it's listed in `.gitignore`, so it never goes to GitHub).

## Purpose

A personal analytics website about the Utah Jazz. It serves two goals:

1. A semester project with no hard deadline or required tools.
2. A portfolio piece for sports-industry job applications.

The audience is me and maybe a friend or two. The goal is to have fun and get better at reading, understanding and applying statistics to the Jazz. The site should **explain and project** with the data, not just repost what's already public.

**Design principle:** simple and self-explanatory on the surface (one number and a short "why"), with more depth for anyone who clicks in.

## My original vision (in my own words)

> I want to create a website that is a kind of a fan website, but more so an analytical website for just the Utah Jazz. This is part of my semester project, but I also want it to be part of my portfolio for when I eventually apply for jobs in sports.
>
> One, I want to be able to analyze matchups for the Jazz versus teams. I want to build a model that helps project how matchups affect the actual game result, and then measure that model against the spread from Vegas. I want a part of this website that includes the injury report for both teams that are playing. And I want to pull advanced analytics and regular analytics for every player, so they're all available in one database for Utah Jazz fans.
>
> I probably won't share this website with anybody else, probably just with myself and maybe a friend or two. My vision for this website is to have fun and get better at reading, understanding and applying statistics to sports, and specifically the Utah Jazz.
>
> First and foremost, I want to build a model that helps the user assess how an upcoming game would fare for the Jazz, using a ton of different weighted components that go into every matchup. I also want to pull historical data for every player.
>
> Another part of this website I want to include is a trade analyzer that assesses, based on historical trends, what the Jazz need to trade for. There should also be a part of the website that shows the treasure chest of assets the Jazz have accumulated from past trades and what they have in the future.
>
> This website should be very simple and self-explanatory to use, but if you really want to dive deep into it, it becomes more complex.
>
> I want to include graphics, such as when we analyze 3-point percentage and opponent 3-point percentage, marking where opponents shoot better from three. A lot of websites take NBA data and just put it in front of the public, but I want to actually conceptualize and display this data in a useful way. It should help me as a Jazz fan understand the Jazz better, and help me become more fluent in how the Utah Jazz can improve and what they're doing so far.
>
> I want to pull data on their net rating, defensive rating, offensive rating, and plus-minus with certain lineups on the floor. I want to be able to adjust plus-minus with different lineups that I create. So I want to use real data, but I also want to project by using a model.

## Site sections

| # | Section | What it does |
|---|---------|--------------|
| 1 | **Game Preview / Matchup Model** (build first) | Projects the Jazz margin against each upcoming opponent from weighted parts. Compares the projection with the Vegas spread and tracks the model's record against the spread over time. |
| 2 | **Injury Report** | Injuries for both teams in each game, fed into the model as an injury adjustment. |
| 3 | **Player Database** | Basic and advanced stats for every Jazz player, plus career and historical data. |
| 4 | **Lineup Lab** | Real lineup net, offensive and defensive ratings and plus-minus. Includes a builder to create a custom 5-man lineup and get a projected plus-minus. |
| 5 | **Trade Analyzer** | Compares the Jazz with historically successful teams to find weak spots, and shows which player profiles would fill them. |
| 6 | **Asset Vault** ("treasure chest") | Every future draft pick and swap the Jazz own, with protections and the trade each one came from. |

**Charts to include:** for example, Jazz 3PT% next to opponent 3PT% allowed, marking the zones where opponents shoot better from three.

**Team metrics to track:** net rating, offensive rating, defensive rating, and lineup plus-minus.

## Matchup model: planned parts (weights adjustable)

- Offensive and defensive rating, adjusted for opponent strength
- Four Factors matchup: shooting (eFG%), turnovers, rebounding, free throw rate
- 3PT profile: where the Jazz shoot against where the opponent gives up threes
- Pace
- Home court
- Rest and back-to-backs
- Injuries: each missing player's impact, based on on/off numbers

**Output:** a projected Jazz spread compared with the Vegas line, plus a running scorecard of record against the spread and accuracy.

## Decisions made

- **Hosting:** a free public GitHub repo, with the site hosted free on GitHub Pages.
- **Privacy:** the repo is public, so nothing personal goes in tracked files. Personal notes live in `PRIVATE_NOTES.md` (Mac only, git-ignored).
- **Data:** a Python script pulls NBA data and saves it for the site, because a static page can't fetch NBA data live. Later, GitHub Actions can run the script on a daily schedule.
- **Code style:** clean and heavily commented, with each piece explained as it's built. I'm new to coding.
- **Model weights:** kept in one plain settings file, so I can tune them without editing the model code.
- **Security:** I sign in to GitHub myself (GitHub Desktop or `gh auth login`). Claude never gets my password.

## Constraints found

- **One-time setup on Pro (done Dec 9):** in Settings > Capabilities, allowed stats.nba.com, cdn.nba.com and www.nba.com. (pypi.org and GitHub already worked.)
- **Where the data pull works (tested Dec 9):**
  - Claude's cloud workspace: **blocked.** stats.nba.com hangs up on requests from cloud data centers, even with the sites allowed.
  - Claude's sandbox shell on my Mac (through the Claude desktop app): **works.** Claude runs the pipeline there, so the desktop app must be open on my Mac.
  - My own Mac Terminal should also work, as a fallback.
- **Heads-up for automation:** GitHub Actions runs on cloud servers, so stats.nba.com will probably block it too. A daily auto-update will likely need to run from my Mac instead. To be decided at step 6.
- The Mac sandbox has Python 3.10.12 with nba_api, pandas and pyyaml installed.

## Current status (December 11, 2026, evening)

- This folder lives at `~/Documents/Jazz-Analytics` (moved from Downloads on Dec 11). If it ever moves, re-add it to the chat with + > Add folder.
- `pipeline/test_connection.py` **ran successfully on Dec 9** and received all 30 teams. Jazz: 6-18, offensive rating 108.4 (28th), defensive rating 113.9 (17th), net rating -5.5 (22nd), pace 99.99 (8th).
- **Project structure is set up:**

```
Jazz-Analytics/
  PROJECT_PLAN.md          this file
  README.md                the project's front page on GitHub (portfolio-facing)
  requirements.txt         Python libraries the project needs
  .gitignore               files Git should never upload (caches, secret keys)
  config/
    model_weights.yaml     the model's "assumptions tab": starting weights, editable
  pipeline/                scripts that download NBA data
    test_connection.py
  model/                   the matchup model's code (empty for now)
  docs/                    the website (GitHub Pages publishes this folder)
    data/                  data files the pipeline saves for the site
```

- **Data pipeline v1 is built and ran successfully on Dec 9** (step 3). Run everything with `python3 pipeline/run_all.py` from the Jazz-Analytics folder (about a minute). Claude runs it through the Mac sandbox.

| Script (in `pipeline/`) | Saves to `docs/data/` | What's in it |
|---|---|---|
| `common.py` | (none) | Shared helpers: season label, polite NBA requests with retries, saving JSON with an "updated" stamp |
| `fetch_teams.py` | `teams.json` | All 30 teams: box score, advanced ratings, Four Factors, opponent stats, league ranks, plus last-10-games ratings (`L10_` columns) |
| `fetch_players.py` | `players.json`, `player_careers.json` | Every Jazz player this season (19, incl. 1 no longer on roster): bio, per-game and advanced stats, on/off net rating; career history for the 18 current players |
| `fetch_lineups.py` | `lineups.json` | All 266 five-man Jazz lineups: minutes, plus-minus, ratings, and the 5 player IDs |
| `fetch_schedule.py` | `schedule.json` | All 1,230 regular-season games league-wide, with scores once final (needed for rest/back-to-backs) |
| `fetch_onoff.py` | `onoff.json` | On/off splits for every player on all 30 teams (496 rows), for the injury adjustment |
| `run_all.py` | (all of the above) | Runs every script in order and prints a summary (69 seconds on Dec 9) |

- **Checks passed:** 30 teams; off. rating minus def. rating = net rating for every team; lineup minutes add up to team minutes (1,162); schedule results match the 6-18 record; 82 Jazz games (24 played, 58 to go).
- **Data quirks to handle in the model:**
  - On/off numbers are noise for low-minute players (three players with 1.5 total minutes show +80 or more). The injury adjustment needs a minimum-minutes rule or shrinkage toward zero.
  - Markkanen (8 games) and Jackson Jr. (4 games) have missed a lot of time, so their on/off is also small-sample.
  - Jazz last 10 games: 5-5 with net rating +2.5, against -5.5 for the season. The recency blend weight matters a lot right now.

- **Matchup model v1 is built and ran on Dec 9** (step 4). Run it with `python3 model/preview.py` (or add a date: `python3 model/preview.py 2026-12-14`). It prints a breakdown and saves `docs/data/preview.json` for the website.
  - `model/matchup.py`: the formulas, one function per component. `model/preview.py`: prints the readable preview.
  - **How it works:** like an appraisal, it values the matchup two ways and reconciles them (70/30). (A) Efficiency approach: Jazz ORtg + (opponent DRtg - league avg), and the reverse, times expected pace. (B) Four Factors approach: predicts this matchup's eFG%, TOV%, OREB% and FTA rate, then converts them to points with a regression fit on all 30 teams (R² 0.97). Then it adds home court (±2.0), rest (back-to-back -1.5; 0.5 per extra rest day, capped at ±1.5) and injuries (on/off, shrunk for small samples). The 3-point profile is calculated but weighted 0 to avoid double-counting.
  - Season and last-10 numbers are blended 70/30. The win probability assumes results land within a 12-point standard deviation of the projection.
  - **`config/model_weights.yaml` was restructured** around the two-approach reconciliation. All values are still starting guesses.
  - **`config/game_inputs.yaml` (new):** fill in before each game with the Vegas spread and injury lists (out / questionable, both teams). Accents and capitals don't matter in names.
  - **First projection (Jazz @ Lakers, Dec 10, no injuries entered):** efficiency -8.1, Four Factors -6.8, reconciled -7.7, home court -2.0, rest 0 (both teams had 3 days off). **Projected margin -9.7 (Jazz +9.7), win probability 21%.** The biggest single factor is turnovers (-7.4 pts): the Jazz turn it over a lot, and the Lakers force turnovers on 18.0% of possessions.
  - Regression "prices" (points per 100 per 1 percentage point): eFG% +1.41, TOV% -1.42, OREB% +0.73, FTA rate +0.17.
  - Testing: the model was first run on made-up data, which caught a sign error in the injury lines of the bridge (fixed). The real run was then checked by hand.
- **Game Preview page is built (step 5, Dec 11).** It lives in `docs/` and reads `docs/data/preview.json`:
  - `docs/index.html` (page layout and menu), `docs/css/site.css` (colors, fonts, light and dark mode), `docs/js/common.js` (shared helpers: load data, number formats, tooltips), `docs/js/preview.js` (builds each section), `docs/fonts/` (Barlow and Barlow Condensed, stored with the site, free under the SIL Open Font License).
  - Layout: big projected spread and win chance on top, a one-line "why", the Vegas comparison once a line is entered; then a bridge chart (how the projection adds up), a Four Factors chart (where the game is won and lost) and six "go deeper" sections that open on click. The menu lists the other five sections as "soon."
  - Design: cool off-white, deep purple text, Jazz gold accent. Blue = helps the Jazz, red = helps the opponent (color pair checked for colorblind readers). Works on phones and in dark mode.
  - `model/matchup.py` now also saves the arena, city and tip-off time for the page.
  - To view it on the Mac: `python3 model/preview.py`, then `python3 -m http.server -d docs` and open http://localhost:8000. (Double-clicking index.html doesn't work: browsers block a page opened from a folder from reading data files.)
  - A private preview copy is published on claude.ai: https://claude.ai/artifact/Ppw2WWxjdri1SoFGzfM1MW (it doesn't update itself; the real site will be on GitHub Pages).
- **First result to track:** Dec 10 @ Lakers: model Jazz +9.7 (21% win chance). Actual: **Jazz won 120-119.** One game proves nothing, but it's the first entry for the model's scorecard.
- **Current projection (data refreshed Dec 11):** Dec 12 vs Nuggets (Jazz 7-18, Nuggets 12-10): Jazz -1.0, 53% win chance. Biggest gap: turnovers (-6.9) offset by shooting (+6.3). No injuries or Vegas line entered.
- **Site is live (step 6, Dec 11): https://elihill1235.github.io/Jazz-Analytics/**
  - Repo: https://github.com/elihill1235/Jazz-Analytics (public). GitHub Pages publishes the `docs/` folder from the `main` branch. `docs/.nojekyll` tells GitHub to serve the files as-is.
  - I use **GitHub Desktop** to save and upload changes. Claude can't push; I do that part.
  - Folder moved to `~/Documents/Jazz-Analytics` before setting up Git.
  - Privacy: the first upload was accidentally private, which turned out fine. Personal notes were moved to `PRIVATE_NOTES.md` (git-ignored) and the first commit was amended and force-pushed before the repo went public.

### Round 2 (Dec 11): restyle and four new sections
- **Restyle:** Jazz colors (Mountain Purple band, Midnight Black header bar, white pages) and Saira / Saira Condensed fonts, a free alternative to ESPN's proprietary typefaces. Charts: purple = good for the Jazz, red = good for the opponent (colorblind-checked). The header and footer are now built once in `docs/js/common.js` and shared by every page.
- **Players** (`docs/players.html`, `js/players.js`): sortable table with four views (Basics, Shooting, Advanced, Impact), a player panel with bio, key numbers and career points-per-game chart, and a glossary of the stats.
- **Lineup Lab** (`docs/lineups.html`, `js/lineups.js`): a builder (pick five players, get projected net rating and +/- over 48 minutes, with each player's contribution) and the table of all real five-man lineups with a minutes filter and small-sample flags. Only 9 of 274 lineups have played 20+ minutes together.
  - Builder method v1: team net rating + average of each player's (on-court net - team net), trusted in proportion to minutes / (minutes + 250); blended with the lineup's real result by possessions / (possessions + 200). Settings in `config/model_weights.yaml` under `lineup_lab`.
- **Injury Report** (`docs/injuries.html`, `js/injuries.js`, `pipeline/fetch_injuries.py`): reads the NBA's official injury report PDF (ak-static.cms.nba.com, allowed in Claude settings Dec 11). The newest report is found by stepping back in 15-minute increments (Eastern time). Parsing was checked against the on/off rosters: 33 of 33 players who have played matched their listed team.
  - **The model now uses the official report automatically** (`use_official_injury_report: true` in `config/game_inputs.yaml`): Out = 100%, Doubtful = 75% (new setting), Questionable = 50%, Probable/Available = playing. Manual entries are added on top. Players with no minutes this season aren't counted.
- **Asset Vault** (`docs/vault.html`, `js/vault.js`): every future pick 2027-2033, kept by hand in **`config/assets.yaml`** (researched Dec 11 from KSL's tracker, SI and ESPN; sources listed on the page). `pipeline/build_assets.py` turns it into `docs/data/assets.json`. Totals: 10 firsts in 7 drafts (+3 beyond one per year), 11 seconds, 6 picks sent or owed. **Update `config/assets.yaml` after any Jazz trade.**
  - Two items flagged to check: the 2030 Clippers second (league penalty on Clippers picks 2029-2033) and the wording of the 2029 Minnesota protection.
- `pipeline/run_all.py` now runs 7 steps (adds Injuries and Asset Vault), about 70-90 seconds. `requirements.txt` adds pdfplumber and requests.
- Small fixes: duplicate AGE column in players.json removed; old Barlow fonts deleted.

### How to update the live site (the routine)
1. Claude refreshes data and re-runs the model on my Mac: `python3 pipeline/run_all.py`, then `python3 model/preview.py` (with the Desktop app open).
2. In GitHub Desktop, the changed files appear under **Changes**. Type a short summary (e.g. "Update data for Dec 14 game") and click **Commit to main**.
3. Click **Push origin**. The site updates in 1 to 2 minutes.

## Still to decide

- Where the Vegas spreads come from: entered by hand in `config/game_inputs.yaml` for now; later maybe a free odds API (for example, The Odds API's free tier) or a historical dataset.
- ~~Where the injury report comes from.~~ Decided Dec 11: the NBA's official injury report PDF, pulled automatically.
- Data not pulled yet: 3-point shot zones by team (corner vs above-the-break, for the 3PT chart); several past seasons of team stats (for the Trade Analyzer).

## Known model issues to work through together (model review session)

- Team ratings aren't adjusted for strength of schedule.
- The injury adjustment assumes "normal season availability": a star who has missed most games but returns isn't added back.
- Multiple injuries on one team are simply added up, which can overstate the effect.
- The Four Factors approach and the efficiency approach overlap heavily (they're two estimates of the same thing), so the 70/30 reconciliation should be tested, not assumed.
- The regression is fit on this season only (60 data points) and may be unstable early in the season.
- No backtest yet: the model hasn't been measured against past results or Vegas lines.
- Home court (2.0), rest values and the 12-point standard deviation are rules of thumb, not measured.
- On/off can point the wrong way for good players. Example (Dec 11): the injury math says Golden State is *better* without Draymond Green, because the Warriors have played better with him off the floor this season. Is that real or noise?
- The Lineup Lab method double-counts players who usually share the floor; adjusted plus-minus would separate them.

## Next steps (first round)

1. ~~Allow the NBA sites in Claude's settings.~~ Done Dec 9.
2. ~~Run `pipeline/test_connection.py`, then set up the project structure.~~ Done Dec 9.
3. ~~Build the data pipeline: team, player, lineup and schedule data, saved to `docs/data/`.~~ v1 done Dec 9.
4. ~~Build matchup model v1.~~ v1 done Dec 9.
   - Code walkthrough written (`CODE_WALKTHROUGH.md`). **Model review session still to do** (postponed so the website could come first).
5. ~~Build a simple Game Preview page.~~ Done Dec 11.
6. ~~Create the GitHub repo and publish to GitHub Pages.~~ Done Dec 11. Still to decide: how daily updates run (see "Heads-up for automation"); for now it's the manual routine above.
7. ~~Players, Lineup Lab, Injury Report, Asset Vault; restyle.~~ Done Dec 11.
8. **Up next: the model review session** (learn the metrics, fix the known issues below, including the Lineup Lab method).
9. Then: **Trade Analyzer** (needs several past seasons of team data; build after the model review). Also: the 3-point zone chart, and a scorecard of the model's results vs Vegas.

## Prompt to start a new chat

> I'm building a Utah Jazz analytics website, and I'm completely new to coding. Please read PROJECT_PLAN.md and PRIVATE_NOTES.md in my Jazz-Analytics folder first. Then pick up at "Next steps." (Open the Claude desktop app on my Mac so Claude can run the pipeline.) Walk me through each step and explain what you're doing as you go.
