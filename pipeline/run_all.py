"""
run_all.py  —  run the whole data pipeline in one go

Like a macro that refreshes every data tab in a workbook, in order.
If one step fails, it reports the problem and keeps going with the rest,
so one hiccup doesn't throw out all the other fresh data.

How to run (from the Jazz-Analytics folder):
  python3 pipeline/run_all.py
Takes about a minute and a half, mostly spent pausing politely between requests.
"""

import sys
import time

import build_assets
import fetch_injuries
import fetch_lineups
import fetch_onoff
import fetch_players
import fetch_schedule
import fetch_teams

STEPS = [
    ("Teams", fetch_teams.main),
    ("Players", fetch_players.main),
    ("Lineups", fetch_lineups.main),
    ("Schedule", fetch_schedule.main),
    ("On/off", fetch_onoff.main),
    ("Injuries", fetch_injuries.main),
    ("Asset Vault", build_assets.main),
]


def main():
    start = time.time()
    results = []
    for name, step in STEPS:
        try:
            rows = step()
            results.append((name, "OK", rows))
        except Exception as err:
            print(f"  !! {name} failed: {err!r}")
            results.append((name, "FAILED", 0))
        print()

    print("=" * 40)
    for name, status, rows in results:
        print(f"  {name:<10} {status:<7} {rows} rows")
    print(f"  Finished in {time.time() - start:.0f} seconds")

    # Exit code 1 tells any scheduler "something went wrong" (0 means all good).
    sys.exit(0 if all(s == "OK" for _, s, _ in results) else 1)


if __name__ == "__main__":
    main()
