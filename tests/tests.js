// Automatische tests. Alle namen en bedragen zijn verzonnen.
// De tests gebruiken een nep-opslag en komen dus nooit aan je echte gegevens.

import { toonGeld, naarCenten } from '../js/geld.js';
import { lokaleDatum, maandPlus, toonMaand, isDatum } from '../js/datum.js';
import {
  bedragInMaand, restschuld, totaleRestschuld, planRegeling, maandOverzicht,
  nogTeBetalen, schuldenvrij, vooruitzicht, uitgavenInMaand, regelingDetail, perJaar,
} from '../js/rekenen.js';
import {
  nieuwBedragVanaf, corrigeerBedrag, stoptVanaf, controleerBetaling, bewaarBetaling,
  verwijderBetaling, losVolledigAf, verwijderRegeling, pasImportToe,
  verwijderBedrag, bewaarItem, verwijderItem, vinkLast,
} from '../js/acties.js';
import { legeGegevens, laad, bewaar, maakBackup, leesGegevens, backupNodig, wisAlles } from '../js/opslag.js';
import { leesWerkmap, leesDatum, leesMaand } from '../js/importeren.js';

// ---------- Mini-testprogramma ----------
const resultaten = [];
function test(naam, functie) {
  try {
    functie();
    resultaten.push({ naam, ok: true });
  } catch (fout) {
    resultaten.push({ naam, ok: false, fout: fout.message });
  }
}
function gelijk(echt, verwacht) {
  const [a, b] = [JSON.stringify(echt), JSON.stringify(verwacht)];
  if (a !== b) throw new Error(`verwacht ${b}, maar kreeg ${a}`);
}
function geeftFout(functie, stukje) {
  try {
    functie();
  } catch (fout) {
    if (fout.message.includes(stukje)) return;
    throw new Error(`andere fout dan verwacht: ${fout.message}`);
  }
  throw new Error('er kwam geen fout');
}

// ---------- Hulpjes met verzonnen gegevens ----------
const VANDAAG = '2026-03-10';
const MAAND = '2026-03';
const post = (id, soort, euro, vanaf = null) =>
  ({ id, naam: id, soort, notitie: '', bedragen: [{ vanaf, centen: euro * 100 }] });
const regeling = (id, totaal, maandbedrag, extra = {}) => ({
  id, naam: id, notitie: '', totaal: totaal * 100, eerderBetaald: 0, startmaand: null,
  bedragen: maandbedrag ? [{ vanaf: null, centen: maandbedrag * 100 }] : [], ...extra,
});
let teller = 0;
const betaling = (regelingId, datum, euro, soort = 'termijn') =>
  ({ id: `b${++teller}`, regelingId, datum, centen: euro * 100, soort, notitie: '' });
const metGegevens = (delen) => ({ ...legeGegevens(), ...delen });
const over = (g) => maandOverzicht(g, MAAND, VANDAAG).over;
const plan = (g, i = 0) => planRegeling(g.regelingen[i], g.betalingen, VANDAAG);

// ---------- Geld en datums ----------
test('Bedragen tonen als € 1.234,56', () => gelijk(toonGeld(123456).replace(/\s/g, ' '), '€ 1.234,56'));
test('Bedragen lezen zonder afrondingsfouten', () => {
  gelijk([19.99, 1.005, 0.1 + 0.2, 4.35].map(naarCenten), [1999, 101, 30, 435]);
  gelijk(['€ 1.234,56', '1234,5', '1.234', '12.50', '1,234.56'].map(naarCenten), [123456, 123450, 123400, 1250, 123456]);
});
test('Onduidelijke bedragen worden geweigerd', () =>
  gelijk(['', 'abc', '1,234', '12,345,6', null, NaN].map(naarCenten), [null, null, null, null, null, null]));
test('Lokale datum, ook vlak na en voor middernacht', () => {
  gelijk(lokaleDatum(new Date(2026, 0, 1, 0, 5)), '2026-01-01');
  gelijk(lokaleDatum(new Date(2026, 11, 31, 23, 55)), '2026-12-31');
});
test('Maanden tellen over de jaarwisseling', () => {
  gelijk([maandPlus('2026-12', 1), maandPlus('2026-01', -1), maandPlus('2026-03', 24)], ['2027-01', '2025-12', '2028-03']);
  gelijk(toonMaand('2026-03'), 'maart 2026');
});
test('Datums die niet bestaan worden geweigerd', () =>
  gelijk(['2026-02-30', '2028-02-29', '2026-13-01'].map(isDatum), [false, true, false]));

