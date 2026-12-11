/* =====================================================================
   preview.js  —  builds the Game Preview page from data/preview.json

   preview.json is written by model/preview.py on your Mac. This script
   reads it and fills in the page: the headline call, the bridge chart,
   the Four Factors chart, and the "go deeper" sections.

   Each section has its own function, the same way the model has one
   function per component.
   ===================================================================== */

// Friendly names and plain-English phrasing for each of the Four Factors.
// "lowerIsBetter" matters for turnovers: fewer is good.
const FACTORS = {
  "shooting (eFG%)": {
    name: "Shooting", sub: "effective field goal %",
    show: (v) => fmt.pct(v, 1),
    sentence: (j, o, J, O) => `the ${J} should shoot an effective ${j} to the ${O}'s ${o}`,
  },
  "turnovers (TOV%)": {
    name: "Turnovers", sub: "share of possessions lost", lowerIsBetter: true,
    show: (v) => fmt.pct(v, 1),
    sentence: (j, o, J, O) => `the ${J} are expected to turn it over on ${j} of possessions, the ${O} on ${o}`,
  },
  "off. rebounding (OREB%)": {
    name: "Offensive rebounding", sub: "share of own misses grabbed",
    show: (v) => fmt.pct(v, 1),
    sentence: (j, o, J, O) => `the ${J} should grab ${j} of their misses to the ${O}'s ${o}`,
  },
  "free throws (FTA rate)": {
    name: "Getting to the line", sub: "free throws per 100 shots",
    show: (v) => (v * 100).toFixed(0),
    sentence: (j, o, J, O) => `the ${J} should get ${j} free throws per 100 shots to the ${O}'s ${o}`,
  },
};

/* ---------- 1. The headline call ---------- */

function renderHero(r) {
  const g = r.game, b = r.bridge;
  const opp = nickname(g.opponent);
  const margin = b.projected_margin;
  const where = g.jazz_home ? `vs ${esc(g.opponent)}` : `at ${esc(g.opponent)}`;
  const place = [g.arena, g.city].filter(Boolean).join(", ");
  const time = tipoffTime(g.tipoff_utc);

  // The spread is shown the way sportsbooks show it: Jazz +9.7 = Jazz expected to lose by 9.7.
  const spread = r.projected_jazz_spread;
  const spreadText = Math.abs(spread) < 0.05 ? "Pick" : fmt.signed(spread);

  let headline;
  if (Math.abs(margin) < 1) headline = "The model sees a toss-up.";
  else if (margin < 0) headline = `The model has the ${opp} winning by about ${Math.round(-margin)}.`;
  else headline = `The model has the Jazz winning by about ${Math.round(margin)}.`;

  return `
    <p class="matchup"><strong>Jazz ${where}</strong>, ${longDate(g.date)}${time ? `, ${time}` : ""}
      ${place ? `<br>${esc(place)}` : ""}</p>
    <div class="call">
      <h1 class="spread num"><span class="team">Jazz</span> ${spreadText}</h1>
      <div class="call-side">
        <div class="winprob num">${fmt.pct(r.win_probability)}</div>
        <div class="winprob-label">chance the Jazz win</div>
      </div>
    </div>
    <p class="headline">${headline}</p>
    <p class="why">${whySentence(r)}</p>
    ${renderVegas(r)}`;
}

/* The one-sentence "why": the biggest single driver of the projection. */
function whySentence(r) {
  const opp = nickname(r.game.opponent);
  const factors = Object.entries(r.details.four_factors.factors);
  const [key, f] = factors.reduce((a, b) => (Math.abs(b[1].jazz_edge_pts) > Math.abs(a[1].jazz_edge_pts) ? b : a));
  const info = FACTORS[key];
  const who = f.jazz_edge_pts >= 0 ? "Jazz" : opp;
  const detail = info.sentence(info.show(f.jazz_expected), info.show(f.opp_expected), "Jazz", opp);
  let text = `Biggest gap: ${info.name.toLowerCase()}. ` +
    detail.charAt(0).toUpperCase() + detail.slice(1) +            // capitalize "the" -> "The"
    `, worth about ${Math.abs(f.jazz_edge_pts).toFixed(1)} points to the ${who}.`;
  const inj = r.bridge.jazz_injuries + r.bridge.opponent_injuries;
  if (Math.abs(inj) >= 1.5) {
    text += ` Injuries swing it ${Math.abs(inj).toFixed(1)} points toward the ${inj > 0 ? "Jazz" : opp}.`;
  }
  return text;
}

