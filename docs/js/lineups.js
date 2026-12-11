/* =====================================================================
   lineups.js  —  builds the Lineup Lab

   1. The builder: pick five players, get a projected net rating and
      plus-minus, with each player's contribution shown as a bar.
   2. The table of real five-man lineups, filtered by minutes played.

   The projection settings come from config/model_weights.yaml (via
   data/preview.json, which the model writes), with defaults below.
   ===================================================================== */

let players = [], lineups = [], jazz = null, settings = { shrink_minutes: 250, prior_possessions: 200 };
let picked = [];                       // player IDs chosen in the builder (up to 5)

const lastName = (p) => {
  // "Jaren Jackson Jr." -> "Jackson Jr."; "Keyonte George" -> "George"
  const parts = String(p.PLAYER).split(" ");
  return /^(jr\.?|sr\.?|ii|iii|iv)$/i.test(parts.at(-1)) && parts.length > 2 ? parts.slice(-2).join(" ") : parts.at(-1);
};
const byId = (id) => players.find((p) => p.PLAYER_ID === id);
const lineupLabel = (ids) => ids.map((id) => (byId(id) ? lastName(byId(id)) : "?")).join(", ");
const sameFive = (a, b) => a.length === 5 && b.length === 5 && a.every((id) => b.includes(id));

/* ---------- The projection (the "formula") ---------- */

function project(ids) {
  const teamNet = jazz.NET_RATING;
  const K = settings.shrink_minutes;
  // Each player's contribution: how much better the team is with him on the floor
  // than its overall net rating, trusted in proportion to his minutes, divided by 5
  // because he's one of five players on the floor.
  const parts = ids.map((id) => {
    const p = byId(id);
    const min = p?.ONOFF_MIN_ON || 0;
    const on = p?.NET_RATING_ON;
    const credibility = min / (min + K);
    const contribution = on == null ? 0 : (credibility * (on - teamNet)) / 5;
    return { id, name: p ? p.PLAYER : "Unknown", min, on, credibility, contribution };
  });
  const estimate = teamNet + parts.reduce((s, x) => s + x.contribution, 0);

  // If these five have actually played together, blend in their real result.
  const real = lineups.find((l) => sameFive(l.PLAYER_IDS, ids));
  let final = estimate, realWeight = 0;
  if (real && real.POSS) {
    realWeight = real.POSS / (real.POSS + settings.prior_possessions);
    final = realWeight * real.NET_RATING + (1 - realWeight) * estimate;
  }
  const pace = jazz.PACE;                                   // possessions per 48 minutes
  return { teamNet, parts, estimate, real, realWeight, final, perGame: (final * pace) / 100 };
}

/* ---------- 1. The builder ---------- */

