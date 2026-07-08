import { COUNTDOWN_S, DT, WIN_MARGIN, WIN_SCORE, type GameState, type Mode } from "./constants";
import { AIController } from "./ai";
import { AudioEngine } from "./audio";
import { Input } from "./input";
import { Renderer } from "./render";
import { Sim } from "./sim";

const MENU_ITEMS: Array<"solo" | "versus" | "gyre" | "howto"> = [
  "solo",
  "versus",
  "gyre",
  "howto",
];

export class Game {
  private sim = new Sim();
  private input = new Input();
  private audio = new AudioEngine();
  private ai = new AIController();
  private renderer: Renderer;

  private state: GameState = "title";
  private menuIndex = 0;
  private pauseIndex = 0;
  private overIndex = 0;
  private countdown = 0;
  private mode: Mode = "solo";

  private accum = 0;
  private last = 0;
  private running = false;

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new Renderer(canvas);
    this.sim.onWall = () => this.audio.wall();
    this.sim.onPaddle = () => this.audio.paddle();
    this.sim.onObstacle = () => this.audio.wall();
  }

  start(): void {
    if (this.running) return;
    this.running = true;
    this.last = performance.now();
    const loop = (now: number) => {
      if (!this.running) return;
      const frame = Math.min(0.05, (now - this.last) / 1000);
      this.last = now;
      this.handleInput();
      this.accum += frame;
      while (this.accum >= DT) {
        this.fixedUpdate();
        this.accum -= DT;
      }
      this.renderer.drawFrame(
        this.sim,
        this.state,
        this.menuIndex,
        this.pauseIndex,
        this.overIndex,
        this.countdown,
        this.audio.muted
      );
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  }

  private handleInput(): void {
    if (this.input.consume("m")) this.audio.toggleMute();

    if (this.state === "title") {
      if (this.input.consume("ArrowUp") || this.input.consume("w")) {
        this.menuIndex = (this.menuIndex + MENU_ITEMS.length - 1) % MENU_ITEMS.length;
        this.audio.menu();
        this.audio.unlock();
      }
      if (this.input.consume("ArrowDown") || this.input.consume("s")) {
        this.menuIndex = (this.menuIndex + 1) % MENU_ITEMS.length;
        this.audio.menu();
        this.audio.unlock();
      }
      if (this.input.consume("Enter") || this.input.consume("Space")) {
        this.audio.confirm();
        this.audio.unlock();
        const choice = MENU_ITEMS[this.menuIndex];
        if (choice === "howto") {
          this.state = "howto";
        } else {
          this.beginMatch(choice);
        }
      }
      return;
    }

    if (this.state === "howto") {
      if (
        this.input.consume("Escape") ||
        this.input.consume("Enter") ||
        this.input.consume("Space")
      ) {
        this.state = "title";
        this.audio.menu();
      }
      return;
    }

    if (this.state === "paused") {
      if (this.input.consume("ArrowUp") || this.input.consume("w")) {
        this.pauseIndex = (this.pauseIndex + 2) % 3;
        this.audio.menu();
      }
      if (this.input.consume("ArrowDown") || this.input.consume("s")) {
        this.pauseIndex = (this.pauseIndex + 1) % 3;
        this.audio.menu();
      }
      if (this.input.consume("Enter") || this.input.consume("Space")) {
        this.audio.confirm();
        if (this.pauseIndex === 0) this.state = "playing";
        else if (this.pauseIndex === 1) this.beginMatch(this.mode);
        else {
          this.state = "title";
          this.sim.resetBall(true);
        }
      }
      if (this.input.consume("Escape") || this.input.consume("p")) {
        this.state = "playing";
      }
      return;
    }

    if (this.state === "matchover") {
      if (this.input.consume("ArrowUp") || this.input.consume("w")) {
        this.overIndex = (this.overIndex + 1) % 2;
        this.audio.menu();
      }
      if (this.input.consume("ArrowDown") || this.input.consume("s")) {
        this.overIndex = (this.overIndex + 1) % 2;
        this.audio.menu();
      }
      if (this.input.consume("Enter") || this.input.consume("Space")) {
        this.audio.confirm();
        if (this.overIndex === 0) this.beginMatch(this.mode);
        else this.state = "title";
      }
      if (this.input.consume("Escape")) this.state = "title";
      return;
    }

    if (this.state === "playing" || this.state === "countdown") {
      if (this.input.consume("Escape") || this.input.consume("p")) {
        this.state = "paused";
        this.pauseIndex = 0;
        this.audio.menu();
      }
    }
  }

  private beginMatch(mode: Mode): void {
    this.mode = mode;
    this.sim.resetMatch(mode);
    this.ai.reset();
    this.countdown = COUNTDOWN_S;
    this.state = "countdown";
    this.overIndex = 0;
  }

  private fixedUpdate(): void {
    const live =
      this.state === "playing" || this.state === "countdown";

    // Movement input
    if (this.state === "playing" || this.state === "countdown") {
      let p1Up = false;
      let p1Down = false;
      let p2Up = false;
      let p2Down = false;

      if (this.mode === "versus") {
        p1Up = this.input.isDown("w");
        p1Down = this.input.isDown("s");
        p2Up = this.input.isDown("ArrowUp");
        p2Down = this.input.isDown("ArrowDown");
        this.sim.setPaddleInput(p1Up, p1Down, p2Up, p2Down);
      } else {
        p1Up = this.input.isDown("w") || this.input.isDown("ArrowUp");
        p1Down = this.input.isDown("s") || this.input.isDown("ArrowDown");
        this.sim.setPaddleInput(p1Up, p1Down, false, false);
        const aiVy = this.ai.update(
          DT,
          this.sim.p2Y,
          this.sim.ball.y,
          this.sim.held ? 0 : this.sim.vel.x,
          this.state === "playing"
        );
        this.sim.setP2Vy(aiVy);
      }
    } else {
      this.sim.setPaddleInput(false, false, false, false);
    }

    if (this.state === "countdown") {
      this.countdown -= DT;
      // Obstacles continue in gyre; paddles move; ball held
      this.sim.step(true);
      if (this.countdown <= 0) {
        this.sim.serve();
        this.state = "playing";
      }
      return;
    }

    if (this.state === "playing") {
      const scored = this.sim.step(true);
      if (scored === "score1") {
        this.sim.score1++;
        this.audio.score();
        if (this.isMatchOver()) {
          this.state = "matchover";
          this.overIndex = 0;
          return;
        }
        this.sim.serveToward = 2;
        this.sim.resetBall(true);
        this.countdown = COUNTDOWN_S;
        this.state = "countdown";
      } else if (scored === "score2") {
        this.sim.score2++;
        this.audio.score();
        if (this.isMatchOver()) {
          this.state = "matchover";
          this.overIndex = 0;
          return;
        }
        this.sim.serveToward = 1;
        this.sim.resetBall(true);
        this.countdown = COUNTDOWN_S;
        this.state = "countdown";
      }
      return;
    }

    // title / paused / matchover: keep furniture idle; gyre clock frozen
    if (this.state === "title") {
      this.sim.p1Y = 360;
      this.sim.p2Y = 360;
      // Present static field furniture on the menu regardless of last mode
      this.sim.mode = "solo";
      this.sim.obstacleClock = 0;
      this.sim.ball.x = 640;
      this.sim.ball.y = 360;
      this.sim.held = true;
    }
  }

  private isMatchOver(): boolean {
    const a = this.sim.score1;
    const b = this.sim.score2;
    if (a >= WIN_SCORE && a - b >= WIN_MARGIN) return true;
    if (b >= WIN_SCORE && b - a >= WIN_MARGIN) return true;
    return false;
  }

  /** Test helpers used by verification / proof capture. */
  getState(): GameState {
    return this.state;
  }

  getMode(): Mode {
    return this.mode;
  }

  forceScores(s1: number, s2: number): void {
    this.sim.score1 = s1;
    this.sim.score2 = s2;
  }

  forceMatchOver(): void {
    this.sim.score1 = 11;
    this.sim.score2 = 7;
    this.sim.resetBall(true);
    this.sim.p1Y = 360;
    this.sim.p2Y = 360;
    this.state = "matchover";
    this.overIndex = 0;
  }

  forcePlayingWithRally(): void {
    this.beginMatch("solo");
    this.countdown = 0;
    this.sim.serveToward = 2;
    this.sim.resetBall(false);
    this.sim.speed = 720;
    this.sim.ball.x = 420;
    this.sim.ball.y = 480;
    this.sim.vel.x = 540;
    this.sim.vel.y = -300;
    this.sim.spin = 680;
    this.sim.held = false;
    this.sim.p1Y = 360;
    this.sim.p2Y = 380;
    this.state = "playing";
    // Step a short burst so trail and curve are visible
    for (let i = 0; i < 45; i++) {
      this.sim.step(true);
    }
  }

  getBallSnapshot(): { x: number; y: number; trail: number } {
    return { x: this.sim.ball.x, y: this.sim.ball.y, trail: this.sim.trail.length };
  }
}