// ---------- Over deze maand ----------
const basis = () => metGegevens({
  posten: [post('Salaris', 'inkomen', 2000), post('Huur', 'last', 900)],
  regelingen: [regeling('Lening', 3000, 300)],
});
test('Over = inkomen - vaste lasten - regelingen', () => gelijk(over(basis()), 80000));
test('Losse uitgaven veranderen "over" en het vooruitzicht niet', () => {
  const g = basis();
  const met = { ...g, uitgaven: [{ id: 'u', datum: VANDAAG, centen: 50000, categorie: 'Auto', notitie: '' }] };
  gelijk(over(met), 80000);
  gelijk(vooruitzicht(met, VANDAAG), vooruitzicht(g, VANDAAG));
});
test('"Vanaf" telt mee vanaf die maand', () => {
  const g = metGegevens({ posten: [post('Bijbaan', 'inkomen', 100, '2026-04')] });
  gelijk(['2026-03', '2026-04', '2026-05'].map((m) => maandOverzicht(g, m, VANDAAG).over), [0, 10000, 10000]);
});
test('Betaalde termijn telt niet dubbel', () => {
  const g = basis();
  const betaald = bewaarBetaling(g, betaling('Lening', VANDAAG, 300));
  const m = maandOverzicht(betaald, MAAND, VANDAAG);
  gelijk([m.termijnenBetaald, m.termijnenOpen, m.over], [30000, 0, 80000]);
});
test('Afvinken van een vaste last verandert alleen "nog te betalen"', () => {
  const g = basis();
  const vink = { ...g, afgevinkt: { [MAAND]: ['Huur'] } };
  gelijk([nogTeBetalen(g, VANDAAG).totaal, nogTeBetalen(vink, VANDAAG).totaal], [120000, 30000]);
  gelijk(over(vink), over(g));
});

// ---------- Regelingen ----------
test('Restschuld € 800 met € 100 per maand geeft 8 termijnen', () => {
  const p = planRegeling(regeling('A', 1000, 100, { eerderBetaald: 20000 }), [], VANDAAG);
  gelijk([p.termijnen.length, p.termijnen[0].maand, p.termijnen.at(-1).maand], [8, '2026-03', '2026-10']);
});
test('Restschuld wordt nooit negatief', () =>
  gelijk(restschuld(regeling('A', 100, 10, { eerderBetaald: 15000 }), []), 0));
test('Termijnen over wordt naar boven afgerond, met een kleine laatste termijn', () => {
  const p = planRegeling(regeling('A', 250, 100), [], VANDAAG);
  gelijk(p.termijnen.map((t) => t.centen), [10000, 10000, 5000]);
});
test('Na betaling deze maand is de volgende termijn volgende maand', () =>
  gelijk(planRegeling(regeling('A', 300, 100), [betaling('A', VANDAAG, 100)], VANDAAG).termijnen[0].maand, '2026-04'));
