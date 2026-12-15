export type Theme = 'system' | 'light' | 'dark';
const KEY = 'nota-defteri:tema';

export const THEME_LABEL: Record<Theme, string> = { system: 'Tema: sistem', light: 'Tema: açık', dark: 'Tema: koyu' };
export const THEME_ICON: Record<Theme, string> = { system: '◐', light: '☀', dark: '☾' };

export function readTheme(): Theme {
  try {
    const t = localStorage.getItem(KEY);
    return t === 'light' || t === 'dark' ? t : 'system';
  } catch {
    return 'system';
  }
}

export function applyTheme(t: Theme): void {
  const root = document.documentElement;
  if (t === 'system') root.removeAttribute('data-theme');
  else root.setAttribute('data-theme', t);
  try {
    localStorage.setItem(KEY, t);
  } catch {
    /* yalnız bu oturum */
  }
}

export const nextTheme = (t: Theme): Theme => (t === 'system' ? 'light' : t === 'light' ? 'dark' : 'system');
