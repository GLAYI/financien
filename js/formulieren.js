// Alle vensters waarin je iets toevoegt, wijzigt of verwijdert.

import {
  el, knop, regel, doe, meld, openVenster, openFormulier, bevestig, Invoerfout, toonGeld,
  tekstveld, bedragveld, datumveld, maandveld, keuzes, leesNaam, leesBedrag, leesDatumveld, leesMaandveld,
} from './ui.js';
import { haal, wijzig } from './winkel.js';
import { CATEGORIEEN } from './opslag.js';
import { lokaleDatum, maandVan, toonMaand, toonDatum } from './datum.js';
import { betalingenVan, restschuld } from './rekenen.js';
import {
  nieuwId, nieuwBedragVanaf, corrigeerBedrag, verwijderBedrag, stoptVanaf, bewaarItem, verwijderItem,
  controleerBetaling, bewaarBetaling, verwijderBetaling, losVolledigAf, verwijderRegeling,
} from './acties.js';

const dezeMaand = () => maandVan(lokaleDatum());
const zoek = (lijst, id) => haal()[lijst].find((x) => x.id === id);

// ---------- Bedragen die vanaf een maand gelden (inkomen, vaste lasten, regelingen) ----------
function bedragenBlok(lijst, id, sluit, { nieuwTekst, stopTekst }) {
  const { bedragen } = zoek(lijst, id);
  const pasAan = (actie) => (g) => {
    const item = g[lijst].find((x) => x.id === id);
    return bewaarItem(g, lijst, { ...item, bedragen: actie(item.bedragen) });
  };
  const wanneer = (b) => (b.vanaf ? `Vanaf ${toonMaand(b.vanaf)}` : 'Vanaf het begin');

  const nieuw = () => openFormulier({
    titel: nieuwTekst,
    velden: [
      bedragveld('bedrag', 'Bedrag per maand'),
      maandveld('vanaf', 'Geldt vanaf', dezeMaand(), 'Eerdere maanden houden het oude bedrag.'),
    ],
    opslaan: (v) => {
      const centen = leesBedrag(v, 'bedrag');
      const vanaf = leesMaandveld(v, 'vanaf');
      meld('Nieuw bedrag bewaard', wijzig(pasAan((b) => nieuwBedragVanaf(b, vanaf, centen))));
    },
  });

  const corrigeer = (b) => openFormulier({
    titel: 'Typefout corrigeren',
    velden: [
      bedragveld('bedrag', 'Bedrag per maand', b.centen),
      maandveld('vanaf', 'Geldt vanaf', b.vanaf ?? '', 'Leeg betekent: vanaf het begin.'),
    ],
    opslaan: (v) => {
      const centen = leesBedrag(v, 'bedrag');
      const vanaf = leesMaandveld(v, 'vanaf', { leegMag: true });
      if (bedragen.some((x) => x !== b && x.vanaf === vanaf)) {
        throw new Invoerfout('Er is al een bedrag vanaf die maand.', 'vanaf');
      }
      meld('Bedrag gecorrigeerd', wijzig(pasAan((lijstje) => corrigeerBedrag(lijstje, b.vanaf, centen, vanaf))));
    },
    onder: bedragen.length > 1
      ? [(dicht) => knop('Deze wijziging verwijderen', () => { dicht(); doe(pasAan((x) => verwijderBedrag(x, b.vanaf)), 'Wijziging verwijderd'); }, 'tekst gevaar-tekst')]
      : [],
  });

  const stop = () => openFormulier({
    titel: stopTekst,
    velden: [maandveld('vanaf', 'Eerste maand zonder dit bedrag', dezeMaand(), 'Eerdere maanden blijven kloppen.')],
    knopTekst: 'Stoppen',
    opslaan: (v) => {
      const vanaf = leesMaandveld(v, 'vanaf');
      meld('Einde bewaard', wijzig(pasAan((b) => stoptVanaf(b, vanaf))));
    },
  });

  const dan = (actie) => () => { sluit(); actie(); };
  return el('div', { class: 'blok' },
    el('h3', {}, 'Bedrag per maand'),
    bedragen.length === 0 && el('p', { class: 'stil' }, 'Nog geen afspraak'),
    bedragen.map((b) => regel(wanneer(b), b.centen ? toonGeld(b.centen) : 'Gestopt', { onclick: dan(() => corrigeer(b)) })),
    bedragen.length > 0 && el('p', { class: 'stil klein' }, 'Tik op een bedrag om een typefout te corrigeren.'),
    el('div', { class: 'knoppen' },
      knop(nieuwTekst, dan(nieuw)),
      bedragen.length > 0 && knop(`${stopTekst}…`, dan(stop))));
}