test('Nooit een termijn vóór de startmaand', () => {
  const r = regeling('A', 200, 100, { startmaand: '2026-12' });
  gelijk(planRegeling(r, [], VANDAAG).termijnen.map((t) => t.maand), ['2026-12', '2027-01']);
  gelijk(planRegeling({ ...r, startmaand: '2025-01' }, [], VANDAAG).termijnen[0].maand, '2026-03');
});
test('Vooruit geboekte termijn telt in die maand niet dubbel', () => {
  const g = metGegevens({ regelingen: [regeling('A', 300, 100)], betalingen: [betaling('A', '2026-04-01', 100)] });
  gelijk(['2026-03', '2026-04', '2026-05', '2026-06'].map((m) => maandOverzicht(g, m, VANDAAG).regelingen), [10000, 10000, 10000, 0]);
});
test('Schuld zonder maandbedrag: wel in restschuld, niet in prognose', () => {
  const g = metGegevens({ regelingen: [regeling('A', 200, 100), regeling('B', 500, 0)] });
  gelijk(totaleRestschuld(g), 70000);
  gelijk(plan(g, 1), { termijnen: [], status: 'geen-afspraak' });
  const vrij = schuldenvrij(g, VANDAAG);
  gelijk([vrij.maand, vrij.nietMeegeteld.map((r) => r.naam), vrij.allesAfgelost], ['2026-04', ['B'], false]);
});
test('Heel laag maandbedrag loopt niet vast en telt niet als schuldenvrij', () => {
  const g = metGegevens({ regelingen: [{ ...regeling('A', 100000, 0), bedragen: [{ vanaf: null, centen: 1 }] }] });
  gelijk([plan(g).status, schuldenvrij(g, VANDAAG).maand], ['te-lang', null]);
});
test('Alles afgelost wordt herkend', () => gelijk(schuldenvrij(legeGegevens(), VANDAAG).allesAfgelost, true));

// ---------- Extra aflossen ----------
test('Extra aflossing: 8 termijnen worden er 6, over blijft gelijk', () => {
  const g = metGegevens({
    posten: [post('Salaris', 'inkomen', 2000)],
    regelingen: [regeling('A', 1000, 100, { eerderBetaald: 20000 })],
  });
  const na = bewaarBetaling(g, betaling('A', VANDAAG, 250, 'extra'));
  gelijk([plan(na).termijnen.length, plan(na).termijnen.at(-1)], [6, { maand: '2026-08', centen: 5000 }]);
  gelijk(schuldenvrij(na, VANDAAG).maand, '2026-08');
  gelijk([over(g), over(na)], [190000, 190000]);
  gelijk(na.regelingen[0].totaal, 100000);
});
test('Extra aflossing verlaagt die schuld én de totale restschuld met precies dat bedrag', () => {
  const g = metGegevens({ regelingen: [regeling('A', 1000, 100), regeling('B', 500, 50)] });
  const na = bewaarBetaling(g, betaling('A', VANDAAG, 250, 'extra'));
  gelijk(na.regelingen.map((r) => restschuld(r, na.betalingen)), [75000, 50000]);
  gelijk(totaleRestschuld(g) - totaleRestschuld(na), 25000);
});
test('Is de restschuld lager dan de termijn, dan wordt de termijn kleiner', () => {
  const g = metGegevens({ regelingen: [regeling('A', 120, 100)] });
  const na = bewaarBetaling(g, betaling('A', VANDAAG, 80, 'extra'));
  gelijk(plan(na).termijnen, [{ maand: MAAND, centen: 4000 }]);
  gelijk(over(na) - over(g), 6000);
});
test('Termijn én extra aflossing in één maand', () => {
  let g = basis();
  g = bewaarBetaling(g, betaling('Lening', VANDAAG, 300));
  g = bewaarBetaling(g, betaling('Lening', VANDAAG, 500, 'extra'));
  gelijk([over(g), restschuld(g.regelingen[0], g.betalingen)], [80000, 220000]);
});
test('Volledig afgelost, en weer teruggedraaid', () => {
  const g = basis();
  const na = losVolledigAf(g, 'Lening', VANDAAG);
  gelijk([totaleRestschuld(na), plan(na).status, na.betalingen[0].soort], [0, 'afgelost', 'extra']);
  gelijk(verwijderBetaling(na, na.betalingen[0].id), g);
});
test('Te hoog, nul of negatief bedrag wordt niet opgeslagen', () => {
  const g = basis();
  gelijk(controleerBetaling(g, betaling('Lening', VANDAAG, 3001, 'extra')), { ok: false, reden: 'hoger-dan-restschuld', rest: 300000 });
  gelijk(controleerBetaling(g, betaling('Lening', VANDAAG, 3000, 'extra')).ok, true);
  geeftFout(() => bewaarBetaling(g, betaling('Lening', VANDAAG, 3001, 'extra')), 'hoger-dan-restschuld');
  geeftFout(() => bewaarBetaling(g, betaling('Lening', VANDAAG, 0)), 'ongeldig-bedrag');
  geeftFout(() => bewaarBetaling(g, betaling('Lening', VANDAAG, -5)), 'ongeldig-bedrag');
});
test('Een betaling wijzigen telt de oude versie niet mee', () => {
  const eerste = betaling('Lening', VANDAAG, 2000, 'extra');
  const g = bewaarBetaling(basis(), eerste);
  const na = bewaarBetaling(g, { ...eerste, centen: 250000 });
  gelijk([na.betalingen.length, totaleRestschuld(na)], [1, 50000]);
});

