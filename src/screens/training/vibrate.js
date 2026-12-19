/**
 * One short buzz at a phase start (IT P3.5, IT-S5 AC-7).
 * Native: expo-haptics. Web: navigator.vibrate where it exists (not iPhone Safari). Anywhere the
 * buzz isn't available it does nothing, and it never throws.
 */
import { Platform } from 'react-native';
import * as Haptics from 'expo-haptics';

export const BUZZ_MS = 150;

export function vibrate() {
  try {
    if (Platform.OS === 'web') {
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        navigator.vibrate(BUZZ_MS);
      }
      return;
    }
    Promise.resolve(Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy)).catch(() => {});
  } catch (e) {
    // no haptic engine: the sound still plays
  }
}