// ---------- Inkomen en vaste lasten ----------
export function nieuwePost(soort) {
  openFormulier({
    titel: soort === 'inkomen' ? 'Inkomen toevoegen' : 'Vaste last toevoegen',
    velden: [
      tekstveld('naam', 'Naam'),
      bedragveld('bedrag', 'Bedrag per maand'),
      maandveld('vanaf', 'Geldt vanaf (optioneel)', '', 'Leeg betekent: telt altijd mee.'),
      tekstveld('notitie', 'Notitie (optioneel)'),
    ],
    opslaan: (v) => {
      const post = {
        id: nieuwId(), soort, naam: leesNaam(v),
        bedragen: [{ centen: leesBedrag(v, 'bedrag'), vanaf: leesMaandveld(v, 'vanaf', { leegMag: true }) }],
        notitie: v.notitie.value.trim(),
      };
      meld(`${post.naam} toegevoegd`, wijzig((g) => bewaarItem(g, 'posten', post)));
    },
  });
}

export function toonPost(id) {
  const post = zoek('posten', id);
  const wijzigNaam = () => openFormulier({
    titel: 'Naam en notitie',
    velden: [tekstveld('naam', 'Naam', post.naam), tekstveld('notitie', 'Notitie', post.notitie)],
    opslaan: (v) => {
      const nieuw = { ...post, naam: leesNaam(v), notitie: v.notitie.value.trim() };
      meld('Bewaard', wijzig((g) => bewaarItem(g, 'posten', nieuw)));
    },
  });
  const verwijder = async () => {
    const zeker = await bevestig({
      titel: `${post.naam} verwijderen?`,
      tekst: 'Dit verdwijnt ook uit eerdere maanden. Wil je die laten kloppen, kies dan "Stopt vanaf".',
      knopTekst: 'Verwijderen', gevaar: true,
    });
    if (zeker) doe((g) => verwijderItem(g, 'posten', id), `${post.naam} verwijderd`);
  };
  const { venster, sluit } = openVenster(post.naam);
  venster.querySelector('.venster-inhoud').append(
    ...(post.notitie ? [el('p', { class: 'stil' }, post.notitie)] : []),
    bedragenBlok('posten', id, sluit, { nieuwTekst: 'Nieuw bedrag', stopTekst: 'Stopt vanaf' }),
    el('div', { class: 'knoppen' },
      knop('Naam en notitie', () => { sluit(); wijzigNaam(); }),
      knop('Verwijderen', () => { sluit(); verwijder(); }, 'gewoon gevaar-tekst')));
}

