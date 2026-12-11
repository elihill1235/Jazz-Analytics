# Code Walkthrough: How the Jazz Analytics Project Works

*Written December 9, 2026, after steps 1–4; website sections added December 11. A plain-language tour of every file and command so far, for someone new to coding. Excel comparisons throughout.*

---

## 1. The big picture: an assembly line

The project is three stations in a row. Each one hands its output to the next.

```
 stats.nba.com          PIPELINE               DATA FILES             MODEL                 WEBSITE (later)
 (the NBA's data)  -->  pipeline/*.py   -->   docs/data/*.json  -->  model/*.py     -->   docs/*.html
                        "download &           "the data tabs"        "the formulas"        "the dashboard"
                         clean"                                       + config/*.yaml
                                                                      "the assumptions"
```

In Excel terms, it's a workbook with:
- **Data tabs** that refresh from an outside source (the pipeline fills them)
- **An assumptions tab** you edit by hand (`config/model_weights.yaml`)
- **A calculations tab** that never changes unless the logic changes (`model/matchup.py`)
- **An output tab** that shows the answer (`model/preview.py` now, the website later)

Why split it up instead of one big file? Same reason you don't put raw data, assumptions and formulas in one cell range: when something breaks, you know which station to look at, and you can change one piece without touching the others.

---

## 2. The tools

| Tool | What it is | Excel comparison |
|---|---|---|
| **Python** | The programming language everything is written in | The formula language, but far more powerful |
| **Library** | Pre-written code someone else made that we borrow | An add-in, like the Analysis ToolPak |
| **pip** | The installer that downloads libraries | Excel's "Get Add-ins" button |
| **Terminal / shell** | A text window where you type commands instead of clicking | Like typing in the Run box instead of using the Start menu |

**The three libraries** (listed in `requirements.txt`):
- **nba_api**: knows how to ask stats.nba.com for each report. Without it we'd have to work out the NBA's web addresses ourselves.
- **pandas**: works with tables in Python. A pandas "DataFrame" is basically a worksheet: rows, named columns, and tools to filter, sort and merge.
- **pyyaml**: reads `.yaml` settings files.

**File types you'll see:**

| Extension | What it is |
|---|---|
| `.py` | Python code (instructions the computer runs) |
| `.yaml` | Settings in a human-friendly format: `name: value`, one per line |
| `.json` | Data in a format websites read: a header plus a list of rows |
| `.md` | "Markdown": plain text with light formatting (`#` = heading, `**bold**`). This file is one. |
| `.txt` | Plain text |
| `.gitignore` | A list of files Git should never upload (caches, secret keys) |

---

## 3. How to read Python (just what's in this project)

You don't need to write Python from scratch to follow along. You need to recognize these patterns.

**Comments: notes for humans.** Anything after `#`, or between triple quotes `"""..."""` at the top of a file or function, is ignored by the computer. Every file here starts with a big comment explaining what it does. Read those first.

```python
# Seconds to wait between requests.
PAUSE_SECONDS = 0.8
```

**Variables: named cells.** `PAUSE_SECONDS = 0.8` stores 0.8 under that name, like naming a cell in Excel (Formulas > Define Name). ALL_CAPS names are constants: values set once that don't change.

**Functions: custom formulas.** `def` defines a reusable formula with inputs and an output.

```python
def blended(team, col, blend):
    ...
    return blend["full_season"] * team[col] + blend["last_10_games"] * recent
```

This is like writing your own Excel function `=BLENDED(team, column, weights)`. Elsewhere the code "calls" it: `blended(jazz, "OFF_RATING", blend)`. `return` is the answer the formula spits out.

**Dictionaries: labeled lists.** `{"W": 6, "L": 18}` stores values by label. `team["W"]` looks up the "W" value, like INDEX/MATCH on a column header. Each team, player and game in our data is a dictionary.

**Lists: plain lists.** `["Base", "Advanced", "Four Factors"]`, in order, no labels.

**Loops: do this for each item.**

```python
for measure in ["Advanced", "Four Factors", "Opponent"]:
    extra = pull(season, measure)
```

"For each report name in this list, pull that report." Like filling a formula down a column.

**If statements: IF().**

```python
if j_rest == 0:
    b2b -= adj["back_to_back_penalty"]
```

"If the Jazz had zero days of rest, subtract the back-to-back penalty." `-=` means "subtract from itself," so `x -= 1.5` is the same as `x = x - 1.5`.

**f-strings: text with blanks filled in.** `f"Pulling {season} stats"` becomes "Pulling 2026-27 stats". Like `="Pulling "&A1&" stats"` in Excel. Things like `{value:.1f}` mean "show 1 decimal place."

**try / except: IFERROR().**

```python
try:
    df = ...ask the NBA...
except Exception as err:
    print("Could not get data")
```

