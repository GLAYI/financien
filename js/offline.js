// Zet offline werken aan en meldt het als er een nieuwe versie van de app klaarstaat.

import { meld } from './ui.js';

export async function startOffline() {
  // Vraag de browser om de gegevens niet op te ruimen als het toestel vol raakt.
  navigator.storage?.persist?.().catch(() => {});

  if (!('serviceWorker' in navigator)) return;
  // Op je eigen computer staat dit uit, anders zie je tijdens het programmeren steeds de oude versie.
  // Toch testen? Open dan http://localhost:8123/?offline
  if (location.hostname === 'localhost' && !new URLSearchParams(location.search).has('offline')) return;

  try {
    const registratie = await navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' });
    const biedAan = (nieuw) => {
      if (!navigator.serviceWorker.controller) return; // eerste installatie, geen update
      meld('Er is een nieuwe versie van de app.', () => {
        navigator.serviceWorker.addEventListener('controllerchange', () => location.reload(), { once: true });
        nieuw.postMessage('vernieuw');
      }, { knopTekst: 'Vernieuwen', blijf: true });
    };
    if (registratie.waiting) biedAan(registratie.waiting);
    registratie.addEventListener('updatefound', () => {
      const nieuw = registratie.installing;
      nieuw?.addEventListener('statechange', () => { if (nieuw.state === 'installed') biedAan(nieuw); });
    });
    // Kom je terug in de app, dan kijken we of er een update is. Zonder internet gebeurt er niets.
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) registratie.update().catch(() => {});
    });
  } catch (fout) {
    console.warn('Offline werken is niet gelukt:', fout);
  }
}

// Open je de app in Safari in plaats van vanaf het beginscherm? Die twee delen geen gegevens.
export const inSafariOpIphone = () => 'standalone' in navigator && !navigator.standalone && /iPhone|iPad|iPod/.test(navigator.userAgent);