function renderVegas(r) {
  if (!r.vegas) {
    return `<p class="muted">No Vegas line entered yet. Add it to <code>config/game_inputs.yaml</code> to compare.</p>`;
  }
  const v = r.vegas;
  const lean = v.lean ? `Model lean: <b>${esc(v.lean)}</b>`
                      : `No lean: within ${r.weights_used.betting.min_edge_to_flag} points of Vegas`;
  return `
    <div class="vegas num">
      <span>Vegas: <b>Jazz ${fmt.signed(v.jazz_spread)}</b></span>
      <span>Model: <b>Jazz ${fmt.signed(r.projected_jazz_spread)}</b></span>
      <span>${lean}</span>
    </div>`;
}

/* ---------- 2. The bridge (waterfall) chart ---------- */

// Turns a list of steps into rows of floating bars, like a valuation bridge.
function waterfallRows(steps) {
  // Running totals: each bar starts where the previous one ended.
  let running = 0;
  const rows = steps.map((s) => {
    if (s.total) return { ...s, start: 0, end: s.value };
    const row = { ...s, start: running, end: running + s.value };
    running += s.value;
    return row;
  });
  // Chart range: include zero and every bar end, plus a little padding.
  const ends = rows.flatMap((r) => [r.start, r.end]).concat(0);
  let lo = Math.min(...ends), hi = Math.max(...ends);
  const pad = Math.max(1, (hi - lo) * 0.06);
  lo -= pad; hi += pad;
  const x = (v) => ((v - lo) / (hi - lo)) * 100;           // value -> % across the track

  return rows.map((r) => {
    const left = x(Math.min(r.start, r.end)), width = Math.abs(x(r.end) - x(r.start));
    const kind = r.total ? "total" : Math.abs(r.value) < 0.05 ? "empty" : r.value > 0 ? "pos" : "neg";
    const tip = r.total
      ? `${r.label}: Jazz ${fmt.signed(r.value)} points`
      : `${r.label}: ${fmt.signed(r.value)} points (running total ${fmt.signed(r.end)})`;
    return `
      <div class="row ${r.total ? "total" : ""}">
        <div class="row-label">${esc(r.label)}${r.sub ? `<small>${r.sub}</small>` : ""}</div>
        <div class="track">
          <div class="zero" style="left:${x(0)}%"></div>
          <div class="bar ${kind}" style="left:${left}%;width:${width}%" tabindex="0" data-tip="${esc(tip)}"></div>
        </div>
        <div class="row-value">${fmt.signed(r.value)}</div>
      </div>`;
  }).join("");
}

function renderBridge(r) {
  const b = r.bridge, d = r.details, w = r.weights_used;
  const opp = r.game.opponent_abbrev;
  const tagOf = { questionable: " (Q)", doubtful: " (D)" };
  const src = d.injuries.source || {};
  const none = (pending) => pending ? "Report not submitted yet" : src.report_issued_et ? "None on the report" : "None entered";
  const names = (list, pending) => list.length ? list.map((p) => esc(p.player) + (tagOf[p.status] || "")).join(", ") : none(pending);
  const steps = [
    { label: "Matchup ratings", value: b.reconciled_base,
      sub: `Efficiency ${fmt.signed(b.efficiency_approach)} × ${fmt.pct(w.reconciliation.efficiency_approach)}
            + Four Factors ${fmt.signed(b.four_factors_approach)} × ${fmt.pct(w.reconciliation.four_factors_approach)}` },
  ];
  if (w.three_point_profile_weight) {
    steps.push({ label: "3-point profile", value: b.three_point_profile, sub: `Weighted ${w.three_point_profile_weight}` });
  }
  steps.push(
    { label: "Home court", value: b.home_court, sub: r.game.jazz_home ? "Jazz at home" : "Jazz on the road" },
    { label: "Rest", value: b.rest, sub: `Days off: Jazz ${d.rest.jazz_rest_days}, ${opp} ${d.rest.opp_rest_days}` },
    { label: "Jazz injuries", value: b.jazz_injuries, sub: names(d.injuries.jazz.players, src.jazz_not_submitted) },
    { label: `${nickname(r.game.opponent)} injuries`, value: b.opponent_injuries, sub: names(d.injuries.opponent.players, src.opp_not_submitted) },
    { label: "Projected Jazz margin", value: b.projected_margin, total: true },
  );
  return `
    <header>
      <h2>How the projection adds up</h2>
      <p>Each step adds or takes away points from the Jazz's expected margin.</p>
    </header>
    <div class="chart">
      ${waterfallRows(steps)}
      <div class="chart-key">
        <span><i class="key-pos"></i>Helps the Jazz</span>
        <span><i class="key-neg"></i>Helps the ${esc(nickname(r.game.opponent))}</span>
        <span><i class="key-total"></i>Total</span>
      </div>
    </div>`;
}

