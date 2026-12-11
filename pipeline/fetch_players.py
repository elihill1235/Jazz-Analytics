"""
fetch_players.py  —  every Jazz player: bio, this season's stats, on/off, career

What it pulls:
  Roster        : who's on the team now (position, age, how acquired)
  Base stats    : this season's per-game box score for anyone who has played for the Jazz
  Advanced stats: usage, true shooting %, player net rating, PIE...
  On/Off        : team net rating with each player ON the court vs OFF it.
                  This is what the injury adjustment will use later:
                  "when this guy sits, how much worse are the Jazz?"
  Career        : season-by-season history for each current player.

Outputs:
  docs/data/players.json         one row per player, this season
  docs/data/player_careers.json  one row per player per past season
"""

from nba_api.stats.endpoints import (commonteamroster, leaguedashplayerstats,
                                     playercareerstats, teamplayeronoffsummary)

from common import JAZZ_TEAM_ID, call_nba, current_season, save_json, to_records

ROSTER_COLS = ["PLAYER_ID", "PLAYER", "NUM", "POSITION", "HEIGHT", "WEIGHT",
               "AGE", "EXP", "SCHOOL", "HOW_ACQUIRED"]


def season_stats(season, measure):
    """This season's stats for every player who has played for the Jazz."""
    print(f"  - {measure} player stats")
    return call_nba(
        leaguedashplayerstats.LeagueDashPlayerStats,
        season=season,
        team_id_nullable=JAZZ_TEAM_ID,          # Jazz players only
        measure_type_detailed_defense=measure,
        per_mode_detailed="PerGame",
    )


def on_off(season):
    """Team ratings with each player on vs off the court.

    The NBA report returns three tables: [0] overall, [1] player ON, [2] player OFF.
    We line up ON and OFF side by side and compute the difference.
    """
    print("  - on/off splits")
    params = dict(team_id=JAZZ_TEAM_ID, season=season,
                  measure_type_detailed_defense="Advanced")
    tables = call_nba(teamplayeronoffsummary.TeamPlayerOnOffSummary, table=None, **params)
    on, off = tables[1], tables[2]
    keep = ["VS_PLAYER_ID", "MIN", "OFF_RATING", "DEF_RATING", "NET_RATING"]
    merged = on[keep].merge(off[keep], on="VS_PLAYER_ID", suffixes=("_ON", "_OFF"))
    merged = merged.rename(columns={"VS_PLAYER_ID": "PLAYER_ID", "MIN_ON": "ONOFF_MIN_ON",
                                    "MIN_OFF": "ONOFF_MIN_OFF"})
    # The key number: how much better (+) or worse (-) the Jazz's net rating
    # is with this player on the floor. Like an "attributable NOI" per player.
    merged["NET_RATING_ONOFF_DIFF"] = (merged["NET_RATING_ON"] - merged["NET_RATING_OFF"]).round(1)
    return merged


def main():
    season = current_season()
    print(f"Player stats, {season}")

    print("  - roster")
    roster = call_nba(commonteamroster.CommonTeamRoster, team_id=JAZZ_TEAM_ID, season=season)
    roster = roster[[c for c in ROSTER_COLS if c in roster.columns]]

    base = season_stats(season, "Base")
    adv = season_stats(season, "Advanced")

    # Merge Base + Advanced on PLAYER_ID, skipping columns Base already has.
    new_cols = [c for c in adv.columns if c not in base.columns]
    stats = base.merge(adv[["PLAYER_ID"] + new_cols], on="PLAYER_ID", how="left")
    # Drop the NBA's internal working columns (names starting with "sp_work"),
    # and AGE, which the roster already has (two AGE columns would clash in the merge).
    stats = stats[[c for c in stats.columns if not c.startswith("sp_work") and c != "AGE"]]

    # "Outer" merge keeps everyone: current roster players who haven't played yet,
    # AND players who played for the Jazz this season but are gone now.
    players = roster.merge(stats, on="PLAYER_ID", how="outer")
    players["ON_ROSTER"] = players["PLAYER_ID"].isin(roster["PLAYER_ID"])
    players["PLAYER"] = players["PLAYER"].fillna(players["PLAYER_NAME"])

    players = players.merge(on_off(season), on="PLAYER_ID", how="left")
    players = players.sort_values("MIN", ascending=False, na_position="last")

    save_json("players.json", to_records(players), season,
              note="Per-game stats. NET_RATING_ONOFF_DIFF = Jazz net rating with player on minus off.")

    # Career history: one request per current player.
    print(f"  - career history for {len(roster)} players")
    careers = []
    for _, p in roster.iterrows():
        df = call_nba(playercareerstats.PlayerCareerStats, player_id=p["PLAYER_ID"],
                      per_mode36="PerGame")       # table 0 = regular season, by season
        df.insert(1, "PLAYER", p["PLAYER"])
        careers.extend(to_records(df))
    save_json("player_careers.json", careers, season,
              note="Regular season, per game, one row per player per season (and per team if traded mid-season).")
    return len(players)


if __name__ == "__main__":
    main()
