"""
common.py  —  shared tools that every pipeline script uses

Think of this file like a "helpers" tab in a financial model: the other
scripts all point to it, so a fix made here applies everywhere at once.

It provides:
  - JAZZ_TEAM_ID and current_season()  : constants every script needs
  - call_nba()   : asks stats.nba.com for a table, politely, with retries
  - to_records() : turns a table into a list of rows the website can read
  - save_json()  : saves data into docs/data/ with a "last updated" stamp
"""

import json
import time
from datetime import date, datetime, timezone
from pathlib import Path

# ---------------------------------------------------------------------------
# Constants
# ---------------------------------------------------------------------------

# Every NBA team has a permanent ID in the NBA's stats system. This is the Jazz's.
JAZZ_TEAM_ID = 1610612762

# Where the data files go. Path(__file__) is this file's own location;
# .parent.parent climbs from pipeline/ up to the Jazz-Analytics folder.
PROJECT_DIR = Path(__file__).resolve().parent.parent
DATA_DIR = PROJECT_DIR / "docs" / "data"

# Seconds to wait between requests. stats.nba.com blocks people who ask
# for too much too fast, so we pace ourselves.
PAUSE_SECONDS = 0.8


def current_season(today=None):
    """Return the NBA season label, e.g. '2026-27'.
    The season starts in October, so Oct-Dec belong to the season starting that year."""
    today = today or date.today()
    start_year = today.year if today.month >= 10 else today.year - 1
    return f"{start_year}-{str(start_year + 1)[-2:]}"


# ---------------------------------------------------------------------------
# Talking to stats.nba.com
# ---------------------------------------------------------------------------

def call_nba(endpoint_class, table=0, retries=3, **params):
    """Request one table from stats.nba.com and return it as a pandas DataFrame.

    endpoint_class : which NBA report to ask for (from nba_api), e.g. LeagueDashTeamStats
    table          : some reports return several tables; 0 means "the first one",
                     None means "give me all of them" (as a list)
    params         : the report's filters, e.g. season="2026-27"

    If a request fails (the NBA site is often slow), wait a bit longer and
    try again, up to `retries` times, like hitting "Refresh" on a data
    connection that timed out.
    """
    last_error = None
    for attempt in range(1, retries + 1):
        try:
            result = endpoint_class(timeout=60, **params)
            time.sleep(PAUSE_SECONDS)                  # be polite before the next call
            frames = result.get_data_frames()
            return frames if table is None else frames[table]
        except Exception as err:                       # any failure: note it and retry
            last_error = err
            wait = attempt * 5                         # 5s, then 10s, then 15s
            print(f"    attempt {attempt} failed ({type(err).__name__}); retrying in {wait}s")
            time.sleep(wait)
    raise RuntimeError(f"{endpoint_class.__name__} failed after {retries} tries: {last_error!r}")


# ---------------------------------------------------------------------------
# Saving data for the website
# ---------------------------------------------------------------------------

def to_records(df):
    """Turn a DataFrame (a table) into a list of rows, one dict per row.

    Example row: {"TEAM_NAME": "Utah Jazz", "OFF_RATING": 108.4, ...}
    Going through pandas' own JSON converter turns blank cells (NaN) into
    null, which is the standard "empty cell" marker the website understands.
    """
    return json.loads(df.to_json(orient="records"))


def save_json(filename, data, season=None, note=""):
    """Save data to docs/data/<filename> with a small header ("meta").

    The header records when the data was pulled and for which season,
    like the "as of" date on a rent roll.
    """
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    payload = {
        "meta": {
            "updated_utc": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
            "season": season or current_season(),
            "source": "stats.nba.com via nba_api",
            "note": note,
        },
        "data": data,
    }
    path = DATA_DIR / filename
    with open(path, "w") as f:
        json.dump(payload, f, indent=1)
    size_kb = path.stat().st_size / 1024
    print(f"    saved docs/data/{filename}  ({size_kb:.0f} KB)")
    return path
