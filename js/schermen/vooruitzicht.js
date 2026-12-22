// Scherm 4: per maand wat je overhoudt, tot je schuldenvrij bent.

import { el, svg, icoon, kaart, regel, toonGeld } from '../ui.js';
import { haal } from '../winkel.js';
import { isLeeg } from '../opslag.js';
import { lokaleDatum, maandPlus, toonMaand, toonMaandKort } from '../datum.js';
import { perJaar, schuldenvrij, vooruitzicht as bereken } from '../rekenen.js';
import { nietMeegeteldTekst, vrijTekst } from './overzicht.js';

const openJaren = new Map(); // onthoudt welke jaren zijn uitgeklapt
const rond = new Intl.NumberFormat('nl-NL', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 });

export function vooruitzicht() {
  const g = haal();
  if (isLeeg(g)) return [kaart(el('p', { class: 'stil' }, 'Voeg eerst je inkomen, lasten of regelingen toe.'))];
  const vandaag = lokaleDatum();
  const maanden = bereken(g, vandaag);
  const vrij = schuldenvrij(g, vandaag);
  const aflopend = maanden.flatMap((m) => m.afgelopen.map((a) => ({ ...a, maand: m.maand })));

  return [
    kaart(
      el('h2', {}, 'Schuldenvrij'),
      el('p', { class: 'middel' }, vrijTekst(vrij)),
      nietMeegeteldTekst(vrij) && el('p', { class: 'stil klein' }, nietMeegeteldTekst(vrij)),
      !vrij.maand && el('p', { class: 'stil klein' }, 'Er is geen einddatum, dus je ziet de komende 12 maanden.')),
    kaart(el('h2', {}, 'Over per maand'), grafiek(maanden)),
    aflopend.length > 0 && kaart(
      el('h2', {}, 'Regelingen die aflopen'),
      aflopend.map((a) => regel(a.naam, `+ ${toonGeld(a.ruimte)}`, {
        onder: `Laatste termijn ${toonMaand(a.maand)}. Ruimte per maand vanaf ${toonMaand(maandPlus(a.maand, 1))}.`,
      }))),
    ...perJaar(maanden).map((j, i) => el('details', {
      class: 'kaart', open: openJaren.get(j.jaar) ?? i === 0, ontoggle: (e) => openJaren.set(j.jaar, e.target.open),
    },
    el('summary', {},
      el('span', { class: 'regel-naam' }, j.jaar, el('small', {}, `${j.maanden.length} ${j.maanden.length === 1 ? 'maand' : 'maanden'}, gemiddeld ${toonGeld(j.gemiddeld)}`)),
      el('span', { class: `bedrag ${j.totaal < 0 ? 'tekort' : ''}` }, toonGeld(j.totaal))),
    j.maanden.map((m) => regel(toonMaand(m.maand), toonGeld(m.over), {
      klasse: m.over < 0 ? 'tekort' : '',
      onder: m.afgelopen.map((a) => `${a.naam} loopt af: daarna + ${toonGeld(a.ruimte)} per maand`).join('. '),
    })))),
  ];
}

// Mooie ronde stappen voor de lijnen in de grafiek, bijvoorbeeld 0, 500, 1000.
function schaal(min, max) {
  const ruw = (max - min || 100) / 4;
  const macht = 10 ** Math.floor(Math.log10(ruw));
  const stap = [1, 2, 5, 10].map((f) => f * macht).find((s) => s >= ruw);
  const [onder, boven] = [Math.floor(min / stap), Math.max(Math.ceil(max / stap), Math.floor(min / stap) + 1)];
  return Array.from({ length: boven - onder + 1 }, (_, i) => (onder + i) * stap);
}

