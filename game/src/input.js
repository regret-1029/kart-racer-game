// Keyboard, mouse and touch input, normalised into one control state the
// player kart reads each frame. One-shot actions (item, pause, restart,
// mute, confirm) are queued as events so a tap between frames is never lost.

export class Input {
  constructor(canvas) {
    this.keys = new Set();
    this.touch = { left: false, right: false, gas: false, brake: false, drift: false };
    this.events = [];
    this.steer = 0;
    this.gas = 0;
    this.brake = 0;
    this.drift = false;
    this.anyInput = false;
    this.bindKeyboard();
    this.bindTouch();
    this.bindMouse(canvas);
  }

  bindKeyboard() {
    window.addEventListener('keydown', (e) => {
      const code = e.code;
      const gameKeys = [
        'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space',
        'KeyW', 'KeyA', 'KeyS', 'KeyD',
      ];
      if (gameKeys.includes(code)) e.preventDefault();
      if (e.repeat) return;
      this.keys.add(code);
      this.anyInput = true;
      if (code === 'KeyE' || code === 'Enter' || code === 'KeyF') this.events.push('item');
      if (code === 'KeyP' || code === 'Escape') this.events.push('pause');
      if (code === 'KeyR') this.events.push('restart');
      if (code === 'KeyM') this.events.push('mute');
      if (code === 'Enter' || code === 'Space') this.events.push('confirm');
    });
    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
    });
    window.addEventListener('blur', () => {
      this.keys.clear();
      for (const k of Object.keys(this.touch)) this.touch[k] = false;
    });
  }

  bindTouch() {
    const map = [
      ['t-left', 'left'],
      ['t-right', 'right'],
      ['t-gas', 'gas'],
      ['t-brake', 'brake'],
      ['t-drift', 'drift'],
    ];
    for (const [id, name] of map) {
      const el = document.getElementById(id);
      if (!el) continue;
      const on = (e) => {
        e.preventDefault();
        document.body.classList.add('touch-on');
        this.touch[name] = true;
        el.classList.add('on');
        this.anyInput = true;
      };
      const off = (e) => {
        e.preventDefault();
        this.touch[name] = false;
        el.classList.remove('on');
      };
      el.addEventListener('pointerdown', on);
      el.addEventListener('pointerup', off);
      el.addEventListener('pointercancel', off);
      el.addEventListener('pointerleave', off);
    }
    const item = document.getElementById('t-item');
    if (item) {
      item.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        document.body.classList.add('touch-on');
        this.events.push('item');
        this.events.push('confirm');
        this.anyInput = true;
      });
    }
    window.addEventListener('touchstart', () => {
      document.body.classList.add('touch-on');
    }, { passive: true });
  }

  bindMouse(canvas) {
    canvas.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'touch') return;
      this.anyInput = true;
      this.events.push('confirm');
      this.events.push('item');
    });
  }

  // Smooth steering toward the held direction so keyboard taps feel like a
  // wheel, not a switch.
  poll(dt) {
    const left = this.keys.has('ArrowLeft') || this.keys.has('KeyA') || this.touch.left;
    const right = this.keys.has('ArrowRight') || this.keys.has('KeyD') || this.touch.right;
    const target = (right ? 1 : 0) - (left ? 1 : 0);
    const rate = target === 0 ? 9 : 6.5;
    const delta = target - this.steer;
    const step = Math.sign(delta) * Math.min(Math.abs(delta), rate * dt);
    this.steer += step;
    this.gas = (this.keys.has('ArrowUp') || this.keys.has('KeyW') || this.touch.gas) ? 1 : 0;
    this.brake = (this.keys.has('ArrowDown') || this.keys.has('KeyS') || this.touch.brake) ? 1 : 0;
    this.drift = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight')
      || this.keys.has('Space') || this.touch.drift;
    return {
      steer: this.steer,
      gas: this.gas,
      brake: this.brake,
      drift: this.drift,
    };
  }

  drainEvents() {
    const out = this.events;
    this.events = [];
    return out;
  }

  hasEvent(name, events) {
    return events.includes(name);
  }
}
