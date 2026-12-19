// Adapted from github.com/Leonxlnx/Strada (src/touch.js, MIT License).
// Self-contained touch driving deck with inline clamp and vector icons.

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);

function icon(name, size = 24) {
  let d = '';
  if (name === 'steer') {
    d = '<circle cx="16" cy="16" r="12"/><circle cx="16" cy="16" r="2.8"/><path d="M5.5 14.5h7m7 0h7M16 18.8V28"/>';
  } else if (name === 'left') {
    d = '<path d="M20 7L10 16l10 9"/>';
  } else if (name === 'arrow') {
    d = '<path d="M12 7l10 9-10 9"/>';
  } else if (name === 'brake') {
    d = '<circle cx="16" cy="16" r="8"/><path d="M6.5 9.5a12 12 0 0 0 0 13M25.5 9.5a12 12 0 0 1 0 13M16 11.5v5M16 20v.6"/>';
  }
  return `<svg width="${size}" height="${size}" viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
}

function pedal(gas) {
  const paths = gas
    ? '<rect x="7" y="3" width="32" height="66" rx="8"/><path d="M16 14v44m7-44v44m7-44v44"/>'
    : '<rect x="3" y="6" width="52" height="37" rx="7"/><path d="M13 17h32M13 24.5h32M13 32h32"/>';
  return '<button type="button" class="pedal" aria-label="' + (gas ? '油门加速' : '刹车/倒车') + '" data-hold="' + (gas ? 'throttle' : 'brake') + '">' +
    '<svg viewBox="0 0 ' + (gas ? '46 72' : '58 49') + '" fill="none" stroke="currentColor" stroke-width="2.6" aria-hidden="true">' + paths + '</svg></button>';
}

export function touchLayout() {
  return '<div id="stradaTouch" aria-label="触控驾驶面板">' +
    '<div class="touchSteer">' +
      '<button type="button" class="handSlide" data-hold="steer" aria-label="左右滑动转向">' +
        '<span class="meter"><i></i></span><span class="slideGrip">' + icon('steer', 30) + '</span>' + icon('left', 18) + icon('arrow', 18) + '</button>' +
      '<button type="button" class="steerBtn" data-hold="left" aria-label="左转">' + icon('left', 28) + '</button>' +
      '<button type="button" class="steerBtn" data-hold="right" aria-label="右转">' + icon('arrow', 28) + '</button>' +
    '</div>' +
    '<div class="touchDrive"><button type="button" class="handBtn" data-hold="hand" aria-label="手刹">' + icon('brake', 22) + '</button>' + pedal(false) + pedal(true) + '</div>' +
    '</div>';
}

export function steeringAt(position, reach = 1) {
  const x = clamp(position / ([0.54, 0.715, 0.89][reach] ?? 0.715), -1, 1);
  return Math.sign(x) * Math.pow(clamp((Math.abs(x) - 0.048) / 0.952, 0, 1), 1.35);
}

const pedalGroup = ['throttle', 'brake'];
const steerGroup = ['right', 'left'];

function press(node, on) {
  if (node) node.classList.toggle('pressed', on);
}

// Bind each finger to one control group for its lifetime so a thumb can roll smoothly between throttle and brake.
export class TouchDeck {
  constructor(prefs = { reach: 1 }) {
    this.prefs = prefs;
    this.active = new Map();
  }
  begin(e, node) {
    if (this.active.has(e.pointerId)) this.end(e.pointerId);
    const type = node.dataset.hold;
    if (type === 'steer') {
      for (const contact of this.active.values()) if (contact.type === type) return;
    }
    const keys = pedalGroup.includes(type) ? pedalGroup : steerGroup.includes(type) ? steerGroup : null;
    const lane = keys?.map((name) => {
      const button = node.parentElement.querySelector('[data-hold="' + name + '"]');
      return button ? { button, bounds: button.getBoundingClientRect() } : null;
    }).filter(Boolean);
    try { node.setPointerCapture(e.pointerId); } catch {}
    const bounds = node.getBoundingClientRect();
    const control = { type, node, bounds, lane, level: 1, y0: e.clientY };
    this.active.set(e.pointerId, control);
    press(node, true);
    this.move(e);
  }
  move(e) {
    const c = this.active.get(e.pointerId);
    if (!c) return;
    if (c.type === 'steer') {
      const { width, left } = c.bounds;
      const x = ((e.clientX - left) * 2) / Math.max(1, width) - 1;
      c.level = steeringAt(x, this.prefs.reach);
      c.node.style.setProperty('--shift', Math.round(clamp(x, -0.71, 0.71) * width * 0.5) + 'px');
      c.node.style.setProperty('--twist', (c.level * 85).toFixed(1) + 'deg');
      return;
    }
    if (!c.lane || !c.lane.length) return;
    for (const { button, bounds: b } of c.lane) {
      if (button === c.node || e.clientX < b.left + 1 || e.clientX > b.right - 1 || e.clientY < b.top - 16 || e.clientY > b.bottom + 24) continue;
      const old = c.node;
      c.node = button;
      c.type = button.dataset.hold;
      c.y0 = e.clientY;
      this.lift(old);
      press(button, true);
      break;
    }
    if (pedalGroup.includes(c.type)) {
      c.level = clamp(1 - Math.max(0, e.clientY - c.y0 - 7) / 56, 0.08, 1);
      c.node.style.setProperty('--travel', c.level.toFixed(2));
    }
  }
  lift(node) {
    for (const contact of this.active.values()) if (contact.node === node) return;
    press(node, false);
    if (node.dataset.hold === 'steer') {
      node.style.removeProperty('--shift');
      node.style.removeProperty('--twist');
    } else if (pedalGroup.includes(node.dataset.hold)) {
      node.style.removeProperty('--travel');
    }
  }
  end(id) {
    const contact = this.active.get(id);
    if (contact) {
      this.active.delete(id);
      this.lift(contact.node);
    }
  }
  clear() {
    for (const id of Array.from(this.active.keys())) this.end(id);
  }
  read(v) {
    let left = 0;
    let right = 0;
    for (const c of this.active.values()) {
      if (c.type === 'steer') v.turn = c.level;
      else if (c.type === 'left') left = 1;
      else if (c.type === 'right') right = 1;
      else if (c.type in v) v[c.type] = Math.max(v[c.type], c.level);
    }
    v.turn = clamp(v.turn + right - left, -1, 1);
  }
}
