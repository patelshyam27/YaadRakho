export function haptic(pattern: number | number[] = 15): void {
  if (typeof navigator === 'undefined') return;
  try {
    if (typeof navigator.vibrate === 'function') {
      navigator.vibrate(pattern);
    }
  } catch {
    // Ignore on browsers that block vibration
  }
}

export const HAPTIC = {
  tap: () => haptic(10),
  success: () => haptic([15, 40, 20]),
  warning: () => haptic([25, 35, 25]),
  error: () => haptic([40, 30, 40, 30, 40]),
};
