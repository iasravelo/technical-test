import { createRoot } from 'react-dom/client';
import { onINP } from 'web-vitals';
import { App } from './App';
import { SessionBoundary } from './features/session/SessionBoundary';
import '@fontsource/public-sans/latin-400.css';
import '@fontsource/public-sans/latin-500.css';
import '@fontsource/public-sans/latin-600.css';
import './styles.css';

onINP(
  (metric) => {
    window.dispatchEvent(new CustomEvent('ce:inp', { detail: metric.value }));
  },
  { reportAllChanges: true },
);

createRoot(document.getElementById('root')!).render(
  <SessionBoundary>
    <App />
  </SessionBoundary>,
);