"Try this; if it fails, do this instead of crashing."

**`import`: load a library or another file.** `from nba_api.stats.endpoints import leaguedashteamstats` borrows one tool from the nba_api library. `from common import call_nba` borrows our own helper from `common.py`.

**`if __name__ == "__main__": main()`** appears at the bottom of every script. It means "if someone runs this file directly, start at `main()`." It lets `run_all.py` borrow each script's `main()` without accidentally running it twice. You can treat it as boilerplate.

---

## 4. File by file

### Project root

**`PROJECT_PLAN.md`**: the project's memory: goals, decisions, status, next steps. Give it to Claude at the start of any new chat.

**`README.md`**: the front page people see on GitHub. Kept short and portfolio-facing.

**`requirements.txt`**: the list of libraries. On a new computer, `pip install -r requirements.txt` installs them all. It's like the "this model requires these add-ins" note on a workbook's cover tab.

**`.gitignore`**: files never to upload: Python's cache files, Mac clutter (`.DS_Store`), and `.env` (where a secret key like an odds API key would go).

### `pipeline/`: downloading the data

**`test_connection.py`**: the "smoke test" from step 1. It pulls one report (advanced team stats), finds the Jazz row and prints four numbers. If this works, the whole connection works. It's like testing a data connection with one query before building the full workbook on it.

**`common.py`**: shared helpers every other script uses, like a helpers tab:
- `JAZZ_TEAM_ID = 1610612762`: the Jazz's permanent ID in the NBA's system. Every report identifies teams by number, not name.
- `current_season()`: works out "2026-27" from today's date (October onward counts as the new season).
- `call_nba()`: asks the NBA for a report. Two important habits are built in:
  - **Pausing** 0.8 seconds after each request. Rapid-fire requests get you blocked.
  - **Retrying** up to 3 times (waiting 5, 10, then 15 seconds), because the NBA site is often slow.
- `to_records()`: turns a pandas table into a list of rows the website can read. Blank cells become `null`, the standard "empty" marker.
- `save_json()`: writes a file into `docs/data/` with a header recording when it was pulled and for which season, like the "as of" date on a rent roll.

**`fetch_teams.py`** → `teams.json`: all 30 teams, one row each.
- It pulls four NBA reports (Base box score, Advanced ratings, Four Factors, Opponent stats) and **merges** them side by side on `TEAM_ID`. A merge is exactly an XLOOKUP. The code skips columns that already exist so nothing is duplicated (every report repeats GP, W and L).
- Then it pulls Advanced and Four Factors again for **the last 10 games only** and renames those columns with an `L10_` prefix (`L10_NET_RATING`), so recent and season numbers never get mixed up.
- It adds 3-letter codes (UTA, LAL) from nba_api's built-in team list. That step doesn't need the internet.
- It checks there are exactly 30 rows, like footing a column.

**`fetch_players.py`** → `players.json` and `player_careers.json`
- Roster (bio info), Base and Advanced player stats, merged on `PLAYER_ID`.
- **"Outer" merge**: keeps players who appear in *either* table, so it covers both a rostered player who hasn't played and a player traded away mid-season. An XLOOKUP only keeps the left table's rows; an outer merge keeps everyone. The `ON_ROSTER` column flags who's still on the team.
- On/off splits for the Jazz.
- Career history: one request per player (18 requests), looped.

**`fetch_lineups.py`** → `lineups.json`: all 266 five-man Jazz lineups with season-total minutes, plus-minus and ratings. The NBA stores each lineup's players as one string like `-1628374-1641718-...-`, so the code splits it into a clean list of five IDs.

**`fetch_schedule.py`** → `schedule.json`: every regular-season game for all 30 teams (1,230).
- NBA game IDs start with a type code: `001` preseason, `002` regular season, and so on. Keeping only `002` drops preseason.
- It keeps 14 of the NBA's 200+ columns and renames them to plain English.
- Unplayed games have their scores blanked out, so a future game never looks like a 0–0 result.

**`fetch_onoff.py`** → `onoff.json`: on/off splits for every player on every team (496 rows, one request per team). The NBA lists names here as "Dončić, Luka", so `flip_name()` turns them into "Luka Dončić".

**`run_all.py`**: the "refresh all" button. It runs each script's `main()` in order. If one fails, it reports it and keeps going, then prints a summary table. It ends with an "exit code" (0 = all good, 1 = something failed), which a scheduler can check later.

### `config/`: the assumptions

**`model_weights.yaml`**: every adjustable number in the model, each with a note. Indentation matters: the indented lines "belong to" the line above them, the way sub-items belong to a heading.

**`game_inputs.yaml`**: the per-game inputs you type in: the game date (blank = next game), the Vegas spread, and injury lists. A list in YAML looks like:

