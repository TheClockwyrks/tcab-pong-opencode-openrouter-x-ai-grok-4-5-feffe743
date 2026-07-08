import {
  BALL_R,
  DT,
  GYRE_AMP,
  GYRE_PERIOD,
  GYRE_ROT_DEG,
  MAX_BOUNCE_ANGLE,
  OBS_A_BASE,
  OBS_B_BASE,
  OBS_HH,
  OBS_HW,
  PADDLE_HALF_H,
  PADDLE_H,
  PADDLE_SPEED,
  PADDLE_W,
  PADDLE1_X,
  PADDLE2_X,
  PADDLE_Y_MAX,
  PADDLE_Y_MIN,
  SERVE_SPEED,
  SPEED_CAP,
  SPEED_MULT,
  SPIN_CLAMP,
  SPIN_FROM_PADDLE,
  SPIN_HALF_LIFE,
  TRAIL_DURATION,
  W,
  H,
  type Mode,
} from "./constants";

export interface Vec2 {
  x: number;
  y: number;
}

export interface TrailSample {
  x: number;
  y: number;
  t: number;
}

export interface ObstaclePose {
  x: number;
  y: number;
  theta: number; // radians
}

export class Sim {
  mode: Mode = "solo";

  p1Y = 360;
  p2Y = 360;
  p1Vy = 0;
  p2Vy = 0;

  ball: Vec2 = { x: 640, y: 360 };
  vel: Vec2 = { x: 0, y: 0 };
  spin = 0;
  speed = 0;
  held = true;

  score1 = 0;
  score2 = 0;

  /** who receives the serve: 1 = left, 2 = right */
  serveToward: 1 | 2 = 1;

  obstacleClock = 0;
  trail: TrailSample[] = [];
  trailAge = 0;

  private paddleHitCooldown = 0;

  resetMatch(mode: Mode): void {
    this.mode = mode;
    this.p1Y = 360;
    this.p2Y = 360;
    this.p1Vy = 0;
    this.p2Vy = 0;
    this.score1 = 0;
    this.score2 = 0;
    this.serveToward = 1;
    this.obstacleClock = 0;
    this.resetBall(true);
  }

  resetBall(held: boolean): void {
    this.ball.x = 640;
    this.ball.y = 360;
    this.vel.x = 0;
    this.vel.y = 0;
    this.spin = 0;
    this.speed = 0;
    this.held = held;
    this.trail = [];
    this.trailAge = 0;
    this.paddleHitCooldown = 0;
  }

  serve(): void {
    // Fixed non-random serve within +/-30deg of horizontal with a small
    // vertical component so the first volley is never perfectly flat.
    const dir = this.serveToward === 1 ? -1 : 1;
    const theta = this.serveToward === 1 ? (-14 * Math.PI) / 180 : (14 * Math.PI) / 180;
    this.speed = SERVE_SPEED;
    this.vel.x = dir * SERVE_SPEED * Math.cos(theta);
    this.vel.y = SERVE_SPEED * Math.sin(theta);
    this.spin = 0;
    this.held = false;
  }

  getObstacles(): [ObstaclePose, ObstaclePose] {
    if (this.mode === "gyre") {
      const t = this.obstacleClock;
      const s = Math.sin((2 * Math.PI * t) / GYRE_PERIOD);
      const theta = ((GYRE_ROT_DEG * t) % 360) * (Math.PI / 180);
      return [
        { x: OBS_A_BASE.x, y: OBS_A_BASE.y + GYRE_AMP * s, theta },
        { x: OBS_B_BASE.x, y: OBS_B_BASE.y - GYRE_AMP * s, theta },
      ];
    }
    return [
      { x: OBS_A_BASE.x, y: OBS_A_BASE.y, theta: 0 },
      { x: OBS_B_BASE.x, y: OBS_B_BASE.y, theta: 0 },
    ];
  }

  setPaddleInput(p1Up: boolean, p1Down: boolean, p2Up: boolean, p2Down: boolean): void {
    this.p1Vy = 0;
    if (p1Up) this.p1Vy -= PADDLE_SPEED;
    if (p1Down) this.p1Vy += PADDLE_SPEED;
    this.p2Vy = 0;
    if (p2Up) this.p2Vy -= PADDLE_SPEED;
    if (p2Down) this.p2Vy += PADDLE_SPEED;
  }

  setP2Vy(vy: number): void {
    this.p2Vy = vy;
  }