// ---------- Regelingen ----------
export function regelingFormulier(id = null) {
  const oud = id ? zoek('regelingen', id) : null;
  openFormulier({
    titel: oud ? 'Regeling wijzigen' : 'Regeling toevoegen',
    velden: [
      tekstveld('naam', 'Schuldeiser', oud?.naam),
      bedragveld('totaal', 'Totaalbedrag', oud?.totaal),
      bedragveld('eerder', 'Al eerder betaald (optioneel)', oud?.eerderBetaald, 'Alleen wat je niet als betaling in de app hebt staan.'),
      !oud && bedragveld('maandbedrag', 'Maandbedrag (optioneel)', 0, 'Leeg betekent: nog geen afspraak.'),
      maandveld('start', 'Startmaand (optioneel)', oud?.startmaand ?? ''),
      tekstveld('notitie', 'Notitie (optioneel)', oud?.notitie),
    ],
    opslaan: (v) => {
      const naam = leesNaam(v);
      const totaal = leesBedrag(v, 'totaal');
      const eerderBetaald = leesBedrag(v, 'eerder', { leegMag: true });
      const geboekt = oud ? betalingenVan(haal().betalingen, id).reduce((t, b) => t + b.centen, 0) : 0;
      const bedragGewijzigd = !oud || oud.totaal !== totaal || oud.eerderBetaald !== eerderBetaald;
      if (bedragGewijzigd && eerderBetaald + geboekt > totaal) {
        throw new Invoerfout(`Er is al ${toonGeld(eerderBetaald + geboekt)} betaald. Dat is meer dan het totaalbedrag. Controleer de bedragen.`, 'totaal');
      }
      const maandbedrag = oud ? 0 : leesBedrag(v, 'maandbedrag', { leegMag: true });
      const regeling = {
        id: oud?.id ?? nieuwId(), naam, totaal, eerderBetaald,
        startmaand: leesMaandveld(v, 'start', { leegMag: true }),
        notitie: v.notitie.value.trim(),
        bedragen: oud?.bedragen ?? (maandbedrag ? [{ vanaf: null, centen: maandbedrag }] : []),
      };
      meld(oud ? 'Bewaard' : `${naam} toegevoegd`, wijzig((g) => bewaarItem(g, 'regelingen', regeling)));
    },
  });
}

export function toonRegelingWijzigen(id) {
  const regeling = zoek('regelingen', id);
  const verwijder = async () => {
    const aantal = betalingenVan(haal().betalingen, id).length;
    const zeker = await bevestig({
      titel: `${regeling.naam} verwijderen?`,
      tekst: `De regeling${aantal ? ` en ${aantal} ${aantal === 1 ? 'betaling' : 'betalingen'}` : ''} verdwijnen ook uit eerdere maanden. Is de schuld klaar? Dan hoef je niets te verwijderen: afgeloste regelingen staan apart.`,
      knopTekst: 'Verwijderen', gevaar: true,
    });
    if (zeker) doe((g) => verwijderRegeling(g, id), `${regeling.naam} verwijderd`);
  };
  const { venster, sluit } = openVenster(regeling.naam);
  venster.querySelector('.venster-inhoud').append(
    bedragenBlok('regelingen', id, sluit, { nieuwTekst: 'Nieuw maandbedrag', stopTekst: 'Afspraak stopt vanaf' }),
    el('div', { class: 'knoppen' },
      knop('Overige gegevens', () => { sluit(); regelingFormulier(id); }),
      knop('Verwijderen', () => { sluit(); verwijder(); }, 'gewoon gevaar-tekst')));
}

// ---------- Betalingen ----------
export function betalingFormulier(regelingId, soort, oud = null) {
  const vandaag = lokaleDatum();
  const regeling = zoek('regelingen', regelingId);
  const andere = haal().betalingen.filter((b) => b.id !== oud?.id);
  const rest = restschuld(regeling, andere);
  const vooraf = el('p', { class: 'stil' }, `Restschuld bij ${regeling.naam}: ${toonGeld(rest)}`);
  openFormulier({
    titel: oud ? 'Betaling wijzigen' : soort === 'extra' ? 'Extra aflossing' : 'Termijn invoeren',
    velden: [
      vooraf,
      bedragveld('bedrag', 'Bedrag', oud?.centen),
      datumveld('datum', 'Datum', oud?.datum ?? vandaag),
      oud && keuzes('soort', 'Soort', [['termijn', 'Termijn'], ['extra', 'Extra aflossing']], oud.soort),
      tekstveld('notitie', 'Notitie (optioneel)', oud?.notitie),
    ],
    opslaan: (v) => {
      const datum = leesDatumveld(v);
      if (datum > vandaag && datum !== oud?.datum) throw new Invoerfout('De datum ligt in de toekomst.', 'datum');
      const betaling = {
        id: oud?.id ?? nieuwId(), regelingId, datum, centen: leesBedrag(v, 'bedrag'),
        soort: oud ? v.soort.value : soort, notitie: v.notitie.value.trim(),
      };
      const controle = controleerBetaling(haal(), betaling);
      if (controle.reden === 'hoger-dan-restschuld') {
        throw new Invoerfout(`${toonGeld(betaling.centen)} is meer dan de restschuld van ${toonGeld(controle.rest)}. Controleer het bedrag.`, 'bedrag');
      }
      meld(betaling.soort === 'extra' ? 'Extra aflossing bewaard' : 'Termijn bewaard', wijzig((g) => bewaarBetaling(g, betaling)));
    },
    onder: oud
      ? [(dicht) => knop('Betaling terugdraaien', () => { dicht(); doe((g) => verwijderBetaling(g, oud.id), 'Betaling teruggedraaid'); }, 'tekst gevaar-tekst')]
      : [],
  });
}