```yaml
jazz_out:
  - Lauri Markkanen
  - Jaren Jackson Jr.
```

or `[]` for an empty list.

### `model/`: the formulas

**`matchup.py`**: the model. Each component is its own function, so you can study one at a time:

| Function | What it does | Excel comparison |
|---|---|---|
| `load_all()` | Reads every data file and both settings files | Opening the linked workbooks |
| `league_avg()` | Average of a stat across 30 teams | `=AVERAGE(column)` |
| `blended()` | 70% season + 30% last-10 | `=0.7*A2+0.3*B2` |
| `efficiency_approach()` | Jazz ORtg + (opp DRtg − league avg), and the reverse, times pace | A comp adjustment grid |
| `fit_four_factors()` | Regression: which factors predict points, and by how much | `=LINEST()` |
| `four_factors_approach()` | Predicts this matchup's four factors, then prices them with the regression | Applying LINEST coefficients |
| `three_point_profile()` | 3-point points vs. each team's normal night (explainer only) | A sensitivity row |
| `days_of_rest()` / `rest_adjustment()` | Looks up each team's previous game; back-to-back and rest edge | Date math with `MAXIFS` |
| `simplify()` | "Jusuf Nurkić" → "jusuf nurkic" so typed names match | `=LOWER()` plus removing accents |
| `player_impact()` / `injury_adjustment()` | Cost of a missing player from on/off, shrunk for small samples | A weighted adjustment |
| `win_probability()` | Margin → win chance | `=NORM.DIST(margin, 0, 12, TRUE)` |
| `find_game()` | Finds the next Jazz game, or the one on a given date | A filter |
| `project()` | Runs all of the above and builds the bridge | The summary tab |

**`preview.py`**: runs `project()` for one game, prints the readable breakdown, and saves `docs/data/preview.json` for the website to display later.

---

## 5. Commands we ran, and what they do

You won't need these day to day (Claude runs them), but here's what they mean:

| Command | Meaning |
|---|---|
| `cd ~/Documents/Jazz-Analytics` | "Change directory": go into the project folder (like double-clicking into it) |
| `pip install -r requirements.txt` | Install every library listed in requirements.txt |
| `python3 pipeline/test_connection.py` | Run the connection test |
| `python3 pipeline/run_all.py` | Refresh all data (~70 seconds) |
| `python3 model/preview.py` | Project the next Jazz game |
| `python3 model/preview.py 2026-12-14` | Project the game on a specific date (the date is an "argument," an input typed after the command) |

`python3` means "use Python version 3 to run this file."

---

## 6. How the code was tested

Same habits as checking a financial model:

1. **Smoke test:** one small request before building everything (`test_connection.py`).
2. **Footing and cross-footing the data:**
   - 30 teams, and ORtg − DRtg = NetRtg for every one.
   - Lineup minutes add up to team minutes (each minute belongs to exactly one lineup).
   - Schedule results reproduce the official 6–18 record, and 24 played + 58 left = 82.
3. **Test on fake data first:** the model was run on made-up teams before the real data. That caught a real bug: a Jazz injury showed as a *plus* in the bridge. The final number was right, but the display was wrong. It's fixed.
4. **Hand-checking the real output:** for example, Jazz expected offense = 109.8 + 111.5 − 113.2 = 108.1, which matches the printout, and the bridge adds up to the final margin.
5. **Checking sources against each other:** web pages about tomorrow's game gave records that disagreed with the NBA's official data, so they weren't used. Always reconcile a new source against one you trust.

---

## 7. A tour of one run

When you run `python3 model/preview.py`:

1. Python opens `preview.py` and imports the tools from `matchup.py`.
2. `load_all()` reads `teams.json`, `schedule.json`, `onoff.json` and both YAML files.
3. `find_game()` finds the next unplayed Jazz game (Dec 10 @ LAL).
4. `project()` runs each component and adds them up into the bridge.
5. `preview.py` prints everything and saves `preview.json`.

Nothing in that run touches the internet. The model only reads the files the pipeline already saved. That's why the pipeline and model are separate: you can re-run the model 50 times with different weights in a second, without asking the NBA for anything.

---

## 8. The website (step 5)

The website is the output tab. It never calculates anything: it only displays what `model/preview.py` saved in `docs/data/preview.json`.

Three languages run in the browser, each with one job:

| Language | Job | Excel comparison |
|---|---|---|
| **HTML** (`index.html`) | The skeleton: header, menu, and empty slots (`<section id="bridge">`) waiting for content | A report template with named ranges |
| **CSS** (`css/site.css`) | How it looks: colors, fonts, spacing, the phone layout, dark mode | Cell styles and conditional formatting |
| **JavaScript** (`js/*.js`) | Fetches the data file and fills each slot with text and charts | The formulas that pull from the data tab |

