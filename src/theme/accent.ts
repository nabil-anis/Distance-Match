import { useSyncExternalStore } from 'react';

export type AccentId = 'clay' | 'navy' | 'plum' | 'teal';

export interface AccentTheme {
  id: AccentId;
  name: string;
  /** Main accent: buttons, active states, highlights. */
  base: string;
  /** Pressed / hover shade. */
  hover: string;
  /** Darker shade for text on light tints. */
  deep: string;
  /** Lighter tint for glows and secondary 3D strokes. */
  soft: string;
}

export const ACCENTS: Record<AccentId, AccentTheme> = {
  clay: { id: 'clay', name: 'Clay', base: '#C6613F', hover: '#B5552F', deep: '#A54D2C', soft: '#E08A6C' },
  navy: { id: 'navy', name: 'Navy', base: '#1F3A68', hover: '#182F56', deep: '#142748', soft: '#6F8DBF' },
  plum: { id: 'plum', name: 'Purple', base: '#6B4EA8', hover: '#5B4192', deep: '#4C367C', soft: '#A68FD6' },
  teal: { id: 'teal', name: 'Teal', base: '#1F6F6B', hover: '#195C59', deep: '#144A47', soft: '#6FB3AE' },
};

export const ACCENT_ORDER: AccentId[] = ['clay', 'navy', 'plum', 'teal'];

const STORAGE_KEY = 'distancematch_accent_v1';
const listeners = new Set<() => void>();

function readStored(): AccentId {
  try {
    const v = localStorage.getItem(STORAGE_KEY);
    if (v && v in ACCENTS) return v as AccentId;
  } catch {
    // storage unavailable
  }
  return 'clay';
}

let current: AccentId = readStored();

function apply(id: AccentId) {
  const t = ACCENTS[id];
  const root = document.documentElement;
  root.dataset.accent = id;
  root.style.setProperty('--color-accent', t.base);
  root.style.setProperty('--color-accent-hover', t.hover);
  root.style.setProperty('--color-accent-deep', t.deep);
  root.style.setProperty('--color-accent-soft', t.soft);
}

apply(current);

export function setAccent(id: AccentId) {
  if (id === current) return;
  current = id;
  apply(id);
  try {
    localStorage.setItem(STORAGE_KEY, id);
  } catch {
    // storage unavailable
  }
  listeners.forEach((l) => l());
}

export function getAccent(): AccentTheme {
  return ACCENTS[current];
}

export function useAccent(): AccentTheme {
  const id = useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => current
  );
  return ACCENTS[id];
}

/** "#RRGGBB" + alpha -> "rgba(r, g, b, a)" for canvas drawing. */
export function hexToRgba(hex: string, alpha: number): string {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
}
