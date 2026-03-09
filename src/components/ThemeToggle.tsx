import { useEffect, useState } from 'react';

export function ThemeToggle() {
  const [dark, setDark] = useState(true);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark);
  }, [dark]);

  // Start dark
  useEffect(() => {
    document.documentElement.classList.add('dark');
  }, []);

  return (
    <button
      onClick={() => setDark(!dark)}
      className="relative w-12 h-6 rounded-full bg-secondary border border-border transition-colors"
      aria-label="Toggle theme"
    >
      <span
        className={`absolute top-0.5 w-5 h-5 rounded-full bg-primary transition-transform duration-300 ${
          dark ? 'left-6' : 'left-0.5'
        }`}
      />
      <span className="sr-only">{dark ? 'Dark' : 'Light'} mode</span>
    </button>
  );
}
