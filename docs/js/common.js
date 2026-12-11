/* =====================================================================
   common.js  —  small helpers every page uses

   JavaScript is the language web browsers run. Python builds the data
   on your Mac; JavaScript runs in the visitor's browser and turns that
   data into the page they see.
   ===================================================================== */

/* Make text safe to insert into the page (stops odd characters in names breaking the HTML). */
const esc = (s) => String(s ?? "").replace(/[&<>"']/g,
  (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

/* ---------- The header bar and footer, shared by every page ----------
   Each page has an empty <header id="site-header"> and <footer id="site-footer">;
   these fill them, so the menu only has to be written once. */

const PAGES = [
  { file: "index.html", name: "Game Preview" },
  { file: "injuries.html", name: "Injury Report" },
  { file: "players.html", name: "Players" },
  { file: "lineups.html", name: "Lineup Lab" },
  { file: "vault.html", name: "Asset Vault" },
  { file: null, name: "Trade Analyzer" },          // not built yet
];

function renderHeader(currentFile) {
  const items = PAGES.map((p) => p.file
    ? `<li><a href="${p.file}"${p.file === currentFile ? ' class="current" aria-current="page"' : ""}>${p.name}</a></li>`
    : `<li><span>${p.name}<small>soon</small></span></li>`).join("");
  document.getElementById("site-header").outerHTML = `
    <header class="site-header">
      <div class="wrap">
        <a class="wordmark" href="index.html"><i aria-hidden="true"></i>Jazz Analytics</a>
        <nav aria-label="Sections"><ul>${items}</ul></nav>
      </div>
    </header>`;
}

function renderFooter(extra = "") {
  document.getElementById("site-footer").outerHTML = `
    <footer class="site-footer">
      <div class="wrap">
        ${extra ? `<p>${extra}</p>` : ""}
        <p>Data from stats.nba.com via nba_api and the NBA's official injury report.
        A personal analytics project, not affiliated with the Utah Jazz or the NBA.</p>
      </div>
    </footer>`;
}

/* ---------- Sortable tables ----------
   Click a column header to sort by it; click again to flip the order.
   Each cell can carry data-v="number" so it sorts by value, not by text. */
function makeSortable(table, onSort) {
  const heads = [...table.querySelectorAll("thead th")];
  heads.forEach((th, i) => {
    th.classList.add("sortable");
    th.tabIndex = 0;
    const sort = () => {
      const desc = !th.classList.contains("sorted-desc");
      heads.forEach((h) => h.classList.remove("sorted-desc", "sorted-asc"));
      th.classList.add(desc ? "sorted-desc" : "sorted-asc");
      const body = table.tBodies[0];
      const rows = [...body.rows];
      const val = (r) => {
        const c = r.cells[i];
        const v = c?.dataset.v;
        return v !== undefined ? (v === "" ? -Infinity : Number(v)) : (c?.textContent || "").toLowerCase();
      };
      rows.sort((a, b) => {
        const x = val(a), y = val(b);
        const cmp = typeof x === "number" && typeof y === "number" ? x - y : String(x).localeCompare(String(y));
        return desc ? -cmp : cmp;
      });
      rows.forEach((r) => body.appendChild(r));
      if (onSort) onSort();
    };
    th.addEventListener("click", sort);
    th.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); sort(); } });
  });
}

/* Load one of the data files the Python pipeline saved in docs/data/.
   "async" + "await" mean: start the download, wait for it, then continue.
   (If a preview copy of the site has the data built in, use that instead.) */
async function loadData(name) {
  if (window.EMBEDDED_DATA && window.EMBEDDED_DATA[name]) {
    return window.EMBEDDED_DATA[name];
  }
  const response = await fetch(`data/${name}`, { cache: "no-store" });
  if (!response.ok) {
    throw new Error(`Couldn't load data/${name} (status ${response.status}).`);
  }
  return response.json();
}

/* Number formatting, like Excel's custom formats. */
const fmt = {
  // +9.7 / -2.0 / 0.0
  signed: (x, digits = 1) => {
    const v = Number(x.toFixed(digits)) + 0;          // "+ 0" turns -0 into 0
    return (v > 0 ? "+" : v < 0 ? "−" : "") + Math.abs(v).toFixed(digits);
  },
  // 0.213 -> "21%"
  pct: (x, digits = 0) => `${(x * 100).toFixed(digits)}%`,
  // 112.94 -> "112.9"
  one: (x) => Number(x).toFixed(1),
  // 0.4567 -> ".457" (how basketball writes shooting percentages)
  rate: (x) => (x == null ? "–" : Number(x).toFixed(3).replace(/^0/, "")),
};

/* "Los Angeles Lakers" -> "Lakers", "Portland Trail Blazers" -> "Trail Blazers" */
function nickname(teamName) {
  const twoWord = ["Trail Blazers"];
  for (const n of twoWord) if (teamName.endsWith(n)) return n;
  return teamName.split(" ").pop();
}

/* Dates. The schedule stores "2026-12-10"; show "Thursday, December 10". */
function longDate(isoDate) {
  const [y, m, d] = isoDate.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("en-US",
    { weekday: "long", month: "long", day: "numeric" });
}

/* Tip-off time in the visitor's own time zone, e.g. "8:00 PM MST". */
function tipoffTime(utc) {
  if (!utc) return "";
  const t = new Date(utc);
  if (isNaN(t)) return "";
  return t.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", timeZoneName: "short" });
}

/* "Updated" stamp for the footer, in the visitor's time zone. */
function updatedStamp(utc) {
  const t = new Date(utc);
  if (isNaN(t)) return "";
  return t.toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
}

/* A tooltip that follows the mouse (or appears where you tap) over chart bars.
   Any element with a data-tip="..." attribute gets one. */
function enableTooltips(root = document) {
  let tip = document.querySelector(".tip");
  if (!tip) {
    tip = document.createElement("div");
    tip.className = "tip";
    tip.setAttribute("role", "status");
    document.body.appendChild(tip);
  }
  const show = (el, x, y) => {
    tip.textContent = el.dataset.tip;
    tip.classList.add("show");
    const w = tip.offsetWidth;
    tip.style.left = Math.min(window.innerWidth - w - 8, Math.max(8, x - w / 2)) + "px";
    tip.style.top = Math.max(8, y - tip.offsetHeight - 14) + "px";
  };
  const hide = () => tip.classList.remove("show");
  root.querySelectorAll("[data-tip]").forEach((el) => {
    el.addEventListener("mousemove", (e) => show(el, e.clientX, e.clientY));
    el.addEventListener("mouseleave", hide);
    el.addEventListener("focus", () => {
      const r = el.getBoundingClientRect();
      show(el, r.left + r.width / 2, r.top);
    });
    el.addEventListener("blur", hide);
    el.addEventListener("click", (e) => { show(el, e.clientX, e.clientY); e.stopPropagation(); });
  });
  document.addEventListener("click", hide);
  window.addEventListener("scroll", hide, { passive: true });
}

/* Show a plain-language message when something goes wrong. */
function showProblem(container, message) {
  container.innerHTML = `
    <div class="notice">
      <h3>The data didn't load</h3>
      <p>${message}</p>
      <p class="muted">If you opened this file straight from your Mac's folder, browsers block it from
      reading the data files. From the Jazz-Analytics folder, run
      <code>python3 -m http.server -d docs</code> and open <code>http://localhost:8000</code> instead.
      On the published site this isn't an issue.</p>
    </div>`;
}
