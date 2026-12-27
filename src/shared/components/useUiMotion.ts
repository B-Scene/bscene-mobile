import { useSyncExternalStore } from "react";
import { AccessibilityInfo, AppState } from "react-native";

// All visible titles and loading blocks share one pair of native listeners.
const subscribers = new Set<() => void>();
let reduced = true;
let active = false;
let unsubscribe: (() => void) | undefined;
const snapshot = () => active && !reduced;
const notify = () => subscribers.forEach((listener) => listener());

function subscribe(listener: () => void) {
  subscribers.add(listener);
  if (subscribers.size === 1) {
    let cancelled = false;
    active = AppState.currentState === "active";
    const state = AppState.addEventListener("change", (next) => {
      active = next === "active";
      notify();
    });
    const motion = AccessibilityInfo.addEventListener(
      "reduceMotionChanged",
      (value) => {
        cancelled = true;
        reduced = value;
        notify();
      },
    );
    AccessibilityInfo.isReduceMotionEnabled()
      .then((value) => {
        if (!cancelled) {
          reduced = value;
          notify();
        }
      })
      .catch(() => {});
    unsubscribe = () => {
      cancelled = true;
      reduced = true;
      state.remove();
      motion.remove();
    };
  }
  return () => {
    subscribers.delete(listener);
    if (!subscribers.size) unsubscribe?.();
  };
}

export function useUiMotion() {
  return useSyncExternalStore(subscribe, snapshot, () => false);
}
