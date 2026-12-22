// Bouwstenen voor het scherm: elementen, iconen, invoervelden, vensters en meldingen.

import { toonGeld, naarCenten } from './geld.js';
import { isDatum, isMaand, maandPlus, toonMaand } from './datum.js';
import { leesMaand } from './importeren.js';
import { wijzig } from './winkel.js';

// el('p', { class: 'stil' }, 'tekst') maakt <p class="stil">tekst</p>.
// Tekst wordt altijd als gewone tekst geplaatst en nooit als code uitgevoerd.
export function el(naam, eigenschappen = {}, ...inhoud) {
  const element = document.createElement(naam);
  zet(element, eigenschappen);
  element.append(...inhoud.flat(Infinity).filter((x) => x !== null && x !== undefined && x !== false));
  return element;
}

export function svg(naam, eigenschappen = {}, ...inhoud) {
  const element = document.createElementNS('http://www.w3.org/2000/svg', naam);
  zet(element, eigenschappen);
  element.append(...inhoud.flat(Infinity).filter(Boolean));
  return element;
}

function zet(element, eigenschappen) {
  for (const [naam, waarde] of Object.entries(eigenschappen)) {
    if (waarde === null || waarde === undefined || waarde === false) continue;
    if (naam.startsWith('on')) element.addEventListener(naam.slice(2), waarde);
    else element.setAttribute(naam, waarde === true ? '' : waarde);
  }
}

const ICONEN = {
  overzicht: 'M4 11.5 12 5l8 6.5V19a1 1 0 0 1-1 1h-4.5v-5h-5v5H5a1 1 0 0 1-1-1z',
  uitgaven: 'M6 3.5h12v17l-3-2-3 2-3-2-3 2zM9.5 8.5h5M9.5 12.5h5',
  regelingen: 'M4 7h2M4 12h2M4 17h2M9.5 7H20M9.5 12H20M9.5 17H20',
  vooruitzicht: 'M4 20h16M7 16.5v-4M12 16.5v-8M17 16.5v-12',
  instellingen: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 5a2 2 0 1 0 0 4 2 2 0 0 0 0-4zM9 15a2 2 0 1 0 0 4 2 2 0 0 0 0-4z',
  terug: 'M14.5 5.5 8 12l6.5 6.5',
  verder: 'M9.5 5.5 16 12l-6.5 6.5',
  sluit: 'M6 6l12 12M18 6 6 18',
  vink: 'M5.5 12.5 10 17l8.5-10',
  plus: 'M12 5v14M5 12h14',
};
export function icoon(naam) {
  return svg('svg', { viewBox: '0 0 24 24', class: 'icoon', 'aria-hidden': 'true' }, svg('path', { d: ICONEN[naam] }));
}

export function knop(tekst, onclick, soort = 'gewoon', meer = {}) {
  return el('button', { type: 'button', class: `knop ${soort}`, onclick, ...meer }, tekst);
}

export function kaart(...inhoud) {
  return el('section', { class: 'kaart' }, ...inhoud);
}

// Een regel met links een naam en rechts een bedrag. Met onclick wordt het een knop.
export function regel(naam, waarde, { onclick, onder, klasse = '' } = {}) {
  return el(onclick ? 'button' : 'div', { class: `regel ${klasse}`, onclick, type: onclick ? 'button' : null },
    el('span', { class: 'regel-naam' }, naam, onder && el('small', {}, onder)),
    el('span', { class: 'bedrag' }, waarde),
    onclick && icoon('verder'));
}

export function maandkiezer(maand, kies, { max } = {}) {
  return el('div', { class: 'maandkiezer' },
    el('button', { type: 'button', id: 'maand-terug', class: 'rond', 'aria-label': 'Vorige maand', onclick: () => kies(maandPlus(maand, -1)) }, icoon('terug')),
    el('strong', { 'aria-live': 'polite' }, toonMaand(maand)),
    el('button', { type: 'button', id: 'maand-verder', class: 'rond', 'aria-label': 'Volgende maand', disabled: Boolean(max && maand >= max), onclick: () => kies(maandPlus(maand, 1)) }, icoon('verder')));
}

// ---------- Meldingen onderin ----------
let meldingTimer;
export function meld(tekst, actie, { knopTekst = 'Ongedaan maken', blijf = false } = {}) {
  const vak = document.getElementById('melding');
  clearTimeout(meldingTimer);
  const weg = () => { vak.hidden = true; vak.replaceChildren(); };
  vak.replaceChildren(el('span', {}, tekst));
  if (actie) vak.append(knop(knopTekst, () => { weg(); actie(); }, 'tekst'));
  vak.hidden = false;
  if (!blijf) meldingTimer = setTimeout(weg, actie ? 8000 : 4000);
}

// Voert een wijziging uit en meldt het resultaat, met de mogelijkheid om terug te draaien.
export function doe(actie, tekst) {
  try {
    meld(tekst, wijzig(actie));
  } catch (fout) {
    meld(`Niet gelukt: ${fout.message}`);
  }
}

