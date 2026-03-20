

## Auto Dark/Light Theme

Update `ThemeContext.tsx` to detect the user's system preference via `window.matchMedia('(prefers-color-scheme: dark)')` and use it as the default when no explicit choice is saved in localStorage. Also listen for real-time system theme changes.

### Changes

**`src/contexts/ThemeContext.tsx`**:
- On init: check localStorage first; if no saved preference, use `matchMedia('(prefers-color-scheme: dark)')` result
- Add a `useEffect` that listens to the `change` event on the media query, so if the user changes their OS theme and hasn't manually toggled, it updates automatically
- When the user manually toggles, save to localStorage as before (overriding system default)