export function toonBetalingen(regelingId) {
  const regeling = zoek('regelingen', regelingId);
  const lijst = betalingenVan(haal().betalingen, regelingId).sort((a, b) => b.datum.localeCompare(a.datum));
  const { venster, sluit } = openVenster(`Betalingen ${regeling.naam}`);
  venster.querySelector('.venster-inhoud').append(
    ...(lijst.length ? [] : [el('p', { class: 'stil' }, 'Er zijn nog geen betalingen.')]),
    ...lijst.map((b) => regel(toonDatum(b.datum), toonGeld(b.centen), {
      onder: [b.soort === 'extra' ? 'Extra aflossing' : 'Termijn', b.notitie].filter(Boolean).join(' · '),
      onclick: () => { sluit(); betalingFormulier(regelingId, b.soort, b); },
    })),
    ...(regeling.eerderBetaald ? [regel('Al eerder betaald', toonGeld(regeling.eerderBetaald))] : []),
    ...(restschuld(regeling, haal().betalingen)
      ? [el('div', { class: 'knoppen' }, knop('Termijn met andere datum of bedrag', () => { sluit(); betalingFormulier(regelingId, 'termijn'); }))]
      : []));
}

export function boekTermijn(regeling, centen) {
  const betaling = { id: nieuwId(), regelingId: regeling.id, datum: lokaleDatum(), centen, soort: 'termijn', notitie: '' };
  doe((g) => bewaarBetaling(g, betaling), `Termijn van ${toonGeld(centen)} betaald`);
}

export async function vraagVolledigAf(regeling) {
  const rest = restschuld(regeling, haal().betalingen);
  const zeker = await bevestig({
    titel: 'Volledig afgelost?',
    tekst: `De hele restschuld van ${toonGeld(rest)} bij ${regeling.naam} wordt geboekt als extra aflossing.`,
    knopTekst: 'Ja, afgelost',
  });
  if (zeker) doe((g) => losVolledigAf(g, regeling.id, lokaleDatum()), `${regeling.naam} is afgelost`);
}

// ---------- Losse uitgaven ----------
export const uitgaveVelden = (u) => [
  bedragveld('bedrag', 'Bedrag', u.centen),
  keuzes('categorie', 'Categorie', CATEGORIEEN.map((c) => [c, c]), u.categorie),
  el('div', { class: 'naast-elkaar' }, datumveld('datum', 'Datum', u.datum), tekstveld('notitie', 'Notitie', u.notitie)),
];

export function leesUitgave(v, id = nieuwId()) {
  return { id, centen: leesBedrag(v, 'bedrag'), categorie: v.categorie.value, datum: leesDatumveld(v), notitie: v.notitie.value.trim() };
}

export function wijzigUitgave(uitgave) {
  openFormulier({
    titel: 'Uitgave wijzigen',
    velden: uitgaveVelden(uitgave),
    opslaan: (v) => {
      const nieuw = leesUitgave(v, uitgave.id);
      meld('Uitgave bewaard', wijzig((g) => bewaarItem(g, 'uitgaven', nieuw)));
    },
    onder: [(dicht) => knop('Uitgave verwijderen', () => { dicht(); doe((g) => verwijderItem(g, 'uitgaven', uitgave.id), 'Uitgave verwijderd'); }, 'tekst gevaar-tekst')],
  });
}
