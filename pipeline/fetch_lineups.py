"""
fetch_lineups.py  —  every 5-man Jazz lineup used this season

For each combination of five players who've shared the floor, this pulls
minutes, plus-minus, and offensive/defensive/net rating. It's the raw
material for the Lineup Lab.

Caution for later: many lineups have played only a few minutes, so their
ratings are noisy, like judging a property on one month of rent. The site
will show minutes next to every rating and flag small samples.

Output: docs/data/lineups.json
"""

from nba_api.stats.endpoints import leaguedashlineups

from common import JAZZ_TEAM_ID, call_nba, current_season, save_json, to_records


def pull(season, measure):
    print(f"  - {measure} lineup stats")
    return call_nba(
        leaguedashlineups.LeagueDashLineups,
        season=season,
        team_id_nullable=JAZZ_TEAM_ID,
        group_quantity=5,                       # 5-man units
        measure_type_detailed_defense=measure,
        per_mode_detailed="Totals",             # season totals: total minutes, total +/-
    )


def main():
    season = current_season()
    print(f"Lineups, {season}")

    base = pull(season, "Base")                 # minutes, points, plus-minus
    adv = pull(season, "Advanced")              # ratings per 100 possessions, pace

    new_cols = [c for c in adv.columns if c not in base.columns]
    lineups = base.merge(adv[["GROUP_ID"] + new_cols], on="GROUP_ID", how="left")

    # GROUP_ID looks like "-1628374-1641718-...-". Split it into a clean list
    # of the five player IDs so the site can match lineups to players.
    lineups["PLAYER_IDS"] = lineups["GROUP_ID"].apply(
        lambda g: [int(x) for x in str(g).strip("-").split("-") if x])
    lineups = lineups.sort_values("MIN", ascending=False)

    save_json("lineups.json", to_records(lineups), season,
              note="Season totals per 5-man lineup. Ratings are per 100 possessions; check MIN/POSS for sample size.")
    return len(lineups)


if __name__ == "__main__":
    main()