// ---------- Bedragen wijzigen ----------
test('Nieuw bedrag vanaf maart: februari blijft oud', () => {
  const b = nieuwBedragVanaf([{ vanaf: null, centen: 80000 }], '2026-03', 85000);
  gelijk(['2026-02', '2026-03', '2026-04'].map((m) => bedragInMaand(b, m)), [80000, 85000, 85000]);
});
test('Typefout corrigeren maakt geen extra bedragwijziging', () => {
  const b = corrigeerBedrag([{ vanaf: null, centen: 80000 }, { vanaf: '2026-03', centen: 58000 }], '2026-03', 85000);
  gelijk(b, [{ vanaf: null, centen: 80000 }, { vanaf: '2026-03', centen: 85000 }]);
});
test('Stoppen vanaf een maand laat eerdere maanden kloppen', () => {
  const b = stoptVanaf([{ vanaf: null, centen: 5000 }, { vanaf: '2026-08', centen: 6000 }], '2026-05');
  gelijk(['2026-04', '2026-05', '2026-09'].map((m) => bedragInMaand(b, m)), [5000, 0, 0]);
});
test('Nieuw maandbedrag van een regeling werkt door in de termijnen', () => {
  const r = { ...regeling('A', 500, 100), bedragen: nieuwBedragVanaf([{ vanaf: null, centen: 10000 }], '2026-05', 20000) };
  gelijk(planRegeling(r, [], VANDAAG).termijnen.map((t) => t.centen), [10000, 10000, 20000, 10000]);
});
test('Betaalpauze: daarna lopen de termijnen door', () => {
  const r = { ...regeling('A', 200, 0), bedragen: [{ vanaf: null, centen: 10000 }, { vanaf: '2026-04', centen: 0 }, { vanaf: '2026-06', centen: 10000 }] };
  gelijk(planRegeling(r, [], VANDAAG).termijnen.map((t) => t.maand), ['2026-03', '2026-06']);
});
test('Regeling verwijderen neemt de betalingen mee', () => {
  const g = verwijderRegeling(bewaarBetaling(basis(), betaling('Lening', VANDAAG, 300)), 'Lening');
  gelijk([g.regelingen.length, g.betalingen.length], [0, 0]);
});

// ---------- Vooruitzicht en uitgaven ----------
test('Vooruitzicht loopt tot de schuldenvrije maand en toont vrijgekomen ruimte', () => {
  const g = metGegevens({
    posten: [post('Salaris', 'inkomen', 1000)],
    regelingen: [regeling('A', 200, 100), regeling('B', 750, 250)],
  });
  const v = vooruitzicht(g, VANDAAG);
  gelijk(v.map((m) => [m.maand, m.over]), [['2026-03', 65000], ['2026-04', 65000], ['2026-05', 75000]]);
  gelijk(v.map((m) => m.afgelopen.map((a) => [a.naam, a.ruimte])), [[], [['A', 10000]], [['B', 25000]]]);
  gelijk(v[0].over, over(g));
});
test('Zonder schuldenvrije maand toont het vooruitzicht 12 maanden', () =>
  gelijk(vooruitzicht(legeGegevens(), VANDAAG).length, 12));
test('Uitgaven per maand en categorie', () => {
  const u = (datum, categorie, centen) => ({ datum, categorie, centen });
  gelijk(uitgavenInMaand([u('2026-03-01', 'Auto', 100), u('2026-03-31', 'Auto', 50), u('2026-03-05', 'Overig', 25), u('2026-02-28', 'Auto', 999)], MAAND),
    { totaal: 175, perCategorie: { Auto: 150, Overig: 25 } });
});

