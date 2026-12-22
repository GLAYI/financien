// Leest een Excel-bestand (.xlsx) en maakt er gegevens voor de app van.
// Er wordt hier nog niets opgeslagen: je krijgt het resultaat plus een lijst met meldingen,
// zodat je eerst kunt kijken en daarna pas bevestigt.
//
// SheetJS (vendor/xlsx.full.min.js) staat als "XLSX" klaar voor alle bestanden.

import { naarCenten } from './geld.js';
import { isDatum, isMaand, maandVan } from './datum.js';
import { nieuwId } from './acties.js';

const TABBLADEN = {
  posten: { naam: 'Inkomsten & lasten', verplicht: ['Omschrijving', 'Soort', 'Bedrag per maand'], optioneel: ['Notitie', 'Vanaf'] },
  regelingen: { naam: 'Regelingen', verplicht: ['Regeling', 'Maandbedrag', 'Totaalbedrag', 'Al eerder betaald'], optioneel: ['Notities', 'Startmaand'] },
  betalingen: { naam: 'Betalingen', verplicht: ['Datum', 'Regeling', 'Bedrag'], optioneel: ['Notitie'] },
};

const MAANDNAMEN = ['jan', 'feb', 'mrt', 'apr', 'mei', 'jun', 'jul', 'aug', 'sep', 'okt', 'nov', 'dec'];

const plat = (waarde) => String(waarde ?? '').trim().replace(/\s+/g, ' ').toLowerCase();
const tekst = (waarde) => String(waarde ?? '').trim();
const leeg = (waarde) => tekst(waarde) === '';
const twee = (n) => String(n).padStart(2, '0');

// Excel bewaart een datum als getal (dagen sinds 1900). Tekst zoals 15-3-2026 mag ook.
// Geeft "2026-03-15" of null.
export function leesDatum(waarde, date1904 = false) {
  let datum = null;
  if (typeof waarde === 'number') {
    const d = XLSX.SSF.parse_date_code(waarde, { date1904 });
    if (d) datum = `${d.y}-${twee(d.m)}-${twee(d.d)}`;
  } else {
    const t = tekst(waarde);
    const nl = t.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/);
    datum = nl ? `${nl[3]}-${twee(nl[2])}-${twee(nl[1])}` : t;
  }
  return isDatum(datum) ? datum : null;
}

// Een maand mag een datum zijn, of tekst als "2026-03", "3-2026" of "maart 2026".
export function leesMaand(waarde, date1904 = false) {
  const datum = leesDatum(waarde, date1904);
  if (datum) return maandVan(datum);
  const t = plat(waarde);
  if (isMaand(t)) return t;
  const cijfers = t.match(/^(\d{1,2})[-/.](\d{4})$/);
  if (cijfers) {
    const maand = `${cijfers[2]}-${twee(cijfers[1])}`;
    return isMaand(maand) ? maand : null;
  }
  const woord = t.match(/^([a-z]{3,9})\.? (\d{4})$/);
  if (!woord) return null;
  const kort = woord[1].startsWith('maa') ? 'mrt' : woord[1].slice(0, 3);
  const nummer = MAANDNAMEN.indexOf(kort) + 1;
  const maand = `${woord[2]}-${twee(nummer)}`;
  return isMaand(maand) ? maand : null;
}

// Haalt de rijen van één tabblad op als { Kopnaam: waarde, rij: nummer in Excel }.
function leesTabblad(werkmap, { naam, verplicht, optioneel }) {
  // Spaties en hoofdletters maken niet uit: "inkomsten&lasten" is ook goed.
  const zonderSpaties = (n) => plat(n).replaceAll(' ', '');
  const bladnaam = werkmap.SheetNames.find((n) => zonderSpaties(n) === zonderSpaties(naam));
  if (!bladnaam) throw new Error(`Het tabblad "${naam}" ontbreekt.`);
  const blad = werkmap.Sheets[bladnaam];
  if (!blad['!ref']) throw new Error(`Het tabblad "${naam}" is leeg.`);
  const einde = XLSX.utils.decode_range(blad['!ref']).e;
  const cel = (r, c) => {
    const inhoud = blad[XLSX.utils.encode_cell({ r, c })];
    return inhoud?.t === 'e' ? '#FOUT' : inhoud?.v; // "e" betekent een Excel-fout, zoals #WAARDE!
  };

  const kolommen = {};
  for (let c = 0; c <= einde.c; c++) {
    const kop = [...verplicht, ...optioneel].find((k) => plat(k) === plat(cel(0, c)));
    if (kop && !(kop in kolommen)) kolommen[kop] = c;
  }
  const mist = verplicht.filter((k) => !(k in kolommen));
  if (mist.length) throw new Error(`In tabblad "${naam}" ontbreekt in rij 1: ${mist.join(', ')}.`);

  const rijen = [];
  for (let r = 1; r <= einde.r; r++) {
    const rij = { rij: r + 1 };
    let gevuld = false;
    for (const [kop, c] of Object.entries(kolommen)) {
      rij[kop] = cel(r, c);
      if (!leeg(rij[kop])) gevuld = true;
    }
    if (gevuld) rijen.push(rij);
  }
  return rijen;
}

