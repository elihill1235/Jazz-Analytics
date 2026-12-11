"""
matchup.py  —  the matchup model (v1): the "formulas" of the project

Given the Jazz, one opponent, a date and your game inputs, it projects the
Jazz's final margin and shows how each piece contributed, like a model's
"sources of value" bridge.

Structure (each piece is its own function so you can study it alone):
  1. blended()                 season vs. last-10 weighted average of a stat
  2. efficiency_approach()     offense vs. defense ratings -> margin
  3. fit_four_factors()        learns how much each Four Factor is worth in points
     four_factors_approach()   predicts this matchup's Four Factors -> margin
  4. three_point_profile()     explainer: where the 3-point matchup helps or hurts
  5. rest_adjustment()         back-to-backs and rest days
  6. injury_adjustment()       cost of missing players, from on/off data
  7. project()                 puts it all together

Units used everywhere:
  - "per 100" = per 100 possessions (how ratings are expressed)
  - "points"  = actual points in this game = per-100 value x (pace / 100)
  - Positive margin = good for the Jazz.
"""

import json
import math
import unicodedata
from datetime import date
from pathlib import Path

import numpy as np
import yaml

PROJECT_DIR = Path(__file__).resolve().parent.parent
DATA_DIR = PROJECT_DIR / "docs" / "data"
CONFIG_DIR = PROJECT_DIR / "config"
JAZZ_TEAM_ID = 1610612762

# The Four Factors, as (offense column, defense column) pairs.
# Offense column = what the team does; defense column = what it allows opponents to do.
FOUR_FACTORS = {
    "shooting (eFG%)":     ("EFG_PCT", "OPP_EFG_PCT"),
    "turnovers (TOV%)":    ("TM_TOV_PCT", "OPP_TOV_PCT"),
    "off. rebounding (OREB%)": ("OREB_PCT", "OPP_OREB_PCT"),
    "free throws (FTA rate)":  ("FTA_RATE", "OPP_FTA_RATE"),
}


# ---------------------------------------------------------------------------
# Loading inputs
# ---------------------------------------------------------------------------

def load_json(name):
    with open(DATA_DIR / name) as f:
        return json.load(f)["data"]


def load_yaml(name):
    with open(CONFIG_DIR / name) as f:
        return yaml.safe_load(f)


def load_all():
    """Read every data file and settings file the model needs."""
    teams = {t["TEAM_ID"]: t for t in load_json("teams.json")}
    injuries = None
    if (DATA_DIR / "injuries.json").exists():          # the official report, if it's been pulled
        injuries = load_json("injuries.json")
    return {
        "teams": teams,
        "schedule": load_json("schedule.json"),
        "onoff": load_json("onoff.json"),
        "injuries": injuries,
        "weights": load_yaml("model_weights.yaml"),
        "inputs": load_yaml("game_inputs.yaml"),
    }


def league_avg(teams, col):
    """Simple average of a stat across all 30 teams (the 'market average')."""
    return float(np.mean([t[col] for t in teams.values()]))


# ---------------------------------------------------------------------------
# 1. Season vs. recent form
# ---------------------------------------------------------------------------

def blended(team, col, blend):
    """Weighted average of the season number and the last-10-games number.
    e.g. 0.7 x season OFF_RATING + 0.3 x last-10 OFF_RATING.
    If there's no last-10 version of a stat, the season number is used."""
    recent = team.get(f"L10_{col}")
    if recent is None:
        return team[col]
    return blend["full_season"] * team[col] + blend["last_10_games"] * recent


# ---------------------------------------------------------------------------
# 2. Efficiency approach
# ---------------------------------------------------------------------------