function renderBuilder() {
  const roster = players.filter((p) => p.ON_ROSTER);
  const chips = roster.map((p) => {
    const on = picked.includes(p.PLAYER_ID);
    const full = picked.length >= 5 && !on;
    return `<button type="button" class="chip" aria-pressed="${on}" ${full ? "disabled" : ""} data-id="${p.PLAYER_ID}">
      ${esc(p.PLAYER)}<small>${Math.round(p.ONOFF_MIN_ON || 0)} min</small></button>`;
  }).join("");

  let result = `<p class="muted">Pick ${5 - picked.length} more player${5 - picked.length === 1 ? "" : "s"}.</p>`;
  if (picked.length === 5) {
    const r = project(picked);
    const max = Math.max(0.5, ...r.parts.map((x) => Math.abs(x.contribution))) * 1.15;
    const x = (v) => 50 + (v / max) * 50;
    const rows = r.parts.sort((a, b) => b.contribution - a.contribution).map((pp) => {
      const v = pp.contribution, kind = Math.abs(v) < 0.05 ? "empty" : v > 0 ? "pos" : "neg";
      const left = Math.min(x(0), x(v)), width = Math.abs(x(v) - x(0));
      const sub = pp.on == null ? "no minutes yet" :
        `on-court net ${fmt.signed(pp.on)} in ${Math.round(pp.min)} min, trusted ${fmt.pct(pp.credibility)}`;
      return `<div class="row">
        <div class="row-label">${esc(pp.name)}<small>${sub}</small></div>
        <div class="track"><div class="zero" style="left:50%"></div>
          <div class="bar ${kind}" style="left:${left}%;width:${width}%" tabindex="0"
            data-tip="${esc(`${pp.name} adds ${fmt.signed(v)} to this lineup's net rating`)}"></div></div>
        <div class="row-value">${fmt.signed(v)}</div></div>`;
    }).join("");
    const realLine = r.real
      ? `These five have played <b>${Math.round(r.real.MIN)} minutes</b> together (${r.real.POSS} possessions):
         actual net rating <b>${fmt.signed(r.real.NET_RATING)}</b>, plus-minus <b>${fmt.signed(r.real.PLUS_MINUS, 0)}</b>.
         The projection counts that real result at ${fmt.pct(r.realWeight)}.`
      : `These five haven't played together this season, so the projection is built entirely from each player's own numbers.`;
    result = `
      <div class="stats-row">
        <div class="stat"><b>${fmt.signed(r.final)}</b><span>projected net rating (per 100 possessions)</span></div>
        <div class="stat"><b>${fmt.signed(r.perGame)}</b><span>projected +/− over 48 minutes</span></div>
        <div class="stat"><b>${fmt.signed(r.teamNet)}</b><span>Jazz overall net rating</span></div>
      </div>
      <p>${realLine}</p>
      <div class="chart" style="margin-top:12px">${rows}
        <div class="chart-key"><span><i class="key-pos"></i>Better with him on the floor</span>
        <span><i class="key-neg"></i>Worse with him on the floor</span></div></div>`;
  }

  document.getElementById("builder").innerHTML = `
    <header><h2>Build a lineup</h2>
      <p>Pick five players. Minutes show how much each has played this season: the fewer minutes, the less his numbers count.</p></header>
    <div class="chips" role="group" aria-label="Players">${chips}</div>
    <div class="controls" style="margin-top:12px"><button type="button" class="btn ghost" id="clear">Clear</button></div>
    <div id="result">${result}</div>`;

  document.querySelectorAll("#builder .chip").forEach((b) => b.addEventListener("click", () => {
    const id = Number(b.dataset.id);
    picked = picked.includes(id) ? picked.filter((x) => x !== id) : [...picked, id].slice(0, 5);
    renderBuilder();
  }));
  document.getElementById("clear").addEventListener("click", () => { picked = []; renderBuilder(); });
  enableTooltips(document.getElementById("builder"));
}

/* ---------- 2. The real lineups table ---------- */

function renderTable() {
  const minMin = Number(document.getElementById("min-minutes").value);
  document.getElementById("min-label").textContent = minMin;
  const list = lineups.filter((l) => l.MIN >= minMin);
  const rows = list.map((l, i) => {
    const small = (l.POSS || 0) < 100;
    return `<tr class="clickable" data-i="${lineups.indexOf(l)}" tabindex="0">
      <td class="text">${esc(lineupLabel(l.PLAYER_IDS))}${small ? ' <span class="warn">Small sample</span>' : ""}</td>
      <td data-v="${l.MIN}">${Math.round(l.MIN)}</td><td data-v="${l.POSS}">${l.POSS}</td>
      <td data-v="${l.PLUS_MINUS}">${fmt.signed(l.PLUS_MINUS, 0)}</td>
      <td data-v="${l.OFF_RATING}">${fmt.one(l.OFF_RATING)}</td><td data-v="${l.DEF_RATING}">${fmt.one(l.DEF_RATING)}</td>
      <td data-v="${l.NET_RATING}"><b>${fmt.signed(l.NET_RATING)}</b></td></tr>`;
  }).join("");
  const table = document.getElementById("table");
  table.innerHTML = `<thead><tr><th class="text">Lineup</th><th title="Minutes together">MIN</th>
    <th title="Possessions played together">POSS</th><th title="Point margin while together">+/−</th>
    <th title="Points scored per 100 possessions">OffRtg</th><th title="Points allowed per 100 possessions">DefRtg</th>
    <th title="OffRtg minus DefRtg">NetRtg</th></tr></thead>
    <tbody>${rows || `<tr><td colspan="7" class="text muted">No lineups with that many minutes. Lower the slider.</td></tr>`}</tbody>`;
  makeSortable(table);
  table.querySelectorAll("tr.clickable").forEach((tr) => {
    const load = () => {
      picked = [...lineups[Number(tr.dataset.i)].PLAYER_IDS].filter((id) => byId(id)?.ON_ROSTER);
      renderBuilder();
      document.getElementById("builder").scrollIntoView({ behavior: "smooth" });
    };
    tr.addEventListener("click", load);
    tr.addEventListener("keydown", (e) => { if (e.key === "Enter") load(); });
  });
  const total = lineups.length, big = lineups.filter((l) => l.MIN >= 20).length;
  document.getElementById("lineup-intro").textContent =
    `The Jazz have used ${total} different five-man lineups; only ${big} have played 20 or more minutes together.
     Sort by any column.`;
}

function renderMethod() {
  document.getElementById("method").innerHTML = `
    <p>This is a first version, built to be simple and transparent. It will be revisited in the model review.</p>
    <p><b>1. Start from the team.</b> The Jazz's net rating this season is ${fmt.signed(jazz.NET_RATING)}.</p>
    <p><b>2. Each player's on-court number.</b> For each player, take the team's net rating while he's on the floor, minus
    the team's overall net rating. A player with +3 means the Jazz have been 3 points per 100 possessions better than
    usual with him out there.</p>
    <p><b>3. Discount small samples.</b> That number is trusted in proportion to minutes / (minutes + ${settings.shrink_minutes}).
    A player with ${settings.shrink_minutes} minutes counts 50%; one with ${settings.shrink_minutes * 3} minutes counts 75%.
    Like weighting a property's short rent history against market rent.</p>
    <p><b>4. Add up the five.</b> Each player is one of five on the floor, so each contribution is divided by 5 and added
    to the team's net rating.</p>
    <p><b>5. Blend in real results.</b> If the five have actually played together, their real net rating counts
    possessions / (possessions + ${settings.prior_possessions}) of the final number.</p>
    <p><b>Plus-minus over 48 minutes</b> converts the net rating to points using the Jazz's pace
    (${fmt.one(jazz.PACE)} possessions per 48 minutes).</p>
    <p class="muted">Known limits: a player's on-court number also reflects who he usually plays with, and two players
    who always share the floor get credit for each other. Better methods (like adjusted plus-minus) separate those effects.</p>`;
}

/* ---------- Run it ---------- */

async function main() {
  renderHeader("lineups.html");
  try {
    const [p, l, t] = await Promise.all([loadData("players.json"), loadData("lineups.json"), loadData("teams.json")]);
    try {                                                    // settings from the model, if available
      const pv = await loadData("preview.json");
      if (pv.weights_used?.lineup_lab) settings = { ...settings, ...pv.weights_used.lineup_lab };
    } catch (e) { /* use defaults */ }
    players = p.data.sort((a, b) => (b.ONOFF_MIN_ON || 0) - (a.ONOFF_MIN_ON || 0));
    lineups = l.data.sort((a, b) => b.MIN - a.MIN);
    jazz = t.data.find((x) => x.TEAM_ABBREV === "UTA");
    picked = (lineups[0]?.PLAYER_IDS || []).filter((id) => byId(id)?.ON_ROSTER);   // start with the most-used lineup
    renderBuilder();
    renderTable();
    renderMethod();
    document.getElementById("min-minutes").addEventListener("input", renderTable);
    renderFooter(`Lineup data through ${updatedStamp(l.meta.updated_utc)}.`);
  } catch (err) {
    renderFooter();
    showProblem(document.getElementById("content"), esc(err.message));
  }
}

main();
