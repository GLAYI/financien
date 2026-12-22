// Service worker: bewaart de bestanden van de app op het toestel, zodat hij offline werkt.
// Je financiële gegevens staan in localStorage. Daar kan dit bestand niet bij, dus een update wist ze nooit.

// BELANGRIJK: verhoog dit nummer bij elke wijziging aan de app. Anders blijft je iPhone de oude versie tonen.
const VERSIE = 1;

const VOORVOEGSEL = 'financien-app-v';
const CACHE = VOORVOEGSEL + VERSIE;
const BESTANDEN = [
  './',
  'stijl.css',
  'manifest.webmanifest',
  'iconen/icoon-180.png',
  'iconen/icoon-192.png',
  'iconen/icoon-512.png',
  'vendor/xlsx.full.min.js',
  'js/app.js',
  'js/acties.js',
  'js/datum.js',
  'js/formulieren.js',
  'js/geld.js',
  'js/importeren.js',
  'js/offline.js',
  'js/opslag.js',
  'js/rekenen.js',
  'js/ui.js',
  'js/winkel.js',
  'js/schermen/instellingen.js',
  'js/schermen/overzicht.js',
  'js/schermen/regelingen.js',
  'js/schermen/uitgaven.js',
  'js/schermen/vooruitzicht.js',
];

// Installeren: alles ophalen. Mislukt er één bestand, dan blijft de oude versie gewoon werken.
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((cache) =>
    cache.addAll(BESTANDEN.map((pad) => new Request(pad, { cache: 'reload' })))));
});

// Activeren: oude versies van déze app opruimen.
self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    for (const naam of await caches.keys()) {
      if (naam.startsWith(VOORVOEGSEL) && naam !== CACHE) await caches.delete(naam);
    }
    await self.clients.claim();
  })());
});

// De app vraagt om de nieuwe versie te gebruiken (na een tik op "Vernieuwen").
self.addEventListener('message', (e) => {
  if (e.data === 'vernieuw') self.skipWaiting();
});

// Elk verzoek eerst uit de bewaarde bestanden beantwoorden, anders via het netwerk.
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  const start = new URL('./', self.registration.scope);
  const isApp = e.request.mode === 'navigate' && [start.pathname, `${start.pathname}index.html`].includes(url.pathname);
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const bewaard = await cache.match(isApp ? start.href : e.request, { ignoreSearch: true });
    return bewaard ?? fetch(e.request);
  })());
});
