// Scherm 3: regelingen (per schuldeiser) en vaste lasten & inkomen, in twee gescheiden delen.

import { el, kaart, knop, icoon, maandkiezer, regel, toonGeld, doe } from '../ui.js';
import { haal } from '../winkel.js';
import { lokaleDatum, maandVan, toonMaand } from '../datum.js';
import { bedragInMaand, betalingenVan, regelingDetail } from '../rekenen.js';
import { vinkLast } from '../acties.js';
import {
  nieuwePost, toonPost, regelingFormulier, toonRegelingWijzigen, betalingFormulier, toonBetalingen, boekTermijn, vraagVolledigAf,
} from '../formulieren.js';

let deel = 'regelingen';
let gekozenMaand = null;
let afgelostOpen = false;

export const toonDeel = (nieuw) => { deel = nieuw; gekozenMaand = null; };

export function regelingen(vernieuw) {
  const tab = (naam, tekst) => el('button', {
    type: 'button', id: `deel-${naam}`, 'aria-pressed': String(deel === naam), onclick: () => { toonDeel(naam); vernieuw(); },
  }, tekst);
  return [
    el('div', { class: 'schakel', role: 'group', 'aria-label': 'Onderdeel' },
      tab('regelingen', 'Regelingen'), tab('lasten', 'Lasten & inkomen')),
    ...(deel === 'regelingen' ? deelRegelingen() : deelLasten(vernieuw)),
  ];
}

// ---------- Regelingen ----------
function deelRegelingen() {
  const vandaag = lokaleDatum();
  const alle = haal().regelingen.map((r) => ({ r, d: regelingDetail(r, haal().betalingen, vandaag) }));
  const lopend = alle.filter(({ d }) => d.rest > 0);
  const klaar = alle.filter(({ d }) => d.rest === 0);
  return [
    lopend.length === 0 && kaart(el('p', { class: 'stil' }, klaar.length ? 'Al je regelingen zijn afgelost.' : 'Je hebt nog geen regelingen.')),
    ...lopend.map(({ r, d }) => regelingKaart(r, d, vandaag)),
    knop([icoon('plus'), 'Regeling toevoegen'], () => regelingFormulier(), 'gewoon breed'),
    klaar.length > 0 && el('details', { class: 'kaart', open: afgelostOpen, ontoggle: (e) => { afgelostOpen = e.target.open; } },
      el('summary', {}, `Afgelost (${klaar.length})`),
      klaar.map(({ r }) => el('div', { class: 'afgelost' },
        regel(r.naam, toonGeld(r.totaal), { onder: 'Volledig afgelost' }),
        el('div', { class: 'knoppen links' },
          knop('Betalingen', () => toonBetalingen(r.id), 'tekst'),
          knop('Wijzigen', () => toonRegelingWijzigen(r.id), 'tekst'))))),
  ];
}

function regelingKaart(r, d, vandaag) {
  const maand = maandVan(vandaag);
  const procent = Math.floor(d.deel * 100);
  const laatste = d.plan.status === 'gepland' ? d.plan.termijnen.at(-1) : null;
  const aantal = betalingenVan(haal().betalingen, r.id).length;
  const vulling = el('span', { class: 'balk-vulling' });
  vulling.style.width = `${Math.min(100, d.deel * 100)}%`;
  const feit = (naam, waarde, onder) => el('div', {}, el('dt', {}, naam), el('dd', {}, waarde, onder && el('small', {}, onder)));

  let termijnActie;
  if (d.openTermijn) {
    termijnActie = knop('Deze maand betaald', () => boekTermijn(r, d.openTermijn), 'hoofd');
  } else if (d.betaaldDezeMaand) {
    termijnActie = el('p', { class: 'gedaan' }, icoon('vink'), `Betaald in ${toonMaand(maand)}`);
  } else if (d.plan.termijnen.length) {
    termijnActie = el('p', { class: 'stil' }, `Eerste termijn in ${toonMaand(d.plan.termijnen[0].maand)}`);
  } else {
    termijnActie = knop('Afspraak invoeren', () => toonRegelingWijzigen(r.id));
  }

  return kaart(
    el('div', { class: 'kaart-kop' },
      el('h2', { class: 'naam' }, r.naam),
      d.plan.status === 'geen-afspraak' && el('span', { class: 'label' }, d.plan.termijnen.length ? 'afspraak stopt' : 'nog geen afspraak')),
    r.notitie && el('p', { class: 'stil klein' }, r.notitie),
    el('p', { class: 'stil' }, 'Nog te betalen'),
    el('p', { class: 'middel' }, toonGeld(d.rest)),
    el('span', { class: 'balk', role: 'img', 'aria-label': `${procent}% afbetaald` }, vulling),
    el('p', { class: 'stil klein' }, `${procent}% afbetaald`),
    el('dl', { class: 'feiten' },
      feit('Totaalbedrag', toonGeld(r.totaal)),
      feit('Al afbetaald', toonGeld(d.afbetaald), d.extra > 0 && `waarvan extra ${toonGeld(d.extra)}`),
      feit('Maandbedrag', d.maandbedrag ? toonGeld(d.maandbedrag) : 'Geen'),
      feit('Termijnen over', laatste ? String(d.plan.termijnen.length) : d.plan.status === 'te-lang' ? 'Meer dan 100 jaar' : 'Onbekend'),
      laatste && feit('Laatste termijn', toonMaand(laatste.maand), toonGeld(laatste.centen)),
      r.startmaand && r.startmaand > maand && feit('Start', toonMaand(r.startmaand))),
    el('div', { class: 'knoppen' }, termijnActie, knop('Extra aflossing', () => betalingFormulier(r.id, 'extra'))),
    el('div', { class: 'knoppen links' },
      knop('Volledig afgelost', () => vraagVolledigAf(r), 'tekst'),
      knop(`Betalingen (${aantal})`, () => toonBetalingen(r.id), 'tekst'),
      knop('Wijzigen', () => toonRegelingWijzigen(r.id), 'tekst')));
}