// ---------- Opslag en back-up ----------
const nepOpslag = (begin = {}) => {
  const inhoud = { ...begin };
  return { inhoud, getItem: (k) => inhoud[k] ?? null, setItem: (k, v) => { inhoud[k] = String(v); } };
};
const vol = () => {
  const g = bewaarBetaling(basis(), betaling('Lening', VANDAAG, 200, 'extra'));
  return { ...g, afgevinkt: { [MAAND]: ['Huur'] }, uitgaven: [{ id: 'u1', datum: VANDAAG, centen: 1250, categorie: 'Boodschappen', notitie: 'test' }] };
};
test('Bewaren en weer laden geeft precies hetzelfde', () => {
  const opslag = nepOpslag();
  gelijk(laad(opslag), legeGegevens());
  bewaar(vol(), opslag);
  gelijk(laad(opslag).uitgaven, vol().uitgaven);
});
test('Back-up maken en terugzetten geeft precies hetzelfde', () => {
  const g = vol();
  gelijk(leesGegevens(maakBackup(g)), g);
});
test('Kapotte gegevens worden niet gewist, maar apart bewaard', () => {
  const opslag = nepOpslag({ 'financien-app': '{kapot' });
  geeftFout(() => laad(opslag), 'geen geldig');
  gelijk(opslag.inhoud, { 'financien-app': '{kapot', 'financien-app-beschadigd': '{kapot' });
});
test('Verkeerde of nieuwere back-ups worden geweigerd', () => {
  geeftFout(() => leesGegevens('null'), 'kloppen niet');
  geeftFout(() => leesGegevens('{"versie":99}'), 'nieuwere versie');
  const g = vol();
  geeftFout(() => leesGegevens(JSON.stringify({ ...g, betalingen: [{ ...g.betalingen[0], centen: 1.5 }] })), 'betaling');
  geeftFout(() => leesGegevens(JSON.stringify({ ...g, regelingen: [] })), 'betaling');
});

test('Back-upherinnering na 30 dagen, maar niet bij een lege app', () => {
  const op = (laatsteBackup) => backupNodig({ ...vol(), laatsteBackup }, '2026-03-31');
  gelijk([op(null), op('2026-03-01'), op('2026-02-28')], [true, false, true]);
  gelijk(backupNodig(legeGegevens(), VANDAAG), false);
});
test('Alles wissen verwijdert ook de beschadigde kopie', () => {
  const opslag = nepOpslag({ 'financien-app': 'a', 'financien-app-beschadigd': 'b', 'andere-app': 'c' });
  opslag.removeItem = (k) => { delete opslag.inhoud[k]; };
  wisAlles(opslag);
  gelijk(opslag.inhoud, { 'andere-app': 'c' });
});

// ---------- Gegevens voor de schermen ----------
test('Detail per schuldeiser', () => {
  const r = regeling('A', 1000, 100, { eerderBetaald: 20000 });
  const d = regelingDetail(r, [betaling('A', VANDAAG, 100), betaling('A', VANDAAG, 200, 'extra')], VANDAAG);
  gelijk([d.rest, d.afbetaald, d.extra, d.deel, d.maandbedrag, d.openTermijn, d.betaaldDezeMaand, d.plan.termijnen.length],
    [50000, 50000, 20000, 0.5, 10000, 0, true, 5]);
  gelijk(regelingDetail(r, [], VANDAAG).openTermijn, 10000);
});
test('Samenvatting per jaar', () => {
  const j = perJaar([{ maand: '2026-12', over: 100 }, { maand: '2027-01', over: 200 }, { maand: '2027-02', over: -50 }]);
  gelijk(j.map((x) => [x.jaar, x.totaal, x.gemiddeld, x.maanden.length]), [['2026', 100, 100, 1], ['2027', 150, 75, 2]]);
});
test('Ingangsmaand corrigeren mag, maar niet naar een maand die al bestaat', () => {
  const b = [{ vanaf: null, centen: 100 }, { vanaf: '2026-03', centen: 200 }];
  gelijk(corrigeerBedrag(b, '2026-03', 200, '2026-05').at(-1), { vanaf: '2026-05', centen: 200 });
  geeftFout(() => corrigeerBedrag(b, '2026-03', 200, null), 'maand-bestaat-al');
  gelijk(verwijderBedrag(b, '2026-03'), [{ vanaf: null, centen: 100 }]);
});
test('Vinkje zetten en weghalen', () => {
  const aan = vinkLast(legeGegevens(), 'x', MAAND, true);
  gelijk([aan.afgevinkt[MAAND], vinkLast(aan, 'x', MAAND, false).afgevinkt[MAAND]], [['x'], []]);
});
test('Item toevoegen, wijzigen en verwijderen', () => {
  let g = bewaarItem(legeGegevens(), 'posten', post('x', 'last', 10));
  g = bewaarItem(g, 'posten', post('x', 'last', 20));
  gelijk(g.posten.map((p) => p.bedragen[0].centen), [2000]);
  gelijk(verwijderItem(g, 'posten', 'x').posten, []);
});

