// De "winkel" beheert de gegevens terwijl de app open is.
// Elke wijziging loopt via wijzig(): eerst bewaren, daarna pas het scherm vernieuwen.

import { laad, bewaar, wisAlles, legeGegevens, SLEUTEL } from './opslag.js';

let gegevens = legeGegevens();
let laadFout = null;
let naWijziging = () => {};

function leesOpnieuw() {
  try {
    gegevens = laad();
    laadFout = null;
  } catch (fout) {
    laadFout = fout;
  }
}

export function start(vernieuw) {
  naWijziging = vernieuw;
  leesOpnieuw();
  // Staat de app twee keer open, dan neemt dit venster wijzigingen uit het andere over.
  window.addEventListener('storage', (e) => {
    if (e.key !== SLEUTEL && e.key !== null) return;
    leesOpnieuw();
    naWijziging();
  });
}

export const haal = () => gegevens;
export const fout = () => laadFout;

// Past een actie toe en geeft een functie terug waarmee je hem ongedaan maakt.
export function wijzig(actie) {
  if (laadFout) throw new Error('Je gegevens konden niet gelezen worden, dus er wordt niets gewijzigd.');
  const vorig = gegevens;
  const nieuw = actie(vorig);
  bewaar(nieuw);
  gegevens = nieuw;
  naWijziging();
  return () => {
    if (gegevens !== nieuw) return; // er is intussen iets anders gewijzigd
    bewaar(vorig);
    gegevens = vorig;
    naWijziging();
  };
}

// Vervangt alles door een teruggezette back-up. Mag ook als de oude gegevens onleesbaar zijn.
export function vervangAlles(nieuw) {
  bewaar(nieuw);
  gegevens = nieuw;
  laadFout = null;
  naWijziging();
}

export function wis() {
  wisAlles();
  gegevens = legeGegevens();
  laadFout = null;
  naWijziging();
}
