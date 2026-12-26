// Keyboard + mouse drag (PC) and virtual joystick + drag-look + pinch-to-zoom (mobile).
export class Controls {
  constructor(el) {
    this.keys = new Set(); this.yaw = 0; this.pitch = 0.25; this.dist = 6; this.joy = { x: 0, y: 0 }; this.jumpBtn = false; this.onKey = null;
    addEventListener('keydown', e => { this.keys.add(e.code); if (this.onKey) this.onKey(e.key); });
    addEventListener('keyup', e => this.keys.delete(e.code));
    let drag = null;
    const touches = new Map();
    let pinchDist = 0;
    el.addEventListener('pointerdown', e => {
      if (e.pointerType === 'touch') touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (touches.size === 2) {
        const [a, b] = [...touches.values()];
        pinchDist = Math.hypot(a.x - b.x, a.y - b.y);
        drag = null;
        return;
      }
      drag = { id: e.pointerId, x: e.clientX, y: e.clientY };
      el.setPointerCapture?.(e.pointerId);
    });
    el.addEventListener('pointermove', e => {
      if (e.pointerType === 'touch' && touches.has(e.pointerId)) {
        touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (touches.size === 2) {
          const [a, b] = [...touches.values()];
          const d = Math.hypot(a.x - b.x, a.y - b.y);
          if (pinchDist > 8 && d > 8) {
            this.dist = Math.min(60, Math.max(2.5, this.dist * (pinchDist / d)));
          }
          pinchDist = d;
          return;
        }
      }
      if (!drag || drag.id !== e.pointerId) return;
      this.yaw -= (e.clientX - drag.x) * 0.005; this.pitch = Math.min(1.5, Math.max(-0.2, this.pitch + (e.clientY - drag.y) * 0.004));
      drag.x = e.clientX; drag.y = e.clientY;
    });
    const endPointer = e => {
      if (e?.pointerType === 'touch') touches.delete(e.pointerId);
      if (touches.size < 2) pinchDist = 0;
      if (drag && (!e || drag.id === e.pointerId)) drag = null;
    };
    el.addEventListener('pointerup', endPointer);
    el.addEventListener('pointercancel', endPointer);
    el.addEventListener('lostpointercapture', endPointer);
    el.addEventListener('wheel', e => { this.dist = Math.min(60, Math.max(2.5, this.dist * (1 + Math.sign(e.deltaY) * 0.1))); }, { passive: true });
    // joystick
    const joy = document.getElementById('joy'), knob = joy.firstElementChild; let jid = null;
    const move = (e) => { const r = joy.getBoundingClientRect(); let dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2);
      const L = Math.hypot(dx, dy), M = r.width / 2 - 10; if (L > M) { dx *= M / L; dy *= M / L; }
      knob.style.transform = `translate(${dx}px,${dy}px)`; this.joy.x = dx / M; this.joy.y = dy / M; };
    joy.addEventListener('pointerdown', e => { e.stopPropagation(); jid = e.pointerId; joy.setPointerCapture?.(jid); move(e); });
    joy.addEventListener('pointermove', e => { if (e.pointerId === jid) move(e); });
    const endJoy = () => { jid = null; this.joy.x = this.joy.y = 0; knob.style.transform = ''; };
    joy.addEventListener('pointerup', endJoy);
    joy.addEventListener('pointercancel', endJoy);
    joy.addEventListener('lostpointercapture', endJoy);
    const jb = document.getElementById('jump');
    const endJump = () => { this.jumpBtn = false; };
    jb.addEventListener('pointerdown', e => { e.stopPropagation(); jb.setPointerCapture?.(e.pointerId); this.jumpBtn = true; });
    jb.addEventListener('pointerup', endJump);
    jb.addEventListener('pointercancel', endJump);
    jb.addEventListener('lostpointercapture', endJump);
    addEventListener('blur', () => {
      this.keys.clear();
      drag = null; touches.clear(); pinchDist = 0;
      endJoy(); endJump();
    });
  }
  input() {
    const k = this.keys;
    let fwd = (k.has('KeyW') || k.has('ArrowUp') ? 1 : 0) - (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0);
    let side = (k.has('KeyD') || k.has('ArrowRight') ? 1 : 0) - (k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0);
    let run = k.has('ShiftLeft') || k.has('ShiftRight');
    if (this.joy.x || this.joy.y) { fwd = -this.joy.y; side = this.joy.x; run = Math.hypot(this.joy.x, this.joy.y) > 0.92; }
    return { fwd, side, run, jump: k.has('Space') || this.jumpBtn };
  }
}