function grafiek(maanden) {
  const HOOG = 190, BOVEN = 18, ONDER = 24, AS = 58;
  const beschikbaar = Math.min(window.innerWidth, 640) - 2 * 16 - 2 * 20 - AS;
  const breed = Math.max(beschikbaar, maanden.length * 14);
  const stap = breed / maanden.length;
  const staaf = Math.min(24, stap - 3);
  const waarden = maanden.map((m) => m.over / 100);
  const lijnen = schaal(Math.min(0, ...waarden), Math.max(0, ...waarden));
  const [laag, hoog] = [lijnen[0], lijnen.at(-1)];
  const y = (w) => BOVEN + ((hoog - w) / (hoog - laag)) * (HOOG - BOVEN - ONDER);

  // Staaf met alleen aan het uiteinde ronde hoeken; de kant van de nullijn blijft recht.
  const vorm = (i, w) => {
    const x = i * stap + (stap - staaf) / 2;
    const [nul, eind] = [y(0), y(w)];
    const r = Math.min(4, staaf / 2, Math.abs(nul - eind)) * (w < 0 ? -1 : 1);
    const a = Math.abs(r);
    return `M${x} ${nul}V${eind + r}Q${x} ${eind} ${x + a} ${eind}H${x + staaf - a}Q${x + staaf} ${eind} ${x + staaf} ${eind + r}V${nul}Z`;
  };
  const staven = maanden.map((m, i) => svg('path', { d: vorm(i, waarden[i]), class: `staaf ${m.over < 0 ? 'onder-nul' : ''}` }));

  // Onder de as: maandnamen bij een korte periode, anders alleen jaartallen.
  const kort = stap >= 26;
  const namen = maanden.map((m, i) => {
    const januari = m.maand.endsWith('-01');
    const tekst = kort ? toonMaandKort(m.maand) : januari || (i === 0 && maandPlus(m.maand, 3).slice(0, 4) === m.maand.slice(0, 4)) ? m.maand.slice(0, 4) : '';
    return tekst && svg('text', { x: kort ? (i + 0.5) * stap : i * stap + 2, y: HOOG - 6, 'text-anchor': kort ? 'middle' : 'start' }, tekst);
  });
  const punten = maanden.map((m, i) => m.afgelopen.length > 0 && svg('circle', { cx: (i + 0.5) * stap, cy: 7, r: 4, class: 'aflooppunt' }));

  const plaatje = svg('svg', { width: breed, height: HOOG, class: 'grafiek', role: 'img', 'aria-label': 'Staafgrafiek van wat je per maand overhoudt. Alle bedragen staan per jaar onder de grafiek.' },
    lijnen.map((w) => svg('line', { x1: 0, x2: breed, y1: y(w), y2: y(w), class: w === 0 ? 'nullijn' : 'hulplijn' })),
    staven, punten, namen);
  const as = svg('svg', { width: AS, height: HOOG, class: 'grafiek', 'aria-hidden': 'true' },
    lijnen.map((w) => svg('text', { x: AS - 8, y: y(w) + 4, 'text-anchor': 'end' }, rond.format(w))));
  const schuif = el('div', { class: 'schuif' }, plaatje);

  // Uitlezen: tik op een staaf, of blader met de pijlen.
  const lees = el('div', { class: 'uitlezing', 'aria-live': 'polite' });
  const terug = el('button', { type: 'button', class: 'rond', 'aria-label': 'Vorige maand', onclick: () => kies(gekozen - 1, true) }, icoon('terug'));
  const verder = el('button', { type: 'button', class: 'rond', 'aria-label': 'Volgende maand', onclick: () => kies(gekozen + 1, true) }, icoon('verder'));
  let gekozen = 0;
  function kies(i, schuifMee = false) {
    gekozen = Math.max(0, Math.min(maanden.length - 1, i));
    const m = maanden[gekozen];
    staven.forEach((s, n) => s.classList.toggle('gekozen', n === gekozen));
    lees.replaceChildren(
      el('span', {}, toonMaand(m.maand)),
      el('strong', { class: m.over < 0 ? 'tekort' : '' }, toonGeld(m.over)),
      el('small', {}, m.afgelopen.length ? `${m.afgelopen.map((a) => a.naam).join(', ')} loopt af` : m.over < 0 ? 'Onder nul' : ''));
    terug.disabled = gekozen === 0;
    verder.disabled = gekozen === maanden.length - 1;
    if (schuifMee) schuif.scrollLeft = (gekozen + 0.5) * stap - schuif.clientWidth / 2;
  }
  const bijPunt = (e) => kies(Math.floor((e.clientX - plaatje.getBoundingClientRect().left) / stap));
  plaatje.addEventListener('click', bijPunt);
  plaatje.addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse') bijPunt(e); });
  kies(0);

  return [
    el('div', { class: 'uitleesbalk' }, terug, lees, verder),
    el('div', { class: 'grafiekvak' }, as, schuif),
    maanden.some((m) => m.afgelopen.length) && el('p', { class: 'stil klein legenda' }, el('span', { class: 'punt', 'aria-hidden': 'true' }), 'Regeling loopt af'),
  ];
}
