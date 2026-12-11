# Utah Jazz Analytics

A personal analytics site about the Utah Jazz: a matchup model that projects each game and compares it with the Vegas spread, plus an injury report, a player database, a Lineup Lab, a Trade Analyzer and an Asset Vault of future draft picks.

**Live site:** https://elihill1235.github.io/Jazz-Analytics/

**Status:** early build. The Game Preview page and matchup model v1 are live; the other sections are coming.

## How it's organized

| Folder / file | What it's for |
|---|---|
| `pipeline/` | Python scripts that download NBA stats and save them as data files |
| `model/` | The matchup model's code (the "formulas") |
| `config/model_weights.yaml` | The model's adjustable weights (the "assumptions tab") |
| `docs/` | The website itself, served by GitHub Pages |
| `docs/data/` | Data files the pipeline saves for the website to read |
| `requirements.txt` | The Python libraries the project needs |
| `PROJECT_PLAN.md` | Goals, decisions and progress |

Data comes from stats.nba.com via the open-source [nba_api](https://github.com/swar/nba_api) library.