export function leesWerkmap(inhoud) {
  let werkmap;
  try {
    werkmap = XLSX.read(inhoud, { type: 'array' });
  } catch {
    throw new Error('Dit bestand kan niet gelezen worden. Is het een .xlsx zonder wachtwoord?');
  }
  const date1904 = Boolean(werkmap.Workbook?.WBProps?.date1904);
  const meldingen = [];
  const slaOver = (blad, rij, reden) => meldingen.push(`${blad.naam}, rij ${rij.rij} is overgeslagen: ${reden}.`);
  const isTotaalrij = (naam) => /^totaal\b|^totalen\b/.test(plat(naam));

  const posten = [];
  let blad = TABBLADEN.posten;
  for (const rij of leesTabblad(werkmap, blad)) {
    const naam = tekst(rij.Omschrijving);
    if (!naam) { slaOver(blad, rij, 'er staat geen omschrijving'); continue; }
    const soort = { inkomen: 'inkomen', 'vaste last': 'last' }[plat(rij.Soort)];
    if (!soort) { slaOver(blad, rij, 'Soort moet "Inkomen" of "Vaste last" zijn'); continue; }
    const centen = naarCenten(rij['Bedrag per maand']);
    if (centen === null || centen < 0) { slaOver(blad, rij, 'het bedrag is niet geldig'); continue; }
    const vanaf = leeg(rij.Vanaf) ? null : leesMaand(rij.Vanaf, date1904);
    if (!leeg(rij.Vanaf) && !vanaf) { slaOver(blad, rij, '"Vanaf" is geen geldige maand'); continue; }
    if (posten.some((p) => p.soort === soort && plat(p.naam) === plat(naam))) {
      meldingen.push(`"${naam}" staat meer dan één keer in ${blad.naam}. Alle regels tellen mee.`);
    }
    posten.push({ id: nieuwId(), naam, soort, notitie: tekst(rij.Notitie), bedragen: [{ vanaf, centen }] });
  }

  const regelingen = [];
  blad = TABBLADEN.regelingen;
  for (const rij of leesTabblad(werkmap, blad)) {
    const naam = tekst(rij.Regeling);
    if (!naam) continue; // Rijen zonder naam negeren we, zoals afgesproken.
    if (isTotaalrij(naam)) { slaOver(blad, rij, `"${naam}" lijkt een totaalregel`); continue; }
    if (regelingen.some((r) => plat(r.naam) === plat(naam))) { slaOver(blad, rij, `"${naam}" bestaat al`); continue; }
    const totaal = naarCenten(rij.Totaalbedrag);
    if (totaal === null || totaal < 0) { slaOver(blad, rij, 'het totaalbedrag is niet geldig'); continue; }
    const eerderBetaald = leeg(rij['Al eerder betaald']) ? 0 : naarCenten(rij['Al eerder betaald']);
    if (eerderBetaald === null || eerderBetaald < 0) { slaOver(blad, rij, '"Al eerder betaald" is niet geldig'); continue; }
    const maandbedrag = leeg(rij.Maandbedrag) ? 0 : naarCenten(rij.Maandbedrag);
    if (maandbedrag === null || maandbedrag < 0) { slaOver(blad, rij, 'het maandbedrag is niet geldig'); continue; }
    const startmaand = leeg(rij.Startmaand) ? null : leesMaand(rij.Startmaand, date1904);
    if (!leeg(rij.Startmaand) && !startmaand) { slaOver(blad, rij, 'de startmaand is niet geldig'); continue; }
    if (eerderBetaald > totaal) meldingen.push(`Bij "${naam}" is al meer betaald dan het totaalbedrag.`);
    regelingen.push({
      id: nieuwId(), naam, totaal, eerderBetaald, startmaand, notitie: tekst(rij.Notities),
      bedragen: maandbedrag ? [{ vanaf: null, centen: maandbedrag }] : [], // leeg = nog geen afspraak
    });
  }

  const betalingen = [];
  blad = TABBLADEN.betalingen;
  for (const rij of leesTabblad(werkmap, blad)) {
    const naam = tekst(rij.Regeling);
    if (isTotaalrij(naam) || isTotaalrij(rij.Datum)) { slaOver(blad, rij, 'dit lijkt een totaalregel'); continue; }
    const regeling = regelingen.find((r) => plat(r.naam) === plat(naam));
    if (!regeling) { slaOver(blad, rij, naam ? `regeling "${naam}" is niet gevonden` : 'er staat geen regeling'); continue; }
    const datum = leesDatum(rij.Datum, date1904);
    if (!datum) { slaOver(blad, rij, 'de datum is niet geldig'); continue; }
    const centen = naarCenten(rij.Bedrag);
    if (centen === null || centen <= 0) { slaOver(blad, rij, 'het bedrag is niet geldig'); continue; }
    betalingen.push({ id: nieuwId(), regelingId: regeling.id, datum, centen, soort: 'termijn', notitie: tekst(rij.Notitie) });
  }
  for (const r of regelingen) {
    const betaald = betalingen.filter((b) => b.regelingId === r.id).reduce((t, b) => t + b.centen, 0);
    if (betaald > 0 && r.eerderBetaald + betaald > r.totaal) {
      meldingen.push(`Bij "${r.naam}" zijn de betalingen samen hoger dan het totaalbedrag.`);
    }
  }

  return { posten, regelingen, betalingen, meldingen };
}
