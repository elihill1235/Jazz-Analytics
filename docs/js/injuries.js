/* =====================================================================
   injuries.js  —  builds the Injury Report page

   1. The Jazz's next game: both teams' injuries, with each player's
      effect on the projection (from the model's preview.json).
   2. The whole league, grouped by game, with status and team filters.
   ===================================================================== */

let report = null, preview = null;

const tag = (status) => `<span class="tag ${esc(status.toLowerCase())}">${esc(status)}</span>`;
const isoToReport = (iso) => { const [y, m, d] = iso.split("-"); return `${m}/${d}/${y}`; };   // 2026-12-12 -> 12/12/2026

/* ---------- 1. Next Jazz game ---------- */

function teamList(abbrev, name, side) {
  const date = isoToReport(preview.game.date);
  const listed = report.entries.filter((e) => e.team_abbrev === abbrev && e.date === date);
  const pending = report.not_submitted.some((t) => t.team === name && t.date === date);
  // Model effect for each player, from the projection
  const effects = {};
  (preview.details.injuries[side]?.players || []).forEach((p) => { effects[p.player.toLowerCase()] = p; });
  const sign = side === "jazz" ? 1 : -1;               // a Jazz absence hurts the Jazz; an opponent's helps

  let body;
  if (pending && !listed.length) {
    body = `<p class="muted">Not submitted yet for this game. Teams usually file the day before; check back after the next data refresh.</p>`;
  } else if (!listed.length) {
    body = `<p class="muted">Nobody listed. Fully healthy for this game.</p>`;
  } else {
    body = `<div class="scroll"><table><thead><tr><th class="text">Player</th><th class="text">Status</th>
      <th class="text">Reason</th><th title="Effect on the Jazz's projected margin">Model effect</th></tr></thead><tbody>
      ${listed.map((e) => {
        const fx = effects[e.player.toLowerCase()];
        const val = fx ? `<b>${fmt.signed(sign * fx.pts)}</b>` : `<span class="muted">${
          ["Probable", "Available"].includes(e.status) ? "playing" : "not counted"}</span>`;
        return `<tr><td class="text"><b>${esc(e.player)}</b></td><td class="text">${tag(e.status)}</td>
          <td class="text">${esc(e.reason)}</td><td>${val}</td></tr>`;
      }).join("")}</tbody></table></div>`;
  }
  return `<div class="panel" style="margin-bottom:12px"><h3>${esc(name)}</h3>${body}</div>`;
}

function renderNextGame() {
  const g = preview.game;
  const where = g.jazz_home ? "vs" : "at";
  const total = preview.bridge.jazz_injuries + preview.bridge.opponent_injuries;
  document.getElementById("next-game").innerHTML = `
    <header>
      <h2>Next game: Jazz ${where} ${esc(nickname(g.opponent))}</h2>
      <p>${longDate(g.date)}. Injuries move the projection <b>${fmt.signed(total)}</b> points for the Jazz.
      "Model effect" is each absence's effect on the Jazz's projected margin.</p>
    </header>
    ${teamList("UTA", "Utah Jazz", "jazz")}
    ${teamList(g.opponent_abbrev, g.opponent, "opponent")}`;
}

/* ---------- 2. The whole league ---------- */

function renderLeague() {
  const status = document.getElementById("status-filter").value;
  const team = document.getElementById("team-filter").value;
  const rows = report.entries.filter((e) => (!status || e.status === status) && (!team || e.team_abbrev === team));
  // Group by game (date + matchup), keeping the report's order
  const games = [];
  rows.forEach((e) => {
    const key = `${e.date} ${e.matchup}`;
    let g = games.find((x) => x.key === key);
    if (!g) games.push(g = { key, date: e.date, time: e.time_et, matchup: e.matchup, rows: [] });
    g.rows.push(e);
  });
  document.getElementById("league").innerHTML = games.length ? games.map((g) => `
    <h3 style="margin:18px 0 6px">${esc(g.matchup.replace("@", " at "))}
      <span class="muted" style="font-family:var(--body);font-size:14px;font-weight:400">${esc(g.date)}, ${esc(g.time)} ET</span></h3>
    <div class="scroll"><table><thead><tr><th class="text">Team</th><th class="text">Player</th>
      <th class="text">Status</th><th class="text">Reason</th></tr></thead><tbody>
      ${g.rows.map((e) => `<tr><td class="text">${esc(e.team_abbrev)}</td><td class="text">${esc(e.player)}</td>
        <td class="text">${tag(e.status)}</td><td class="text">${esc(e.reason)}</td></tr>`).join("")}
    </tbody></table></div>`).join("")
    : `<p class="muted">No players match those filters.</p>`;
}

function fillTeamFilter() {
  const teams = [...new Set(report.entries.map((e) => e.team_abbrev))].sort();
  document.getElementById("team-filter").innerHTML += teams.map((t) => `<option>${esc(t)}</option>`).join("");
}

/* ---------- Run it ---------- */

async function main() {
  renderHeader("injuries.html");
  try {
    const [inj, pv] = await Promise.all([loadData("injuries.json"), loadData("preview.json")]);
    report = inj.data; preview = pv;
    document.getElementById("report-line").innerHTML =
      `From the NBA's official injury report, issued ${esc(report.report_issued_et)} ET.
       <a href="${esc(report.report_url)}">Open the official PDF</a>.`;
    renderNextGame();
    fillTeamFilter();
    renderLeague();
    document.getElementById("status-filter").addEventListener("change", renderLeague);
    document.getElementById("team-filter").addEventListener("change", renderLeague);
    renderFooter(`Injury report pulled ${updatedStamp(inj.meta.updated_utc)}.`);
  } catch (err) {
    renderFooter();
    showProblem(document.getElementById("content"), esc(err.message));
  }
}

main();
