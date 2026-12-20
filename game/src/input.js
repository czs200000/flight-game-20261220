// Keyboard + mouse controls. Keys set flags the flight model polls each
// frame; one-shot actions (pause, camera, restart...) go through a callback
// so the game state machine stays in one place.

export class Controls {
  constructor(canvas, onAction) {
    this.keys = new Set();
    this.mouseSteer = { x: 0, y: 0, active: false };
    this.onAction = onAction;
    this.canvas = canvas;

    window.addEventListener("keydown", (e) => {
      const k = e.key.toLowerCase();
      if (["arrowup", "arrowdown", "arrowleft", "arrowright", " "].includes(k)) e.preventDefault();
      if (e.repeat) return;
      this.keys.add(k);
      if (k === "p" || k === "escape") onAction("pause");
      else if (k === "c") onAction("camera");
      else if (k === "m") onAction("mute");
      else if (k === "r") onAction("restart");
      else if (k === "enter") onAction("confirm");
    });
    window.addEventListener("keyup", (e) => this.keys.delete(e.key.toLowerCase()));
    window.addEventListener("blur", () => this.keys.clear());

    canvas.addEventListener("mousemove", (e) => {
      const r = canvas.getBoundingClientRect();
      this.mouseSteer.x = ((e.clientX - r.left) / r.width) * 2 - 1;
      this.mouseSteer.y = ((e.clientY - r.top) / r.height) * 2 - 1;
      this.mouseSteer.active = true;
    });
    canvas.addEventListener("mouseleave", () => { this.mouseSteer.active = false; });
    canvas.addEventListener("wheel", (e) => {
      e.preventDefault();
      onAction(e.deltaY < 0 ? "throttle-up" : "throttle-down");
    }, { passive: false });
    canvas.addEventListener("mousedown", () => onAction("confirm"));
  }

  // -1..1 roll command: arrows/A,D, or mouse offset from centre with a
  // dead-zone so resting the pointer mid-screen flies straight.
  rollCommand() {
    let v = 0;
    if (this.keys.has("arrowleft") || this.keys.has("a")) v -= 1;
    if (this.keys.has("arrowright") || this.keys.has("d")) v += 1;
    if (v === 0 && this.mouseSteer.active) {
      const m = this.mouseSteer.x;
      if (Math.abs(m) > 0.12) v = Math.max(-1, Math.min(1, (m - Math.sign(m) * 0.12) * 1.7));
    }
    return v;
  }

  // -1 (descend) .. 1 (climb). ArrowUp climbs here — arcade style, the way
  // a mail pilot grabbing the stick between coffee sips would expect.
  pitchCommand() {
    let v = 0;
    if (this.keys.has("arrowup")) v += 1;
    if (this.keys.has("arrowdown")) v -= 1;
    if (v === 0 && this.mouseSteer.active) {
      const m = this.mouseSteer.y;
      if (Math.abs(m) > 0.16) v = -Math.max(-1, Math.min(1, (m - Math.sign(m) * 0.16) * 1.5));
    }
    return v;
  }

  throttleDelta() {
    let v = 0;
    if (this.keys.has("w") || this.keys.has("shift")) v += 1;
    if (this.keys.has("s") || this.keys.has("control")) v -= 1;
    return v;
  }
}
