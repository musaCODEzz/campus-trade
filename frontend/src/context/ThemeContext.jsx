import { useEffect, useState, useCallback } from 'react';
import { ThemeContext } from './useTheme';

function getSystemDark() {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(prefers-color-scheme: dark)').matches;
}

function readStoredScheme() {
  try {
    const val = localStorage.getItem('color-scheme');
    return val === 'light' || val === 'dark' ? val : null;
  } catch {
    return null;
  }
}

function syncDocumentTheme(stored) {
  const effective = stored ?? (getSystemDark() ? 'dark' : 'light');
  const meta = document.querySelector('meta[name="color-scheme"]');
  if (meta) {
    meta.content = stored ?? 'light dark';
  }
  document.documentElement.setAttribute('data-bs-theme', effective);
  return effective;
}

export default function ThemeProvider({ children }) {
  const [storedScheme, setStoredScheme] = useState(() => readStoredScheme());
  const [systemDark, setSystemDark] = useState(() => getSystemDark());

  const theme = storedScheme ?? (systemDark ? 'dark' : 'light');

  useEffect(() => {
    syncDocumentTheme(storedScheme);
  }, [storedScheme, systemDark]);

  useEffect(() => {
    const media = window.matchMedia?.('(prefers-color-scheme: dark)');
    if (!media) return;

    const handleMediaChange = (e) => {
      setSystemDark(e.matches);
    };
    const handleStorageChange = (e) => {
      if (e.key === 'color-scheme') {
        setStoredScheme(readStoredScheme());
      }
    };

    media.addEventListener('change', handleMediaChange);
    window.addEventListener('storage', handleStorageChange);
    return () => {
      media.removeEventListener('change', handleMediaChange);
      window.removeEventListener('storage', handleStorageChange);
    };
  }, []);

  const toggleTheme = useCallback(() => {
    const sysScheme = getSystemDark() ? 'dark' : 'light';
    const currentRendered = readStoredScheme() ?? sysScheme;
    const target = currentRendered === 'dark' ? 'light' : 'dark';

    try {
      if (target === sysScheme) {
        localStorage.removeItem('color-scheme');
        setStoredScheme(null);
      } else {
        localStorage.setItem('color-scheme', target);
        setStoredScheme(target);
      }
    } catch {
      setStoredScheme(target);
    }
  }, []);

  return (
    <ThemeContext.Provider value={{ theme, toggleTheme }}>
      {children}
    </ThemeContext.Provider>
  );
}
