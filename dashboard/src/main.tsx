import '@fontsource/instrument-serif/400.css';
import '@fontsource/instrument-serif/400-italic.css';
// Liquid glass atelier fonts: Inter for text, IM Fell English italic for notes and captions.
import '@fontsource/inter/400.css';
import '@fontsource/inter/500.css';
import '@fontsource/inter/600.css';
import '@fontsource/im-fell-english/400-italic.css';
import './index.css';
import './styles/feed-stage.css';
import './styles/saved-board.css';
import './styles/feed-list.css';
import './styles/calendar-base.css';
import './styles/roadmap-evidence.css';
import './styles/applications-base.css';
import './styles/opportunity-details.css';
import './styles/desktop-chrome.css';
import './styles/theme.css';
import './styles/poster.css';
import './styles/dark-shell.css';
import './styles/dark-calendar.css';
import './styles/dark-applications.css';
import './styles/resume.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, HashRouter } from 'react-router';
import { App } from './App.tsx';
import { AuthProvider } from './auth/AuthProvider.tsx';
import { desktopBridge, followFullScreen } from './lib/desktopBridge.ts';
import { LiveProvider } from './state/live.tsx';
import { StoreProvider } from './state/StoreProvider.tsx';

// In the macOS desktop app the title bar is hidden; this class makes room for the window buttons.
if (/Electron/.test(navigator.userAgent) && /Mac/.test(navigator.userAgent)) {
  document.documentElement.classList.add('is-desktop');
  followFullScreen(desktopBridge, document.documentElement);
}

// The desktop app loads the page from a file, where only hash-based routes work.
const Router = window.location.protocol === 'file:' ? HashRouter : BrowserRouter;

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Router>
      <AuthProvider>
        <StoreProvider>
          <LiveProvider>
            <App />
          </LiveProvider>
        </StoreProvider>
      </AuthProvider>
    </Router>
  </StrictMode>,
);
