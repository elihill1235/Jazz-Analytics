"""
fetch_teams.py  —  league-wide team stats, all 30 teams, one row per team

Why every team and not just the Jazz?  The matchup model compares the Jazz
with each opponent, and "rank 28 of 30" only means something next to the
other 29. It's like pulling comps for a whole submarket, not one building.

What it pulls (each is a separate NBA report, merged into one table):
  Base          : the box score per game: points, 3PT made/attempted, rebounds...
  Advanced      : offensive/defensive/net rating, pace, true shooting...
  Four Factors  : eFG%, turnover %, offensive rebound %, free-throw rate
                  (for the team AND what it allows opponents)
  Opponent      : what opponents do against this team, e.g. opponent 3PT%
Then it pulls Advanced + Four Factors again for just the LAST 10 GAMES,
so the model can blend season-long numbers with recent form.

Output: docs/data/teams.json
"""

from nba_api.stats.endpoints import leaguedashteamstats
from nba_api.stats.static import teams as static_teams

from common import call_nba, current_season, save_json, to_records

# Columns repeated in every report. We keep them once (from Base) and drop
# the copies, like removing duplicate columns before a VLOOKUP merge.
SHARED_COLS = ["TEAM_NAME", "GP", "W", "L", "W_PCT", "MIN"]

# For the last-10-games pull, only these columns matter for the model.
RECENT_COLS = ["GP", "W", "L", "OFF_RATING", "DEF_RATING", "NET_RATING", "PACE",
               "EFG_PCT", "FTA_RATE", "TM_TOV_PCT", "OREB_PCT",
               "OPP_EFG_PCT", "OPP_FTA_RATE", "OPP_TOV_PCT", "OPP_OREB_PCT"]


def pull(season, measure, last_n_games=0):
    """Pull one NBA team report for all 30 teams."""
    print(f"  - {measure}" + (f" (last {last_n_games} games)" if last_n_games else ""))
    return call_nba(
        leaguedashteamstats.LeagueDashTeamStats,
        season=season,
        measure_type_detailed_defense=measure,  # which report: Base, Advanced, ...
        per_mode_detailed="PerGame",            # per-game averages, not season totals
        last_n_games=last_n_games,              # 0 = whole season
    )


def main():
    season = current_season()
    print(f"Team stats, {season}")

    # 1) Full-season reports, merged side by side on TEAM_ID
    #    (TEAM_ID plays the role of the lookup key in an Excel XLOOKUP).
    table = pull(season, "Base")
    for measure in ["Advanced", "Four Factors", "Opponent"]:
        extra = pull(season, measure)
        # Keep only columns we don't already have, so nothing is duplicated.
        new_cols = [c for c in extra.columns if c not in table.columns and c not in SHARED_COLS]
        table = table.merge(extra[["TEAM_ID"] + new_cols], on="TEAM_ID", how="left")

    # 2) Last-10-games reports. Prefix the columns with L10_ so they never
    #    get confused with the season numbers (L10_NET_RATING vs NET_RATING).
    recent = pull(season, "Advanced", last_n_games=10)
    recent_ff = pull(season, "Four Factors", last_n_games=10)
    ff_cols = [c for c in recent_ff.columns if c not in recent.columns]
    recent = recent.merge(recent_ff[["TEAM_ID"] + ff_cols], on="TEAM_ID", how="left")
    recent = recent[["TEAM_ID"] + [c for c in RECENT_COLS if c in recent.columns]]
    recent = recent.rename(columns={c: f"L10_{c}" for c in recent.columns if c != "TEAM_ID"})
    table = table.merge(recent, on="TEAM_ID", how="left")

    # 3) Add each team's 3-letter code (UTA, DEN...) from nba_api's built-in
    #    team list. This one doesn't need the internet.
    abbrevs = {t["id"]: t["abbreviation"] for t in static_teams.get_teams()}
    table.insert(1, "TEAM_ABBREV", table["TEAM_ID"].map(abbrevs))

    # Quick sanity check, like footing a column in Excel: we expect 30 teams.
    if len(table) != 30:
        print(f"  WARNING: expected 30 teams, got {len(table)}")

    save_json("teams.json", to_records(table), season,
              note="One row per team. *_RANK columns: 1 = best in the league. L10_* = last 10 games.")
    return len(table)


if __name__ == "__main__":
    main()
