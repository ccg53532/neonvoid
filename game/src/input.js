// input.js — keyboard and mouse state for the game.
// The canvas is letterboxed, so the host page passes a function that converts
// client (CSS pixel) coordinates into the game's logical arena coordinates.

export function createInput(canvas, toLogical) {
  const keys = new Set();
  const pressed = new Set(); // keys that went down since the last frame
  const mouse = { x: 0, y: 0, down: false };

  const onKeyDown = (event) => {
    if (event.repeat) return;
    keys.add(event.code);
    pressed.add(event.code);
    // Keep the page from scrolling on the keys the game uses.
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(event.code)) {
      event.preventDefault();
    }
  };
  const onKeyUp = (event) => keys.delete(event.code);
  const onBlur = () => {
    keys.clear();
    mouse.down = false;
  };
  const updateMouse = (event) => {
    const point = toLogical(event.clientX, event.clientY);
    mouse.x = point.x;
    mouse.y = point.y;
  };
  const onMouseDown = (event) => {
    updateMouse(event);
    if (event.button === 0) mouse.down = true;
  };
  const onMouseUp = (event) => {
    if (event.button === 0) mouse.down = false;
  };

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', onBlur);
  canvas.addEventListener('mousemove', updateMouse);
  canvas.addEventListener('mousedown', onMouseDown);
  window.addEventListener('mouseup', onMouseUp);

  return {
    mouse,
    isDown: (code) => keys.has(code),
    // Movement as a -1..1 vector from WASD or the arrow keys.
    moveVector() {
      const x = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0);
      const y = (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0) - (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0);
      return { x, y };
    },
    firing: () => mouse.down || keys.has('Space'),
    // One-shot key test for menus and pause; consumed by endFrame().
    wasPressed: (code) => pressed.has(code),
    endFrame: () => pressed.clear(),
    destroy() {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      canvas.removeEventListener('mousemove', updateMouse);
      canvas.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('mouseup', onMouseUp);
    },
  };
}
