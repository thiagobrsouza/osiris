export type Theme = 'light' | 'dark';

export const THEME_STORAGE_KEY = 'osiris-theme';

/** Tema salvo pelo usuário; sem escolha salva, segue a preferência do sistema. */
export function resolveTheme(stored: string | null, prefersDark: boolean): Theme {
  if (stored === 'light' || stored === 'dark') return stored;
  return prefersDark ? 'dark' : 'light';
}

export function applyTheme(theme: Theme, root: HTMLElement = document.documentElement): void {
  root.classList.toggle('dark', theme === 'dark');
}

export function readStoredTheme(): string | null {
  try {
    return window.localStorage.getItem(THEME_STORAGE_KEY);
  } catch {
    return null; // armazenamento bloqueado (modo privado): segue o sistema
  }
}

export function storeTheme(theme: Theme): void {
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, theme);
  } catch {
    // sem persistência; o tema vale só para esta visita
  }
}

/**
 * Script executado antes da pintura (no <head>) para evitar "piscar" o tema errado.
 * Mantenha a mesma regra de resolveTheme.
 */
export const THEME_INIT_SCRIPT = `(function(){try{var s=localStorage.getItem('${THEME_STORAGE_KEY}');var d=s==='dark'||(s!=='light'&&window.matchMedia('(prefers-color-scheme: dark)').matches);if(d)document.documentElement.classList.add('dark');}catch(e){}})();`;
