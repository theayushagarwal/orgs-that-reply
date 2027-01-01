const $ = (id) => document.getElementById(id);
const list = $("list"), rows = [...list.children], f = $("f"), ids = ["q", "t", "s", "m", "h"];
const order = {
  rank: (a, b) => a.dataset.rank - b.dataset.rank,
  days: (a, b) => a.dataset.days - b.dataset.days || order.rank(a, b),
  years: (a, b) => b.dataset.years - a.dataset.years || order.rank(a, b),
  name: (a, b) => a.dataset.name.localeCompare(b.dataset.name),
};
function update() {
  const words = $("q").value.toLowerCase().split(/\s+/).filter(Boolean), t = $("t").value, m = $("m").checked, h = $("h").checked, c = f.elements.c.value;
  let shown = 0;
  for (const r of rows) {
    const ok = words.every((w) => r.dataset.text.includes(w)) && (!t || r.dataset.tech.includes(`|${t}|`)) && (!c || r.dataset.field === c) && (!m || "measured" in r.dataset) && (!h || "notes" in r.dataset);
    r.hidden = !ok; shown += ok;
  }
  $("n").textContent = `${shown} ${shown === 1 ? "organisation" : "organisations"}`;
  $("empty").hidden = shown > 0;
  const p = new URLSearchParams();
  for (const id of ids) { const e = $(id), v = e.type === "checkbox" ? (e.checked ? "1" : "") : e.value; if (v && v !== "name") p.set(id, v); }
  if (c) p.set("c", c);
  history.replaceState(null, "", (p.size ? `?${p}` : location.pathname) + location.hash);
}
function sort() { list.append(...[...rows].sort(order[$("s").value])); }
const start = new URLSearchParams(location.search);
for (const id of ids) if (start.has(id)) { const e = $(id); if (e.type === "checkbox") e.checked = true; else { e.value = start.get(id); if (e.selectedIndex === -1) e.selectedIndex = 0; } }
const field = [...f.elements.c].find((e) => e.value === start.get("c"));
if (field) field.checked = true;
f.hidden = false;
f.addEventListener("submit", (e) => e.preventDefault());
f.addEventListener("input", update);
$("s").addEventListener("change", sort);
if (location.search) { sort(); update(); }