def efficiency_approach(jazz, opp, teams, blend):
    """Project each side's points per 100 possessions, then the margin.

    The core idea ("additive method"):
      Jazz expected offense = Jazz ORtg + (Opp DRtg - league average)
    i.e. start from how well the Jazz usually score, then adjust for how much
    better or worse than average this opponent's defense is. Same idea as
    adjusting a comp's rent for a better or worse location.
    """
    lg_rtg = league_avg(teams, "OFF_RATING")
    lg_pace = league_avg(teams, "PACE")

    j_off, j_def = blended(jazz, "OFF_RATING", blend), blended(jazz, "DEF_RATING", blend)
    o_off, o_def = blended(opp, "OFF_RATING", blend), blended(opp, "DEF_RATING", blend)

    jazz_per100 = j_off + o_def - lg_rtg
    opp_per100 = o_off + j_def - lg_rtg
    # Expected possessions: also additive. Two fast teams -> a very fast game.
    pace = blended(jazz, "PACE", blend) + blended(opp, "PACE", blend) - lg_pace

    margin = (jazz_per100 - opp_per100) * pace / 100
    return {
        "league_avg_rating": round(lg_rtg, 1),
        "jazz_off_rating": round(j_off, 1), "jazz_def_rating": round(j_def, 1),
        "opp_off_rating": round(o_off, 1), "opp_def_rating": round(o_def, 1),
        "jazz_pts_per100": round(jazz_per100, 1), "opp_pts_per100": round(opp_per100, 1),
        "pace": round(pace, 1),
        "jazz_pts": round(jazz_per100 * pace / 100, 1),
        "opp_pts": round(opp_per100 * pace / 100, 1),
        "margin": round(margin, 2),
    }


# ---------------------------------------------------------------------------
# 3. Four Factors approach
# ---------------------------------------------------------------------------

def fit_four_factors(teams):
    """Learn how many points per 100 each Four Factor is worth, from this season.

    This is a linear regression (like Excel's LINEST): across all 30 teams'
    offenses AND defenses (60 data points), it finds the coefficients that
    best predict points per 100 from the four factors.
      points per 100 = intercept + b1*eFG% + b2*TOV% + b3*OREB% + b4*FTA rate
    """
    X, y = [], []
    for t in teams.values():
        X.append([t[off] for off, _ in FOUR_FACTORS.values()]); y.append(t["OFF_RATING"])
        X.append([t[dfn] for _, dfn in FOUR_FACTORS.values()]); y.append(t["DEF_RATING"])
    X = np.column_stack([np.ones(len(X)), np.array(X)])      # column of 1s = intercept
    y = np.array(y)
    coefs, *_ = np.linalg.lstsq(X, y, rcond=None)
    predicted = X @ coefs
    r_squared = 1 - ((y - predicted) ** 2).sum() / ((y - y.mean()) ** 2).sum()
    return {
        "intercept": float(coefs[0]),
        "coefs": dict(zip(FOUR_FACTORS, map(float, coefs[1:]))),
        "r_squared": float(r_squared),
    }


def four_factors_approach(jazz, opp, teams, blend, fit, pace):
    """Predict each side's Four Factors in THIS matchup, then convert to points.

    For each factor, same additive idea as the efficiency approach:
      Jazz expected eFG% = Jazz eFG% + (eFG% this opponent allows - league average)
    Then the regression from fit_four_factors() turns factors into points.
    """
    factors, jazz_per100, opp_per100 = {}, fit["intercept"], fit["intercept"]
    for name, (off_col, def_col) in FOUR_FACTORS.items():
        lg = league_avg(teams, off_col)
        j = blended(jazz, off_col, blend) + blended(opp, def_col, blend) - lg   # Jazz offense
        o = blended(opp, off_col, blend) + blended(jazz, def_col, blend) - lg   # opponent offense
        b = fit["coefs"][name]
        jazz_per100 += b * j
        opp_per100 += b * o
        factors[name] = {
            "jazz_expected": round(j, 3), "opp_expected": round(o, 3), "league_avg": round(lg, 3),
            # The Jazz's edge from this factor alone, in points this game:
            "jazz_edge_pts": round(b * (j - o) * pace / 100, 2),
        }
    margin = (jazz_per100 - opp_per100) * pace / 100
    return {"factors": factors, "jazz_pts_per100": round(jazz_per100, 1),
            "opp_pts_per100": round(opp_per100, 1), "margin": round(margin, 2)}


