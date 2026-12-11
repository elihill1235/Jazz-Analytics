"""
test_connection.py  —  Step 1: can this Mac pull NBA data?

What it does:
  1. Checks your Python version.
  2. Pulls this season's advanced team stats from stats.nba.com.
  3. Prints the Jazz's ratings so you can confirm the data looks right.

How to run (from the Jazz-Analytics folder, with the virtual environment on):
  python pipeline/test_connection.py
"""

import sys
from datetime import date

# Every NBA team has a permanent ID in the NBA's stats system. This is the Jazz's.
JAZZ_TEAM_ID = 1610612762


def current_season(today=None):
    """Return the NBA season label, e.g. '2026-27'.
    The season starts in October, so Oct-Dec belong to the season starting that year."""
    today = today or date.today()
    start_year = today.year if today.month >= 10 else today.year - 1
    return f"{start_year}-{str(start_year + 1)[-2:]}"


def main():
    print(f"Python version: {sys.version.split()[0]}")
    if sys.version_info < (3, 10):
        print("Python 3.10 or newer is needed. Install the latest from python.org, then try again.")
        sys.exit(1)

    # nba_api is a free library that talks to stats.nba.com for us.
    try:
        from nba_api.stats.endpoints import leaguedashteamstats
    except ImportError:
        print("nba_api isn't installed. Run:  pip install -r requirements.txt")
        sys.exit(1)

    season = current_season()
    print(f"Pulling {season} advanced team stats from stats.nba.com ...")

    try:
        df = leaguedashteamstats.LeagueDashTeamStats(
            season=season,
            measure_type_detailed_defense="Advanced",  # ratings, pace, etc.
            per_mode_detailed="PerGame",
            timeout=60,
        ).get_data_frames()[0]
    except Exception as err:
        print("Could not get data from stats.nba.com.")
        print("Error:", repr(err))
        print("Copy this whole output and paste it back to Claude.")
        sys.exit(1)

    print(f"OK: received {len(df)} teams.\n")

    jazz_rows = df[df["TEAM_ID"] == JAZZ_TEAM_ID]
    if jazz_rows.empty:
        print("Got data, but couldn't find the Jazz in it. Paste this output back to Claude.")
        print("Columns received:", list(df.columns))
        sys.exit(1)
    jazz = jazz_rows.iloc[0]

    def stat(col):
        """Show a stat and its league rank (1 = best), if the rank column exists."""
        value = jazz.get(col)
        rank = jazz.get(f"{col}_RANK")
        rank_text = f"  (rank {int(rank)} of 30)" if rank is not None else ""
        return f"{value}{rank_text}"

    print(f"{jazz['TEAM_NAME']}  |  {int(jazz['W'])}-{int(jazz['L'])} in {int(jazz['GP'])} games")
    print(f"  Offensive rating: {stat('OFF_RATING')}")
    print(f"  Defensive rating: {stat('DEF_RATING')}")
    print(f"  Net rating:       {stat('NET_RATING')}")
    print(f"  Pace:             {stat('PACE')}")
    print("\nAll good. Paste this output back to Claude to start Step 2.")


if __name__ == "__main__":
    main()
