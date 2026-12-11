/* =====================================================================
   players.js  —  builds the Players page

   1. A stat table with four views (Basics, Shooting, Advanced, Impact),
      sortable by any column.
   2. A player panel: bio, this season's key numbers, and career history.
   3. A short glossary of the stats used.
   ===================================================================== */

// Number formats used in the table
const f1 = (x) => (x == null ? "–" : Number(x).toFixed(1));                  // 21.2
const pct = (x) => (x == null ? "–" : (x * 100).toFixed(1) + "%");           // 0.452 -> 45.2%
const pctRaw = (x) => (x == null ? "–" : Number(x).toFixed(1) + "%");        // 13.3 -> 13.3% (already a percent)
const sgn = (x) => (x == null ? "–" : fmt.signed(x));                        // +5.4 / −2.0
const int = (x) => (x == null ? "–" : Math.round(x).toString());

// Each view is a list of columns: which data field, its label, and how to show it.
// "tip" is the explanation that appears when you hover over the column header.
const VIEWS = {
  Basics: [
    { key: "GP", label: "GP", fmt: int, tip: "Games played" },
    { key: "MIN", label: "MIN", fmt: f1, tip: "Minutes per game" },
    { key: "PTS", label: "PTS", fmt: f1, tip: "Points per game" },
    { key: "REB", label: "REB", fmt: f1, tip: "Rebounds per game" },
    { key: "AST", label: "AST", fmt: f1, tip: "Assists per game" },
    { key: "STL", label: "STL", fmt: f1, tip: "Steals per game" },
    { key: "BLK", label: "BLK", fmt: f1, tip: "Blocks per game" },
    { key: "TOV", label: "TOV", fmt: f1, tip: "Turnovers per game" },
    { key: "PLUS_MINUS", label: "+/−", fmt: sgn, tip: "Team point margin per game while he's on the floor" },
  ],
  Shooting: [
    { key: "FGA", label: "FGA", fmt: f1, tip: "Field goal attempts per game" },
    { key: "FG_PCT", label: "FG%", fmt: pct, tip: "Field goal percentage" },
    { key: "FG3A", label: "3PA", fmt: f1, tip: "3-point attempts per game" },
    { key: "FG3_PCT", label: "3P%", fmt: pct, tip: "3-point percentage" },
    { key: "FTA", label: "FTA", fmt: f1, tip: "Free throw attempts per game" },
    { key: "FT_PCT", label: "FT%", fmt: pct, tip: "Free throw percentage" },
    { key: "EFG_PCT", label: "eFG%", fmt: pct, tip: "Effective FG%: counts a three as 1.5 makes" },
    { key: "TS_PCT", label: "TS%", fmt: pct, tip: "True shooting %: scoring efficiency including threes and free throws" },
  ],
  Advanced: [
    { key: "USG_PCT", label: "USG%", fmt: pct, tip: "Usage: share of team possessions he finishes while on the floor" },
    { key: "AST_PCT", label: "AST%", fmt: pct, tip: "Share of teammates' baskets he assists while on the floor" },
    { key: "REB_PCT", label: "REB%", fmt: pct, tip: "Share of available rebounds he grabs" },
    { key: "TM_TOV_PCT", label: "TOV%", fmt: pctRaw, tip: "Turnovers per 100 of his plays" },
    { key: "OFF_RATING", label: "OffRtg", fmt: f1, tip: "Team points scored per 100 possessions with him on the floor" },
    { key: "DEF_RATING", label: "DefRtg", fmt: f1, tip: "Team points allowed per 100 possessions with him on the floor (lower is better)" },
    { key: "NET_RATING", label: "NetRtg", fmt: sgn, tip: "OffRtg minus DefRtg" },
    { key: "PIE", label: "PIE", fmt: pct, tip: "Player Impact Estimate: his share of everything that happened in his games" },
  ],
  Impact: [
    { key: "ONOFF_MIN_ON", label: "Min on", fmt: int, tip: "Total minutes the team has played with him on the floor" },
    { key: "NET_RATING_ON", label: "Net on", fmt: sgn, tip: "Team net rating with him on the floor" },
    { key: "NET_RATING_OFF", label: "Net off", fmt: sgn, tip: "Team net rating with him off the floor" },
    { key: "NET_RATING_ONOFF_DIFF", label: "On/off", fmt: sgn, tip: "Net on minus net off: how much better the team is with him" },
  ],
};

