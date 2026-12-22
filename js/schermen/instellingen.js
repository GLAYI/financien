// Scherm 5: import, back-up en alles wissen.

import { el, kaart, knop, meld, openVenster, bevestig } from '../ui.js';
import { haal, fout, wijzig, vervangAlles, wis } from '../winkel.js';
import { isLeeg, maakBackup, leesGegevens } from '../opslag.js';
import { lokaleDatum, toonDatum } from '../datum.js';
import { leesWerkmap } from '../importeren.js';
import { pasImportToe } from '../acties.js';

const tel = (aantal, een, meer) => `${aantal} ${aantal === 1 ? een : meer}`;

// Een knop die het venster van de telefoon opent om een bestand te kiezen.
function bestandKnop(tekst, accept, verwerk, soort) {
  const invoer = el('input', {
    type: 'file', accept, hidden: true,
    onchange: async () => {
      const bestand = invoer.files[0];
      invoer.value = '';
      if (!bestand) return;
      try {
        await verwerk(bestand);
      } catch (f) {
        openVenster('Dat lukte niet', el('p', {}, f.message), el('p', { class: 'stil' }, 'Er is niets gewijzigd.'));
      }
    },
  });
  return [invoer, knop(tekst, () => invoer.click(), soort)];
}

export async function exporteerBackup() {
  const vandaag = lokaleDatum();
  const metDatum = (g) => ({ ...g, laatsteBackup: vandaag });
  const naam = `financien-back-up-${vandaag}.json`;
  const bestand = new File([maakBackup(metDatum(haal()))], naam, { type: 'application/json' });
  // Op de iPhone opent het deelmenu, waarin je "Bewaar in Bestanden" kiest. Op de computer wordt het een download.
  const telefoon = matchMedia('(pointer: coarse)').matches;
  try {
    if (telefoon && navigator.canShare?.({ files: [bestand] })) {
      await navigator.share({ files: [bestand] });
    } else {
      const url = URL.createObjectURL(bestand);
      el('a', { href: url, download: naam }).click();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    }
    wijzig(metDatum);
    meld('Back-up gemaakt');
  } catch (f) {
    meld(f.name === 'AbortError' ? 'Back-up geannuleerd' : `Back-up mislukt: ${f.message}`);
  }
}

async function importeer(bestand) {
  const gelezen = leesWerkmap(await bestand.arrayBuffer());
  const { posten, regelingen, betalingen, meldingen } = gelezen;
  const bestaand = !isLeeg(haal());
  const { sluit } = openVenster('Klopt dit?',
    el('p', {}, `Gevonden: ${tel(posten.length, 'inkomen of vaste last', 'inkomsten en vaste lasten')}, ${tel(regelingen.length, 'regeling', 'regelingen')} en ${tel(betalingen.length, 'betaling', 'betalingen')}.`),
    meldingen.length > 0 && el('div', { class: 'blok' }, el('h3', {}, 'Let op'), el('ul', {}, meldingen.map((m) => el('li', {}, m)))),
    bestaand && el('div', { class: 'blok' },
      el('p', {}, 'Dit vervangt je inkomen, vaste lasten, regelingen en alle betalingen, ook extra aflossingen en bedragen die je in de app hebt gewijzigd. Je losse uitgaven blijven staan.'),
      knop('Eerst een back-up maken', exporteerBackup, 'gewoon breed')),
    el('div', { class: 'knoppen' },
      knop('Annuleren', () => sluit()),
      knop(bestaand ? 'Vervangen' : 'Importeren', () => {
        try {
          const ongedaan = wijzig((g) => pasImportToe(g, gelezen));
          sluit();
          location.hash = 'overzicht';
          meld('Import gelukt', ongedaan);
        } catch (f) {
          meld(`Import mislukt: ${f.message}`);
        }
      }, 'hoofd')));
}

async function zetTerug(bestand) {
  const nieuw = leesGegevens(await bestand.text());
  const zeker = await bevestig({
    titel: 'Back-up terugzetten?',
    tekst: `${nieuw.laatsteBackup ? `Back-up van ${toonDatum(nieuw.laatsteBackup)}, met` : 'Deze back-up bevat'} ${tel(nieuw.regelingen.length, 'regeling', 'regelingen')}, ${tel(nieuw.betalingen.length, 'betaling', 'betalingen')} en ${tel(nieuw.uitgaven.length, 'uitgave', 'uitgaven')}. Dit vervangt alles wat nu in de app staat, ook je losse uitgaven.`,
    knopTekst: 'Terugzetten',
  });
  if (!zeker) return;
  vervangAlles(nieuw);
  meld('Back-up teruggezet');
}

async function wisNaVraag() {
  const zeker = await bevestig({
    titel: 'Alles wissen?',
    tekst: 'Al je gegevens verdwijnen van dit toestel, ook je losse uitgaven. Dit kan niet ongedaan worden gemaakt. Zonder back-up ben je alles kwijt.',
    knopTekst: 'Alles wissen', gevaar: true,
  });
  if (!zeker) return;
  wis();
  meld('Alles is gewist');
}

const terugzetKnop = () => bestandKnop('Back-up terugzetten', '.json,application/json', zetTerug);
const wisKaart = () => kaart(
  el('h2', {}, 'Alles wissen'),
  el('p', { class: 'stil' }, 'Verwijdert alle gegevens van dit toestel.'),
  knop('Alles wissen', wisNaVraag, 'gewoon gevaar-tekst breed'));

export function instellingen() {
  const { laatsteBackup } = haal();
  return [
    kaart(
      el('h2', {}, 'Excel importeren'),
      el('p', { class: 'stil' }, 'Je ziet eerst wat er gevonden is. Er verandert pas iets als je bevestigt.'),
      bestandKnop('Kies een .xlsx-bestand', '.xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', importeer, 'hoofd breed')),
    kaart(
      el('h2', {}, 'Back-up'),
      el('p', { class: 'stil' }, laatsteBackup ? `Laatste back-up: ${toonDatum(laatsteBackup)}.` : 'Je hebt nog geen back-up gemaakt.'),
      el('p', { class: 'stil klein' }, 'De back-up is niet versleuteld. Bewaar hem op een plek waar alleen jij bij kunt.'),
      el('div', { class: 'knoppen' }, knop('Back-up maken', exporteerBackup, 'hoofd', { disabled: isLeeg(haal()) }), terugzetKnop())),
    wisKaart(),
  ];
}

// Dit scherm verschijnt als de bewaarde gegevens niet leesbaar zijn.
export function herstel() {
  return [
    kaart(
      el('h2', {}, 'Je gegevens konden niet gelezen worden'),
      el('p', {}, fout().message),
      el('p', { class: 'stil' }, 'Er is niets gewist. Zet een back-up terug om verder te gaan.'),
      terugzetKnop()),
    wisKaart(),
  ];
}
