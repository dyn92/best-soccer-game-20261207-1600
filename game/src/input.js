// Keyboard, mouse and touch input, unified into one small state object the
// world reads each step: a move vector, pass/shoot edge triggers, sprint,
// pause, mute and restart. Touch gives a virtual joystick on the left half
// of the screen and PASS / SHOOT pads on the right.
export const KEY_UP = ['KeyW', 'ArrowUp'];
export const KEY_DOWN = ['KeyS', 'ArrowDown'];
export const KEY_LEFT = ['KeyA', 'ArrowLeft'];
export const KEY_RIGHT = ['KeyD', 'ArrowRight'];

export function createInput(canvas) {
  const input = {
    keys: new Set(),
    // Move vector from keys, mouse click-to-move, or the touch joystick.
    moveX: 0,
    moveY: 0,
    clickMove: null, // {x, y} in canvas pixels, or null
    sprint: false,
    charging: false, // Space held: the shot is charging
    charge: 0, // 0..1 while charging
    passPressed: false, // edge trigger, consumed by the world
    shootPressed: false, // edge trigger, consumed by the world
    shootReleased: false, // edge trigger carrying the charge at release
    shootCharge: 0,
    aimY: 0, // -1 / 0 / 1 while shooting: aim high, middle or low
    pausePressed: false,
    mutePressed: false,
    restartPressed: false,
    startPressed: false,
    // Last pointer position in canvas pixels (for hover / button hits).
    pointerX: -1,
    pointerY: -1,
    pointerDown: false,
    // Virtual joystick state, in canvas pixels.
    joyActive: false,
    joyId: null,
    joyOriginX: 0,
    joyOriginY: 0,
    joyX: 0,
    joyY: 0,
    usingTouch: false,
  };

  const isMoveKey = (code) =>
    KEY_UP.includes(code) || KEY_DOWN.includes(code) || KEY_LEFT.includes(code) || KEY_RIGHT.includes(code);

  function refreshMoveFromKeys() {
    let x = 0;
    let y = 0;
    if (input.keys.has('KeyA') || input.keys.has('ArrowLeft')) x -= 1;
    if (input.keys.has('KeyD') || input.keys.has('ArrowRight')) x += 1;
    if (input.keys.has('KeyW') || input.keys.has('ArrowUp')) y -= 1;
    if (input.keys.has('KeyS') || input.keys.has('ArrowDown')) y += 1;
    if (x !== 0 || y !== 0) {
      const len = Math.hypot(x, y);
      input.moveX = x / len;
      input.moveY = y / len;
      input.clickMove = null;
    } else if (!input.joyActive) {
      input.moveX = 0;
      input.moveY = 0;
    }
    input.sprint = input.keys.has('ShiftLeft') || input.keys.has('ShiftRight');
    input.aimY = 0;
    if (input.keys.has('KeyW') || input.keys.has('ArrowUp')) input.aimY = -1;
    if (input.keys.has('KeyS') || input.keys.has('ArrowDown')) input.aimY = 1;
  }

  window.addEventListener('keydown', (event) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(event.code)) {
      event.preventDefault();
    }
    if (event.repeat) return;
    input.keys.add(event.code);
    if (isMoveKey(event.code)) refreshMoveFromKeys();
    if (event.code === 'Space') {
      input.charging = true;
      input.charge = 0;
    }
    if (event.code === 'KeyX' || event.code === 'KeyK') input.passPressed = true;
    if (event.code === 'KeyP' || event.code === 'Escape') input.pausePressed = true;
    if (event.code === 'KeyM') input.mutePressed = true;
    if (event.code === 'KeyR') input.restartPressed = true;
    if (event.code === 'Enter') input.startPressed = true;
  });

  window.addEventListener('keyup', (event) => {
    input.keys.delete(event.code);
    if (isMoveKey(event.code)) refreshMoveFromKeys();
    if (event.code === 'Space' && input.charging) {
      input.charging = false;
      input.shootReleased = true;
      input.shootCharge = input.charge;
      input.charge = 0;
    }
  });

  window.addEventListener('blur', () => {
    input.keys.clear();
    input.charging = false;
    input.charge = 0;
    refreshMoveFromKeys();
  });

  function canvasPoint(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((clientX - rect.left) / rect.width) * canvas.width,
      y: ((clientY - rect.top) / rect.height) * canvas.height,
    };
  }

  canvas.addEventListener('mousedown', (event) => {
    const p = canvasPoint(event.clientX, event.clientY);
    input.pointerX = p.x;
    input.pointerY = p.y;
    input.pointerDown = true;
    input.clickMove = p;
  });
  window.addEventListener('mouseup', () => {
    input.pointerDown = false;
  });
  canvas.addEventListener('mousemove', (event) => {
    const p = canvasPoint(event.clientX, event.clientY);
    input.pointerX = p.x;
    input.pointerY = p.y;
  });

  canvas.addEventListener('touchstart', (event) => {
    event.preventDefault();
    input.usingTouch = true;
    for (const touch of event.changedTouches) {
      const p = canvasPoint(touch.clientX, touch.clientY);
      input.pointerX = p.x;
      input.pointerY = p.y;
      if (p.x < canvas.width * 0.55 && !input.joyActive) {
        input.joyActive = true;
        input.joyId = touch.identifier;
        input.joyOriginX = p.x;
        input.joyOriginY = p.y;
        input.joyX = p.x;
        input.joyY = p.y;
        input.clickMove = null;
      }
    }
  }, { passive: false });

  canvas.addEventListener('touchmove', (event) => {
    event.preventDefault();
    for (const touch of event.changedTouches) {
      const p = canvasPoint(touch.clientX, touch.clientY);
      if (input.joyActive && touch.identifier === input.joyId) {
        input.joyX = p.x;
        input.joyY = p.y;
        const dx = p.x - input.joyOriginX;
        const dy = p.y - input.joyOriginY;
        const len = Math.hypot(dx, dy);
        const max = 64;
        const cl = len > max ? max / len : 1;
        input.moveX = (dx * cl) / max;
        input.moveY = (dy * cl) / max;
      }
      input.pointerX = p.x;
      input.pointerY = p.y;
    }
  }, { passive: false });

  function endTouch(event) {
    for (const touch of event.changedTouches) {
      if (input.joyActive && touch.identifier === input.joyId) {
        input.joyActive = false;
        input.joyId = null;
        input.moveX = 0;
        input.moveY = 0;
      }
    }
  }
  canvas.addEventListener('touchend', endTouch);
  canvas.addEventListener('touchcancel', endTouch);

  return input;
}

/** Buttons the renderer draws get pressed through here: call with the list of
 *  { id, x, y, w, h } the current screen shows and the pointer position. */
export function hitButton(input, buttons) {
  for (const b of buttons) {
    if (
      input.pointerX >= b.x && input.pointerX <= b.x + b.w &&
      input.pointerY >= b.y && input.pointerY <= b.y + b.h
    ) return b.id;
  }
  return null;
}

/** Clear the one-frame edge triggers after the world has read them. */
export function consumeEdges(input) {
  input.passPressed = false;
  input.shootPressed = false;
  input.shootReleased = false;
  input.shootCharge = 0;
  input.pausePressed = false;
  input.mutePressed = false;
  input.restartPressed = false;
  input.startPressed = false;
}