// ---------- Excel-import ----------
export function maakTestExcel(aanpassen = {}) {
  const bladen = {
    Overzicht: [['Dit tabblad'], ['wordt genegeerd']],
    'Inkomsten & lasten': [
      ['Notitie', 'Omschrijving', 'Soort', 'Bedrag per maand', 'Vanaf'], // andere volgorde: we lezen op kopnaam
      ['', 'Testsalaris', 'Inkomen', 2100.5, null],
      ['vast', 'Testhuur', 'Vaste last', '€ 750,25', null],
      ['', 'Testsport', 'Vaste last', 20, 46143], // 46143 = 1 mei 2026 in Excel
      ['', 'Foute soort', 'Iets', 10, null],
    ],
    Regelingen: [
      ['Regeling', 'Maandbedrag', 'Totaalbedrag', 'Al eerder betaald', 'Restschuld', 'Notities', 'Startmaand'],
      ['Testwinkel', 50, 500, 100, 9999, 'kolom Restschuld negeren', null],
      [null, 10, 10, 10, null, null, null],
      ['Testbank', null, 300, null, null, null, 'april 2026'],
      ['Totaal', 50, 800, 100, null, null, null],
    ],
    Betalingen: [
      ['Datum', 'Regeling', 'Bedrag', 'Notitie'],
      [46091, 'testwinkel ', 50, 'maart'], // 46091 = 10 maart 2026
      ['5-2-2026', 'Testwinkel', 50, ''],
      [46091, 'Onbekend', 50, ''],
    ],
    ...aanpassen,
  };
  const werkmap = XLSX.utils.book_new();
  for (const [naam, rijen] of Object.entries(bladen)) {
    if (rijen) XLSX.utils.book_append_sheet(werkmap, XLSX.utils.aoa_to_sheet(rijen), naam);
  }
  return XLSX.write(werkmap, { type: 'array', bookType: 'xlsx' });
}
test('Import leest inkomsten en lasten op kopnaam', () => {
  const { posten } = leesWerkmap(maakTestExcel());
  gelijk(posten.map((p) => [p.naam, p.soort, p.bedragen[0].centen, p.bedragen[0].vanaf]), [
    ['Testsalaris', 'inkomen', 210050, null], ['Testhuur', 'last', 75025, null], ['Testsport', 'last', 2000, '2026-05'],
  ]);
});
test('Import leest regelingen en negeert rijen zonder naam en totaalregels', () => {
  const { regelingen } = leesWerkmap(maakTestExcel());
  gelijk(regelingen.map((r) => [r.naam, r.totaal, r.eerderBetaald, r.bedragen.length, r.startmaand]), [
    ['Testwinkel', 50000, 10000, 1, null], ['Testbank', 30000, 0, 0, '2026-04'],
  ]);
});
test('Import koppelt betalingen aan de juiste regeling', () => {
  const { betalingen, regelingen } = leesWerkmap(maakTestExcel());
  gelijk(betalingen.map((b) => [b.datum, b.centen, b.soort, b.regelingId === regelingen[0].id]), [
    ['2026-03-10', 5000, 'termijn', true], ['2026-02-05', 5000, 'termijn', true],
  ]);
  gelijk(restschuld(regelingen[0], betalingen), 30000);
});
test('Import meldt elke overgeslagen rij', () => {
  const { meldingen } = leesWerkmap(maakTestExcel());
  gelijk(meldingen.length, 3);
  gelijk(['rij 5', 'rij 5', 'rij 4'].every((r, i) => meldingen[i].includes(r)), true);
});
test('Ontbrekend tabblad of kolom geeft een duidelijke fout', () => {
  geeftFout(() => leesWerkmap(maakTestExcel({ Betalingen: null })), '"Betalingen" ontbreekt');
  geeftFout(() => leesWerkmap(maakTestExcel({ Betalingen: [['Datum', 'Regeling']] })), 'Bedrag');
});
test('Tabbladnamen: spaties en hoofdletters maken niet uit', () => {
  const nieuw = leesWerkmap(maakTestExcel({
    'Inkomsten & lasten': null,
    'inkomsten&lasten': [['Omschrijving', 'Soort', 'Bedrag per maand'], ['Testhuur', 'Vaste last', 700]],
  }));
  gelijk(nieuw.posten.map((p) => p.naam), ['Testhuur']);
});
test('Datums en maanden lezen', () => {
  gelijk([leesDatum(46091), leesDatum('10-3-2026'), leesDatum('31-2-2026'), leesDatum('morgen')], ['2026-03-10', '2026-03-10', null, null]);
  gelijk(['maart 2026', 'mrt 2026', '3-2026', '2026-03', '1-3-2026', 'ooit'].map((m) => leesMaand(m)), [MAAND, MAAND, MAAND, MAAND, MAAND, null]);
});
test('Import vervangt gegevens, maar uitgaven en vinkjes blijven', () => {
  const oud = { ...vol(), posten: [{ ...post('x', 'last', 700), naam: 'Testhuur' }], afgevinkt: { [MAAND]: ['x'] } };
  const nieuw = leesWerkmap(maakTestExcel());
  const na = pasImportToe(oud, nieuw);
  gelijk(na.uitgaven, oud.uitgaven);
  gelijk([na.regelingen.length, na.betalingen.length, 'meldingen' in na], [2, 2, false]);
  gelijk(na.afgevinkt[MAAND], [na.posten.find((p) => p.naam === 'Testhuur').id]);
  bewaar(na, nepOpslag()); // de controle van de opslag keurt het resultaat goed
});

