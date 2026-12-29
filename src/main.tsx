import { createRoot } from 'react-dom/client';
import { createProject } from './model/project';
import { App } from './ui/App';
import { ErrorBoundary } from './ui/ErrorBoundary';
import { Store } from './ui/store';
import './ui/style.css';

const store = new Store(createProject({ name: 'مطبخ جديد', width: 4100, length: 3600 }));
(window as unknown as { __store: Store }).__store = store; // used by the browser tests
void store.init();
// The page can be hidden or closed at any moment on a phone, and the debounced save goes with it. Both events write
// the pending edit first, so the last change he made is on the device even when the app is swiped away.
const flush = (): void => store.flush();
window.addEventListener('pagehide', flush);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flush(); });
createRoot(document.getElementById('root')!).render(
  <ErrorBoundary>
    <App store={store} />
  </ErrorBoundary>,
);
if ('serviceWorker' in navigator && !(window as unknown as { Capacitor?: unknown }).Capacitor) {
  navigator.serviceWorker.register('./sw.js').catch(() => undefined);
}
