import { useCallback, useState } from 'react';

export type Theme = 'dark' | 'light';
const read = (): Theme => (document.documentElement.dataset.theme === 'light' ? 'light' : 'dark');

export function useTheme() {
  const [theme, setTheme] = useState<Theme>(read);
  const toggle = useCallback(() => {
    const next: Theme = read() === 'light' ? 'dark' : 'light';
    document.documentElement.dataset.theme = next;
    localStorage.setItem('devxp_theme', next);
    setTheme(next);
  }, []);
  return { theme, toggle };
}