// ---------- Vaste lasten en inkomen ----------
function deelLasten(vernieuw) {
  const dezeMaand = maandVan(lokaleDatum());
  const maand = gekozenMaand ?? dezeMaand;
  const afgevinkt = new Set(haal().afgevinkt[maand] ?? []);
  const met = (soort) => haal().posten.filter((p) => p.soort === soort).map((p) => ({ p, centen: bedragInMaand(p.bedragen, maand) }));
  const lasten = met('last');
  const inkomen = met('inkomen');
  const som = (lijst) => lijst.reduce((t, x) => t + x.centen, 0);
  const open = som(lasten.filter((x) => !afgevinkt.has(x.p.id)));
  const actief = (lijst) => lijst.filter((x) => x.centen > 0);
  const inactief = [...inkomen, ...lasten].filter((x) => x.centen === 0);

  const uitleg = (p) => {
    const volgende = p.bedragen.find((b) => b.vanaf > maand && b.centen > 0);
    return volgende ? `Vanaf ${toonMaand(volgende.vanaf)}: ${toonGeld(volgende.centen)}` : 'Gestopt';
  };

  return [
    maandkiezer(maand, (m) => { gekozenMaand = m === dezeMaand ? null : m; vernieuw(); }),
    kaart(
      el('h2', {}, 'Vaste lasten'),
      el('p', { class: 'middel' }, toonGeld(som(lasten))),
      actief(lasten).length > 0 && el('p', { class: 'stil' }, open ? `Nog te betalen: ${toonGeld(open)}` : 'Alles is betaald'),
      actief(lasten).map(({ p, centen }) => el('div', { class: 'afvinkregel' },
        el('label', { class: 'vinkje' },
          el('input', {
            type: 'checkbox', id: `vink-${p.id}`, checked: afgevinkt.has(p.id), 'aria-label': `${p.naam} betaald`,
            onchange: (e) => {
              const betaald = e.target.checked;
              doe((g) => vinkLast(g, p.id, maand, betaald), betaald ? `${p.naam} betaald` : `${p.naam} niet betaald`);
            },
          })),
        regel(p.naam, toonGeld(centen), { onder: p.notitie, onclick: () => toonPost(p.id), klasse: afgevinkt.has(p.id) ? 'betaald' : '' }))),
      knop([icoon('plus'), 'Vaste last toevoegen'], () => nieuwePost('last'), 'gewoon breed')),
    kaart(
      el('h2', {}, 'Inkomen'),
      el('p', { class: 'middel' }, toonGeld(som(inkomen))),
      actief(inkomen).map(({ p, centen }) => regel(p.naam, toonGeld(centen), { onder: p.notitie, onclick: () => toonPost(p.id) })),
      knop([icoon('plus'), 'Inkomen toevoegen'], () => nieuwePost('inkomen'), 'gewoon breed')),
    inactief.length > 0 && kaart(
      el('h2', {}, `Telt niet mee in ${toonMaand(maand)}`),
      inactief.map(({ p }) => regel(p.naam, '', { onder: uitleg(p), onclick: () => toonPost(p.id) }))),
  ];
}
