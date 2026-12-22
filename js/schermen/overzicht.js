// Scherm 1: wat houd ik deze maand over?

import { el, kaart, knop, regel, toonGeld } from '../ui.js';
import { haal } from '../winkel.js';
import { isLeeg, backupNodig } from '../opslag.js';
import { lokaleDatum, maandVan, toonMaand } from '../datum.js';
import { maandOverzicht, nogTeBetalen, schuldenvrij, totaleRestschuld } from '../rekenen.js';
import { nieuwePost } from '../formulieren.js';
import { toonDeel } from './regelingen.js';
import { inSafariOpIphone } from '../offline.js';

const naar = (scherm) => () => { location.hash = scherm; };

// Uitleg bij de datum: welke schulden zitten er niet in?
export function nietMeegeteldTekst(vrij) {
  if (!vrij.nietMeegeteld.length) return null;
  const namen = vrij.nietMeegeteld.map((r) => r.naam).join(', ');
  return `Niet meegeteld: ${namen} (nog geen afspraak waarmee de schuld helemaal wordt afgelost).`;
}

export function vrijTekst(vrij) {
  if (vrij.allesAfgelost) return 'Geen schulden';
  return vrij.maand ? toonMaand(vrij.maand) : 'Nog onbekend';
}

export function overzicht() {
  const g = haal();
  if (isLeeg(g)) {
    return [inSafariOpIphone() && kaart(
      el('h2', {}, 'Eerst op je beginscherm'),
      el('p', {}, 'Tik in Safari op Deel en kies "Zet op beginscherm". Open de app daarna vanaf je beginscherm en importeer daar je gegevens. Safari en de app op je beginscherm delen geen gegevens.')),
    kaart(
      el('h2', {}, 'Welkom'),
      el('p', {}, 'Importeer je Excel-bestand, of vul alles zelf in. Je gegevens blijven op dit toestel.'),
      el('div', { class: 'knoppen' },
        knop('Excel importeren', naar('instellingen'), 'hoofd'),
        knop('Zelf beginnen', () => nieuwePost('inkomen'))))];
  }

  const vandaag = lokaleDatum();
  const maand = maandOverzicht(g, maandVan(vandaag), vandaag);
  const open = nogTeBetalen(g, vandaag);
  const vrij = schuldenvrij(g, vandaag);
  const naarDeel = (deel) => () => { toonDeel(deel); location.hash = 'regelingen'; };

  return [
    backupNodig(g, vandaag) && el('button', { type: 'button', class: 'herinnering', onclick: naar('instellingen') },
      g.laatsteBackup ? 'Je laatste back-up is ouder dan 30 dagen. Maak een nieuwe.' : 'Je hebt nog geen back-up. Maak er een.'),
    el('section', { class: 'held' },
      el('p', {}, `Over in ${toonMaand(maand.maand)}`),
      el('p', { class: `groot ${maand.over < 0 ? 'tekort' : ''}` }, toonGeld(maand.over)),
      maand.over < 0 && el('p', { class: 'tekort' }, 'Je komt deze maand tekort.')),
    kaart(
      el('h2', {}, 'Opbouw'),
      regel('Inkomen', toonGeld(maand.inkomen), { onclick: naarDeel('lasten') }),
      regel('Vaste lasten', `− ${toonGeld(maand.lasten)}`, { onclick: naarDeel('lasten') }),
      regel('Regelingen', `− ${toonGeld(maand.regelingen)}`, { onclick: naarDeel('regelingen') })),
    kaart(
      el('h2', {}, 'Nog te betalen deze maand'),
      open.totaal === 0
        ? el('p', { class: 'stil' }, 'Alles is betaald.')
        : [
          el('p', { class: 'middel' }, toonGeld(open.totaal)),
          regel('Vaste lasten', toonGeld(open.lasten), { onclick: naarDeel('lasten') }),
          regel('Regelingen', toonGeld(open.termijnen), { onclick: naarDeel('regelingen') }),
        ]),
    kaart(
      el('div', { class: 'duo' },
        el('div', {}, el('h2', {}, 'Totale restschuld'), el('p', { class: 'middel' }, toonGeld(totaleRestschuld(g)))),
        el('div', {}, el('h2', {}, 'Schuldenvrij'), el('p', { class: 'middel' }, vrijTekst(vrij)))),
      nietMeegeteldTekst(vrij) && el('p', { class: 'stil klein' }, nietMeegeteldTekst(vrij))),
  ];
}