  /** Run one fixed physics step. Returns "score1" | "score2" | null */
  step(live: boolean): "score1" | "score2" | null {
    // Always advance paddles when live (also during countdown for feel)
    this.p1Y = clamp(this.p1Y + this.p1Vy * DT, PADDLE_Y_MIN, PADDLE_Y_MAX);
    this.p2Y = clamp(this.p2Y + this.p2Vy * DT, PADDLE_Y_MIN, PADDLE_Y_MAX);

    if (this.mode === "gyre" && live) {
      this.obstacleClock += DT;
    }

    if (this.held) {
      this.trail = [];
      return null;
    }

    if (this.paddleHitCooldown > 0) this.paddleHitCooldown -= DT;

    // 1. Spin acceleration perpendicular to velocity
    this.applySpin(DT);

    // 2. Advance position (sub-step for safety)
    const subs = 2;
    const sdt = DT / subs;
    for (let i = 0; i < subs; i++) {
      this.ball.x += this.vel.x * sdt;
      this.ball.y += this.vel.y * sdt;
      this.resolveWalls();
      this.resolvePaddles();
      this.resolveObstacles();
    }

    // Trail
    this.trailAge += DT;
    this.trail.push({ x: this.ball.x, y: this.ball.y, t: this.trailAge });
    const cutoff = this.trailAge - TRAIL_DURATION;
    while (this.trail.length && this.trail[0].t < cutoff) this.trail.shift();

    // Goals
    if (this.ball.x + BALL_R < 0) return "score2";
    if (this.ball.x - BALL_R > W) return "score1";
    return null;
  }

  private applySpin(dt: number): void {
    // Decay
    this.spin *= Math.pow(0.5, dt / SPIN_HALF_LIFE);

    const sp = Math.hypot(this.vel.x, this.vel.y);
    if (sp < 1e-6 || Math.abs(this.spin) < 1e-6) return;

    // Lateral acceleration magnitude |spin| perpendicular to direction
    const ux = this.vel.x / sp;
    const uy = this.vel.y / sp;
    // Perpendicular (left normal relative to travel): (-uy, ux) for +spin curving one way
    // Sign of spin determines side: use rightward normal for positive paddle Vy (down)
    // paddle moving down (positive vy) should impart positive spin; positive spin
    // curves the ball using perpendicular
    const px = -uy;
    const py = ux;
    const a = this.spin; // magnitude and sign, px/s^2
    this.vel.x += px * a * dt;
    this.vel.y += py * a * dt;

    // Preserve current speed rank-ish after spin curve (magnitude can drift slightly)
    const sp2 = Math.hypot(this.vel.x, this.vel.y);
    if (sp2 > 1e-6 && this.speed > 0) {
      // Keep speed at this.speed which is only changed by paddle hits
      // After spin, speed may change slightly; renorm to current speed field
      // Spec: spin applies acceleration, doesn't explicitly say preserve speed, but
      // wall bounces preserve speed — renorming is cleaner so speed only changes on paddle hit
      const target = this.speed > 0 ? this.speed : sp2;
      this.vel.x = (this.vel.x / sp2) * target;
      this.vel.y = (this.vel.y / sp2) * target;
    }
  }

  private resolveWalls(): void {
    if (this.ball.y - BALL_R < 0) {
      this.ball.y = BALL_R;
      if (this.vel.y < 0) this.vel.y = -this.vel.y;
      this.onWall?.();
    } else if (this.ball.y + BALL_R > H) {
      this.ball.y = H - BALL_R;
      if (this.vel.y > 0) this.vel.y = -this.vel.y;
      this.onWall?.();
    }
  }

  onWall: (() => void) | null = null;
  onPaddle: (() => void) | null = null;
  onObstacle: (() => void) | null = null;

  private resolvePaddles(): void {
    // Left paddle
    if (this.hitPaddle(PADDLE1_X, this.p1Y, 1) && this.paddleHitCooldown <= 0) {
      this.bounceOffPaddle(1, this.p1Y, this.p1Vy);
      this.paddleHitCooldown = 0.08;
      this.onPaddle?.();
    }
    // Right paddle
    if (this.hitPaddle(PADDLE2_X, this.p2Y, -1) && this.paddleHitCooldown <= 0) {
      this.bounceOffPaddle(-1, this.p2Y, this.p2Vy);
      this.paddleHitCooldown = 0.08;
      this.onPaddle?.();
    }
  }