# ---------------------------------------------------------------------------
# 4. Three-point profile (explainer)
# ---------------------------------------------------------------------------

def three_point_profile(jazz, opp, teams):
    """How the 3-point matchup compares with each team's normal night.

    For the Jazz: expected 3PA and 3P% against THIS defense vs. their season
    averages. The difference x 3 points = 3-point points gained or lost vs. normal.
    Same for the opponent. Net = Jazz gain - opponent gain.
    """
    def side(off, dfn):
        lg_pct, lg_att = league_avg(teams, "FG3_PCT"), league_avg(teams, "FG3A")
        exp_pct = off["FG3_PCT"] + dfn["OPP_FG3_PCT"] - lg_pct
        exp_att = off["FG3A"] + dfn["OPP_FG3A"] - lg_att
        normal_pts = 3 * off["FG3A"] * off["FG3_PCT"]
        expected_pts = 3 * exp_att * exp_pct
        return {"season_3pa": off["FG3A"], "season_3p_pct": off["FG3_PCT"],
                "expected_3pa": round(exp_att, 1), "expected_3p_pct": round(exp_pct, 3),
                "pts_vs_normal": round(expected_pts - normal_pts, 2)}

    j, o = side(jazz, opp), side(opp, jazz)
    return {"jazz": j, "opp": o, "net_pts": round(j["pts_vs_normal"] - o["pts_vs_normal"], 2)}


# ---------------------------------------------------------------------------
# 5. Rest
# ---------------------------------------------------------------------------

def days_of_rest(schedule, team_id, game_day):
    """Full days off before this game (0 = second night of a back-to-back)."""
    previous = [date.fromisoformat(g["DATE"]) for g in schedule
                if team_id in (g["HOME_ID"], g["AWAY_ID"]) and date.fromisoformat(g["DATE"]) < game_day]
    if not previous:
        return 3                                   # season opener: treat as fully rested
    return (game_day - max(previous)).days - 1


def rest_adjustment(schedule, jazz_id, opp_id, game_day, adj):
    j_rest, o_rest = days_of_rest(schedule, jazz_id, game_day), days_of_rest(schedule, opp_id, game_day)
    b2b = 0.0
    if j_rest == 0:
        b2b -= adj["back_to_back_penalty"]
    if o_rest == 0:
        b2b += adj["back_to_back_penalty"]
    # Extra rest beyond 3 days doesn't help further, so cap each side at 3.
    edge = adj["rest_day_edge_per_day"] * (min(j_rest, 3) - min(o_rest, 3))
    edge = max(-adj["max_rest_edge"], min(adj["max_rest_edge"], edge))
    return {"jazz_rest_days": j_rest, "opp_rest_days": o_rest,
            "back_to_back_pts": b2b, "rest_edge_pts": round(edge, 2), "total": round(b2b + edge, 2)}


# ---------------------------------------------------------------------------
# 6. Injuries
# ---------------------------------------------------------------------------

def simplify(name):
    """'Jusuf Nurkić' -> 'jusuf nurkic'  (so typed names match regardless of accents/caps)."""
    plain = unicodedata.normalize("NFKD", str(name)).encode("ascii", "ignore").decode()
    return " ".join(plain.lower().replace(".", "").replace("'", "").split())


def player_impact(row, settings, pace):
    """Points per game the team loses if this player sits.

    Team net rating over the season is a minutes-weighted mix of
    "player on" and "player off". If he's out, the team plays all game in its
    "player off" state, so the change is:
        -(net ON - net OFF) x share of minutes he played
    Then shrink toward zero for small samples (credibility weighting).
    """
    on_min, off_min = row.get("MIN_ON") or 0, row.get("MIN_OFF") or 0
    if not on_min or row.get("NET_RATING_ON") is None or row.get("NET_RATING_OFF") is None:
        return 0.0, {}
    share = on_min / (on_min + off_min)
    diff = row["NET_RATING_ON"] - row["NET_RATING_OFF"]
    credibility = on_min / (on_min + settings["shrink_minutes"])
    per100 = -diff * share * credibility
    detail = {"on_off_diff": round(diff, 1), "minutes_share": round(share, 3),
              "credibility": round(credibility, 2)}
    return per100 * pace / 100, detail


