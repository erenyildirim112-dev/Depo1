import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './ui/App';
import './styles.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

// Hizmet çalışanı (çevrimdışı kullanım). Kum havuzlu önizlemelerde izin verilmeyebilir; o zaman sessizce geçilir.
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js', { scope: './' }).catch(() => {
      /* çevrimdışı önbellek bu ortamda kullanılamıyor */
    });
  });
}