const VIEW_NOTES = {
  Basics: "Per-game averages this season.",
  Shooting: "Per-game attempts and shooting percentages.",
  Advanced: "Ratings are per 100 possessions while he's on the floor.",
  Impact: "On/off compares the team with and without him. Under about 300 minutes it's mostly noise, so treat those rows with caution.",
};

let players = [], careers = [], currentView = "Basics", selectedId = null;

/* ---------- 1. The table ---------- */

function renderTable() {
  const cols = VIEWS[currentView];
  const rosterOnly = document.getElementById("roster-only").checked;
  const list = players.filter((p) => !rosterOnly || p.ON_ROSTER);
  const head = `<thead><tr><th class="text">Player</th><th class="text">Pos</th><th>Age</th>
    ${cols.map((c) => `<th title="${esc(c.tip)}">${c.label}</th>`).join("")}</tr></thead>`;
  const body = list.map((p) => {
    const small = currentView === "Impact" && (p.ONOFF_MIN_ON || 0) < 300;
    return `<tr class="clickable${p.PLAYER_ID === selectedId ? " selected" : ""}${small ? " dim" : ""}" data-id="${p.PLAYER_ID}" tabindex="0">
      <td class="text"><b>${esc(p.PLAYER)}</b>${p.ON_ROSTER ? "" : ' <span class="muted">(left team)</span>'}</td>
      <td class="text">${esc(p.POSITION || "")}</td>
      <td data-v="${p.AGE ?? p.AGE_x ?? ""}">${int(p.AGE ?? p.AGE_x)}</td>
      ${cols.map((c) => `<td data-v="${p[c.key] ?? ""}">${c.fmt(p[c.key])}</td>`).join("")}
    </tr>`;
  }).join("");
  const table = document.getElementById("table");
  table.innerHTML = head + `<tbody>${body}</tbody>`;
  makeSortable(table);
  table.querySelectorAll("tr.clickable").forEach((tr) => {
    const pick = () => { selectedId = Number(tr.dataset.id); renderTable(); renderPlayer(); };
    tr.addEventListener("click", pick);
    tr.addEventListener("keydown", (e) => { if (e.key === "Enter") pick(); });
  });
  document.getElementById("view-note").textContent = VIEW_NOTES[currentView];
}

function renderViewButtons() {
  document.getElementById("views").innerHTML = Object.keys(VIEWS).map((v) =>
    `<button type="button" aria-pressed="${v === currentView}" data-view="${v}">${v}</button>`).join("");
  document.querySelectorAll("#views button").forEach((b) => b.addEventListener("click", () => {
    currentView = b.dataset.view; renderViewButtons(); renderTable();
  }));
}

/* ---------- 2. The player panel ---------- */

