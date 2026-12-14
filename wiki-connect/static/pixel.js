// Pixel art helpers: draws blocky sprites onto canvases via boxy pixels.
// All colours are read from the active theme's CSS custom properties.
(function () {
  const PIXEL = 4;

  function cssVar(name, fallback) {
    const value = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
    return value || fallback;
  }

  function drawSprite(canvas, grid, palette, scale) {
    scale = scale || PIXEL;
    if (!grid || !grid.length) return;
    palette = palette || {};
    const ctx = canvas.getContext("2d");
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const rows = grid.length;
    const cols = grid[0].length;
    const pw = scale;
    const ph = scale;
    const ox = Math.floor((canvas.width - cols * pw) / 2);
    const oy = Math.floor((canvas.height - rows * ph) / 2);
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        const c = grid[y][x];
        if (c === "." || c === " " || c === 0) continue;
        ctx.fillStyle = palette[c] || c;
        ctx.fillRect(ox + x * pw, oy + y * ph, pw, ph);
      }
    }
  }

  const ICON = [
    "..XX..",
    ".XXXX.",
    "XXXXXX",
    ".XXXX.",
    "..XX..",
  ];

  function drawLogo(canvas) {
    const ctx = canvas.getContext("2d");
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    const accent = cssVar("--accent", "#ff3b30");
    const accent2 = cssVar("--accent-2", "#ff6b5e");
    const text = cssVar("--text", "#e6e6e6");
    const font = cssVar("--font-ui", "'Fira Code', monospace");

    // Pixel planet / star mark.
    const ix = 4;
    const iy = 6;
    for (let y = 0; y < ICON.length; y++) {
      for (let x = 0; x < ICON[y].length; x++) {
        if (ICON[y][x] !== "X") continue;
        ctx.fillStyle = accent;
        ctx.fillRect(ix + x * 3, iy + y * 3, 3, 3);
      }
    }

    // Wordmark: WIKI in body text, .CONNECT in the theme accent.
    ctx.textBaseline = "middle";
    ctx.font = "bold 15px " + font;
    const textX = 32;
    const mid = Math.round(canvas.height / 2) - 1;
    ctx.fillStyle = text;
    ctx.fillText("WIKI", textX, mid);
    const wikiWidth = ctx.measureText("WIKI").width;
    ctx.fillStyle = accent2;
    ctx.fillText(".CONNECT", textX + wikiWidth, mid);

    // Pixel underline built from blocks, not a smooth line.
    ctx.fillStyle = accent;
    for (let x = textX; x < canvas.width - 4; x += 6) {
      ctx.fillRect(x, canvas.height - 4, 4, 2);
    }
  }

  function drawEmpty(canvas) {
    const ctx = canvas.getContext("2d");
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    const dim = cssVar("--border-hi", "#3a3a3a");
    const accent = cssVar("--accent", "#ff3b30");

    const grid = [
      "................",
      "..XXXX..........",
      ".X....X.........",
      "X......X........",
      "X......X..XXXX..",
      "X......X.X....X.",
      ".X....X.X......X",
      "..XXXX..X......X",
      ".........X....X.",
      "..........XXXX..",
      "................",
      "................",
    ];
    const pw = 6;
    const rows = grid.length;
    const cols = grid[0].length;
    const ox = Math.floor((canvas.width - cols * pw) / 2);
    const oy = Math.floor((canvas.height - rows * pw) / 2);
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        if (grid[y][x] === "X") {
          ctx.fillStyle = dim;
          ctx.fillRect(ox + x * pw, oy + y * pw, pw, pw);
        }
      }
    }

    // Accent pixel that reads as a connection point.
    ctx.fillStyle = accent;
    ctx.fillRect(ox + 10 * pw, oy + 5 * pw, pw, pw);
  }

  window.PixelArt = { drawSprite, drawLogo, drawEmpty };
})();
