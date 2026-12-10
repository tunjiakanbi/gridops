import { createStore, useStore } from './store';

export type Theme = 'dark' | 'light';

const initial = (document.documentElement.dataset.theme as Theme | undefined) ?? 'dark';
export const themeStore = createStore<{ theme: Theme }>({ theme: initial });

export function setTheme(theme: Theme) {
  document.documentElement.dataset.theme = theme;
  try {
    localStorage.setItem('gridops-theme', theme);
  } catch {
    // Storage can be unavailable (private mode, sandboxed frames); the theme still applies for this visit.
  }
  themeStore.set({ theme });
}

export const useTheme = () => useStore(themeStore, s => s.theme);

export const prefersReducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
