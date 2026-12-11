/* =====================================================================
   vault.js  —  builds the Asset Vault page

   1. Summary: how many firsts and seconds the Jazz hold over the next
      seven drafts, and how many they owe.
   2. A year-by-year timeline of cards: purple edge = the Jazz hold it,
      red edge = owed to another team.
   3. Sources, since this list is researched by hand.
   ===================================================================== */

let vault = null, roundFilter = "all";

function renderSummary() {
  const held = vault.picks.filter((p) => p.direction === "incoming");
  const owed = vault.picks.filter((p) => p.direction === "outgoing");
  const years = [...new Set(vault.picks.map((p) => p.year))].sort();
  const firsts = held.filter((p) => p.round === 1).length;
  const seconds = held.filter((p) => p.round === 2).length;
  const extraFirsts = firsts - years.length;            // beyond one of their own per year
  document.getElementById("summary").innerHTML = `
    <header><h2>The treasure chest, ${years[0]} to ${years.at(-1)}</h2>
      <p>Counting the picks the Jazz will actually make. Where they get "the best of" several teams' picks, that counts as one pick.</p></header>
    <div class="stats-row">
      <div class="stat"><b>${firsts}</b><span>first-round picks in ${years.length} drafts</span></div>
      <div class="stat"><b>${extraFirsts >= 0 ? "+" : ""}${extraFirsts}</b><span>firsts beyond one per year</span></div>
      <div class="stat"><b>${seconds}</b><span>second-round picks</span></div>
      <div class="stat"><b>${owed.length}</b><span>picks owed to other teams</span></div>
    </div>
    <div class="controls">
      <div class="seg" role="group" aria-label="Rounds">
        ${[["all", "All picks"], ["1", "First round"], ["2", "Second round"]].map(([v, l]) =>
          `<button type="button" data-round="${v}" aria-pressed="${roundFilter === v}">${l}</button>`).join("")}
      </div>
    </div>`;
  document.querySelectorAll("#summary .seg button").forEach((b) => b.addEventListener("click", () => {
    roundFilter = b.dataset.round; renderSummary(); renderTimeline();
  }));
}

function card(p) {
  const owed = p.direction === "outgoing";
  return `<article class="card${owed ? " owed" : ""}">
    <div class="kicker">${p.round === 1 ? "First round" : "Second round"}, ${owed ? "owed to another team" : "Jazz hold it"}</div>
    <h3>${esc(p.title)}</h3>
    <p>${esc(p.terms)}</p>
    <p class="muted">From: ${esc(p.trade)}</p>
    ${p.check ? `<p class="warn">To check: ${esc(p.check)}</p>` : ""}
  </article>`;
}

function renderTimeline() {
  const list = vault.picks.filter((p) => roundFilter === "all" || String(p.round) === roundFilter);
  const years = [...new Set(list.map((p) => p.year))].sort();
  document.getElementById("timeline").innerHTML = `
    <header><h2>Year by year</h2>
      <p>Purple edge: the Jazz hold it. Red edge: owed to another team.</p></header>
    ${years.map((y) => `
      <h3 style="font-size:28px;margin:22px 0 10px">${y}</h3>
      <div class="cards">${list.filter((p) => p.year === y).map(card).join("")}</div>`).join("")}`;
}

function renderSources() {
  document.getElementById("sources").innerHTML = `
    <header><h2>Sources</h2>
      <p>There's no official feed for traded picks, so this list is researched by hand (last checked
      ${esc(vault.as_of)}) and kept in <code>config/assets.yaml</code>. Trades after that date aren't included.</p></header>
    <ul>${(vault.sources || []).map((s) => `<li><a href="${esc(s.url)}">${esc(s.name)}</a></li>`).join("")}</ul>`;
}

async function main() {
  renderHeader("vault.html");
  try {
    const a = await loadData("assets.json");
    vault = a.data;
    renderSummary();
    renderTimeline();
    renderSources();
    renderFooter(`Pick list researched ${esc(vault.as_of)}.`);
  } catch (err) {
    renderFooter();
    showProblem(document.getElementById("content"), esc(err.message));
  }
}

main();
