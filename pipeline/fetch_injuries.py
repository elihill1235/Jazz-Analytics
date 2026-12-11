"""
fetch_injuries.py  —  the NBA's official injury report, for every team

The league posts its injury report as a PDF several times a day, named by
the Eastern-time moment it was issued, e.g.
  https://ak-static.cms.nba.com/referee/injury/Injury-Report_2026-12-11_05_00PM.pdf
This script:
  1. Finds the newest report (tries the last few hours in 15-minute steps).
  2. Reads the PDF. Each column (date, time, matchup, team, player, status,
     reason) sits at a fixed position across the page, so every word is
     placed in a column by where it sits, like reading a printed table.
  3. Cleans names ("Trent Jr., Gary" -> "Gary Trent Jr.") and teams.
  4. Saves docs/data/injuries.json for the Injury Report page and the model.

Needs the pdfplumber library (listed in requirements.txt).
"""

import io
from datetime import datetime, timedelta
from zoneinfo import ZoneInfo

import pdfplumber
import requests
from nba_api.stats.static import teams as static_teams

from common import save_json, current_season

BASE = "https://ak-static.cms.nba.com/referee/injury/Injury-Report_{stamp}.pdf"
EASTERN = ZoneInfo("America/New_York")
HEADERS = {"User-Agent": "Mozilla/5.0 (personal Jazz analytics project)"}

STATUSES = {"Out", "Doubtful", "Questionable", "Probable", "Available"}


def report_url(moment):
    """The report's address for a given Eastern-time moment."""
    return BASE.format(stamp=moment.strftime("%Y-%m-%d_%I_%M%p"))


