/* CODEX OF... — shared client logic
   - tweaks panel (style + accent variants), persisted in localStorage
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
  // announce after listener is in place
  try{ window.parent.postMessage({type: "__edit_mode_available"}, "*"); }catch(e){}

  /* ---------- prefetch internal pages for instant navigation ---------- */
  const prefetched = new Set();
  function prefetch(href){
    if(!href || prefetched.has(href)) return;
    if(!/\.html($|[#?])/.test(href) && !href.endsWith("/")) return;
    prefetched.add(href);
    const l = document.createElement("link");
    l.rel = "prefetch"; l.href = href; l.as = "document";
    document.head.appendChild(l);
  }
  // on hover/touch, prefetch the link under the pointer
  document.addEventListener("pointerover", (e) => {
    const a = e.target.closest && e.target.closest('a[href]');
    if(a && a.origin === location.origin) prefetch(a.getAttribute("href"));
  }, { passive: true });
  // in idle time, prefetch all nav targets
  const idle = window.requestIdleCallback || ((fn) => setTimeout(fn, 400));
  idle(() => {
    document.querySelectorAll('nav.nav a[href]').forEach(a => prefetch(a.getAttribute("href")));
  });

  /* ---------- mark current nav link ---------- */
  document.addEventListener("DOMContentLoaded", () => {

    /* tweaks toggle button in topbar */
    const tweaksBtn = document.querySelector(".tweaks-btn");
    if(tweaksBtn){
      tweaksBtn.addEventListener("click", () => {
        const p = buildPanel();
        const isOpen = p.classList.toggle("open");
        tweaksBtn.classList.toggle("active", isOpen);
      });
    }

    const here = (location.pathname.split("/").pop() || "index.html").toLowerCase();
    document.querySelectorAll("nav.nav a").forEach(a => {
      const href = (a.getAttribute("href") || "").toLowerCase();
      if(href === here || (here === "" && href === "index.html")) {
        a.setAttribute("aria-current", "page");
      }
    });

    /* ---------- TOC active-section tracking ---------- */
    const toc = document.querySelector(".toc");
    if(toc){
      const links = [...toc.querySelectorAll('a[href^="#"]')];
      const sections = links
        .map(a => document.getElementById(a.getAttribute("href").slice(1)))
        .filter(Boolean);
      const setActive = (id) => {
        links.forEach(a => a.classList.toggle("active", a.getAttribute("href") === "#"+id));
      };
      // deterministic: the active section is the last one whose top has
      // crossed a line ~30% down the viewport
      const pick = () => {
        const line = window.innerHeight * 0.3;
        let current = sections[0];
        for(const s of sections){
          if(s.getBoundingClientRect().top <= line) current = s;
          else break;
        }
        // near page bottom, force the last section active
        const h = document.documentElement;
        if(h.scrollTop + h.clientHeight >= h.scrollHeight - 2){
          current = sections[sections.length - 1];
        }
        if(current) setActive(current.id);
      };
      let ticking = false;
      const onScroll = () => {
        if(!ticking){ ticking = true; requestAnimationFrame(() => { ticking = false; pick(); }); }
      };
      window.addEventListener("scroll", onScroll, { passive: true });
      window.addEventListener("resize", onScroll, { passive: true });
      pick();
    }

    /* ---------- reading progress bar ---------- */
    const prog = document.querySelector(".read-prog > div");
    if(prog){
      let ticking = false;
      const update = () => {
        ticking = false;
        const h = document.documentElement;
        const max = h.scrollHeight - h.clientHeight;
        const pct = max > 0 ? (h.scrollTop / max) * 100 : 0;
        prog.style.width = pct + "%";
      };
      const onScroll = () => {
        if(!ticking){ ticking = true; requestAnimationFrame(update); }
      };
      window.addEventListener("scroll", onScroll, { passive: true });
      update();
    }
  });
})();
