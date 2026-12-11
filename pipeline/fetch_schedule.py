"""
fetch_schedule.py  —  the full regular-season schedule for all 30 teams

Why the whole league?  The model's rest adjustment needs to know whether
the OPPONENT played last night too, not just the Jazz.

Each game includes the date, home/away teams, and the final score once it's
played. Preseason games are left out (they don't count).

Output: docs/data/schedule.json
"""

from nba_api.stats.endpoints import scheduleleaguev2

from common import JAZZ_TEAM_ID, call_nba, current_season, save_json, to_records

# NBA game IDs start with a code for the game type:
#   001 = preseason, 002 = regular season, 003 = All-Star, 004 = playoffs, 006 = NBA Cup final
REGULAR_SEASON_PREFIX = "002"

# The NBA's report has 200+ columns; these are the ones we need, renamed to plain English.
COLUMNS = {
    "gameId": "GAME_ID",
    "gameDateEst": "DATE",                 # date in US Eastern time (the NBA's official date)
    "gameDateTimeUTC": "TIPOFF_UTC",
    "gameStatus": "STATUS",                # 1 = not started, 2 = in progress, 3 = final
    "gameStatusText": "STATUS_TEXT",
    "gameLabel": "LABEL",                  # e.g. "Emirates NBA Cup"
    "arenaName": "ARENA",
    "arenaCity": "CITY",
    "homeTeam_teamId": "HOME_ID",
    "homeTeam_teamTricode": "HOME",
    "homeTeam_score": "HOME_PTS",
    "awayTeam_teamId": "AWAY_ID",
    "awayTeam_teamTricode": "AWAY",
    "awayTeam_score": "AWAY_PTS",
}


def main():
    season = current_season()
    print(f"Schedule, {season}")
    print("  - league schedule")
    sched = call_nba(scheduleleaguev2.ScheduleLeagueV2, season=season)

    sched = sched[sched["gameId"].astype(str).str.startswith(REGULAR_SEASON_PREFIX)]
    sched = sched[list(COLUMNS)].rename(columns=COLUMNS)
    sched["DATE"] = sched["DATE"].astype(str).str[:10]          # keep just YYYY-MM-DD

    # Scores show 0 for games not played yet; make those blank instead,
    # so a future game never looks like a 0-0 result.
    not_final = sched["STATUS"] != 3
    sched.loc[not_final, ["HOME_PTS", "AWAY_PTS"]] = None

    # Handy flag so the site can grab Jazz games quickly.
    sched["JAZZ_GAME"] = (sched["HOME_ID"] == JAZZ_TEAM_ID) | (sched["AWAY_ID"] == JAZZ_TEAM_ID)
    sched = sched.sort_values(["DATE", "GAME_ID"])

    jazz = sched[sched["JAZZ_GAME"]]
    played = int((jazz["STATUS"] == 3).sum())
    print(f"    {len(sched)} games league-wide; Jazz: {played} played, {len(jazz) - played} to go")

    save_json("schedule.json", to_records(sched), season,
              note="Regular season only. STATUS 3 = final. Scores are blank until a game is final.")
    return len(sched)


if __name__ == "__main__":
    main()
