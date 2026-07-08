import {
  COLORS,
  FONT,
  H,
  OBS_H,
  OBS_W,
  PADDLE_H,
  PADDLE_W,
  PADDLE1_X,
  PADDLE2_X,
  BALL_R,
  W,
  type GameState,
  type Mode,
} from "./constants";
import type { Sim, TrailSample, ObstaclePose } from "./sim";

export class Renderer {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private dpr = 1;
  private scale = 1;
  private offsetX = 0;
  private offsetY = 0;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas 2D not available");
    this.ctx = ctx;
    this.resize();
    window.addEventListener("resize", () => this.resize());
  }

  resize(): void {
    this.dpr = window.devicePixelRatio || 1;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    this.scale = Math.min(vw / W, vh / H);
    this.offsetX = (vw - W * this.scale) / 2;
    this.offsetY = (vh - H * this.scale) / 2;
    this.canvas.width = Math.round(vw * this.dpr);
    this.canvas.height = Math.round(vh * this.dpr);
    this.canvas.style.width = `${vw}px`;
    this.canvas.style.height = `${vh}px`;
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
  }

  private beginField(): void {
    const c = this.ctx;
    c.fillStyle = COLORS.bg;
    c.fillRect(0, 0, this.canvas.width / this.dpr, this.canvas.height / this.dpr);
    c.save();
    c.translate(this.offsetX, this.offsetY);
    c.scale(this.scale, this.scale);
    c.beginPath();
    c.rect(0, 0, W, H);
    c.clip();
    c.fillStyle = COLORS.bg;
    c.fillRect(0, 0, W, H);
  }

  private endField(): void {
    this.ctx.restore();
  }

  drawFrame(
    sim: Sim,
    state: GameState,
    menuIndex: number,
    pauseIndex: number,
    overIndex: number,
    countdown: number,
    muted: boolean
  ): void {
    this.beginField();
    this.drawNet();
    this.drawObstacles(sim.getObstacles());
    this.drawPaddle(PADDLE1_X, sim.p1Y, COLORS.paddle1, state === "title" || state === "howto");
    this.drawPaddle(PADDLE2_X, sim.p2Y, COLORS.paddle2, state === "title" || state === "howto");

    if (state === "playing" || state === "countdown" || state === "paused" || state === "matchover") {
      if (state !== "matchover") this.drawTrail(sim.trail, sim.trailAge);
      this.drawBall(sim.ball.x, sim.ball.y, state === "matchover");
      this.drawHUD(sim.score1, sim.score2, sim.mode, state === "matchover");
    } else if (state === "title" || state === "howto") {
      this.drawBall(640, 360, true);
    }

    if (state === "title") this.drawTitle(menuIndex, muted);
    else if (state === "howto") this.drawHowTo();
    else if (state === "countdown") this.drawCountdown(countdown);
    else if (state === "paused") this.drawPause(pauseIndex);
    else if (state === "matchover") this.drawMatchOver(sim, overIndex);

    this.endField();
  }

  private drawNet(): void {
    const c = this.ctx;
    c.strokeStyle = COLORS.net;
    c.lineWidth = 2;
    c.setLineDash([10, 14]);
    c.beginPath();
    c.moveTo(640, 0);
    c.lineTo(640, H);
    c.stroke();
    c.setLineDash([]);
  }

  private drawPaddle(cx: number, cy: number, color: string, dim: boolean): void {
    const c = this.ctx;
    const x = cx - PADDLE_W / 2;
    const y = cy - PADDLE_H / 2;
    c.save();
    if (dim) c.globalAlpha = 0.35;
    c.shadowColor = color;
    c.shadowBlur = 18;
    c.fillStyle = color;
    roundRect(c, x, y, PADDLE_W, PADDLE_H, 8);
    c.fill();
    c.shadowBlur = 0;
    c.restore();
  }

  private drawObstacles(obs: [ObstaclePose, ObstaclePose]): void {
    for (const o of obs) this.drawObstacle(o);
  }

  private drawObstacle(o: ObstaclePose): void {
    const c = this.ctx;
    c.save();
    c.translate(o.x, o.y);
    c.rotate(o.theta);
    c.shadowColor = COLORS.obstacle;
    c.shadowBlur = 16;
    c.fillStyle = COLORS.obstacle;
    roundRect(c, -OBS_W / 2, -OBS_H / 2, OBS_W, OBS_H, 8);
    c.fill();
    c.shadowBlur = 0;
    c.restore();
  }

  private drawTrail(trail: TrailSample[], age: number): void {
    if (trail.length < 2) return;
    const c = this.ctx;
    const duration = 0.15;
    // Build samples with life in [0,1] (1 = at ball)
    const pts: { x: number; y: number; life: number }[] = [];
    for (const s of trail) {
      const life = 1 - clamp01((age - s.t) / duration);
      if (life > 0.02) pts.push({ x: s.x, y: s.y, life });
    }
    if (pts.length < 2) return;

    c.save();
    c.lineCap = "round";
    c.lineJoin = "round";

    // Soft outer glow path
    c.beginPath();
    c.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) c.lineTo(pts[i].x, pts[i].y);
    c.strokeStyle = "rgba(242,245,247,0.18)";
    c.lineWidth = 16;
    c.shadowColor = "rgba(242,245,247,0.5)";
    c.shadowBlur = 14;
    c.stroke();
    c.shadowBlur = 0;

    // Continuous tapered comet: series of overlapping thick→thin segments along one ribbon
    const n = pts.length;
    for (let i = 1; i < n; i++) {
      const a = pts[i - 1];
      const b = pts[i];
      const life = (a.life + b.life) * 0.5;
      const width = 1.2 + 13 * life * life;
      const alpha = 0.15 + 0.7 * life;
      c.beginPath();
      c.strokeStyle = `rgba(242,245,247,${alpha})`;
      c.lineWidth = width;
      c.moveTo(a.x, a.y);
      c.lineTo(b.x, b.y);
      c.stroke();
    }
    c.restore();
  }

  private drawBall(x: number, y: number, dim: boolean): void {
    const c = this.ctx;
    c.save();
    if (dim) c.globalAlpha = 0.4;
    c.shadowColor = COLORS.ball;
    c.shadowBlur = 20;
    c.fillStyle = COLORS.ball;
    c.beginPath();
    c.arc(x, y, BALL_R, 0, Math.PI * 2);
    c.fill();
    c.shadowBlur = 0;
    c.restore();
  }

  private drawHUD(s1: number, s2: number, mode: Mode, dim: boolean): void {
    const c = this.ctx;
    c.save();
    if (dim) c.globalAlpha = 0.25;

    // Mode label
    c.fillStyle = COLORS.textDim;
    c.font = `14px ${FONT}`;
    c.textAlign = "left";
    c.textBaseline = "top";
    const label = mode === "solo" ? "SOLO" : mode === "versus" ? "VERSUS" : "GYRE";
    // letter-spaced
    drawSpaced(c, label, 28, 28, 6);

    // Scores
    c.fillStyle = COLORS.text;
    c.font = `700 76px ${FONT}`;
    c.textAlign = "center";
    c.textBaseline = "top";
    c.fillText(String(s1).padStart(2, "0"), 520, 36);
    c.fillText(String(s2).padStart(2, "0"), 760, 36);
    c.restore();
  }

  private drawTitle(menuIndex: number, muted: boolean): void {
    const c = this.ctx;
    // Soft vignette overlay
    c.fillStyle = "rgba(11,14,20,0.55)";
    c.fillRect(0, 0, W, H);

    // Title
    c.save();
    c.shadowColor = COLORS.paddle1;
    c.shadowBlur = 40;
    c.fillStyle = COLORS.paddle1;
    c.font = `700 120px ${FONT}`;
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.fillText("CAROM", 640, 210);
    c.restore();

    // Tagline
    c.fillStyle = COLORS.textDim;
    c.font = `18px ${FONT}`;
    c.textAlign = "center";
    c.textBaseline = "middle";
    drawSpaced(c, "NEON PADDLE DUEL", 640, 300, 10);

    const items = ["SOLO", "VERSUS", "GYRE", "HOW TO PLAY"];
    c.font = `22px ${FONT}`;
    items.forEach((item, i) => {
      const y = 380 + i * 48;
      const selected = i === menuIndex;
      if (selected) {
        c.fillStyle = COLORS.text;
        drawSpaced(c, item, 640, y, 8);
        c.fillStyle = COLORS.paddle1;
        c.font = `18px ${FONT}`;
        c.fillText("▶", 640 - 120, y);
        c.fillText("◀", 640 + 120, y);
        c.font = `22px ${FONT}`;
      } else {
        c.fillStyle = COLORS.textDim;
        drawSpaced(c, item, 640, y, 8);
      }
    });

    // Footer hints
    c.fillStyle = COLORS.textDim;
    c.font = `14px ${FONT}`;
    c.globalAlpha = 0.7;
    c.fillText("▲ ▼  MOVE        ENTER  SELECT", 640, 660);
    c.globalAlpha = 1;
    if (muted) {
      c.fillText("MUTED", 640, 690);
    }
  }

  private drawHowTo(): void {
    const c = this.ctx;
    c.fillStyle = "rgba(11,14,20,0.75)";
    c.fillRect(0, 0, W, H);

    c.fillStyle = COLORS.paddle1;
    c.font = `700 36px ${FONT}`;
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.fillText("HOW TO PLAY", 640, 120);

    c.fillStyle = COLORS.text;
    c.font = `18px ${FONT}`;
    const lines = [
      "SOLO / GYRE:  W S  or  ↑ ↓  move left paddle",
      "VERSUS:  P1 uses W S   ·   P2 uses ↑ ↓",
      "",
      "Strike the ball with a moving paddle to impart SPIN.",
      "Spin curves the ball's flight around the golden obstacles.",
      "First to 11, win by 2.  Esc / P pauses.",
      "",
      "GYRE: obstacles sway and rotate — bank shots get wild.",
    ];
    let y = 220;
    for (const line of lines) {
      c.fillStyle = line.length ? COLORS.text : COLORS.text;
      c.fillStyle = COLORS.textDim;
      if (line.startsWith("Strike") || line.startsWith("Spin") || line.startsWith("First") || line.startsWith("GYRE")) {
        c.fillStyle = COLORS.text;
      }
      c.fillText(line || " ", 640, y);
      y += 36;
    }

    c.fillStyle = COLORS.paddle1;
    c.font = `16px ${FONT}`;
    c.fillText("ESC  OR  ENTER  —  BACK", 640, 640);
  }

  private drawCountdown(t: number): void {
    const c = this.ctx;
    const n = Math.ceil(t);
    if (n <= 0) return;
    c.save();
    c.shadowColor = COLORS.text;
    c.shadowBlur = 24;
    c.fillStyle = COLORS.text;
    c.font = `700 96px ${FONT}`;
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.globalAlpha = 0.85;
    c.fillText(String(n), 640, 360);
    c.restore();
  }

  private drawPause(index: number): void {
    const c = this.ctx;
    c.fillStyle = "rgba(11,14,20,0.6)";
    c.fillRect(0, 0, W, H);

    // Panel
    panel(c, 440, 200, 400, 320);

    c.fillStyle = COLORS.textDim;
    c.font = `14px ${FONT}`;
    c.textAlign = "center";
    c.textBaseline = "middle";
    drawSpaced(c, "PAUSED", 640, 250, 8);

    const items = ["RESUME", "RESTART", "QUIT TO MENU"];
    c.font = `22px ${FONT}`;
    items.forEach((item, i) => {
      const y = 320 + i * 52;
      if (i === index) {
        c.fillStyle = COLORS.text;
        c.fillText(item, 640, y);
        c.fillStyle = COLORS.paddle1;
        c.font = `18px ${FONT}`;
        c.fillText("▶", 640 - 140, y);
        c.fillText("◀", 640 + 140, y);
        c.font = `22px ${FONT}`;
      } else {
        c.fillStyle = COLORS.textDim;
        c.fillText(item, 640, y);
      }
    });
  }

  private drawMatchOver(sim: Sim, index: number): void {
    const c = this.ctx;
    c.fillStyle = "rgba(11,14,20,0.62)";
    c.fillRect(0, 0, W, H);

    panel(c, 360, 160, 560, 400);

    c.fillStyle = COLORS.textDim;
    c.font = `14px ${FONT}`;
    c.textAlign = "center";
    c.textBaseline = "middle";
    drawSpaced(c, "MATCH OVER", 640, 210, 8);

    const p1Wins = sim.score1 > sim.score2;
    const winnerColor = p1Wins ? COLORS.paddle1 : COLORS.paddle2;
    c.fillStyle = winnerColor;
    c.font = `700 48px ${FONT}`;
    c.shadowColor = winnerColor;
    c.shadowBlur = 24;
    const who = p1Wins ? "PLAYER ONE" : sim.mode === "versus" ? "PLAYER TWO" : "PLAYER TWO";
    // Spec shows PLAYER ONE WINS / typically AI as PLAYER TWO
    c.fillText(who, 640, 280);
    c.fillText("WINS", 640, 340);
    c.shadowBlur = 0;

    c.fillStyle = COLORS.text;
    c.font = `700 36px ${FONT}`;
    c.fillText(`${sim.score1}  —  ${sim.score2}`, 640, 400);

    const items = ["PLAY AGAIN", "MENU"];
    c.font = `20px ${FONT}`;
    items.forEach((item, i) => {
      const y = 460 + i * 44;
      if (i === index) {
        c.fillStyle = COLORS.text;
        c.fillText(item, 640, y);
        c.fillStyle = COLORS.paddle1;
        c.font = `16px ${FONT}`;
        c.fillText("▶", 640 - 130, y);
        c.fillText("◀", 640 + 130, y);
        c.font = `20px ${FONT}`;
      } else {
        c.fillStyle = COLORS.textDim;
        c.fillText(item, 640, y);
      }
    });
  }
}

