// Standard Gamepad API layout, shared by Xbox and PlayStation controllers.
(function (root) {
  'use strict';

  const buttons = {confirm:0, back:1, west:2, north:3, lb:4, rb:5, lt:6, rt:7,
    view:8, start:9, sprint:10, up:12, down:13, left:14, right:15};

  function stick(axes, offset) {
    const x = axes[offset] || 0, y = axes[offset + 1] || 0;
    const length = Math.hypot(x, y);
    const deadzone = .18;
    if (length <= deadzone) return {x:0, y:0};
    const scale = (Math.min(length, 1) - deadzone) / ((1 - deadzone) * length);
    return {x:x * scale, y:y * scale};
  }

  function create(navigator) {
    let index = -1, id = '', previous = 0, waitForNeutral = true;
    let lastDirection = '', repeatAt = 0, denied = false;

    function reset() {
      previous = 0;
      waitForNeutral = true;
      lastDirection = '';
      repeatAt = 0;
    }

    function disconnect(slot) {
      if (slot !== index) return;
      index = -1;
      id = '';
      reset();
    }

    function standard(pad) {
      return pad && pad.connected && pad.mapping === 'standard';
    }

    function poll(now) {
      if (!navigator.getGamepads || denied) return null;
      let pads;
      try { pads = navigator.getGamepads(); }
      catch (error) {
        denied = error.name === 'SecurityError';
        disconnect(index);
        return null;
      }
      const pad = standard(pads[index]) ? pads[index] : Array.prototype.find.call(pads, standard);
      if (!pad) {
        if (index !== -1) disconnect(index);
        return null;
      }
      if (index !== pad.index || id !== pad.id) {
        reset();
        index = pad.index;
        id = pad.id;
      }
      const move = stick(pad.axes, 0), look = stick(pad.axes, 2);
      let mask = 0;
      for (let i = 0; i < Math.min(17, pad.buttons.length); i++) {
        if (pad.buttons[i].pressed || pad.buttons[i].value > .5) mask |= 1 << i;
      }
      // A button used to connect, or held across a modal or lost focus, belongs to the old context.
      if (waitForNeutral && (mask || move.x || move.y || look.x || look.y)) return null;
      waitForNeutral = false;
      const edges = mask & ~previous;
      previous = mask;
      const held = name => Boolean(mask & (1 << buttons[name]));
      const pressed = name => Boolean(edges & (1 << buttons[name]));
      const x = Number(held('right')) - Number(held('left')) || move.x;
      const y = Number(held('down')) - Number(held('up')) || move.y;
      let direction = '';
      if (Math.max(Math.abs(x), Math.abs(y)) > .5) {
        direction = Math.abs(x) > Math.abs(y) ? (x > 0 ? 'right' : 'left') : (y > 0 ? 'down' : 'up');
      }
      const changed = direction !== lastDirection;
      const navigate = direction && (changed || now >= repeatAt);
      if (navigate) repeatAt = now + (changed ? 380 : 150);
      lastDirection = direction;
      return {x, y, look, held, pressed, direction:navigate ? direction : ''};
    }

    return {poll, reset, disconnect, get connected() { return index !== -1; }};
  }

  function movement(keys, pad, sprint) {
    return {...keys,
      up:Math.max(keys.up || 0, -pad.y), down:Math.max(keys.down || 0, pad.y),
      left:Math.max(keys.left || 0, -pad.x), right:Math.max(keys.right || 0, pad.x),
      turbo:keys.turbo || sprint};
  }

  function adjust(control, step) {
    if (control.matches('select')) {
      const options = Array.from(control.options).filter(option => !option.disabled);
      const at = options.indexOf(control.selectedOptions[0]);
      const option = options[Math.max(0, Math.min(options.length - 1, at + step))];
      if (option) control.selectedIndex = option.index;
    } else if (control.matches('input[type="range"]')) {
      if (step > 0) control.stepUp();
      else control.stepDown();
    } else {
      return false;
    }
    control.dispatchEvent(new Event('input', {bubbles:true}));
    control.dispatchEvent(new Event('change', {bubbles:true}));
    control.focus({preventScroll:true});
    return true;
  }

  function navigate(pad, ...panels) {
    const direction = pad.direction;
    const enter = pad.pressed('view');
    if (!direction && !pad.pressed('confirm') && !enter) return;
    const selector = 'button, a[href], select, input[type="checkbox"], input[type="range"]';
    const controls = panels.flatMap(panel => Array.from(panel.querySelectorAll(selector)))
      .filter(el => !el.matches(':disabled') && el.getClientRects().length);
    if (!controls.length) return;
    const index = enter ? -1 : controls.indexOf(document.activeElement);
    document.body.classList.add('gamepad-nav');
    if (index >= 0) {
      const current = controls[index];
      if (pad.pressed('confirm')) {
        if (current.matches('button, a, input[type="checkbox"]')) current.click();
        return;
      }
      if ((direction === 'left' || direction === 'right') && adjust(current, direction === 'right' ? 1 : -1)) return;
    }
    const step = direction === 'left' || direction === 'up' ? -1 : 1;
    const next = index < 0 ? controls[0] : controls[(index + step + controls.length) % controls.length];
    next.focus({preventScroll:true});
    next.scrollIntoView({block:'nearest', inline:'nearest'});
  }

  const api = {create, movement, navigate};
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.ParkGamepad = api;
})(globalThis);
