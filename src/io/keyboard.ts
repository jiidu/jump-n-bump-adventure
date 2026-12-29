import type { PlayerInput } from '../game/player';

const CONTROLS: Record<keyof PlayerInput, string[]> = {
  left: ['ArrowLeft', 'KeyA'],
  right: ['ArrowRight', 'KeyD'],
  jump: ['ArrowUp', 'KeyW', 'Space'],
  run: ['ShiftLeft', 'ShiftRight'],
};

/** Keys whose default action would scroll the page. */
const SCROLLING_KEYS = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space'];

export class Keyboard {
  private readonly pressed = new Set<string>();

  constructor(target: Window, onPress: (code: string) => void) {
    target.addEventListener('keydown', (event) => {
      if (SCROLLING_KEYS.includes(event.code)) {
        event.preventDefault();
      }
      if (!event.repeat) {
        this.pressed.add(event.code);
        onPress(event.code);
      }
    });
    target.addEventListener('keyup', (event) => this.pressed.delete(event.code));
    // The page gets no key-up events after losing focus, which would leave keys stuck.
    target.addEventListener('blur', () => this.pressed.clear());
  }

  readInput(): PlayerInput {
    const isHeld = (action: keyof PlayerInput) =>
      CONTROLS[action].some((code) => this.pressed.has(code));
    return {
      left: isHeld('left'),
      right: isHeld('right'),
      jump: isHeld('jump'),
      run: isHeld('run'),
    };
  }
}
