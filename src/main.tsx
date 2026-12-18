import { createRoot } from 'react-dom/client';
import { createProject } from './model/project';
import { App } from './ui/App';
import { Store } from './ui/store';
import './ui/style.css';

const store = new Store(createProject({ name: 'مطبخ جديد', width: 4100, length: 3600 }));
(window as unknown as { __store: Store }).__store = store; // used by the browser tests
void store.init();
createRoot(document.getElementById('root')!).render(<App store={store} />);
if ('serviceWorker' in navigator && !(window as unknown as { Capacitor?: unknown }).Capacitor) {
  navigator.serviceWorker.register('./sw.js').catch(() => undefined);
}
