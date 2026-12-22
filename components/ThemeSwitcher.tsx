'use client';

import { Moon, Sun } from 'lucide-react';
import { useEffect, useState } from 'react';

type Theme = 'light' | 'dark';

function syncDomTheme(theme: Theme) {
  const root = document.documentElement;
  root.dataset.theme = theme;
  root.classList.toggle('dark', theme === 'dark');
}

function applyTheme(theme: Theme) {
  syncDomTheme(theme);
  try {
    localStorage.setItem('rb-theme', theme);
  } catch (storageError) {
    console.error('Preferensi tema tidak dapat disimpan.', storageError);
  }
  window.dispatchEvent(new CustomEvent<Theme>('rb-theme-change', { detail: theme }));
}

type ThemeSwitcherProps = {
  className?: string;
  compact?: boolean;
};

export default function ThemeSwitcher({ className = '', compact = false }: ThemeSwitcherProps) {
  const [theme, setTheme] = useState<Theme>('light');
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    let savedTheme: string | null = null;
    try {
      savedTheme = localStorage.getItem('rb-theme');
    } catch (storageError) {
      console.error('Preferensi tema tidak dapat dibaca.', storageError);
    }
    const nextTheme: Theme = savedTheme === 'dark' ? 'dark' : 'light';
    setTheme(nextTheme);
    syncDomTheme(nextTheme);
    setMounted(true);

    const syncTheme = (event: Event) => {
      const next = (event as CustomEvent<Theme>).detail;
      if (next === 'light' || next === 'dark') {
        setTheme(next);
        syncDomTheme(next);
      }
    };
    const syncStorageTheme = (event: StorageEvent) => {
      if (event.key !== 'rb-theme') return;
      const next: Theme = event.newValue === 'dark' ? 'dark' : 'light';
      setTheme(next);
      syncDomTheme(next);
    };
    window.addEventListener('rb-theme-change', syncTheme);
    window.addEventListener('storage', syncStorageTheme);
    return () => {
      window.removeEventListener('rb-theme-change', syncTheme);
      window.removeEventListener('storage', syncStorageTheme);
    };
  }, []);

  const toggleTheme = () => {
    const nextTheme: Theme = theme === 'light' ? 'dark' : 'light';
    setTheme(nextTheme);
    applyTheme(nextTheme);
  };
  const displayedTheme = mounted ? theme : 'light';

  return (
    <button
      className={`hud-theme-switcher min-h-11 min-w-11 whitespace-nowrap focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400${compact ? ' hud-theme-switcher--compact' : ''}${className ? ` ${className}` : ''}`}
      type="button"
      onClick={toggleTheme}
      aria-label={`Aktifkan ${displayedTheme === 'light' ? 'dark' : 'light'} mode`}
      title={`Aktifkan ${displayedTheme === 'light' ? 'dark' : 'light'} mode`}
    >
      {displayedTheme === 'light'
        ? <Moon size={18} aria-hidden="true" />
        : <Sun size={18} className="text-amber-400" aria-hidden="true" />}
      {!compact && <span>{displayedTheme === 'light' ? 'Dark' : 'Light'}</span>}
    </button>
  );
}
