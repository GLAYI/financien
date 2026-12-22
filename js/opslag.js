// Bewaart alles in localStorage: een klein kluisje van de browser op je eigen toestel.
// Er gaat niets naar internet.

import { isDatum, isMaand, dagenTussen } from './datum.js';

export const SLEUTEL = 'financien-app';
const SLEUTEL_BESCHADIGD = 'financien-app-beschadigd';
export const VERSIE = 1;
export const CATEGORIEEN = ['Boodschappen', 'Buiten eten', 'Auto', 'Brandstof', 'Overig'];

export function legeGegevens() {
  return {
    versie: VERSIE,
    posten: [], // inkomen en vaste lasten
    regelingen: [],
    betalingen: [], // termijnen en extra aflossingen
    uitgaven: [],
    afgevinkt: {}, // per maand de id's van betaalde vaste lasten
    laatsteBackup: null,
  };
}

// Leest de bewaarde gegevens. Is er iets mis, dan gooien we een fout en wissen we niets.
export function laad(opslag = localStorage) {
  const tekst = opslag.getItem(SLEUTEL);
  if (tekst === null) return legeGegevens();
  try {
    return leesGegevens(tekst);
  } catch (fout) {
    opslag.setItem(SLEUTEL_BESCHADIGD, tekst);
    throw fout;
  }
}

export function bewaar(gegevens, opslag = localStorage) {
  controleer(gegevens);
  opslag.setItem(SLEUTEL, JSON.stringify(gegevens));
}

export function wisAlles(opslag = localStorage) {
  opslag.removeItem(SLEUTEL);
  opslag.removeItem(SLEUTEL_BESCHADIGD);
}

export function maakBackup(gegevens) {
  return JSON.stringify(gegevens, null, 2);
}

export function isLeeg(g) {
  return [g.posten, g.regelingen, g.betalingen, g.uitgaven].every((lijst) => lijst.length === 0);
}

// Herinneren als er nog nooit een back-up is gemaakt, of als de laatste ouder is dan 30 dagen.
export function backupNodig(gegevens, vandaag) {
  if (isLeeg(gegevens)) return false;
  return gegevens.laatsteBackup === null || dagenTussen(gegevens.laatsteBackup, vandaag) > 30;
}

// Leest tekst uit de opslag of uit een back-up, en controleert alles voordat we het gebruiken.
export function leesGegevens(tekst) {
  let gegevens;
  try {
    gegevens = JSON.parse(tekst);
  } catch {
    throw new Error('Dit is geen geldig gegevensbestand.');
  }
  if (gegevens?.versie > VERSIE) throw new Error('Deze gegevens komen uit een nieuwere versie van de app.');
  // Verandert de vorm van de gegevens ooit, dan zetten we oude versies hier om naar de nieuwe.
  controleer(gegevens);
  return gegevens;
}

function controleer(g) {
  const eis = (klopt, wat) => {
    if (!klopt) throw new Error(`De gegevens kloppen niet: ${wat}.`);
  };
  const tekst = (w) => typeof w === 'string';
  const centen = (w) => Number.isSafeInteger(w) && w >= 0;
  const uniekeIds = (lijst) =>
    lijst.every((x) => tekst(x?.id) && x.id) && new Set(lijst.map((x) => x.id)).size === lijst.length;
  const bedragen = (lijst) =>
    Array.isArray(lijst) &&
    lijst.every((b, i) =>
      centen(b?.centen) &&
      (b.vanaf === null ? i === 0 : isMaand(b.vanaf) && (i === 0 || (lijst[i - 1].vanaf ?? '') < b.vanaf)));

  eis(g !== null && typeof g === 'object' && g.versie === VERSIE, 'onbekende versie');
  for (const naam of ['posten', 'regelingen', 'betalingen', 'uitgaven']) {
    eis(Array.isArray(g[naam]) && uniekeIds(g[naam]), naam);
  }
  for (const p of g.posten) {
    eis(tekst(p.naam) && tekst(p.notitie) && ['inkomen', 'last'].includes(p.soort) && bedragen(p.bedragen), 'inkomen of vaste last');
  }
  for (const r of g.regelingen) {
    eis(tekst(r.naam) && tekst(r.notitie) && centen(r.totaal) && centen(r.eerderBetaald) &&
      (r.startmaand === null || isMaand(r.startmaand)) && bedragen(r.bedragen), 'regeling');
  }
  const regelingIds = new Set(g.regelingen.map((r) => r.id));
  for (const b of g.betalingen) {
    eis(regelingIds.has(b.regelingId) && isDatum(b.datum) && centen(b.centen) && tekst(b.notitie) &&
      ['termijn', 'extra'].includes(b.soort), 'betaling');
  }
  for (const u of g.uitgaven) {
    eis(isDatum(u.datum) && centen(u.centen) && tekst(u.notitie) && CATEGORIEEN.includes(u.categorie), 'uitgave');
  }
  eis(g.afgevinkt !== null && typeof g.afgevinkt === 'object' && !Array.isArray(g.afgevinkt) &&
    Object.entries(g.afgevinkt).every(([m, ids]) => isMaand(m) && Array.isArray(ids) && ids.every(tekst)), 'vinkjes');
  eis(g.laatsteBackup === null || isDatum(g.laatsteBackup), 'datum van de laatste back-up');
}
