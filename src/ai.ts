import {
  AI_DEADZONE,
  AI_DELAY,
  AI_SPEED,
  PADDLE_Y_MAX,
  PADDLE_Y_MIN,
} from "./constants";

export class AIController {
  private targetY = 360;
  private delayAccum = 0;
  private desiredVy = 0;

  reset(): void {
    this.targetY = 360;
    this.delayAccum = 0;
    this.desiredVy = 0;
  }

  update(
    dt: number,
    paddleY: number,
    ballY: number,
    ballVx: number,
    live: boolean
  ): number {
    if (!live) {
      this.desiredVy = 0;
      return 0;
    }

    this.delayAccum += dt;
    if (this.delayAccum >= AI_DELAY) {
      this.delayAccum = 0;
      if (ballVx > 0) {
        this.targetY = ballY;
      } else {
        this.targetY = 360;
      }
    }

    const dy = this.targetY - paddleY;
    if (Math.abs(dy) <= AI_DEADZONE) {
      this.desiredVy = 0;
    } else {
      this.desiredVy = Math.sign(dy) * AI_SPEED;
    }

    // Predict next position clamp so we don't try to push past limits forever
    const next = paddleY + this.desiredVy * dt;
    if (next < PADDLE_Y_MIN && this.desiredVy < 0) return 0;
    if (next > PADDLE_Y_MAX && this.desiredVy > 0) return 0;
    return this.desiredVy;
  }
}
