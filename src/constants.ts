export const W = 1280;
export const H = 720;

export const COLORS = {
  bg: "#0b0e14",
  paddle1: "#3ae7c4",
  paddle2: "#ff5c8a",
  ball: "#f2f5f7",
  obstacle: "#ffb454",
  net: "#243044",
  text: "#e6edf3",
  textDim: "#8a94a6",
  panel: "rgba(12, 16, 24, 0.92)",
  panelBorder: "rgba(36, 48, 68, 0.9)",
} as const;

export const PADDLE_W = 16;
export const PADDLE_H = 110;
export const PADDLE_HALF_H = 55;
export const PADDLE_SPEED = 720;
export const PADDLE1_X = 56; // center x of left paddle ([48,64] -> center 56)
export const PADDLE2_X = 1224; // center x of right paddle ([1216,1232] -> center 1224)
export const PADDLE_Y_MIN = 55;
export const PADDLE_Y_MAX = 665;

export const OBS_W = 20;
export const OBS_H = 140;
export const OBS_HW = 10;
export const OBS_HH = 70;
export const OBS_A_BASE = { x: 490, y: 220 };
export const OBS_B_BASE = { x: 790, y: 500 };

export const BALL_R = 11;
export const SERVE_SPEED = 520;
export const SPEED_MULT = 1.04;
export const SPEED_CAP = 980;
export const SPIN_FROM_PADDLE = 0.85;
export const SPIN_CLAMP = 900;
export const SPIN_HALF_LIFE = 0.8;
export const MAX_BOUNCE_ANGLE = (55 * Math.PI) / 180;

export const AI_SPEED = 560;
export const AI_DELAY = 0.12;
export const AI_DEADZONE = 10;

export const DT = 1 / 120;
export const COUNTDOWN_S = 1.0;
export const WIN_SCORE = 11;
export const WIN_MARGIN = 2;

export const TRAIL_DURATION = 0.15;

export const GYRE_AMP = 80;
export const GYRE_PERIOD = 3.6;
export const GYRE_ROT_DEG = 60;

export const FONT =
  'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace';

export type Mode = "solo" | "versus" | "gyre";
export type GameState =
  | "title"
  | "howto"
  | "countdown"
  | "playing"
  | "paused"
  | "matchover";
