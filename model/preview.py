"""
preview.py  —  run the matchup model and print a readable game preview

How to run (from the Jazz-Analytics folder):
  python3 model/preview.py              # next Jazz game (or the date in config/game_inputs.yaml)
  python3 model/preview.py 2026-12-14   # a specific date

It prints the projection and saves docs/data/preview.json for the website.
Before running: refresh data (python3 pipeline/run_all.py) and fill in
config/game_inputs.yaml (Vegas spread, injuries).
"""

import json
import sys
from datetime import datetime, timezone

from matchup import DATA_DIR, find_game, load_all, project


def line(label, value, width=34):
    value = round(value, 1) + 0.0      # turns a "-0.0" into a plain 0.0
    print(f"  {label:<{width}}{value:>+8.1f}")


def main():
    data = load_all()
    game = find_game(data["schedule"], sys.argv[1]) if len(sys.argv) > 1 else None
    r = project(data, game)
    g, b, d = r["game"], r["bridge"], r["details"]

    where = "vs" if g["jazz_home"] else "@"
    print("=" * 46)
    print(f"  {g['date']}   Jazz ({r['records']['jazz']}) {where} {g['opponent']} ({r['records']['opp']})")
    print("=" * 46)

    eff = d["efficiency"]
    print("\nA) Efficiency approach  (points per 100 possessions)")
    print(f"   Jazz offense {eff['jazz_off_rating']} vs {g['opponent_abbrev']} defense {eff['opp_def_rating']} "
          f"(league avg {eff['league_avg_rating']})  -> Jazz score {eff['jazz_pts_per100']}")
    print(f"   {g['opponent_abbrev']} offense {eff['opp_off_rating']} vs Jazz defense {eff['jazz_def_rating']}"
          f"  -> {g['opponent_abbrev']} score {eff['opp_pts_per100']}")
    print(f"   Expected pace {eff['pace']} possessions -> Jazz {eff['jazz_pts']} - {g['opponent_abbrev']} {eff['opp_pts']}")

    ff, fit = d["four_factors"], d["four_factor_fit"]
    print(f"\nB) Four Factors approach  (regression fit R² = {fit['r_squared']:.2f})")
    for name, f in ff["factors"].items():
        print(f"   {name:<26} Jazz {f['jazz_expected']:.3f}  {g['opponent_abbrev']} {f['opp_expected']:.3f}"
              f"   Jazz edge {f['jazz_edge_pts']:+.1f} pts")

    t = d["three_point"]
    print(f"\n3-point profile (explainer): Jazz {t['jazz']['pts_vs_normal']:+.1f} pts vs normal, "
          f"{g['opponent_abbrev']} {t['opp']['pts_vs_normal']:+.1f} -> net {t['net_pts']:+.1f}")

    rest = d["rest"]
    print(f"Rest: Jazz {rest['jazz_rest_days']} day(s), {g['opponent_abbrev']} {rest['opp_rest_days']} day(s)")
    for side in ("jazz", "opponent"):
        inj = d["injuries"][side]
        for p in inj["players"]:
            print(f"Injury ({side}): {p['player']} {p['status']} -> {p['pts']:+.1f} pts to his team "
                  f"(on/off {p['on_off_diff']:+.1f}, min share {p['minutes_share']:.0%}, credibility {p['credibility']:.0%})")
        for name in inj["unmatched"]:
            print(f"  ! Couldn't find '{name}' in {side} on/off data (check spelling, or he hasn't played)")

    print("\nBridge to projected margin (+ = good for Jazz)")
    line("Efficiency approach", b["efficiency_approach"])
    line("Four Factors approach", b["four_factors_approach"])
    w = r["weights_used"]["reconciliation"]
    line(f"Reconciled base ({w['efficiency_approach']:.0%}/{w['four_factors_approach']:.0%})", b["reconciled_base"])
    line("3-point profile (weighted)", b["three_point_profile"])
    line("Home court", b["home_court"])
    line("Rest", b["rest"])
    line("Jazz injuries", b["jazz_injuries"])
    line("Opponent injuries", b["opponent_injuries"])
    print("  " + "-" * 42)
    line("PROJECTED JAZZ MARGIN", b["projected_margin"])
    print(f"  Projected Jazz spread: {r['projected_jazz_spread']:+.1f}    Win probability: {r['win_probability']:.0%}")

    if "vegas" in r:
        v = r["vegas"]
        print(f"  Vegas: Jazz {v['jazz_spread']:+g}   Model minus Vegas: {v['model_minus_vegas']:+.1f} pts"
              f"   Lean: {v['lean'] or 'none (difference too small)'}")
    else:
        print("  Vegas spread not entered (config/game_inputs.yaml)")

    r["generated_utc"] = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    with open(DATA_DIR / "preview.json", "w") as f:
        json.dump(r, f, indent=1)
    print("\nSaved docs/data/preview.json")


if __name__ == "__main__":
    main()