// ---------- Vensters die van onderen omhoog schuiven ----------
let vensterTeller = 0;
export function openVenster(titel, ...inhoud) {
  const id = `venster-${++vensterTeller}`;
  let aangepast = false;
  const sluit = () => venster.close();
  const venster = el('dialog', { class: 'venster', 'aria-labelledby': id },
    el('div', { class: 'venster-kop' },
      el('h2', { id }, titel),
      el('button', { type: 'button', class: 'rond', 'aria-label': 'Sluiten', onclick: sluit }, icoon('sluit'))),
    el('div', { class: 'venster-inhoud' }, ...inhoud));
  venster.addEventListener('input', () => { aangepast = true; });
  // Tik naast het venster: sluiten, behalve als je al iets hebt ingevuld.
  venster.addEventListener('click', (e) => { if (e.target === venster && !aangepast) sluit(); });
  venster.addEventListener('close', () => venster.remove());
  document.body.append(venster);
  venster.showModal();
  return { venster, sluit };
}

export function bevestig({ titel, tekst, knopTekst, gevaar = false }) {
  return new Promise((klaar) => {
    let antwoord = false;
    const { venster, sluit } = openVenster(titel,
      el('p', {}, tekst),
      el('div', { class: 'knoppen' },
        knop('Annuleren', () => sluit()),
        knop(knopTekst, () => { antwoord = true; sluit(); }, gevaar ? 'gevaar' : 'hoofd')));
    venster.addEventListener('close', () => klaar(antwoord));
  });
}

// ---------- Formulieren ----------
export class Invoerfout extends Error {
  constructor(bericht, veld) {
    super(bericht);
    this.veld = veld;
  }
}

// Verbindt een formulier met een opslaan-functie en toont fouten bij het formulier zelf.
export function maakFormulier(velden, knopTekst, opslaan) {
  const foutvak = el('p', { class: 'fouttekst', role: 'alert' });
  const formulier = el('form', { novalidate: true, autocomplete: 'off' }, ...velden, foutvak,
    el('button', { type: 'submit', class: 'knop hoofd breed' }, knopTekst));
  formulier.addEventListener('submit', (e) => {
    e.preventDefault();
    foutvak.textContent = '';
    try {
      opslaan(formulier.elements);
    } catch (fout) {
      foutvak.textContent = fout.message;
      formulier.elements[fout.veld]?.focus?.();
    }
  });
  return formulier;
}

export function openFormulier({ titel, velden, knopTekst = 'Opslaan', opslaan, onder = [] }) {
  const formulier = maakFormulier(velden, knopTekst, (e) => {
    opslaan(e);
    sluit();
  });
  const { sluit } = openVenster(titel, formulier, ...onder.map((maak) => maak(() => sluit())));
  return formulier;
}

const veld = (label, invoer, hulp) =>
  el('label', { class: 'veld' }, el('span', {}, label), invoer, hulp && el('small', {}, hulp));

export const tekstveld = (name, label, value = '', hulp) =>
  veld(label, el('input', { name, value, type: 'text', maxlength: 200 }), hulp);
export const bedragveld = (name, label, centen, hulp) =>
  veld(label, el('input', { name, value: centen ? (centen / 100).toFixed(2).replace('.', ',') : '', type: 'text', inputmode: 'decimal', placeholder: '0,00', class: 'bedraginvoer' }), hulp);
export const datumveld = (name, label, value) => veld(label, el('input', { name, value, type: 'date' }));
export const maandveld = (name, label, value, hulp) =>
  veld(label, el('input', { name, value, type: 'month', placeholder: 'bijv. maart 2026' }), hulp);

export function keuzes(name, label, opties, gekozen) {
  return el('fieldset', { class: 'keuzes' }, el('legend', {}, label),
    opties.map(([value, tekst]) => el('label', {}, el('input', { type: 'radio', name, value, checked: value === gekozen }), el('span', {}, tekst))));
}

// ---------- Velden uitlezen en controleren ----------
export function leesNaam(velden, naam = 'naam') {
  const waarde = velden[naam].value.trim();
  if (!waarde) throw new Invoerfout('Vul een naam in.', naam);
  return waarde;
}

export function leesBedrag(velden, naam, { leegMag = false } = {}) {
  const invoer = velden[naam].value.trim();
  if (!invoer && leegMag) return 0;
  const centen = naarCenten(invoer);
  if (centen === null || centen < 0 || (centen === 0 && !leegMag)) {
    throw new Invoerfout('Vul een geldig bedrag in, bijvoorbeeld 12,50.', naam);
  }
  return centen;
}

export function leesDatumveld(velden, naam = 'datum') {
  if (!isDatum(velden[naam].value)) throw new Invoerfout('Kies een geldige datum.', naam);
  return velden[naam].value;
}

export function leesMaandveld(velden, naam, { leegMag = false } = {}) {
  const invoer = velden[naam].value.trim();
  if (!invoer && leegMag) return null;
  const maand = isMaand(invoer) ? invoer : leesMaand(invoer);
  if (!maand) throw new Invoerfout('Kies een geldige maand.', naam);
  return maand;
}

export { toonGeld };
