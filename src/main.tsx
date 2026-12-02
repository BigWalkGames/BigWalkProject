import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router';
import './index.css';
import App from './App.tsx';
import AuthProvider from './hooks/auth/AuthProvider';
import { startAudio } from './features/audio/sound';
import { applyFontSettings } from './features/fonts/fontSettings';
import { startAccessibilitySettings } from './features/accessibility/accessibilitySettings';
import { applyTheme } from './features/themes/themeSettings';
import { startSettingsSync } from './features/settings/settingsSync';

// Loads the sound effects and turns audio on at the first key press or click.
startAudio();

// Saves members' typing, emote and keybind settings to their account, and loads them on sign-in.
startSettingsSync();

// Marks the page for Colorblind Mode and Motion Reduction (Settings > Accessibility).
startAccessibilitySettings();

// Recolors the app with the player's color theme (Settings > Theme) before anything draws.
applyTheme();

// Loads the player's menu and typing fonts and points the CSS font variables at them.
void applyFontSettings();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <AuthProvider>
        <App />
      </AuthProvider>
    </BrowserRouter>
  </StrictMode>,
);