// ---------- Offline ----------
// Controleert of alle bestanden die de app nodig heeft in de lijst van sw.js staan en echt bestaan.
async function controleerOffline() {
  const haalOp = async (pad) => {
    const antwoord = await fetch(new URL(pad, new URL('../', location.href)), { cache: 'no-store' });
    if (!antwoord.ok) throw new Error(`${pad} bestaat niet`);
    return antwoord.text();
  };
  const lijst = [...(await haalOp('sw.js')).match(/BESTANDEN = \[([^\]]*)\]/)[1].matchAll(/'([^']+)'/g)].map((m) => m[1]);
  const inhoud = await Promise.all(lijst.map(haalOp));
  const nodig = lijst.flatMap((pad, i) => {
    if (!pad.startsWith('js/')) return [];
    return [...inhoud[i].matchAll(/from '(\.[^']+)'/g)].map((m) => new URL(m[1], `http://x/${pad}`).pathname.slice(1));
  });
  return { mist: [...new Set(nodig)].filter((pad) => !lijst.includes(pad)) };
}
const offline = await controleerOffline().catch((fout) => ({ fout }));
test('Alle bestanden van de app staan in de offline-lijst', () => {
  if (offline.fout) throw offline.fout;
  gelijk(offline.mist, []);
});

// ---------- Resultaat tonen ----------
const fouten = resultaten.filter((r) => !r.ok);
const samenvatting = document.querySelector('#samenvatting');
samenvatting.textContent = fouten.length
  ? `${fouten.length} van de ${resultaten.length} tests mislukt`
  : `Alle ${resultaten.length} tests geslaagd`;
samenvatting.className = fouten.length ? 'fout' : 'goed';
document.querySelector('#lijst').append(...resultaten.map((r) => {
  const regel = document.createElement('li');
  regel.className = r.ok ? 'goed' : 'fout';
  regel.textContent = r.ok ? r.naam : `${r.naam}: ${r.fout}`;
  return regel;
}));
