// Test helpers for browser globals. CI runs Node 20, which has no global `navigator`
// (Node 21+ does), so a test must never assume one exists.
let createdNavigator = false;

export function setVibrate(fn) {
  if (typeof globalThis.navigator === 'undefined') {
    Object.defineProperty(globalThis, 'navigator', { value: {}, configurable: true, writable: true });
    createdNavigator = true;
  }
  globalThis.navigator.vibrate = fn;
}

export function removeVibrate() {
  if (typeof globalThis.navigator !== 'undefined') delete globalThis.navigator.vibrate;
}

export function restoreWebGlobals() {
  removeVibrate();
  delete globalThis.speechSynthesis;
  if (createdNavigator) {
    delete globalThis.navigator;
    createdNavigator = false;
  }
}