**`css/site.css`**: starts with *variables* (`--jazz-edge: #257de0;`), named colors used everywhere else. Change one line and every blue bar changes. A second block re-picks every color for dark mode. Lines starting `@media (max-width: 600px)` are the phone layout: "if the screen is narrower than 600 pixels, use these rules instead."

**`js/common.js`**: helpers every future page will reuse:
- `loadData("preview.json")` downloads a data file. `async`/`await` mean "start the download, wait for it, then carry on."
- `fmt.signed(9.7)` gives "+9.7", and `fmt.pct(0.213)` gives "21%": custom number formats.
- `nickname("Los Angeles Lakers")` gives "Lakers".
- `enableTooltips()` makes any element with a `data-tip="..."` show a little box on hover or tap.
- `showProblem()` shows a plain-English message if the data can't load.

**`js/preview.js`**: one function per section, like the model:
- `renderHero()`: the big spread, the win chance, the headline sentence.
- `whySentence()`: finds the Four Factor with the biggest point value and writes one sentence about it (plus injuries if they swing 1.5+ points).
- `renderVegas()`: the Vegas comparison, or a note saying no line is entered yet.
- `waterfallRows()` and `renderBridge()`: the bridge chart. Each bar starts where the last one ended (a running total), exactly like a valuation bridge. Bars are plain HTML boxes positioned by percentage, so no charting library is needed.
- `renderFactors()`: the Four Factors chart. Bars grow right from the center for a Jazz edge, left for an opponent edge.
- `renderDeeper()`: the six sections that open on click, built from the `<details>` tag, which browsers open and close on their own.
- `main()`: runs them in order. If anything fails, it shows the problem instead of a blank page.

**`esc()`** appears around anything that came from data (like player names). It makes text safe to put into the page, so an unusual character can't break the layout.

**Why `python3 -m http.server`?** For safety, browsers won't let a page opened straight from a folder read other files. That command runs a tiny web server on your own Mac, so the page loads the way it will on the real site. On GitHub Pages this isn't needed.

**How it was tested:** screenshots at desktop and phone width, in light and dark mode, plus a test version with injuries and a Vegas line entered and every section opened. The checks measured that nothing was wider than a phone screen. Testing caught three issues, all fixed: the menu widened the page on phones, a sentence started with a lowercase letter, and zero-value bridge rows showed a stray dot instead of a tick.

---

## 9. Round 2: restyle and four new pages (December 11)

**Shared pieces.** Every page starts with an empty `<header id="site-header">` and `<footer id="site-footer">`. `renderHeader()` and `renderFooter()` in `js/common.js` fill them, so the menu is written once, like a header row you freeze on every sheet. `makeSortable()` lets any table sort when you click a column header: each cell carries its raw number in `data-v="..."`, so 21.2 sorts as a number, not as text.

**The restyle** is almost entirely in `css/site.css`: new color variables (`--purple`, `--black`, `--jazz-edge`) and new fonts. Because every page uses those variables, changing them restyled the whole site at once.

**Players (`js/players.js`).** A `VIEWS` list defines each tab's columns: which data field, its label, how to format it, and a hover explanation. Switching tabs just rebuilds the table from a different column list, like swapping which columns a pivot table shows.

**Lineup Lab (`js/lineups.js`).** `project()` is the builder's formula (the steps are written out on the page under "How the projection works"). `renderBuilder()` draws the player buttons and the result. The table of real lineups is filtered by the minutes slider each time it moves.

**Injury Report (`pipeline/fetch_injuries.py`).** The trickiest code so far, because the data is a PDF, not a table:
1. `find_latest()` tries report addresses from now backward in 15-minute steps until one exists.
2. `pdfplumber` gives every word on each page with its position. `column_edges()` finds where each column starts from the header row; each word is then placed in a column by its left edge, the same way you'd read a printed table.
3. Rows that only show the team once are filled down, like unmerging cells in Excel.
4. Reasons that wrap onto two lines are glued back to the right player.
Testing caught three real bugs: pages 2-4 have no header row, the "Injury/Illness" reasons were mistaken for the page title, and a "NOT YET SUBMITTED" note got glued to the wrong player. The final check matched every listed player against the NBA's own rosters: 33 of 33.

**Model change (`model/matchup.py`).** `status_lists()` picks one team's players for the game's date out of the report; `injury_adjustment()` now takes Out / Doubtful / Questionable lists, ignores spaces, accents and capitals when matching names, and skips duplicates.

**Asset Vault.** Traded picks have no data feed, so the list lives in `config/assets.yaml`, written to be read and edited by a person. `pipeline/build_assets.py` checks every entry has the required fields and converts it to JSON for the page, the same idea as a data-validation rule on an input tab.
