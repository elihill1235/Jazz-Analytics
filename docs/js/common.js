/* =====================================================================
   common.js  —  small helpers every page uses

   JavaScript is the language web browsers run. Python builds the data
   on your Mac; JavaScript runs in the visitor's browser and turns that
   data into the page they see.
   ===================================================================== */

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
