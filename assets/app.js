/* CODEX OF... — shared client logic
   - tweaks panel (style + accent variants), persisted in localStorage
   - tweaks toggle button in topbar
   - host edit-mode protocol so the toolbar toggle drives the panel
   - sticky-TOC active-link tracking
   - reading progress bar
   - mark current nav link
*/
(function(){
  const LS_KEY = "codex-tweaks-v1";

  /* ---------- read & apply persisted tweaks ASAP ---------- */
  let tweaks = { style: "blueprint", accent: "gold" };
  try{
    const raw = localStorage.getItem(LS_KEY);
    if(raw) tweaks = Object.assign(tweaks, JSON.parse(raw));
  }catch(e){}
  applyTweaks();

  function applyTweaks(){
    const html = document.documentElement;
    html.setAttribute("data-style", tweaks.style);
    html.setAttribute("data-accent", tweaks.accent);
    if(tweaks.accent === "crimson"){
      html.style.setProperty("--gold", "#a8313b");
      html.style.setProperty("--gold-soft", "#8b1f1f");
      html.style.setProperty("--gold-dim", "#5a1414");
      html.style.setProperty("--line", "rgba(168,49,59,.32)");
      html.style.setProperty("--line-strong", "rgba(168,49,59,.55)");
      html.style.setProperty("--rule", "rgba(168,49,59,.16)");
      html.style.setProperty("--grid", "rgba(168,49,59,.06)");
    } else {
      html.style.removeProperty("--gold");
      html.style.removeProperty("--gold-soft");
      html.style.removeProperty("--gold-dim");
      html.style.removeProperty("--line");
      html.style.removeProperty("--line-strong");
      html.style.removeProperty("--rule");
      html.style.removeProperty("--grid");
    }
  }
  function saveTweaks(){
    try{ localStorage.setItem(LS_KEY, JSON.stringify(tweaks)); }catch(e){}
  }

  /* ---------- Tweaks panel (built lazily on first activate) ---------- */
  let panel = null;
  function buildPanel(){
    if(panel) return panel;
    panel = document.createElement("div");
    panel.className = "tweaks";
    panel.innerHTML = `
      <div class="head">
        <span>◇ Tweaks</span>
        <button type="button" aria-label="Close" data-x>✕</button>
      </div>
      <div class="body">
        <div>
          <label class="tlabel">Стиль</label>
          <div class="seg" data-group="style">
            <button data-val="blueprint">Чертёж</button>
            <button data-val="manuscript">Манускрипт</button>
            <button data-val="schema">Схема</button>
          </div>
        </div>
        <div>
          <label class="tlabel">Акцент</label>
          <div class="seg" data-group="accent">
            <button data-val="gold">Золото</button>
            <button data-val="crimson">Кармин</button>
          </div>
        </div>
      </div>
    `;
    document.body.appendChild(panel);

    panel.querySelector("[data-x]").addEventListener("click", () => {
      panel.classList.remove("open");
      const btn = document.querySelector(".tweaks-btn");
      if(btn) btn.classList.remove("active");
      window.parent.postMessage({type: "__edit_mode_dismissed"}, "*");
    });
    panel.querySelectorAll(".seg").forEach(seg => {
      const group = seg.dataset.group;
      seg.querySelectorAll("button").forEach(b => {
        b.addEventListener("click", () => {
          tweaks[group] = b.dataset.val;
          saveTweaks();
          applyTweaks();
          syncSegments();
        });
      });
    });
    syncSegments();
    return panel;
  }
  function syncSegments(){
    if(!panel) return;
    panel.querySelectorAll(".seg").forEach(seg => {
      const group = seg.dataset.group;
      seg.querySelectorAll("button").forEach(b => {
        b.classList.toggle("on", b.dataset.val === tweaks[group]);
      });
    });
  }

  /* ---------- host edit-mode protocol ---------- */
  window.addEventListener("message", (ev) => {
    const data = ev.data || {};
    if(data.type === "__activate_edit_mode"){
      buildPanel().classList.add("open");
    } else if(data.type === "__deactivate_edit_mode"){
      if(panel) panel.classList.remove("open");
    }
  });
  try{ window.parent.postMessage({type: "__edit_mode_available"}, "*"); }catch(e){}

  /* ---------- DOMContentLoaded: nav, TOC, progress, tweaks button ---------- */
  document.addEventListener("DOMContentLoaded", () => {

    /* mark current nav link */
    const here = (location.pathname.split("/").pop() || "index.html").toLowerCase();
    document.querySelectorAll("nav.nav a").forEach(a => {
      const href = (a.getAttribute("href") || "").toLowerCase();
      if(href === here || (here === "" && href === "index.html")) {
        a.setAttribute("aria-current", "page");
      }
    });

    /* tweaks toggle button */
    const tweaksBtn = document.querySelector(".tweaks-btn");
    if(tweaksBtn){
      tweaksBtn.addEventListener("click", () => {
        const p = buildPanel();
        const isOpen = p.classList.toggle("open");
        tweaksBtn.classList.toggle("active", isOpen);
      });
    }

    /* TOC active-section tracking */
    const toc = document.querySelector(".toc");
    if(toc){
      const links = [...toc.querySelectorAll('a[href^="#"]')];
      const ids = links.map(a => a.getAttribute("href").slice(1)).filter(Boolean);
      const sections = ids.map(id => document.getElementById(id)).filter(Boolean);
      const setActive = (id) => {
        links.forEach(a => a.classList.toggle("active", a.getAttribute("href") === "#"+id));
      };
      const io = new IntersectionObserver((entries) => {
        const visible = entries.filter(e => e.isIntersecting)
          .sort((a,b) => a.target.getBoundingClientRect().top - b.target.getBoundingClientRect().top);
        if(visible[0]) setActive(visible[0].target.id);
      }, { rootMargin: "-15% 0px -70% 0px", threshold: 0 });
      sections.forEach(s => io.observe(s));
    }

    /* reading progress bar */
    const prog = document.querySelector(".read-prog > div");
    if(prog){
      const update = () => {
        const h = document.documentElement;
        const max = h.scrollHeight - h.clientHeight;
        const pct = max > 0 ? (h.scrollTop / max) * 100 : 0;
        prog.style.width = pct + "%";
      };
      window.addEventListener("scroll", update, { passive: true });
      update();
    }
  });
})();