def status_lists(entries, abbrev, game_date):
    """Pick one team's players from the official injury report for this game's date,
    sorted into out / doubtful / questionable. (Probable and Available count as playing.)"""
    m, d, y = game_date.split("-")[1], game_date.split("-")[2], game_date.split("-")[0]
    report_date = f"{m}/{d}/{y}"                         # report writes 12/12/2026
    lists = {"out": [], "doubtful": [], "questionable": []}
    for e in entries:
        if e.get("team_abbrev") == abbrev and e.get("date") == report_date:
            key = e["status"].lower()
            if key in lists:
                lists[key].append(e["player"])
    return lists


def injury_adjustment(onoff, team_id, lists, settings, pace):
    """Sum the impact of every listed player on one team.
    lists = {"out": [...], "doubtful": [...], "questionable": [...]}"""
    roster = {simplify(r["PLAYER"]).replace(" ", ""): r for r in onoff if r["TEAM_ID"] == team_id}
    probability = {"out": 1.0,
                   "doubtful": settings.get("doubtful_out_probability", 0.75),
                   "questionable": settings["questionable_out_probability"]}
    players, unmatched, total, seen = [], [], 0.0, set()
    for status in ("out", "doubtful", "questionable"):
        for name in lists.get(status) or []:
            key = simplify(name).replace(" ", "")      # ignore spaces, accents and capitals
            if key in seen:
                continue
            seen.add(key)
            row = roster.get(key)
            if row is None:
                unmatched.append(name)                 # usually: hasn't played for this team this season
                continue
            pts, detail = player_impact(row, settings, pace)
            pts *= probability[status] * settings["impact_weight"]
            total += pts
            players.append({"player": row["PLAYER"], "status": status, "pts": round(pts, 2), **detail})
    return {"players": players, "unmatched": unmatched, "total": round(total, 2)}


# ---------------------------------------------------------------------------
# 7. Putting it together
# ---------------------------------------------------------------------------

def win_probability(margin, sd):
    """Chance the Jazz win, assuming results are normally spread around the
    projection (Excel equivalent: =NORM.DIST(margin, 0, sd, TRUE))."""
    return 0.5 * (1 + math.erf(margin / (sd * math.sqrt(2))))


def find_game(schedule, game_date=None):
    """The Jazz game on game_date, or the next unplayed Jazz game."""
    jazz_games = [g for g in schedule if g["JAZZ_GAME"]]
    if game_date:
        matches = [g for g in jazz_games if g["DATE"] == str(game_date)]
        if not matches:
            raise ValueError(f"No Jazz game on {game_date}")
        return matches[0]
    upcoming = [g for g in jazz_games if g["STATUS"] != 3]
    if not upcoming:
        raise ValueError("No upcoming Jazz games in the schedule")
    return upcoming[0]


