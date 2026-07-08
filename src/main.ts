import { Game } from "./game";

const canvas = document.getElementById("game") as HTMLCanvasElement;
if (!canvas) throw new Error("Missing #game canvas");

const game = new Game(canvas);
game.start();

// Expose for automated proof capture / verification only.
(window as unknown as { __carom: Game }).__carom = game;
