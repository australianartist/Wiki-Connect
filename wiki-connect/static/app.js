(function () {
  "use strict";

  const state = {
    games: [],
    currentGame: null,
    results: [],
    activeTitle: null,
    debounceTimer: null,
    searchSeq: 0,
    pageSeq: 0,
    suggestSeq: 0,
  };

  const $ = (sel) => document.querySelector(sel);
  const $$ = (sel) => Array.from(document.querySelectorAll(sel));

  function escHtml(s) {
    return String(s).replace(/[&<>"']/g, (c) => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    }[c]));
  }

  function setStatus(msg) {
    const el = $("#status");
    if (el) el.textContent = msg;
  }

  function decodeEntities(s) {
    const ta = document.createElement("textarea");
    ta.innerHTML = String(s);
    return ta.value;
  }

  function stripTags(s) {
    return String(s).replace(/<[^>]*>/g, "");
  }

  // ---------- themes ----------
  const THEME_KEY = "wikiconnect_theme";

  const THEMES = [
    // --- default themes ---
    { id: "terminal", name: "Terminal", group: "default", mode: "dark", swatches: ["#0a0a0a", "#ff3b30", "#ff6b5e", "#e6e6e6"] },
    { id: "nebula", name: "Nebula", group: "default", mode: "dark", animated: true, keywords: ["stars", "space", "purple"], swatches: ["#070516", "#c084fc", "#22d3ee", "#eeeaff"] },
    { id: "claude", name: "Claude", group: "default", mode: "light", swatches: ["#f0eee6", "#d97757", "#c15f3c", "#1f1e1b"] },
    { id: "xbox", name: "Xbox", group: "default", mode: "dark", swatches: ["#070b08", "#107c10", "#9bf00b", "#f1f7f2"] },
    { id: "synthwave", name: "Synthwave", group: "default", mode: "dark", animated: true, keywords: ["retro", "grid", "neon"], swatches: ["#120a24", "#ff2e97", "#00e5ff", "#fff0fb"] },
    { id: "cyberpunk", name: "Neon Grid", group: "default", mode: "dark", swatches: ["#0a0a0c", "#fcee0a", "#00f0ff", "#f5f5e8"] },
    { id: "matrix", name: "Matrix", group: "default", mode: "dark", animated: true, keywords: ["green", "rain", "code"], swatches: ["#020804", "#00ff66", "#8dffb0", "#d8ffd8"] },
    { id: "nord", name: "Nord", group: "default", mode: "dark", swatches: ["#2e3440", "#88c0d0", "#8fbcbb", "#eceff4"] },
    { id: "paper", name: "Paper", group: "default", mode: "light", swatches: ["#f2efe7", "#b45309", "#d97706", "#25221c"] },
    { id: "aurora", name: "Aurora", group: "default", mode: "dark", animated: true, keywords: ["northern lights", "polar", "sky"], swatches: ["#061017", "#4ade80", "#67e8f9", "#e8f7f5"] },
    { id: "ember", name: "Ember", group: "default", mode: "dark", animated: true, keywords: ["fire", "lava", "warm"], swatches: ["#120805", "#ff7a18", "#ffd166", "#ffece0"] },

    // --- game themes ---
    { id: "game-minecraft", name: "Minecraft", group: "game", mode: "dark", keywords: ["mc", "block", "mojang"], swatches: ["#10150f", "#62b04a", "#6fd3c7", "#e9f2e2"] },
    { id: "game-barotrauma", name: "Barotrauma", group: "game", mode: "dark", animated: true, keywords: ["submarine", "europa", "jovian", "co-op"], swatches: ["#05141a", "#14b8a6", "#facc15", "#e6f7f7"] },
    { id: "game-cyberpunk2077", name: "Cyberpunk 2077", group: "game", mode: "dark", animated: true, keywords: ["2077", "night city", "cdpr"], swatches: ["#0b0b0d", "#fcee0a", "#ff003c", "#f5f5e8"] },
    { id: "game-eldenring", name: "Elden Ring", group: "game", mode: "dark", keywords: ["souls", "fromsoftware", "lands between"], swatches: ["#0e0d0b", "#c9a227", "#8b1e1e", "#e8e2d4"] },
    { id: "game-halo", name: "Halo", group: "game", mode: "dark", keywords: ["master chief", "spartan", "xbox"], swatches: ["#071017", "#4caf50", "#64d2ff", "#e8f6ff"] },
    { id: "game-zelda", name: "The Legend of Zelda", group: "game", mode: "dark", keywords: ["hyrule", "link", "nintendo"], swatches: ["#0b1510", "#7ac74f", "#e6c84f", "#eef7e8"] },
    { id: "game-gta", name: "Grand Theft Auto", group: "game", mode: "dark", keywords: ["gta", "vice city", "rockstar"], swatches: ["#0c0b12", "#ff2e97", "#ffb800", "#f7f2f8"] },
    { id: "game-valorant", name: "Valorant", group: "game", mode: "dark", keywords: ["riot", "agents", "radiant"], swatches: ["#0b1015", "#ff4655", "#ece8e1", "#e9eef2"] },
    { id: "game-bg3", name: "Baldur's Gate 3", group: "game", mode: "dark", keywords: ["bg3", "dnd", "dungeons", "larian"], swatches: ["#120b0e", "#d4af37", "#a78bfa", "#f0e6df"] },
    { id: "game-starfield", name: "Starfield", group: "game", mode: "dark", animated: true, keywords: ["bethesda", "space", "constellation"], swatches: ["#070b14", "#c9a227", "#7dd3fc", "#e8eef8"] },
    { id: "game-warframe", name: "Warframe", group: "game", mode: "dark", keywords: ["tenno", "lotus", "digital extremes"], swatches: ["#0a0d0f", "#16a085", "#e2b13c", "#e9f5f2"] },
    { id: "game-pokemon", name: "Pokemon", group: "game", mode: "light", keywords: ["pikachu", "nintendo", "trainer"], swatches: ["#f4f1e8", "#d71920", "#3b4cca", "#232323"] },
  ];

  const THEME_GROUPS = [
    { id: "default", label: "DEFAULT THEMES" },
    { id: "game", label: "GAME THEMES" },
  ];

  let themeQuery = "";

  function findTheme(id) {
    return THEMES.find((t) => t.id === id) || THEMES[0];
  }

  function activeThemeId() {
    return document.documentElement.getAttribute("data-theme") || "terminal";
  }

  function sortThemes(a, b) {
    const ai = THEME_GROUPS.findIndex((g) => g.id === a.group);
    const bi = THEME_GROUPS.findIndex((g) => g.id === b.group);
    if (ai !== bi) return ai - bi;
    // Keep the app's default theme pinned before the other defaults.
    if (a.id === "terminal" && b.id !== "terminal") return -1;
    if (b.id === "terminal" && a.id !== "terminal") return 1;
    return a.name.localeCompare(b.name, undefined, { sensitivity: "base" });
  }

  function themeMatches(theme, query) {
    if (!query) return true;
    const haystack = [
      theme.id,
      theme.name,
      theme.mode,
      theme.group,
      theme.animated ? "animated fx motion" : "",
      ...(theme.keywords || []),
    ].join(" ").toLowerCase();
    return query.split(/\s+/).filter(Boolean).every((token) => haystack.includes(token));
  }

  function updateThemeSelection() {
    const activeId = activeThemeId();
    $$(".theme-option").forEach((btn) => {
      const on = btn.dataset.theme === activeId;
      btn.classList.toggle("active", on);
      btn.setAttribute("aria-pressed", on ? "true" : "false");
    });
  }

  function applyTheme(id, persist) {
    const theme = findTheme(id);
    document.documentElement.setAttribute("data-theme", theme.id);
    document.documentElement.style.colorScheme = theme.mode;
    if (persist !== false) {
      try { localStorage.setItem(THEME_KEY, theme.id); } catch (e) {}
    }
    const meta = $("#theme-color");
    if (meta) {
      const bg = getComputedStyle(document.documentElement).getPropertyValue("--bg").trim();
      if (bg) meta.setAttribute("content", bg);
    }
    updateThemeSelection();
    const themeBtn = $("#theme-btn");
    if (themeBtn) {
      themeBtn.title = "Theme: " + theme.name;
      themeBtn.setAttribute("aria-label", "Theme: " + theme.name + ". Change theme");
    }
    repaintArt();
    applyThemeFx(theme.id);
  }

  function repaintArt() {
    if (!window.PixelArt) return;
    const logo = document.getElementById("logo-canvas");
    if (logo) window.PixelArt.drawLogo(logo);
    bindEmptyCanvas();
  }

  // ---------- animated theme particles ----------
  const fxCanvas = document.getElementById("theme-fx-canvas");
  const fxCtx = fxCanvas ? fxCanvas.getContext("2d") : null;
  const FX_KINDS = {
    nebula: "stars",
    "game-starfield": "stars",
    "game-barotrauma": "bubbles",
    ember: "embers",
    matrix: "matrix",
  };
  const MATRIX_GLYPHS =
    "ﾊﾐﾋｰｳｼﾅﾓﾆｻﾜﾂｵﾘｱﾎﾃﾏｹﾒｴｶｷﾑﾕﾗｾﾈｽﾀﾇﾍ0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ";
  const TAU = Math.PI * 2;

  let fxKind = null;
  let fxRaf = 0;
  let fxLast = 0;
  let fxDpr = 1;
  let fxParticles = [];
  let fxResizeTimer = 0;
  let fxLastW = window.innerWidth || 1;
  let fxLastH = window.innerHeight || 1;

  function fxReducedMotion() {
    return !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  }

  function fxResizeCanvas() {
    const w = Math.max(1, window.innerWidth);
    const h = Math.max(1, window.innerHeight);
    fxDpr = Math.min(window.devicePixelRatio || 1, 2);
    const pw = Math.round(w * fxDpr);
    const ph = Math.round(h * fxDpr);
    if (fxCanvas.width !== pw || fxCanvas.height !== ph) {
      fxCanvas.width = pw;
      fxCanvas.height = ph;
    }
    return { w, h };
  }

  function fxInit(kind) {
    const { w, h } = fxResizeCanvas();
    fxLastW = w;
    fxLastH = h;
    const area = w * h;

    if (kind === "stars") {
      const theme = activeThemeId();
      const palette = theme === "nebula"
        ? ["255,255,255", "103,232,249", "192,132,252"]
        : ["255,255,255", "125,211,252", "201,162,39"];
      const count = Math.max(60, Math.min(170, Math.round(area / 17000)));
      fxParticles = Array.from({ length: count }, () => {
        const big = Math.random() < 0.12;
        return {
          type: "star",
          x: Math.random() * w,
          y: Math.random() * h,
          r: big ? 1.5 + Math.random() * 1.3 : 0.4 + Math.random(),
          alpha: 0.25 + Math.random() * 0.65,
          phase: Math.random() * TAU,
          twinkle: 0.6 + Math.random() * 1.8,
          vx: (Math.random() - 0.5) * 3,
          vy: (Math.random() - 0.5) * 2.5,
          color: palette[Math.floor(Math.random() * palette.length)],
        };
      });
    } else if (kind === "bubbles") {
      const count = Math.max(18, Math.min(55, Math.round(w / 26)));
      fxParticles = Array.from({ length: count }, () => ({
        type: "bubble",
        x: Math.random() * w,
        y: Math.random() * h,
        r: 1.5 + Math.random() * 5,
        speed: 16 + Math.random() * 50,
        alpha: 0.2 + Math.random() * 0.45,
        phase: Math.random() * TAU,
        wobble: 5 + Math.random() * 14,
        wobbleSpeed: 0.5 + Math.random() * 1.2,
      }));
    } else if (kind === "embers") {
      const count = Math.max(30, Math.min(80, Math.round(w / 22)));
      fxParticles = Array.from({ length: count }, () => ({
        type: "ember",
        x: Math.random() * w,
        y: Math.random() * h,
        r: 0.6 + Math.random() * 1.8,
        speed: 12 + Math.random() * 40,
        drift: 5 + Math.random() * 20,
        phase: Math.random() * TAU,
        flicker: 1.5 + Math.random() * 3,
        alpha: 0.3 + Math.random() * 0.6,
      }));
    } else if (kind === "matrix") {
      const areaCap = Math.max(24, Math.round(area / 14000));
      const columns = Math.max(12, Math.min(140, Math.ceil(w / 20), areaCap));
      fxParticles = Array.from({ length: columns }, (_, i) => ({
        type: "matrix",
        x: i * 20 + Math.random() * 8 - 4,
        y: Math.random() * (h + 200) - 200,
        speed: 70 + Math.random() * 160,
        trail: 8 + Math.floor(Math.random() * 16),
        alpha: 0.3 + Math.random() * 0.5,
        glyphs: Array.from({ length: 40 }, () => MATRIX_GLYPHS[Math.floor(Math.random() * MATRIX_GLYPHS.length)]),
        swap: 0.25 + Math.random() * 0.9,
      }));
    }
  }

  function fxDrawStars(now, dt, w, h) {
    fxCtx.globalCompositeOperation = "lighter";
    for (const p of fxParticles) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.x < -4) p.x = w + 4;
      else if (p.x > w + 4) p.x = -4;
      if (p.y < -4) p.y = h + 4;
      else if (p.y > h + 4) p.y = -4;

      const twinkle = 0.55 + 0.45 * Math.sin(now * 0.001 * p.twinkle + p.phase);
      const alpha = Math.max(0, p.alpha * twinkle);
      fxCtx.fillStyle = `rgba(${p.color},${alpha})`;
      fxCtx.beginPath();
      fxCtx.arc(p.x, p.y, p.r, 0, TAU);
      fxCtx.fill();

      if (p.r > 1.5) {
        fxCtx.strokeStyle = `rgba(${p.color},${alpha * 0.55})`;
        fxCtx.lineWidth = 0.7;
        fxCtx.beginPath();
        fxCtx.moveTo(p.x - p.r * 2.4, p.y);
        fxCtx.lineTo(p.x + p.r * 2.4, p.y);
        fxCtx.moveTo(p.x, p.y - p.r * 2.4);
        fxCtx.lineTo(p.x, p.y + p.r * 2.4);
        fxCtx.stroke();
      }
    }
    fxCtx.globalCompositeOperation = "source-over";
  }

  function fxDrawBubbles(now, dt, w, h) {
    for (const p of fxParticles) {
      p.y -= p.speed * dt;
      p.x += Math.sin(now * 0.001 * p.wobbleSpeed + p.phase) * p.wobble * dt;
      if (p.y < -p.r * 4) {
        p.y = h + p.r * 4;
        p.x = Math.random() * w;
      }

      fxCtx.beginPath();
      fxCtx.arc(p.x, p.y, p.r, 0, TAU);
      fxCtx.fillStyle = `rgba(20,184,166,${p.alpha * 0.14})`;
      fxCtx.fill();
      fxCtx.strokeStyle = `rgba(120,235,245,${p.alpha})`;
      fxCtx.lineWidth = 1;
      fxCtx.stroke();

      fxCtx.beginPath();
      fxCtx.arc(p.x - p.r * 0.3, p.y - p.r * 0.35, p.r * 0.28, 0, TAU);
      fxCtx.fillStyle = `rgba(225,255,255,${p.alpha * 0.9})`;
      fxCtx.fill();
    }
  }

  function fxDrawEmbers(now, dt, w, h) {
    fxCtx.globalCompositeOperation = "lighter";
    for (const p of fxParticles) {
      p.y -= p.speed * dt;
      p.x += Math.sin(now * 0.001 * 1.6 + p.phase) * p.drift * dt;
      if (p.y < -8) {
        p.y = h + 8;
        p.x = Math.random() * w;
      }

      const flicker = 0.55 + 0.45 * Math.sin(now * 0.001 * p.flicker + p.phase);
      const alpha = p.alpha * flicker;
      fxCtx.fillStyle = `rgba(255,122,24,${alpha * 0.16})`;
      fxCtx.beginPath();
      fxCtx.arc(p.x, p.y, p.r * 3, 0, TAU);
      fxCtx.fill();
      fxCtx.fillStyle = `rgba(255,220,150,${alpha})`;
      fxCtx.beginPath();
      fxCtx.arc(p.x, p.y, p.r, 0, TAU);
      fxCtx.fill();
    }
    fxCtx.globalCompositeOperation = "source-over";
  }

  function fxDrawMatrix(now, dt, w, h) {
    const fontSize = 15;
    const glow = fxDpr <= 1.5 && w <= 2200;
    fxCtx.font = `600 ${fontSize}px "Fira Code", "Consolas", monospace`;
    fxCtx.textBaseline = "top";

    for (const col of fxParticles) {
      col.y += col.speed * dt;
      col.swap -= dt;
      if (col.swap <= 0) {
        col.swap = 0.25 + Math.random() * 0.9;
        col.glyphs[Math.floor(Math.random() * col.glyphs.length)] =
          MATRIX_GLYPHS[Math.floor(Math.random() * MATRIX_GLYPHS.length)];
      }
      if (col.y - col.trail * fontSize > h) {
        col.y = -Math.random() * h * 0.5;
        col.speed = 70 + Math.random() * 160;
        col.trail = 8 + Math.floor(Math.random() * 16);
        col.alpha = 0.3 + Math.random() * 0.5;
      }

      for (let i = 0; i < col.trail; i++) {
        const y = col.y - i * fontSize;
        if (y < -fontSize || y > h) continue;
        const fade = 1 - i / col.trail;
        const alpha = i === 0 ? col.alpha : col.alpha * fade * fade * 0.9;
        if (i === 0 && glow) {
          fxCtx.shadowColor = "rgba(0,255,102,0.7)";
          fxCtx.shadowBlur = 7;
        } else {
          fxCtx.shadowBlur = 0;
        }
        fxCtx.fillStyle = i === 0
          ? `rgba(210,255,220,${Math.min(1, alpha + 0.25)})`
          : `rgba(0,255,102,${alpha})`;
        const glyph = col.glyphs[(i + Math.floor(now * 0.003 + col.x)) % col.glyphs.length];
        fxCtx.fillText(glyph, col.x, Math.round(y));
      }
      fxCtx.shadowBlur = 0;
    }
  }

  function fxLoop(now) {
    if (!fxCtx || !fxKind) return;
    if (!fxLast) fxLast = now;
    const dt = Math.max(0, Math.min((now - fxLast) / 1000, 0.05));
    fxLast = now;
    const w = window.innerWidth;
    const h = window.innerHeight;

    fxCtx.setTransform(1, 0, 0, 1, 0, 0);
    fxCtx.clearRect(0, 0, fxCanvas.width, fxCanvas.height);
    fxCtx.setTransform(fxDpr, 0, 0, fxDpr, 0, 0);

    if (fxKind === "stars") fxDrawStars(now, dt, w, h);
    else if (fxKind === "bubbles") fxDrawBubbles(now, dt, w, h);
    else if (fxKind === "embers") fxDrawEmbers(now, dt, w, h);
    else if (fxKind === "matrix") fxDrawMatrix(now, dt, w, h);

    fxRaf = requestAnimationFrame(fxLoop);
  }

  function applyThemeFx(themeId) {
    const kind = FX_KINDS[themeId] || null;
    if (fxRaf) cancelAnimationFrame(fxRaf);
    fxRaf = 0;
    fxKind = null;
    fxParticles = [];
    if (fxCtx) {
      fxCtx.setTransform(1, 0, 0, 1, 0, 0);
      fxCtx.clearRect(0, 0, fxCanvas.width, fxCanvas.height);
    }
    if (!kind || !fxCtx || fxReducedMotion()) return;
    fxKind = kind;
    fxInit(kind);
    fxLast = performance.now();
    fxRaf = requestAnimationFrame(fxLoop);
  }

  window.addEventListener("resize", () => {
    if (!fxKind) return;
    clearTimeout(fxResizeTimer);
    fxResizeTimer = setTimeout(() => {
      if (!fxKind) return;
      const prevW = fxLastW || window.innerWidth;
      const prevH = fxLastH || window.innerHeight;
      const { w, h } = fxResizeCanvas();
      const sx = prevW ? w / prevW : 1;
      const sy = prevH ? h / prevH : 1;
      if (fxKind === "matrix" && Math.abs(sx - 1) > 0.08) {
        fxInit(fxKind);
      } else {
        for (const p of fxParticles) {
          if (typeof p.x === "number") p.x *= sx;
          if (typeof p.y === "number") p.y *= sy;
        }
        fxLastW = w;
        fxLastH = h;
      }
      fxLast = performance.now();
    }, 120);
  });

  if (window.matchMedia) {
    const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (motionQuery.addEventListener) {
      motionQuery.addEventListener("change", () => applyThemeFx(activeThemeId()));
    }
  }

  function buildThemeOption(theme) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "theme-option";
    btn.dataset.theme = theme.id;
    btn.title = theme.name + " theme";
    btn.innerHTML = `
      <span class="theme-swatches" aria-hidden="true">${theme.swatches
        .map((c) => `<i style="background:${c}"></i>`)
        .join("")}</span>
      <span class="theme-name">${escHtml(theme.name)}</span>
      ${theme.animated ? '<span class="theme-anim" title="Animated theme" aria-label="Animated">A</span>' : ""}
      <span class="theme-mode">${theme.mode}</span>
    `;
    btn.addEventListener("click", () => {
      applyTheme(theme.id, true);
      closeThemePop(true);
    });
    return btn;
  }

  function renderThemeList() {
    const list = $("#theme-list");
    if (!list) return;
    const query = themeQuery.trim().toLowerCase();
    const visible = THEMES.slice().sort(sortThemes).filter((t) => themeMatches(t, query));
    list.innerHTML = "";

    if (!visible.length) {
      list.innerHTML = '<p class="theme-empty">no themes found.</p>';
      return;
    }

    THEME_GROUPS.forEach((group) => {
      const items = visible.filter((t) => t.group === group.id);
      if (!items.length) return;
      const section = document.createElement("div");
      section.className = "theme-group";
      section.setAttribute("role", "group");
      section.setAttribute("aria-label", group.label);
      const head = document.createElement("div");
      head.className = "theme-group-head";
      head.innerHTML = `<span>${group.label}</span><span class="theme-group-count">${items.length}</span>`;
      const grid = document.createElement("div");
      grid.className = "theme-group-list";
      items.forEach((theme) => grid.appendChild(buildThemeOption(theme)));
      section.appendChild(head);
      section.appendChild(grid);
      list.appendChild(section);
    });

    updateThemeSelection();
  }

  function positionThemePop() {
    const pop = $("#theme-pop");
    if (!pop || pop.classList.contains("hidden")) return;
    const top = pop.getBoundingClientRect().top;
    const available = Math.max(140, Math.round(window.innerHeight - top - 12));
    pop.style.maxHeight = available + "px";
  }

  function openThemePop() {
    const pop = $("#theme-pop");
    const btn = $("#theme-btn");
    if (!pop || !btn) return;
    themeQuery = "";
    const search = $("#theme-search");
    if (search) search.value = "";
    renderThemeList();
    pop.classList.remove("hidden");
    positionThemePop();
    btn.setAttribute("aria-expanded", "true");
    if (search && window.matchMedia("(hover: hover) and (pointer: fine)").matches) {
      requestAnimationFrame(() => search.focus());
    }
  }

  function closeThemePop(restoreFocus) {
    const pop = $("#theme-pop");
    const btn = $("#theme-btn");
    if (!pop) return;
    const wasOpen = !pop.classList.contains("hidden");
    pop.classList.add("hidden");
    if (btn) {
      btn.setAttribute("aria-expanded", "false");
      if (restoreFocus && wasOpen) btn.focus();
    }
  }

  function toggleThemePop() {
    const pop = $("#theme-pop");
    if (!pop) return;
    if (pop.classList.contains("hidden")) openThemePop();
    else closeThemePop();
  }

  function bindThemePicker() {
    renderThemeList();
    applyTheme(activeThemeId(), false);
    const btn = $("#theme-btn");
    if (btn) btn.addEventListener("click", (e) => { e.stopPropagation(); toggleThemePop(); });
    const search = $("#theme-search");
    if (search) {
      search.addEventListener("input", () => {
        themeQuery = search.value;
        renderThemeList();
      });
      search.addEventListener("keydown", (e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          const first = $("#theme-list .theme-option");
          if (first) first.click();
        }
      });
    }
    document.addEventListener("click", (e) => {
      if (!e.target.closest(".theme-wrap")) closeThemePop();
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") closeThemePop(true);
    });
    const wrap = btn ? btn.closest(".theme-wrap") : null;
    const pop = $("#theme-pop");
    if (wrap && pop) {
      wrap.addEventListener("focusout", () => {
        setTimeout(() => {
          if (!pop.classList.contains("hidden") && !wrap.contains(document.activeElement)) closeThemePop();
        }, 0);
      });
    }
    window.addEventListener("resize", positionThemePop);
  }

  // ---------- games ----------
  async function loadGames(preferredId) {
    const res = await fetch("/api/games", { cache: "no-store" });
    if (!res.ok) throw new Error("games api: " + res.status);
    const games = await res.json();
    state.games = Array.isArray(games) ? games : [];
    renderGameTabs();
    syncGameSets();

    // Drop recent entries that point at games the user removed.
    const pruned = recent.filter((r) => state.games.some((g) => g.id === r.game));
    if (pruned.length !== recent.length) {
      recent = pruned;
      saveRecent(recent);
    }
    renderRecent();

    if (!state.games.length) {
      clearEverything("no games. add one with + ADD.");
      return;
    }

    const desired =
      (preferredId && state.games.some((g) => g.id === preferredId) && preferredId) ||
      (state.games.some((g) => g.id === state.currentGame) && state.currentGame) ||
      state.games[0].id;

    if (desired !== state.currentGame) selectGame(desired);
    else markActiveGame(desired);
  }

  function renderGameTabs() {
    const container = $("#game-tabs");
    container.innerHTML = "";
    state.games.forEach((g) => {
      const tab = document.createElement("div");
      tab.className = "game-tab";
      tab.dataset.game = g.id;
      tab.dataset.wiki = g.wiki;

      const pick = document.createElement("button");
      pick.type = "button";
      pick.className = "game-tab-pick";
      pick.setAttribute("aria-pressed", "false");
      const accent = /^#[0-9a-f]{6}$/i.test(g.accent || "") ? g.accent : "#888888";
      pick.innerHTML = `<span class="swatch" style="background:${escHtml(accent)}"></span>${escHtml(g.name)}`;
      pick.addEventListener("click", () => selectGame(g.id));

      const rm = document.createElement("button");
      rm.type = "button";
      rm.className = "tab-remove";
      rm.dataset.remove = g.id;
      rm.title = "Remove " + g.name;
      rm.setAttribute("aria-label", "Remove " + g.name);
      rm.textContent = "x";
      rm.addEventListener("click", (e) => {
        e.stopPropagation();
        removeGame(g.id, g.name);
      });

      tab.appendChild(pick);
      tab.appendChild(rm);
      tab.addEventListener("click", (e) => {
        if (e.target.closest(".tab-remove") || e.target.closest(".game-tab-pick")) return;
        selectGame(g.id);
      });
      container.appendChild(tab);
    });
  }

  function markActiveGame(id) {
    $$(".game-tab").forEach((tab) => {
      const on = tab.dataset.game === id;
      tab.classList.toggle("active", on);
      const pick = tab.querySelector(".game-tab-pick");
      if (pick) pick.setAttribute("aria-pressed", on ? "true" : "false");
    });
  }

  function selectGame(id) {
    const game = state.games.find((g) => g.id === id);
    if (!game) return;
    if (state.currentGame === id) {
      markActiveGame(id);
      return;
    }
    state.currentGame = id;
    state.results = [];
    state.activeTitle = null;
    clearTimeout(state.debounceTimer);
    state.searchSeq++;
    state.pageSeq++;
    markActiveGame(id);
    $("#result-count").textContent = "0";
    $("#results").innerHTML = '<li class="empty">type a query to search this wiki.</li>';
    renderEmptyArticle();
    setStatus("game: " + game.name);
    const q = $("#search").value.trim();
    if (q) doSearch(q);
  }

  function emptyStateHtml() {
    return `<div class="empty-state">
      <canvas id="empty-canvas" width="240" height="120" aria-hidden="true"></canvas>
      <p class="empty-text">SELECT A GAME. TYPE A QUERY. PRESS ENTER.</p>
    </div>`;
  }

  function renderEmptyArticle() {
    const article = $("#article");
    if (!article) return;
    article.innerHTML = emptyStateHtml();
    bindEmptyCanvas();
  }

  function clearEverything(statusText) {
    state.currentGame = null;
    state.results = [];
    state.activeTitle = null;
    state.searchSeq++;
    state.pageSeq++;
    $("#game-tabs").innerHTML = "";
    $("#results").innerHTML = '<li class="empty">no games yet.</li>';
    $("#result-count").textContent = "0";
    renderEmptyArticle();
    setStatus(statusText || "ready.");
    document.title = "WIKI.CONNECT // multi-game wiki browser";
  }

  function bindEmptyCanvas() {
    const c = document.getElementById("empty-canvas");
    if (c && window.PixelArt) window.PixelArt.drawEmpty(c);
  }

  // ---------- search ----------
  async function doSearch(q) {
    if (!state.currentGame) return;
    const game = state.currentGame;
    const seq = ++state.searchSeq;
    setStatus("searching: " + q);
    try {
      const res = await fetch(`/api/search?game=${encodeURIComponent(game)}&q=${encodeURIComponent(q)}`, { cache: "no-store" });
      const data = await res.json().catch(() => ({}));
      if (seq !== state.searchSeq || game !== state.currentGame) return;
      if (!res.ok || data.error) {
        setStatus("err: " + (data.error || res.status));
        return;
      }
      state.results = Array.isArray(data.results) ? data.results : [];
      renderResults();
      setStatus(state.results.length
        ? `found ${state.results.length}`
        : `no results for "${q}"`);
    } catch (e) {
      if (seq !== state.searchSeq || game !== state.currentGame) return;
      setStatus("err: " + e.message);
    }
  }

  function renderResults() {
    const ul = $("#results");
    if (!ul) return;
    ul.innerHTML = "";
    $("#result-count").textContent = String(state.results.length);
    if (!state.results.length) {
      ul.innerHTML = '<li class="empty">no results.</li>';
      return;
    }
    state.results.forEach((r) => {
      const li = document.createElement("li");
      li.dataset.title = r.title;
      if (r.title === state.activeTitle) li.classList.add("active");
      const snippet = r.snippet ? decodeEntities(stripTags(r.snippet)).slice(0, 70) : "";
      li.innerHTML = `
        <div class="title">${escHtml(r.title)}</div>
        <div class="meta">${Number(r.wordcount) || 0} words${snippet ? " · " + escHtml(snippet) : ""}</div>
      `;
      li.tabIndex = 0;
      li.setAttribute("role", "button");
      const open = () => openPage(r.title);
      li.addEventListener("click", open);
      li.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          open();
        }
      });
      ul.appendChild(li);
    });
  }

  function updateActiveResult() {
    const ul = $("#results");
    if (!ul) return;
    ul.querySelectorAll("li[data-title]").forEach((li) => {
      li.classList.toggle("active", li.dataset.title === state.activeTitle);
    });
    const active = ul.querySelector("li.active");
    if (active && active.scrollIntoView) active.scrollIntoView({ block: "nearest" });
  }

  function clearResults() {
    state.searchSeq++;
    state.results = [];
    state.activeTitle = null;
    $("#result-count").textContent = "0";
    $("#results").innerHTML = '<li class="empty">type at least 2 characters to search.</li>';
  }

  // ---------- page ----------
  async function openPage(title, anchor) {
    if (!state.currentGame || !title) return;
    const game = state.currentGame;
    const seq = ++state.pageSeq;
    state.activeTitle = title;
    updateActiveResult();
    setStatus("loading: " + title);
    try {
      const res = await fetch(`/api/page?game=${encodeURIComponent(game)}&title=${encodeURIComponent(title)}`, { cache: "no-store" });
      const data = await res.json().catch(() => ({}));
      if (seq !== state.pageSeq || game !== state.currentGame) return;
      if (!res.ok || data.error) {
        state.activeTitle = null;
        updateActiveResult();
        setStatus("err: " + (data.error || res.status));
        return;
      }
      renderArticle(data, anchor, seq);
      setStatus("loaded: " + data.title);
      addRecent(game, data.title);
    } catch (e) {
      if (seq !== state.pageSeq || game !== state.currentGame) return;
      state.activeTitle = null;
      updateActiveResult();
      setStatus("err: " + e.message);
    }
  }

  const DROP_TAGS = new Set([
    "script", "style", "iframe", "object", "embed", "form", "input", "button",
    "select", "textarea", "link", "meta", "base", "frame", "frameset", "applet",
    "noscript", "template", "svg",
  ]);

  const ALLOWED_TAGS = new Set([
    "a", "abbr", "aside", "b", "big", "blockquote", "br", "caption", "center",
    "cite", "code", "col", "colgroup", "dd", "del", "details", "div", "dl", "dt",
    "em", "figcaption", "figure", "font", "h1", "h2", "h3", "h4", "h5", "h6",
    "hr", "i", "img", "ins", "kbd", "li", "mark", "ol", "p", "pre", "q", "rp",
    "rt", "ruby", "s", "samp", "section", "small", "span", "strike", "strong",
    "sub", "summary", "sup", "table", "tbody", "td", "tfoot", "th", "thead",
    "tr", "u", "ul", "var", "wbr", "time",
  ]);

  const GLOBAL_ATTRS = new Set(["class", "id", "title", "dir", "lang", "style"]);

  const TAG_ATTRS = {
    a: ["href", "name"],
    img: ["src", "srcset", "alt", "width", "height", "loading", "decoding"],
    td: ["colspan", "rowspan", "headers", "scope"],
    th: ["colspan", "rowspan", "headers", "scope"],
    table: ["summary", "cellpadding", "cellspacing", "border", "width"],
    ol: ["start", "type", "reversed"],
    ul: ["type"],
    li: ["value"],
    font: ["color", "size", "face"],
    col: ["span", "width"],
    colgroup: ["span", "width"],
    time: ["datetime"],
  };

  const SAFE_CLASS_PREFIXES = [
    "mw-", "pi-", "roundy", "thumb", "gallery", "reference", "navbox",
    "searchmatch", "portable-infobox", "toc", "toctitle", "nomobile",
    "mobileonly", "infobox", "wikitable", "mainpage_header", "floatright",
    "floatleft", "floatnone", "plainlinks", "reflist", "hatnote", "ambox",
    "mbox", "noprint", "catlinks", "printfooter", "explain", "image",
    "lazyload", "tabber", "tabbertab", "center", "tright", "tleft", "error",
  ];

  const APP_ID_RE = /^(?:search|results|recent|recent-head|recent-toggle-icon|result-count|status|article|content|theme-btn|theme-pop|theme-search|theme-list|theme-color|theme-fx-canvas|logo-canvas|empty-canvas|game-tabs|add-game-btn|add-modal|add-modal-close|add-modal-title|add-search|add-suggestions|add-subdomain|add-name|add-submit|add-status)$/;

  function sanitizeClass(value) {
    return String(value).split(/\s+/).filter((token) => {
      if (!token) return false;
      return SAFE_CLASS_PREFIXES.some((prefix) => token === prefix || token.startsWith(prefix));
    }).join(" ");
  }

  const styleProbe = document.createElement("div");
  const SAFE_STYLE_PROP = /^(?:color|background-color|background-image|text-align|text-indent|text-shadow|vertical-align|float|clear|width|height|min-width|max-width|min-height|max-height|border(?:-(?:top|right|bottom|left))?(?:-(?:color|style|width))?|border-(?:collapse|spacing)|border-(?:top|bottom)-(?:left|right)-radius|padding(?:-(?:top|right|bottom|left))?|margin(?:-(?:top|right|bottom|left))?|font-size|font-weight|font-style|font-variant|font-family|font-stretch|line-height|letter-spacing|white-space|text-decoration(?:-(?:line|color|style))?|list-style-(?:type|position)|display|overflow(?:-[xy])?|opacity|direction|box-sizing|table-layout|box-shadow)$/i;
  const UNSAFE_STYLE_VALUE = /url\s*\(|image-set\s*\(|expression\s*\(|var\s*\(|javascript:|@import|\\/i;

  function sanitizeStyle(value) {
    styleProbe.style.cssText = "";
    styleProbe.style.cssText = String(value || "");
    const parts = [];
    for (const prop of Array.from(styleProbe.style)) {
      if (styleProbe.style.getPropertyPriority(prop)) continue;
      if (!SAFE_STYLE_PROP.test(prop)) continue;
      const val = styleProbe.style.getPropertyValue(prop).trim();
      if (!val || /^initial$/i.test(val) || UNSAFE_STYLE_VALUE.test(val)) continue;
      parts.push(prop + ": " + val);
    }
    return parts.join("; ");
  }

  function cleanUrl(raw) {
    let u = String(raw || "").trim();
    if (!u) return "";
    if (u.startsWith("//")) u = "https:" + u;
    if (u.startsWith("https://") || u.startsWith("http://")) return u;
    if (u.startsWith("/wiki/") || u.startsWith("#")) return u;
    return "";
  }

  const FANDOM_IMAGE_HOSTS = new Set([
    "static.wikia.nocookie.net",
    "vignette.wikia.nocookie.net",
    "images.wikia.com",
    "static.wikia.com",
  ]);

  function proxyImage(url) {
    const u = cleanUrl(url);
    if (!u || !/^https?:\/\//i.test(u)) return "";
    let parsed;
    try {
      parsed = new URL(u);
    } catch (e) {
      return "";
    }
    if (parsed.protocol === "http:") parsed.protocol = "https:";
    // Only Fandom CDN hosts go through the local proxy; other hosts load directly.
    if (!FANDOM_IMAGE_HOSTS.has(parsed.hostname.toLowerCase())) return parsed.href;
    return "/api/img?url=" + encodeURIComponent(parsed.href);
  }

  function proxySrcset(value) {
    if (!value) return "";
    const input = String(value);
    const out = [];
    let i = 0;
    while (i < input.length) {
      while (i < input.length && /[\s,]/.test(input[i])) i++;
      if (i >= input.length) break;
      const start = i;
      while (i < input.length && !/\s/.test(input[i])) i++;
      let url = input.slice(start, i);
      let hadTrailingComma = false;
      while (url.endsWith(",")) {
        url = url.slice(0, -1);
        hadTrailingComma = true;
      }
      let descriptor = "";
      if (!hadTrailingComma) {
        while (i < input.length && /\s/.test(input[i])) i++;
        const dStart = i;
        while (i < input.length && input[i] !== ",") i++;
        descriptor = input.slice(dStart, i).trim();
        if (i < input.length && input[i] === ",") i++;
      }
      const proxied = proxyImage(url);
      if (!proxied) continue;
      if (!descriptor) out.push(proxied);
      else if (/^\d+(\.\d+)?[wx]$/.test(descriptor)) out.push(proxied + " " + descriptor);
    }
    return out.join(", ");
  }

  function sanitizeImage(img) {
    const rawSrc = img.getAttribute("data-src") || img.getAttribute("src") || "";
    const rawSrcset = img.getAttribute("data-srcset") || img.getAttribute("srcset") || "";
    const src = proxyImage(rawSrc);
    const srcset = proxySrcset(rawSrcset);
    ["src", "srcset", "data-src", "data-srcset"].forEach((a) => img.removeAttribute(a));
    if (!src && !srcset) {
      img.remove();
      return;
    }
    if (src) img.setAttribute("src", src);
    if (srcset) img.setAttribute("srcset", srcset);
    img.setAttribute("loading", "lazy");
    img.setAttribute("decoding", "async");
    if (!img.hasAttribute("alt")) img.setAttribute("alt", "");
  }

  function sanitizeHtml(html) {
    const doc = new DOMParser().parseFromString(`<body>${html}</body>`, "text/html");
    const root = doc.body;

    // Remove comments.
    const comments = [];
    const walker = doc.createTreeWalker(root, NodeFilter.SHOW_COMMENT);
    while (walker.nextNode()) comments.push(walker.currentNode);
    comments.forEach((node) => node.remove());

    // Drop dangerous elements together with their contents.
    root.querySelectorAll(Array.from(DROP_TAGS).join(",")).forEach((el) => el.remove());

    // Resolve Fandom lazy images before data-* attributes get stripped.
    root.querySelectorAll("img").forEach(sanitizeImage);

    Array.from(root.querySelectorAll("*")).forEach((el) => {
      const tag = el.tagName.toLowerCase();
      if (!ALLOWED_TAGS.has(tag)) {
        el.replaceWith(...Array.from(el.childNodes));
        return;
      }

      const allowed = TAG_ATTRS[tag] || [];
      Array.from(el.attributes).forEach((attr) => {
        const name = attr.name.toLowerCase();
        const value = attr.value;
        if (!GLOBAL_ATTRS.has(name) && allowed.indexOf(name) === -1) {
          el.removeAttribute(attr.name);
          return;
        }
        if (name === "class") {
          const cleaned = sanitizeClass(value);
          if (cleaned) el.setAttribute("class", cleaned);
          else el.removeAttribute("class");
          return;
        }
        if (name === "id") {
          if (APP_ID_RE.test(value)) el.removeAttribute("id");
          return;
        }
        if (name === "name") {
          if (!/^[A-Za-z0-9_.:-]+$/.test(value)) el.removeAttribute("name");
          return;
        }
        if (name === "style") {
          const cleaned = sanitizeStyle(value);
          if (cleaned) el.setAttribute("style", cleaned);
          else el.removeAttribute("style");
          return;
        }
        if (name === "href") {
          const safe = cleanUrl(value);
          if (safe) el.setAttribute("href", safe);
          else el.removeAttribute("href");
        }
      });
    });

    return root.innerHTML;
  }

  function scrollToAnchor(id) {
    if (!id) return;
    let decoded = id;
    try { decoded = decodeURIComponent(id); } catch (e) {}
    const article = $("#article");
    if (!article) return;
    let target = null;
    try {
      target = article.querySelector(`#${CSS.escape(decoded)}`) ||
        article.querySelector(`[name="${CSS.escape(decoded)}"]`);
    } catch (e) {}
    if (target && target.scrollIntoView) target.scrollIntoView({ block: "start" });
  }

  function bindInternalLink(a, title, anchor) {
    a.removeAttribute("href");
    a.setAttribute("role", "link");
    a.tabIndex = 0;
    const go = (e) => {
      e.preventDefault();
      openPage(title, anchor);
    };
    a.addEventListener("click", go);
    a.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") go(e);
    });
  }

  function bindArticleLinks(container) {
    container.querySelectorAll(".article-body a").forEach((a) => {
      const href = a.getAttribute("href") || "";
      if (href.startsWith("/wiki/")) {
        const raw = href.slice(6);
        const hashIndex = raw.indexOf("#");
        const hash = hashIndex >= 0 ? raw.slice(hashIndex + 1) : "";
        let path = hashIndex >= 0 ? raw.slice(0, hashIndex) : raw;
        path = path.split("?")[0];
        let title = path;
        try { title = decodeURIComponent(path); } catch (e) {}
        title = title.replace(/_/g, " ").trim();
        if (title) bindInternalLink(a, title, hash);
        else a.removeAttribute("href");
      } else if (/^https?:\/\//i.test(href)) {
        a.setAttribute("target", "_blank");
        a.setAttribute("rel", "noopener noreferrer");
      } else if (href.startsWith("#")) {
        a.addEventListener("click", (e) => {
          e.preventDefault();
          scrollToAnchor(href.slice(1));
        });
      }
    });
  }

  function layoutLeadInfoboxTables(container) {
    const body = container.querySelector(".article-body");
    if (!body) return;
    const parser = body.querySelector(".mw-parser-output") || body;
    let lead = null;
    for (const el of parser.children) {
      if (el.classList.contains("mw-empty-elt")) continue;
      if (!el.textContent.trim() && !el.querySelector("img, table")) continue;
      lead = el;
      break;
    }
    if (!lead || lead.classList.contains("portable-infobox")) return;

    let wrap = null;
    if (lead.classList.contains("table-scroll")) {
      wrap = lead;
    } else {
      const wraps = lead.querySelectorAll(".table-scroll");
      if (wraps.length === 1) wrap = wraps[0];
    }
    if (!wrap) return;

    const table = wrap.querySelector(":scope > table");
    const bodyWidth = body.clientWidth;
    if (!table || !bodyWidth) return;
    const limit = bodyWidth * 0.55;
    let tableWidth = table.getBoundingClientRect().width;
    if (tableWidth > limit) {
      // Tables without an inline width are stretched to 100% by CSS; measure
      // their natural width before deciding whether they are infobox-sized.
      const previous = table.style.width;
      table.style.width = "max-content";
      tableWidth = table.getBoundingClientRect().width;
      table.style.width = previous;
    }
    if (!tableWidth || tableWidth > limit) return;

    // A compact table at the top of a wiki page is usually a hand-built infobox.
    wrap.classList.add("lead-infobox");
    wrap.style.setProperty("--lead-w", Math.round(tableWidth) + "px");
    table.style.width = "100%";
    table.style.margin = "0";
  }

  function renderArticle(data, anchor, seq) {
    const container = $("#article");
    const game = state.games.find((g) => g.id === data.game);
    const gameName = game ? game.name : data.game;
    container.innerHTML = `
      <h1 class="article-title">${escHtml(data.title)}</h1>
      <div class="article-meta">${escHtml(gameName)} :: ${escHtml(data.title)}</div>
      <div class="article-body">${sanitizeHtml(data.html || "")}</div>
    `;

    // Wrap wide top-level tables so they scroll instead of overflowing the article.
    // Nested tables (inside table cells or infoboxes) must not get their own wrapper.
    container.querySelectorAll(".article-body table").forEach((table) => {
      if (table.parentElement && table.parentElement.closest("table, .table-scroll, .portable-infobox")) return;
      const wrap = document.createElement("div");
      wrap.className = "table-scroll";
      table.parentNode.insertBefore(wrap, table);
      wrap.appendChild(table);
    });

    layoutLeadInfoboxTables(container);

    // Broken proxied images should still show their alt text instead of an icon.
    container.querySelectorAll(".article-body img").forEach((img) => {
      img.addEventListener("load", () => img.classList.remove("broken"));
      img.addEventListener("error", () => img.classList.add("broken"));
      if (img.complete && img.naturalWidth === 0) img.classList.add("broken");
    });

    bindArticleLinks(container);

    const content = $("#content");
    if (content) {
      const stale = () => seq !== undefined && seq !== state.pageSeq;
      content.scrollTop = 0;
      if (anchor) requestAnimationFrame(() => { if (!stale()) scrollToAnchor(anchor); });
      else requestAnimationFrame(() => { if (!stale()) content.scrollTop = 0; });
    }
    document.title = data.title + " — WIKI.CONNECT";
  }

  // ---------- add game modal ----------
  function setBackgroundInert(inert) {
    [".topbar", ".layout", ".foot"].forEach((sel) => {
      const el = $(sel);
      if (!el) return;
      if (inert) el.setAttribute("inert", "");
      else el.removeAttribute("inert");
    });
  }

  function openAddModal() {
    setBackgroundInert(true);
    $("#add-modal").classList.remove("hidden");
    $("#add-status").textContent = "";
    $("#add-search").value = "";
    $("#add-subdomain").value = "";
    $("#add-name").value = "";
    $("#add-suggestions").innerHTML = "";
    searchCurated("");
    requestAnimationFrame(() => $("#add-search").focus());
  }

  function closeAddModal(restoreFocus) {
    const modal = $("#add-modal");
    if (!modal || modal.classList.contains("hidden")) return;
    modal.classList.add("hidden");
    setBackgroundInert(false);
    if (restoreFocus) {
      const btn = $("#add-game-btn");
      if (btn) btn.focus();
    }
  }

  async function searchCurated(q) {
    const seq = ++state.suggestSeq;
    try {
      const res = await fetch(`/api/game-search?q=${encodeURIComponent(q)}`, { cache: "no-store" });
      const data = await res.json().catch(() => ({}));
      if (seq !== state.suggestSeq) return;
      if (!res.ok) {
        $("#add-status").textContent = "err: " + (data.error || res.status);
        return;
      }
      renderSuggestions(Array.isArray(data.results) ? data.results : []);
    } catch (e) {
      if (seq !== state.suggestSeq) return;
      $("#add-status").textContent = "err: " + e.message;
    }
  }

  function renderSuggestions(list) {
    const container = $("#add-suggestions");
    container.innerHTML = "";
    if (!list.length) {
      container.innerHTML = '<p class="muted" style="padding:8px 10px;margin:0;">no matches. add it by subdomain below.</p>';
      return;
    }
    list.forEach((g) => {
      const already = GAMES_IDS.has(g.id) || GAMES_WIKIS.has(g.wiki);
      const div = document.createElement("div");
      div.className = "add-suggestion" + (already ? " added" : "");
      div.innerHTML = `
        <div>
          <div class="as-name">${escHtml(g.name)}</div>
          <div class="as-wiki">${escHtml(g.wiki)}</div>
        </div>
        <span class="as-add">${already ? "added" : "+ add"}</span>
      `;
      if (!already) {
        div.tabIndex = 0;
        div.setAttribute("role", "button");
        const go = () => addGame(g.name, g.wiki, g.accent);
        div.addEventListener("click", go);
        div.addEventListener("keydown", (e) => {
          if (e.key === "Enter" || e.key === " ") { e.preventDefault(); go(); }
        });
      }
      container.appendChild(div);
    });
  }

  const GAMES_IDS = new Set();
  const GAMES_WIKIS = new Set();

  function syncGameSets() {
    GAMES_IDS.clear();
    GAMES_WIKIS.clear();
    state.games.forEach((g) => {
      GAMES_IDS.add(g.id);
      GAMES_WIKIS.add(g.wiki);
    });
  }

  let addingGame = false;

  async function addGame(name, wiki, accent) {
    if (addingGame) return;
    addingGame = true;
    const statusEl = $("#add-status");
    statusEl.textContent = "adding " + (name || wiki) + "...";
    const payload = { wiki };
    if (name) payload.name = name;
    if (accent) payload.accent = accent;
    try {
      const res = await fetch("/api/games", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (res.status === 409 && data.game) {
          statusEl.textContent = "already added: " + data.game.name;
          await loadGames(data.game.id);
          searchCurated($("#add-search").value.trim());
        } else {
          statusEl.textContent = "err: " + (data.error || res.status);
        }
        return;
      }
      statusEl.textContent = "added: " + data.name;
      await loadGames(data.id);
      searchCurated($("#add-search").value.trim());
    } catch (e) {
      statusEl.textContent = "err: " + e.message;
    } finally {
      addingGame = false;
    }
  }

  async function submitManualGame() {
    const sub = $("#add-subdomain").value.trim();
    const name = $("#add-name").value.trim();
    if (!sub) {
      $("#add-status").textContent = "enter a wiki subdomain";
      $("#add-subdomain").focus();
      return;
    }
    const btn = $("#add-submit");
    btn.disabled = true;
    try {
      await addGame(name, sub, null);
    } finally {
      btn.disabled = false;
    }
  }

  async function removeGame(id, name) {
    if (!confirm("Remove " + name + "?")) return;
    try {
      const res = await fetch("/api/games/" + encodeURIComponent(id), { method: "DELETE" });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        alert("err: " + (data.error || res.status));
        return;
      }
      await loadGames();
      if (!state.games.length) clearEverything("no games. add one with + ADD.");
    } catch (e) {
      alert("err: " + e.message);
    }
  }

  function bindAddModal() {
    $("#add-game-btn").addEventListener("click", openAddModal);
    $("#add-modal-close").addEventListener("click", () => closeAddModal(true));
    $("#add-modal").addEventListener("click", (e) => {
      if (e.target.id === "add-modal") closeAddModal(true);
    });
    $("#add-submit").addEventListener("click", submitManualGame);

    let timer;
    $("#add-search").addEventListener("input", () => {
      state.suggestSeq++;
      clearTimeout(timer);
      timer = setTimeout(() => searchCurated($("#add-search").value.trim()), 200);
    });
    $("#add-search").addEventListener("keydown", (e) => {
      if (e.key !== "Enter") return;
      e.preventDefault();
      const first = $("#add-suggestions .add-suggestion:not(.added)");
      if (first) first.click();
    });
    [$("#add-subdomain"), $("#add-name")].forEach((input) => {
      input.addEventListener("keydown", (e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          submitManualGame();
        }
      });
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") closeAddModal(true);
    });
  }

  // ---------- recent ----------
  const RECENT_KEY = "wikiconnect_recent";
  const RECENT_MAX = 10;
  const RECENT_OPEN_KEY = "wikiconnect_recent_open";

  function loadRecentOpen() {
    try { return localStorage.getItem(RECENT_OPEN_KEY) !== "0"; } catch (e) { return true; }
  }

  let recentOpen = loadRecentOpen();

  function applyRecentOpen(open) {
    const list = $("#recent");
    const head = $("#recent-head");
    const icon = $("#recent-toggle-icon");
    if (!list || !head) return;
    list.hidden = !open;
    head.setAttribute("aria-expanded", open ? "true" : "false");
    head.title = open ? "Collapse recent" : "Expand recent";
    if (icon) icon.textContent = open ? "[-]" : "[+]";
  }

  function bindRecentToggle() {
    const head = $("#recent-head");
    if (!head) return;
    applyRecentOpen(recentOpen);
    head.addEventListener("click", () => {
      recentOpen = !recentOpen;
      applyRecentOpen(recentOpen);
      try { localStorage.setItem(RECENT_OPEN_KEY, recentOpen ? "1" : "0"); } catch (e) {}
    });
  }

  function loadRecent() {
    try {
      const raw = localStorage.getItem(RECENT_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      if (!Array.isArray(parsed)) return [];
      return parsed.filter((r) => r && typeof r.game === "string" && typeof r.title === "string");
    } catch (e) {
      return [];
    }
  }

  function saveRecent(list) {
    try { localStorage.setItem(RECENT_KEY, JSON.stringify(list)); } catch (e) {}
  }

  let recent = loadRecent();

  function addRecent(game, title) {
    recent = recent.filter((r) => !(r.game === game && r.title === title));
    recent.unshift({ game, title });
    if (recent.length > RECENT_MAX) recent = recent.slice(0, RECENT_MAX);
    saveRecent(recent);
    renderRecent();
  }

  function renderRecent() {
    const ul = $("#recent");
    if (!ul) return;
    ul.innerHTML = "";
    if (!recent.length) {
      ul.innerHTML = '<li class="empty">nothing yet.</li>';
      return;
    }
    recent.forEach((r) => {
      const game = state.games.find((g) => g.id === r.game);
      if (!game) return;
      const li = document.createElement("li");
      li.innerHTML = `
        <div class="title">${escHtml(r.title)}</div>
        <div class="meta">${escHtml(game.name)}</div>
      `;
      const open = () => {
        if (!state.games.some((g) => g.id === r.game)) return;
        $("#search").value = r.title;
        if (state.currentGame !== r.game) selectGame(r.game);
        else doSearch(r.title);
        openPage(r.title);
      };
      li.tabIndex = 0;
      li.setAttribute("role", "button");
      li.addEventListener("click", open);
      li.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          open();
        }
      });
      ul.appendChild(li);
    });
  }

  // ---------- events ----------
  function bindEvents() {
    const search = $("#search");
    search.addEventListener("input", () => {
      state.searchSeq++;
      clearTimeout(state.debounceTimer);
      state.debounceTimer = setTimeout(() => {
        const q = search.value.trim();
        if (q.length >= 2) doSearch(q);
        else clearResults();
      }, 280);
    });
    search.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        clearTimeout(state.debounceTimer);
        const q = search.value.trim();
        if (q) {
          doSearch(q);
        } else {
          search.blur();
        }
      } else if (e.key === "Escape") {
        search.blur();
      }
    });

    document.addEventListener("keydown", (e) => {
      const modal = $("#add-modal");
      if (modal && !modal.classList.contains("hidden")) return;
      const tag = (e.target && e.target.tagName) || "";
      const typing = tag === "INPUT" || tag === "TEXTAREA" || (e.target && e.target.isContentEditable);
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        search.focus();
        search.select();
      } else if (e.key === "/" && !typing) {
        e.preventDefault();
        search.focus();
      }
    });
  }

  // ---------- init ----------
  async function init() {
    bindThemePicker();
    bindEvents();
    bindAddModal();
    bindRecentToggle();
    try {
      await loadGames();
    } catch (e) {
      setStatus("err: " + e.message);
      renderEmptyArticle();
    }
    renderRecent();
    bindEmptyCanvas();
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(() => repaintArt()).catch(() => {});
    }
  }

  document.addEventListener("DOMContentLoaded", init);
})();