/* ---------- 3. Four Factors chart (bars to the right = Jazz edge) ---------- */

function renderFactors(r) {
  const opp = nickname(r.game.opponent);
  const factors = Object.entries(r.details.four_factors.factors);
  const maxAbs = Math.max(1, ...factors.map(([, f]) => Math.abs(f.jazz_edge_pts))) * 1.1;
  const x = (v) => 50 + (v / maxAbs) * 50;

  const rows = factors.map(([key, f]) => {
    const info = FACTORS[key];
    const v = f.jazz_edge_pts;
    const kind = Math.abs(v) < 0.05 ? "empty" : v > 0 ? "pos" : "neg";
    const left = Math.min(x(0), x(v)), width = Math.abs(x(v) - x(0));
    const tip = `${info.name}: Jazz ${info.show(f.jazz_expected)}, ${opp} ${info.show(f.opp_expected)}` +
      ` (league avg ${info.show(f.league_avg)}). Worth ${fmt.signed(v)} points to the Jazz.`;
    return `
      <div class="row">
        <div class="row-label">${info.name}
          <small>Jazz ${info.show(f.jazz_expected)}, ${esc(opp)} ${info.show(f.opp_expected)} (${info.sub})</small></div>
        <div class="track">
          <div class="zero" style="left:50%"></div>
          <div class="bar ${kind}" style="left:${left}%;width:${width}%" tabindex="0" data-tip="${esc(tip)}"></div>
        </div>
        <div class="row-value">${fmt.signed(v)}</div>
      </div>`;
  }).join("");

  return `
    <header>
      <h2>Where the game is won and lost</h2>
      <p>The Four Factors are the four things that decide most possessions. Each bar shows how many
      points that factor is worth in this matchup, based on what each team usually does and what the
      other usually allows.</p>
    </header>
    <div class="chart">
      ${rows}
      <div class="chart-key">
        <span><i class="key-pos"></i>Jazz edge</span>
        <span><i class="key-neg"></i>${esc(opp)} edge</span>
      </div>
    </div>`;
}

/* ---------- 4. "Go deeper" sections ---------- */

