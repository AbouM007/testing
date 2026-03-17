

## Plan: Add Dark/Light Mode Toggle

### Current State
- Dark mode is forced via `main.tsx` and `ThemeToggle.tsx`
- Light and dark CSS variables are already fully defined in `index.css`
- No theme switching mechanism exists

### Changes

**1. Create `src/contexts/ThemeContext.tsx`**
- ThemeProvider that reads/saves preference to `localStorage` (`theme` key)
- Defaults to `dark`, toggles `dark` class on `<html>`
- Exposes `theme` and `toggleTheme`

**2. Rewrite `src/components/ThemeToggle.tsx`**
- Simple button with Sun/Moon icon (similar style to LanguageSwitcher)
- Calls `toggleTheme` from context

**3. Update `src/main.tsx`**
- Remove forced `document.documentElement.classList.add('dark')`

**4. Update `src/App.tsx`**
- Wrap app with `ThemeProvider`

**5. Update `src/components/Navbar.tsx`**
- Add `ThemeToggle` next to `LanguageSwitcher`

**6. Update `src/pages/admin/AdminLayout.tsx`**
- Add `ThemeToggle` next to `LanguageSwitcher` in admin header

**7. Update `src/components/ui/sonner.tsx`**
- Replace `next-themes` useTheme with our ThemeContext