function roundRect(
  c: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const rr = Math.min(r, w / 2, h / 2);
  c.beginPath();
  c.moveTo(x + rr, y);
  c.arcTo(x + w, y, x + w, y + h, rr);
  c.arcTo(x + w, y + h, x, y + h, rr);
  c.arcTo(x, y + h, x, y, rr);
  c.arcTo(x, y, x + w, y, rr);
  c.closePath();
}

function panel(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number): void {
  c.save();
  c.shadowColor = "rgba(0,0,0,0.5)";
  c.shadowBlur = 30;
  c.fillStyle = COLORS.panel;
  c.strokeStyle = COLORS.panelBorder;
  c.lineWidth = 2;
  roundRect(c, x, y, w, h, 18);
  c.fill();
  c.stroke();
  c.restore();
}

function drawSpaced(
  c: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  tracking: number
): void {
  const chars = text.split("");
  const widths = chars.map((ch) => c.measureText(ch).width);
  const total = widths.reduce((a, b) => a + b, 0) + tracking * (chars.length - 1);
  let cx = x - total / 2;
  const align = c.textAlign;
  c.textAlign = "left";
  for (let i = 0; i < chars.length; i++) {
    c.fillText(chars[i], cx, y);
    cx += widths[i] + tracking;
  }
  c.textAlign = align;
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}
