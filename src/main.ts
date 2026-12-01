import './styles/tokens.css';
import './styles/base.css';
import './styles/components.css';
import { TamaNovaApp, type BeforeInstallPromptEvent } from './ui/app';

const root = document.getElementById('app');
if (!root) {
  throw new Error('Root #app container not found');
}

const app = new TamaNovaApp(root);

window.addEventListener('beforeinstallprompt', (event) => {
  event.preventDefault();
  app.setInstallPrompt(event as BeforeInstallPromptEvent);
});

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register('./sw.js', { scope: './' })
      .then((registration) => {
        if (registration.waiting) {
          app.notifyUpdateReady(registration.waiting);
        }
        registration.addEventListener('updatefound', () => {
          const installing = registration.installing;
          if (!installing) return;
          installing.addEventListener('statechange', () => {
            if (installing.state === 'installed' && navigator.serviceWorker.controller) {
              app.notifyUpdateReady(installing);
            }
          });
        });
      })
      .catch((err) => {
        console.warn('Service worker registration skipped:', err);
      });

    let refreshing = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (refreshing) return;
      refreshing = true;
      window.location.reload();
    });
  });
}
