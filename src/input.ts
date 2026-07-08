export class Input {
  private down = new Set<string>();
  private pressed = new Set<string>();

  constructor() {
    window.addEventListener("keydown", (e) => {
      if (["ArrowUp", "ArrowDown", " ", "Space"].includes(e.key) || e.code === "Space") {
        e.preventDefault();
      }
      const k = this.norm(e);
      if (!this.down.has(k)) this.pressed.add(k);
      this.down.add(k);
    });
    window.addEventListener("keyup", (e) => {
      this.down.delete(this.norm(e));
    });
    window.addEventListener("blur", () => {
      this.down.clear();
    });
  }

  private norm(e: KeyboardEvent): string {
    if (e.code === "Space" || e.key === " ") return "Space";
    if (e.key === "Enter") return "Enter";
    if (e.key === "Escape") return "Escape";
    if (e.key === "p" || e.key === "P") return "p";
    if (e.key === "w" || e.key === "W") return "w";
    if (e.key === "s" || e.key === "S") return "s";
    if (e.key === "ArrowUp") return "ArrowUp";
    if (e.key === "ArrowDown") return "ArrowDown";
    if (e.key === "m" || e.key === "M") return "m";
    return e.key;
  }

  isDown(k: string): boolean {
    return this.down.has(k);
  }

  consume(k: string): boolean {
    if (this.pressed.has(k)) {
      this.pressed.delete(k);
      return true;
    }
    return false;
  }

  clearPressed(): void {
    this.pressed.clear();
  }
}
