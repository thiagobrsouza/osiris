'use client';

import { Moon, Sun } from 'lucide-react';
import { useEffect, useState } from 'react';
import { applyTheme, readStoredTheme, resolveTheme, storeTheme, type Theme } from '@/lib/theme';
import { messages } from '@/messages/pt-BR';
import { IconButton } from '@/components/ui/icon-button';

/** Alterna entre tema claro e escuro, lembrando a escolha neste navegador. */
export function ThemeToggle() {
  const [theme, setTheme] = useState<Theme>('light');

  useEffect(() => {
    // Sincroniza com o tema aplicado pelo script inicial.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setTheme(
      resolveTheme(readStoredTheme(), window.matchMedia('(prefers-color-scheme: dark)').matches),
    );
  }, []);

  const toggle = () => {
    const next: Theme = theme === 'dark' ? 'light' : 'dark';
    applyTheme(next);
    storeTheme(next);
    setTheme(next);
  };

  return (
    <IconButton label={messages.layout.toggleTheme} onClick={toggle} variant="outline">
      {theme === 'dark' ? <Sun size={18} aria-hidden /> : <Moon size={18} aria-hidden />}
    </IconButton>
  );
}