def project(data, game=None):
    w, inputs, teams = data["weights"], data["inputs"] or {}, data["teams"]
    game = game or find_game(data["schedule"], inputs.get("game_date"))
    jazz_home = game["HOME_ID"] == JAZZ_TEAM_ID
    opp_id = game["AWAY_ID"] if jazz_home else game["HOME_ID"]
    jazz, opp = teams[JAZZ_TEAM_ID], teams[opp_id]
    blend = w["recency_blend"]

    # The two approaches
    eff = efficiency_approach(jazz, opp, teams, blend)
    fit = fit_four_factors(teams)
    ff = four_factors_approach(jazz, opp, teams, blend, fit, eff["pace"])
    rec = w["reconciliation"]
    base = rec["efficiency_approach"] * eff["margin"] + rec["four_factors_approach"] * ff["margin"]

    # Explainer + adjustments
    three = three_point_profile(jazz, opp, teams)
    home = w["adjustments"]["home_court_points"] * (1 if jazz_home else -1)
    rest = rest_adjustment(data["schedule"], JAZZ_TEAM_ID, opp_id,
                           date.fromisoformat(game["DATE"]), w["adjustments"])
    # Injuries: start from the official NBA report (if pulled and switched on),
    # then add anything typed into config/game_inputs.yaml.
    report = data.get("injuries") if inputs.get("use_official_injury_report", True) else None
    entries = (report or {}).get("entries", [])
    lists_j = status_lists(entries, "UTA", game["DATE"])
    lists_o = status_lists(entries, opp["TEAM_ABBREV"], game["DATE"])
    lists_j["out"] += inputs.get("jazz_out") or []
    lists_j["questionable"] += inputs.get("jazz_questionable") or []
    lists_o["out"] += inputs.get("opponent_out") or []
    lists_o["questionable"] += inputs.get("opponent_questionable") or []
    inj_j = injury_adjustment(data["onoff"], JAZZ_TEAM_ID, lists_j, w["injuries"], eff["pace"])
    inj_o = injury_adjustment(data["onoff"], opp_id, lists_o, w["injuries"], eff["pace"])
    pending = {x["team"] for x in (report or {}).get("not_submitted", [])}
    injury_source = {
        "report_issued_et": (report or {}).get("report_issued_et"),
        "report_url": (report or {}).get("report_url"),
        "jazz_not_submitted": "Utah Jazz" in pending,
        "opp_not_submitted": opp["TEAM_NAME"] in pending,
    }
    # Each total is negative (points that team loses). Jazz losses count against
    # the Jazz; opponent losses count in the Jazz's favor, hence the minus sign.
    injuries = inj_j["total"] - inj_o["total"]
    three_pts = w["three_point_profile_weight"] * three["net_pts"]

    margin = base + three_pts + home + rest["total"] + injuries
    sd = w["betting"]["outcome_sd_points"]

    result = {
        "game": {"date": game["DATE"], "game_id": game["GAME_ID"], "jazz_home": jazz_home,
                 "opponent": opp["TEAM_NAME"], "opponent_abbrev": opp["TEAM_ABBREV"],
                 "label": game.get("LABEL") or "",
                 "arena": game.get("ARENA") or "", "city": game.get("CITY") or "",
                 "tipoff_utc": game.get("TIPOFF_UTC") or ""},
        "records": {"jazz": f'{jazz["W"]}-{jazz["L"]}', "opp": f'{opp["W"]}-{opp["L"]}'},
        "bridge": {                                    # the "sources of value" walk
            "efficiency_approach": eff["margin"],
            "four_factors_approach": ff["margin"],
            "reconciled_base": round(base, 2),
            "three_point_profile": round(three_pts, 2),
            "home_court": home,
            "rest": rest["total"],
            # inj totals are "points lost by that team" (negative numbers), so a
            # Jazz injury shows as negative and an opponent injury as positive.
            "jazz_injuries": round(inj_j["total"], 2),
            "opponent_injuries": round(-inj_o["total"], 2),
            "projected_margin": round(margin, 1),
        },
        "projected_jazz_spread": round(-margin, 1),
        "win_probability": round(win_probability(margin, sd), 3),
        "details": {"efficiency": eff, "four_factors": ff, "four_factor_fit": fit,
                    "three_point": three, "rest": rest,
                    "injuries": {"jazz": inj_j, "opponent": inj_o, "source": injury_source}},
        "weights_used": w,
    }

    spread = inputs.get("vegas_spread_jazz")
    if spread is not None:
        vegas_margin = -float(spread)                  # Jazz +7.5 means Vegas expects Jazz to lose by 7.5
        edge = margin - vegas_margin
        lean = None
        if abs(edge) >= w["betting"]["min_edge_to_flag"]:
            lean = f"Jazz {spread:+g}" if edge > 0 else f"{opp['TEAM_ABBREV']} {-float(spread):+g}"
        result["vegas"] = {"jazz_spread": float(spread), "vegas_margin": vegas_margin,
                           "model_minus_vegas": round(edge, 1), "lean": lean}
    return result