function renderPlayer() {
  const p = players.find((x) => x.PLAYER_ID === selectedId);
  const box = document.getElementById("player");
  if (!p) { box.innerHTML = ""; return; }

  // Career rows for this player, oldest first. A season with a "TOT" row means he was
  // traded mid-season: TOT is his combined line, the other rows are per team.
  const rows = careers.filter((c) => c.PLAYER_ID === p.PLAYER_ID)
    .sort((a, b) => a.SEASON_ID.localeCompare(b.SEASON_ID));
  const seasons = [...new Set(rows.map((r) => r.SEASON_ID))];
  const oneLine = seasons.map((s) => rows.find((r) => r.SEASON_ID === s && r.TEAM_ABBREVIATION === "TOT")
    || rows.find((r) => r.SEASON_ID === s));

  const bio = [p.POSITION, p.HEIGHT, p.WEIGHT ? `${p.WEIGHT} lb` : "", (p.AGE ?? p.AGE_x) ? `age ${int(p.AGE ?? p.AGE_x)}` : "",
    p.EXP === "R" ? "rookie" : p.EXP ? `${p.EXP} yrs in NBA` : "", p.SCHOOL].filter(Boolean).map(esc).join(", ");

  // Points per game by season, as bars
  const maxPts = Math.max(1, ...oneLine.map((r) => r.PTS || 0));
  const bars = oneLine.map((r) => `
    <div class="row">
      <div class="row-label">${esc(r.SEASON_ID)}<small>${esc(r.TEAM_ABBREVIATION === "TOT" ? "2 teams" : r.TEAM_ABBREVIATION)}, ${r.GP} games</small></div>
      <div class="track"><div class="bar pos" style="left:0;width:${(100 * (r.PTS || 0)) / maxPts}%" tabindex="0"
        data-tip="${esc(`${r.SEASON_ID}: ${f1(r.PTS)} pts, ${f1(r.REB)} reb, ${f1(r.AST)} ast in ${f1(r.MIN)} min`)}"></div></div>
      <div class="row-value">${f1(r.PTS)}</div>
    </div>`).join("");

  const careerTable = rows.map((r) => `<tr><td class="text">${esc(r.SEASON_ID)}</td><td class="text">${esc(r.TEAM_ABBREVIATION)}</td>
    <td>${r.GP}</td><td>${f1(r.MIN)}</td><td>${f1(r.PTS)}</td><td>${f1(r.REB)}</td><td>${f1(r.AST)}</td>
    <td>${pct(r.FG_PCT)}</td><td>${pct(r.FG3_PCT)}</td><td>${pct(r.FT_PCT)}</td></tr>`).join("");

  box.innerHTML = `
    <header>
      <h2>${esc(p.PLAYER)}${p.NUM ? ` <span class="muted">#${esc(p.NUM)}</span>` : ""}</h2>
      <p>${bio}${p.HOW_ACQUIRED ? `. ${esc(p.HOW_ACQUIRED)}.` : ""}</p>
    </header>
    <div class="stats-row">
      <div class="stat"><b>${f1(p.PTS)}</b><span>points</span></div>
      <div class="stat"><b>${f1(p.REB)}</b><span>rebounds</span></div>
      <div class="stat"><b>${f1(p.AST)}</b><span>assists</span></div>
      <div class="stat"><b>${pct(p.TS_PCT)}</b><span>true shooting</span></div>
      <div class="stat"><b>${sgn(p.NET_RATING_ONOFF_DIFF)}</b><span>on/off net rating</span></div>
    </div>
    ${oneLine.length ? `
      <h3 style="margin:18px 0 8px">Points per game by season</h3>
      <div class="chart">${bars}</div>
      <details style="margin-top:12px">
        <summary>Full career stats <small>per game</small></summary>
        <div class="details-body scroll"><table>
          <thead><tr><th class="text">Season</th><th class="text">Team</th><th>GP</th><th>MIN</th><th>PTS</th>
          <th>REB</th><th>AST</th><th>FG%</th><th>3P%</th><th>FT%</th></tr></thead>
          <tbody>${careerTable}</tbody></table></div>
      </details>` : `<p class="muted">No career history in the data yet. Career history covers current roster players.</p>`}`;
  enableTooltips(box);
}

/* ---------- 3. Glossary ---------- */

function renderGlossary() {
  const terms = [
    ["Per 100 possessions", "Ratings count points per 100 trips down the floor instead of per game, so fast and slow teams compare fairly. Same idea as price per square foot."],
    ["True shooting % (TS%)", "Points per shot, counting threes and free throws. League average is usually around 57 to 58%."],
    ["Effective FG% (eFG%)", "Field goal % where a made three counts as 1.5 makes, because it's worth 1.5 times as much."],
    ["Usage % (USG%)", "Share of the team's possessions a player ends (with a shot, free throws or a turnover) while on the floor. 20% is an average share of five players."],
    ["Net rating", "Points scored minus points allowed per 100 possessions. +5 is very good; −5 is a losing team."],
    ["On/off", "Team net rating with a player on the floor minus without him. It reflects teammates and opponents too, so small samples (under ~300 minutes) are mostly noise."],
    ["PIE", "Player Impact Estimate: a player's share of the positive plays (points, rebounds, assists and so on) in the games he plays. 10% is about average."],
  ];
  document.getElementById("glossary").innerHTML = terms.map(([t, d]) =>
    `<p><b>${t}.</b> ${d}</p>`).join("");
}

/* ---------- Run it ---------- */

async function main() {
  renderHeader("players.html");
  try {
    const [p, c] = await Promise.all([loadData("players.json"), loadData("player_careers.json")]);
    players = p.data.sort((a, b) => (b.MIN || 0) - (a.MIN || 0));
    careers = c.data;
    selectedId = players[0]?.PLAYER_ID ?? null;
    renderViewButtons();
    renderTable();
    renderPlayer();
    renderGlossary();
    document.getElementById("roster-only").addEventListener("change", renderTable);
    renderFooter(`Stats through ${updatedStamp(p.meta.updated_utc)}.`);
  } catch (err) {
    renderFooter();
    showProblem(document.getElementById("content"), esc(err.message));
  }
}

main();