  private hitPaddle(cx: number, cy: number, faceSign: number): boolean {
    // faceSign: 1 means left paddle (ball approaches from right, need vx < 0 after)
    const left = cx - PADDLE_W / 2;
    const right = cx + PADDLE_W / 2;
    const top = cy - PADDLE_H / 2;
    const bot = cy + PADDLE_H / 2;

    const closestX = clamp(this.ball.x, left, right);
    const closestY = clamp(this.ball.y, top, bot);
    const dx = this.ball.x - closestX;
    const dy = this.ball.y - closestY;
    if (dx * dx + dy * dy > BALL_R * BALL_R) return false;

    // Only register if moving toward paddle face
    if (faceSign === 1 && this.vel.x > 0) return false; // left paddle: ball should be moving left
    if (faceSign === -1 && this.vel.x < 0) return false;
    return true;
  }

  private bounceOffPaddle(dirToOpponent: number, paddleY: number, paddleVy: number): void {
    // dirToOpponent: +1 send right, -1 send left
    let offset = (this.ball.y - paddleY) / PADDLE_HALF_H;
    offset = clamp(offset, -1, 1);
    const theta = offset * MAX_BOUNCE_ANGLE;

    this.speed = Math.min(this.speed * SPEED_MULT, SPEED_CAP);
    if (this.speed < SERVE_SPEED * 0.5) this.speed = SERVE_SPEED; // safety

    // After first hit speed is already SERVE_SPEED * 1.04 etc.
    // But at serve, speed is set; first paddle multiplies

    this.vel.x = dirToOpponent * this.speed * Math.cos(theta);
    this.vel.y = this.speed * Math.sin(theta);

    this.spin += paddleVy * SPIN_FROM_PADDLE;
    this.spin = clamp(this.spin, -SPIN_CLAMP, SPIN_CLAMP);

    // Push ball out of paddle
    if (dirToOpponent > 0) {
      this.ball.x = PADDLE1_X + PADDLE_W / 2 + BALL_R + 0.5;
    } else {
      this.ball.x = PADDLE2_X - PADDLE_W / 2 - BALL_R - 0.5;
    }
  }

  private resolveObstacles(): void {
    const obs = this.getObstacles();
    for (const o of obs) {
      this.resolveOrientedObstacle(o);
    }
  }

  private resolveOrientedObstacle(o: ObstaclePose): void {
    const cos = Math.cos(o.theta);
    const sin = Math.sin(o.theta);
    const dx = this.ball.x - o.x;
    const dy = this.ball.y - o.y;
    const lx = dx * cos + dy * sin;
    const ly = -dx * sin + dy * cos;

    const qx = clamp(lx, -OBS_HW, OBS_HW);
    const qy = clamp(ly, -OBS_HH, OBS_HH);
    const ex = lx - qx;
    const ey = ly - qy;
    const dist2 = ex * ex + ey * ey;

    if (dist2 >= BALL_R * BALL_R && dist2 > 1e-12) {
      // no overlap (outside and not overlapping)
      // wait: if outside rectangle, dist2 is distance^2 to closest point
      // overlap when dist < r
    }

    const inside = Math.abs(lx) <= OBS_HW && Math.abs(ly) <= OBS_HH;
    let nlx: number;
    let nly: number;
    let overlap: number;

    if (inside) {
      // least penetration
      const penX = OBS_HW - Math.abs(lx);
      const penY = OBS_HH - Math.abs(ly);
      if (penX < penY) {
        nlx = lx >= 0 ? 1 : -1;
        nly = 0;
        overlap = penX + BALL_R;
      } else {
        nlx = 0;
        nly = ly >= 0 ? 1 : -1;
        overlap = penY + BALL_R;
      }
    } else {
      const dist = Math.sqrt(dist2);
      if (dist >= BALL_R) return;
      if (dist < 1e-8) {
        // degenerate: pick face
        nlx = lx >= 0 ? 1 : -1;
        nly = 0;
        overlap = BALL_R;
      } else {
        nlx = ex / dist;
        nly = ey / dist;
        overlap = BALL_R - dist;
      }
    }

    // World normal
    const nx = nlx * cos - nly * sin;
    const ny = nlx * sin + nly * cos;

    const vdot = this.vel.x * nx + this.vel.y * ny;
    if (vdot < 0) {
      this.vel.x -= 2 * vdot * nx;
      this.vel.y -= 2 * vdot * ny;
      this.onObstacle?.();
    }

    // Push out
    this.ball.x += nx * overlap;
    this.ball.y += ny * overlap;
  }
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}
