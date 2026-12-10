'use client';

import { Moon, Sun } from 'lucide-react';
import { useEffect, useState } from 'react';

type Theme = 'light' | 'dark';

function applyTheme(theme: Theme) {
  const root = document.documentElement;
  root.dataset.theme = theme;
  root.classList.toggle('dark', theme === 'dark');
  localStorage.setItem('rb-theme', theme);
  window.dispatchEvent(new CustomEvent<Theme>('rb-theme-change', { detail: theme }));
}

type ThemeSwitcherProps = {
  className?: string;
  compact?: boolean;
};

export default function ThemeSwitcher({ className = '', compact = false }: ThemeSwitcherProps) {
  const [theme, setTheme] = useState<Theme>('light');

  useEffect(() => {
    const savedTheme = localStorage.getItem('rb-theme');
    const nextTheme: Theme = savedTheme === 'dark' ? 'dark' : 'light';
    setTheme(nextTheme);
    applyTheme(nextTheme);

    const syncTheme = (event: Event) => {
      const next = (event as CustomEvent<Theme>).detail;
      if (next === 'light' || next === 'dark') setTheme(next);
    };
    window.addEventListener('rb-theme-change', syncTheme);
    return () => window.removeEventListener('rb-theme-change', syncTheme);
  }, []);

  const toggleTheme = () => {
    const nextTheme: Theme = theme === 'light' ? 'dark' : 'light';
    setTheme(nextTheme);
    applyTheme(nextTheme);
  };

  return (
    <button
      className={`hud-theme-switcher${compact ? ' hud-theme-switcher--compact' : ''}${className ? ` ${className}` : ''}`}
      type="button"
      onClick={toggleTheme}
      aria-label={`Aktifkan ${theme === 'light' ? 'dark' : 'light'} mode`}
      title={`Aktifkan ${theme === 'light' ? 'dark' : 'light'} mode`}
    >
      {theme === 'light' ? <Moon size={18} aria-hidden="true" /> : <Sun size={18} aria-hidden="true" />}
      {!compact && <span>{theme === 'light' ? 'Dark' : 'Light'}</span>}
    </button>
  );
}