function renderDeeper(r) {
  const d = r.details, e = d.efficiency, ff = d.four_factors, fit = d.four_factor_fit, t = d.three_point;
  const opp = r.game.opponent_abbrev, oppName = nickname(r.game.opponent), w = r.weights_used;

  const efficiency = `
    <details>
      <summary>Offense vs. defense <small>points per 100 possessions</small></summary>
      <div class="details-body">
        <p>Each team's expected scoring starts from its own offensive rating, then adjusts for how much
        better or worse than average the other team's defense is. Ratings blend the full season
        (${fmt.pct(w.recency_blend.full_season)}) with the last 10 games (${fmt.pct(w.recency_blend.last_10_games)}).</p>
        <table>
          <thead><tr><th></th><th>Offense</th><th>Opp. defense</th><th>League avg</th><th>Expected</th></tr></thead>
          <tbody>
            <tr><td>Jazz scoring</td><td>${fmt.one(e.jazz_off_rating)}</td><td>${fmt.one(e.opp_def_rating)}</td>
                <td>${fmt.one(e.league_avg_rating)}</td><td><b>${fmt.one(e.jazz_pts_per100)}</b></td></tr>
            <tr><td>${esc(oppName)} scoring</td><td>${fmt.one(e.opp_off_rating)}</td><td>${fmt.one(e.jazz_def_rating)}</td>
                <td>${fmt.one(e.league_avg_rating)}</td><td><b>${fmt.one(e.opp_pts_per100)}</b></td></tr>
          </tbody>
        </table>
        <p style="margin-top:12px">Expected pace: <b>${fmt.one(e.pace)}</b> possessions each.
        Projected score: Jazz ${fmt.one(e.jazz_pts)}, ${esc(oppName)} ${fmt.one(e.opp_pts)}
        (margin ${fmt.signed(e.margin)}).</p>
      </div>
    </details>`;

  const factorRows = Object.entries(ff.factors).map(([key, f]) => {
    const info = FACTORS[key];
    return `<tr><td>${info.name}</td><td>${info.show(f.jazz_expected)}</td><td>${info.show(f.opp_expected)}</td>
      <td>${info.show(f.league_avg)}</td><td>${(fit.coefs[key] / 100).toFixed(2)}</td><td><b>${fmt.signed(f.jazz_edge_pts)}</b></td></tr>`;
  }).join("");
  const fourFactors = `
    <details>
      <summary>Four Factors detail <small>regression fit R² ${fit.r_squared.toFixed(2)}</small></summary>
      <div class="details-body">
        <p>"Points per 1 pt" is what one percentage point of each factor is worth, per 100 possessions.
        The model learns these from all 30 teams this season (like LINEST in Excel).</p>
        <table>
          <thead><tr><th></th><th>Jazz</th><th>${esc(opp)}</th><th>League</th><th>Pts per 1 pt</th><th>Jazz edge</th></tr></thead>
          <tbody>${factorRows}</tbody>
        </table>
        <p style="margin-top:12px">Four Factors projection: Jazz ${fmt.one(ff.jazz_pts_per100)},
        ${esc(oppName)} ${fmt.one(ff.opp_pts_per100)} per 100 (margin ${fmt.signed(ff.margin)}).</p>
      </div>
    </details>`;

  const side = (label, s) => `<tr><td>${label}</td><td>${fmt.one(s.season_3pa)}</td><td>${fmt.pct(s.season_3p_pct, 1)}</td>
    <td>${fmt.one(s.expected_3pa)}</td><td>${fmt.pct(s.expected_3p_pct, 1)}</td><td><b>${fmt.signed(s.pts_vs_normal)}</b></td></tr>`;
  const threes = `
    <details>
      <summary>3-point profile <small>net ${fmt.signed(t.net_pts)} pts</small></summary>
      <div class="details-body">
        <p>How each team's threes should go in this matchup compared with a normal night: more or
        fewer attempts, and better or worse accuracy, against this specific defense.</p>
        <table>
          <thead><tr><th></th><th>3PA</th><th>3P%</th><th>Exp. 3PA</th><th>Exp. 3P%</th><th>Pts vs normal</th></tr></thead>
          <tbody>${side("Jazz", t.jazz)}${side(esc(oppName), t.opp)}</tbody>
        </table>
        <p style="margin-top:12px" class="muted">Weighted ${w.three_point_profile_weight} in the projection:
        threes are already counted inside offensive rating and shooting (eFG%), so adding this would count them twice.</p>
      </div>
    </details>`;

  const injuryList = (side, label) => {
    const inj = d.injuries[side];
    const rows = inj.players.map((p) => `<tr><td>${esc(p.player)}${p.status !== "out" ? ` (${p.status})` : ""}</td>
      <td>${fmt.signed(p.on_off_diff)}</td><td>${fmt.pct(p.minutes_share)}</td><td>${fmt.pct(p.credibility)}</td>
      <td><b>${fmt.signed(p.pts)}</b></td></tr>`).join("");
    const missing = inj.unmatched.length
      ? `<p class="muted">Listed but not counted (no minutes for this team this season, or a misspelled name): ${inj.unmatched.map(esc).join(", ")}</p>` : "";
    if (!rows) return `<p><b>${label}:</b> none entered.</p>${missing}`;
    return `<p><b>${label}</b></p><table><thead><tr><th>Player</th><th>On/off</th><th>Min share</th>
      <th>Credibility</th><th>Pts</th></tr></thead><tbody>${rows}</tbody></table>${missing}`;
  };
  const restInjuries = `
    <details>
      <summary>Rest and injuries</summary>
      <div class="details-body">
        <p>Days off before this game: Jazz <b>${d.rest.jazz_rest_days}</b>, ${esc(oppName)} <b>${d.rest.opp_rest_days}</b>
        (0 means the second night of a back-to-back). Back-to-back: ${fmt.signed(d.rest.back_to_back_pts)} pts.
        Rest edge: ${fmt.signed(d.rest.rest_edge_pts)} pts.</p>
        <p>${d.injuries.source?.report_issued_et ? `Injuries come from the NBA's official injury report issued
        ${esc(d.injuries.source.report_issued_et)} ET, plus anything added in <code>config/game_inputs.yaml</code>.
        Doubtful counts 75% and questionable 50% of being out.` : ""}</p>
        <p>A missing player's cost comes from his on/off numbers: how much better the team's net rating is with him
        on the floor, times his share of minutes, discounted when the sample is small ("credibility").</p>
        ${injuryList("jazz", "Jazz")}
        ${injuryList("opponent", esc(oppName))}
      </div>
    </details>`;

  const settings = `
    <details>
      <summary>Model settings used</summary>
      <div class="details-body">
        <p>These come from <code>config/model_weights.yaml</code>. Change them there and re-run the model.</p>
        <table><tbody>
          <tr><td>Efficiency / Four Factors blend</td><td>${fmt.pct(w.reconciliation.efficiency_approach)} / ${fmt.pct(w.reconciliation.four_factors_approach)}</td></tr>
          <tr><td>Season / last 10 games</td><td>${fmt.pct(w.recency_blend.full_season)} / ${fmt.pct(w.recency_blend.last_10_games)}</td></tr>
          <tr><td>Home court</td><td>${w.adjustments.home_court_points} pts</td></tr>
          <tr><td>Back-to-back penalty</td><td>${w.adjustments.back_to_back_penalty} pts</td></tr>
          <tr><td>Rest edge per day (max)</td><td>${w.adjustments.rest_day_edge_per_day} (${w.adjustments.max_rest_edge}) pts</td></tr>
          <tr><td>Injury impact weight</td><td>${w.injuries.impact_weight}</td></tr>
          <tr><td>Game-to-game spread (std. dev.)</td><td>${w.betting.outcome_sd_points} pts</td></tr>
        </tbody></table>
      </div>
    </details>`;

  const howToRead = `
    <details>
      <summary>How to read this page</summary>
      <div class="details-body">
        <p><b>Jazz +9.7</b> means the model expects the Jazz to lose by about 9.7 points, the same way a sportsbook
        writes it. <b>Jazz −3</b> would mean a 3-point Jazz win.</p>
        <p><b>Chance the Jazz win</b> assumes real results land around the projection with a typical miss of
        ${w.betting.outcome_sd_points} points either way.</p>
        <p><b>Model lean</b> appears only when the model and Vegas disagree by at least
        ${w.betting.min_edge_to_flag} points.</p>
      </div>
    </details>`;

  return `<header><h2>Go deeper</h2><p>The numbers behind each piece of the projection.</p></header>
    ${efficiency}${fourFactors}${threes}${restInjuries}${settings}${howToRead}`;
}

/* ---------- Run it ---------- */

async function main() {
  renderHeader("index.html");
  try {
    const r = await loadData("preview.json");
    document.getElementById("hero").innerHTML = renderHero(r);
    document.getElementById("bridge").innerHTML = renderBridge(r);
    document.getElementById("factors").innerHTML = renderFactors(r);
    document.getElementById("deeper").innerHTML = renderDeeper(r);
    renderFooter(`Model v1 projection, generated ${updatedStamp(r.generated_utc)}.`);
    document.title = `Jazz ${r.game.jazz_home ? "vs" : "at"} ${nickname(r.game.opponent)}: Game Preview`;
    enableTooltips();
  } catch (err) {
    renderFooter();
    showProblem(document.getElementById("content"), esc(err.message));
  }
}

main();
