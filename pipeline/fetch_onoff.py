"""
fetch_onoff.py  —  on/off splits for every player on all 30 teams

"On/off" = the team's ratings while a player is ON the court vs OFF it.
The matchup model uses it to estimate what an injury costs a team:
if a player is out, the team spends all game in its "player off" state.

We pull every team (not just the Jazz) so the model can adjust for the
OPPONENT's injuries too. One request per team, so this takes ~1 minute.

Output: docs/data/onoff.json  (one row per player per team)
"""

from nba_api.stats.endpoints import teamplayeronoffsummary
from nba_api.stats.static import teams as static_teams

from common import call_nba, current_season, save_json, to_records

KEEP = ["VS_PLAYER_ID", "VS_PLAYER_NAME", "GP", "MIN", "OFF_RATING", "DEF_RATING", "NET_RATING"]


def flip_name(name):
    """The NBA lists names here as 'Last, First'. Turn them into 'First Last'."""
    if "," in str(name):
        last, first = [part.strip() for part in name.split(",", 1)]
        return f"{first} {last}"
    return name


def team_onoff(team, season):
    tables = call_nba(teamplayeronoffsummary.TeamPlayerOnOffSummary, table=None,
                      team_id=team["id"], season=season,
                      measure_type_detailed_defense="Advanced")
    on, off = tables[1][KEEP], tables[2][KEEP]          # [1] = player on, [2] = player off
    # Line up each player's ON row next to his OFF row (an XLOOKUP on player ID).
    df = on.merge(off.drop(columns=["VS_PLAYER_NAME", "GP"]), on="VS_PLAYER_ID",
                  suffixes=("_ON", "_OFF"), how="left")
    df = df.rename(columns={"VS_PLAYER_ID": "PLAYER_ID", "VS_PLAYER_NAME": "PLAYER"})
    df["PLAYER"] = df["PLAYER"].map(flip_name)
    df.insert(0, "TEAM_ID", team["id"])
    df.insert(1, "TEAM_ABBREV", team["abbreviation"])
    return df


def main():
    season = current_season()
    print(f"On/off splits, all teams, {season}")
    rows = []
    for team in sorted(static_teams.get_teams(), key=lambda t: t["abbreviation"]):
        print(f"  - {team['abbreviation']}", end="", flush=True)
        df = team_onoff(team, season)
        print(f" ({len(df)} players)")
        rows.extend(to_records(df))
    save_json("onoff.json", rows, season,
              note="MIN_ON/MIN_OFF = total minutes the team played with the player on/off the court. Ratings per 100 possessions.")
    return len(rows)


if __name__ == "__main__":
    main()