def find_latest(hours_back=30):
    """Step back from now in 15-minute increments until a report exists."""
    now = datetime.now(EASTERN)
    moment = now.replace(minute=(now.minute // 15) * 15, second=0, microsecond=0)
    for _ in range(hours_back * 4):
        url = report_url(moment)
        r = requests.get(url, headers=HEADERS, timeout=30)
        if r.status_code == 200 and r.content[:4] == b"%PDF":
            return moment, url, r.content
        moment -= timedelta(minutes=15)
    raise RuntimeError(f"No injury report found in the last {hours_back} hours")


def column_edges(words):
    """Find where each column starts, from the header row's words.
    The header reads: Game Date | Game Time | Matchup | Team | Player Name | Current Status | Reason."""
    reason = next((w for w in words if w["text"] == "Reason"), None)
    if reason is None:
        return None, None
    header = sorted([w for w in words if abs(w["top"] - reason["top"]) < 3], key=lambda w: w["x0"])
    games = [w for w in header if w["text"].startswith("Game")]
    first = lambda t: next((w["x0"] for w in header if w["text"].startswith(t)), None)
    starts = {"date": games[0]["x0"] if games else None, "time": games[1]["x0"] if len(games) > 1 else None,
              "matchup": first("Matchup"), "team": first("Team"), "player": first("Player"),
              "status": first("Current"), "reason": reason["x0"]}
    if None in starts.values():
        return None, None
    # A word belongs to a column if it starts after that column's left edge (minus a small margin).
    edges = [(starts[n] - 6, n) for n in ["date", "time", "matchup", "team", "player", "status", "reason"]]
    return edges, max(w["bottom"] for w in header)


def which_column(x0, edges):
    col = edges[0][1]
    for left, name in edges:
        if x0 >= left:
            col = name
    return col


def page_lines(page, known_edges=None):
    """Group a page's words into lines (same height on the page), then into columns.
    Later pages may not repeat the header, so the first page's column edges are reused."""
    words = page.extract_words(x_tolerance=1.5, keep_blank_chars=False)
    edges, header_bottom = column_edges(words)
    if edges is None:
        if known_edges is None:
            return [], None
        edges, header_bottom = known_edges, -1
        # Skip the repeated "Injury Report: 12/11/26 05:45 PM" title. (Match "Report:",
        # not "Injury", because injury reasons also start with "Injury/Illness".)
        title = [w["bottom"] for w in words if w["text"] == "Report:"]
        if title:
            header_bottom = min(title)
    footer_top = min((w["top"] for w in words if w["text"] == "Page"), default=page.height)
    lines = {}
    for w in words:
        if w["top"] <= header_bottom or w["top"] >= footer_top - 1:   # skip title, header and "Page 1 of 4"
            continue
        key = round(w["top"] / 3)                      # words within ~3 points share a line
        lines.setdefault(key, []).append(w)
    out = []
    for key in sorted(lines):
        cells = {}
        for w in sorted(lines[key], key=lambda w: w["x0"]):
            cells.setdefault(which_column(w["x0"], edges), []).append(w["text"])
        out.append({"y": min(w["top"] for w in lines[key]), **{k: " ".join(v) for k, v in cells.items()}})
    return out, edges


def clean_name(raw):
    """'Trent Jr., Gary' -> 'Gary Trent Jr.'"""
    if "," in raw:
        last, first = [p.strip() for p in raw.split(",", 1)]
        return f"{first} {last}"
    return raw.strip()


def team_lookup():
    """Map every way the report might write a team ('LA Clippers') to its abbreviation."""
    table = {}
    for t in static_teams.get_teams():
        table[t["full_name"].lower()] = t["abbreviation"]
        table[t["nickname"].lower()] = t["abbreviation"]
    table["la clippers"] = "LAC"
    return table


def parse(pdf_bytes):
    teams = team_lookup()
    entries, not_submitted = [], []
    state = {"date": "", "time": "", "matchup": "", "team": ""}
    pending_reason = []                               # reason text sitting on a line above its player
    lines, edges = [], None
    with pdfplumber.open(io.BytesIO(pdf_bytes)) as pdf:
        for page in pdf.pages:
            page_rows, edges = page_lines(page, edges)
            lines.extend(page_rows)

    for ln in lines:
        for k in ("date", "time", "matchup", "team"):       # fill-down, like a merged cell
            if ln.get(k):
                state[k] = ln[k]
        whole_line = " ".join(str(v) for k, v in ln.items() if k != "y").upper()
        if "NOT YET SUBMITTED" in whole_line:
            not_submitted.append({"team": state["team"], "matchup": state["matchup"], "date": state["date"]})
            continue
        if ln.get("player") and ln.get("status") in STATUSES:
            reason_here = ln.get("reason", "")
            entries.append({
                "date": state["date"], "time_et": state["time"].replace("(ET)", "").strip(),
                "matchup": state["matchup"], "team": state["team"],
                "team_abbrev": teams.get(state["team"].lower(), ""),
                "player": clean_name(ln["player"]), "status": ln["status"],
                "reason": " ".join(pending_reason + ([reason_here] if reason_here else [])),
                "_needs_reason": not reason_here,
            })
            pending_reason = []
        elif ln.get("reason") and not ln.get("player"):
            # A wrapped reason: the PDF centres a two-line reason on its player's row, so one half
            # sits on the line above and one on the line below. Attach "below" text to the last
            # player still waiting for a reason; otherwise hold it for the next player.
            if entries and entries[-1]["_needs_reason"] and entries[-1]["reason"]:
                entries[-1]["reason"] += " " + ln["reason"]
                entries[-1]["_needs_reason"] = False
            elif entries and entries[-1]["_needs_reason"] and not pending_reason and not entries[-1]["reason"]:
                entries[-1]["reason"] = ln["reason"]
                entries[-1]["_needs_reason"] = False
            else:
                pending_reason.append(ln["reason"])

    for e in entries:
        e.pop("_needs_reason", None)
        # "Injury/Illness - Right Ankle; Sprain" -> "Right Ankle; Sprain"; keep G League notes readable
        e["reason"] = e["reason"].replace("Injury/Illness - ", "").replace("Injury/Illness -", "").strip()
    return entries, not_submitted


def main():
    print("Injury report")
    moment, url, pdf_bytes = find_latest()
    print(f"  - found report issued {moment:%b %d, %I:%M %p} ET")
    entries, not_submitted = parse(pdf_bytes)
    unmatched_teams = sorted({e["team"] for e in entries if not e["team_abbrev"]})
    if unmatched_teams:
        print(f"  WARNING: couldn't match team names: {unmatched_teams}")
    print(f"    {len(entries)} players listed; {len(not_submitted)} teams not yet submitted")
    save_json("injuries.json", {
        "report_issued_et": moment.strftime("%Y-%m-%d %I:%M %p"),
        "report_url": url,
        "entries": entries,
        "not_submitted": not_submitted,
    }, current_season(), note="Official NBA injury report. Status: Out, Doubtful, Questionable, Probable, Available.")
    return len(entries)


if __name__ == "__main__":
    main()
