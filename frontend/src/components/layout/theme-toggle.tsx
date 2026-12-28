'use client';

import { useEffect, useState } from 'react';
import { Moon, Sun } from 'lucide-react';

function getSystemScheme(): 'light' | 'dark' {
  if (typeof window === 'undefined') return 'light';
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

function applyScheme(stored: string | null) {
  const meta = document.querySelector<HTMLMetaElement>('meta[name="color-scheme"]');
  const value = stored === 'light' || stored === 'dark' ? stored : 'light dark';
  if (meta) meta.content = value;
  const resolved = stored === 'light' || stored === 'dark' ? stored : getSystemScheme();
  document.documentElement.classList.toggle('dark', resolved === 'dark');
  return resolved;
}

export function ThemeToggle() {
  const [rendered, setRendered] = useState<'light' | 'dark'>('light');

  useEffect(() => {
    let stored: string | null = null;
    try {
      stored = localStorage.getItem('color-scheme');
    } catch {
      stored = null;
    }
    setRendered(applyScheme(stored));

    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const onMediaChange = () => {
      try {
        const cur = localStorage.getItem('color-scheme');
        if (!cur) setRendered(applyScheme(null));
      } catch {
        setRendered(applyScheme(null));
      }
    };
    const onStorage = (e: StorageEvent) => {
      if (e.key === 'color-scheme') setRendered(applyScheme(e.newValue));
    };

    media.addEventListener('change', onMediaChange);
    window.addEventListener('storage', onStorage);
    return () => {
      media.removeEventListener('change', onMediaChange);
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  const handleToggle = () => {
    const target: 'light' | 'dark' = rendered === 'dark' ? 'light' : 'dark';
    const sys = getSystemScheme();
    try {
      if (target === sys) {
        localStorage.removeItem('color-scheme');
        setRendered(applyScheme(null));
      } else {
        localStorage.setItem('color-scheme', target);
        setRendered(applyScheme(target));
      }
    } catch {
      setRendered(applyScheme(target));
    }
  };

  return (
    <button
      type="button"
      onClick={handleToggle}
      aria-label={`Switch to ${rendered === 'dark' ? 'light' : 'dark'} mode`}
      className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
    >
      {rendered === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
    </button>
  );
}
