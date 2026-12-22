// Alle berekeningen. Deze functies veranderen niets en weten niets van het scherm:
// je stopt gegevens erin en krijgt een antwoord terug. Daardoor zijn ze goed te testen.

import { maandVan, maandPlus } from './datum.js';

// Grens voor het doorrekenen: 100 jaar. Voorkomt eindeloos rekenen bij een heel laag maandbedrag.
const MAX_MAANDEN = 1200;

const som = (lijst, waarde) => lijst.reduce((totaal, item) => totaal + waarde(item), 0);

// Een bedrag kan in de tijd veranderen, bijvoorbeeld:
//   [{ vanaf: null, centen: 80000 }, { vanaf: "2026-03", centen: 85000 }]
// Deze functie zoekt welk bedrag in een maand geldt. De lijst staat op volgorde van "vanaf".
export function bedragInMaand(bedragen, maand) {
  let centen = 0;
  for (const bedrag of bedragen) {
    if (bedrag.vanaf === null || bedrag.vanaf <= maand) centen = bedrag.centen;
  }
  return centen;
}

export function betalingenVan(betalingen, regelingId) {
  return betalingen.filter((b) => b.regelingId === regelingId);
}

// Restschuld = totaal - al eerder betaald - alle betalingen (termijnen en extra aflossingen).
export function restschuld(regeling, betalingen) {
  const betaald = som(betalingenVan(betalingen, regeling.id), (b) => b.centen);
  return Math.max(0, regeling.totaal - regeling.eerderBetaald - betaald);
}

export function totaleRestschuld(gegevens) {
  return som(gegevens.regelingen, (r) => restschuld(r, gegevens.betalingen));
}

// Rekent maand voor maand uit welke termijnen er nog komen.
// status: "afgelost", "gepland", "geen-afspraak" of "te-lang" (meer dan 100 jaar).
export function planRegeling(regeling, betalingen, vandaag) {
  let rest = restschuld(regeling, betalingen);
  if (rest === 0) return { termijnen: [], status: 'afgelost' };

  // In deze maanden is de termijn al betaald. Een extra aflossing telt hier niet als termijn.
  const alBetaald = new Set(
    betalingenVan(betalingen, regeling.id).filter((b) => b.soort === 'termijn').map((b) => maandVan(b.datum)),
  );
  const dezeMaand = maandVan(vandaag);
  const start = regeling.startmaand && regeling.startmaand > dezeMaand ? regeling.startmaand : dezeMaand;
  const laatsteWijziging = regeling.bedragen.at(-1)?.vanaf ?? '';

  const termijnen = [];
  for (let i = 0; i < MAX_MAANDEN && rest > 0; i++) {
    const maand = maandPlus(start, i);
    if (alBetaald.has(maand)) continue;
    const maandbedrag = bedragInMaand(regeling.bedragen, maand);
    if (maandbedrag === 0) {
      if (maand >= laatsteWijziging) return { termijnen, status: 'geen-afspraak' };
      continue; // Er is een pauze, maar later geldt er weer een bedrag.
    }
    const centen = Math.min(maandbedrag, rest); // De laatste termijn is alleen het restant.
    termijnen.push({ maand, centen });
    rest -= centen;
  }
  return { termijnen, status: rest === 0 ? 'gepland' : 'te-lang' };
}

// Alle plannen in één keer: Map van regeling-id naar plan.
export function planAlles(gegevens, vandaag) {
  return new Map(gegevens.regelingen.map((r) => [r.id, planRegeling(r, gegevens.betalingen, vandaag)]));
}

// Over = inkomen - vaste lasten - regelingen.
// Losse uitgaven en extra aflossingen doen hier bewust niet aan mee.
export function maandOverzicht(gegevens, maand, vandaag, plannen = planAlles(gegevens, vandaag)) {
  const telPosten = (soort) =>
    som(gegevens.posten.filter((p) => p.soort === soort), (p) => bedragInMaand(p.bedragen, maand));

  const inkomen = telPosten('inkomen');
  const lasten = telPosten('last');
  const termijnenBetaald = som(
    gegevens.betalingen.filter((b) => b.soort === 'termijn' && maandVan(b.datum) === maand),
    (b) => b.centen,
  );
  const termijnenOpen = som(
    [...plannen.values()].flatMap((plan) => plan.termijnen).filter((t) => t.maand === maand),
    (t) => t.centen,
  );
  const regelingen = termijnenBetaald + termijnenOpen;
  return { maand, inkomen, lasten, termijnenBetaald, termijnenOpen, regelingen, over: inkomen - lasten - regelingen };
}

// Wat deze maand nog betaald moet worden: vaste lasten zonder vinkje + open termijnen.
export function nogTeBetalen(gegevens, vandaag) {
  const maand = maandVan(vandaag);
  const afgevinkt = new Set(gegevens.afgevinkt[maand] ?? []);
  const lasten = som(
    gegevens.posten.filter((p) => p.soort === 'last' && !afgevinkt.has(p.id)),
    (p) => bedragInMaand(p.bedragen, maand),
  );
  const termijnen = maandOverzicht(gegevens, maand, vandaag).termijnenOpen;
  return { lasten, termijnen, totaal: lasten + termijnen };
}

// De maand van de allerlaatste termijn, plus de schulden die daar niet in meetellen.
export function schuldenvrij(gegevens, vandaag, plannen = planAlles(gegevens, vandaag)) {
  let maand = null;
  const nietMeegeteld = [];
  for (const regeling of gegevens.regelingen) {
    const plan = plannen.get(regeling.id);
    if (plan.status === 'gepland') {
      const laatste = plan.termijnen.at(-1).maand;
      if (maand === null || laatste > maand) maand = laatste;
    } else if (plan.status !== 'afgelost') {
      nietMeegeteld.push(regeling);
    }
  }
  return { maand, nietMeegeteld, allesAfgelost: maand === null && nietMeegeteld.length === 0 };
}

// Per maand wat er over is, tot en met de schuldenvrije maand. Is die er niet, dan 12 maanden.
// "afgelopen" zijn regelingen met hun laatste termijn in die maand; "ruimte" komt daarna vrij.
export function vooruitzicht(gegevens, vandaag) {
  const plannen = planAlles(gegevens, vandaag);
  const eerste = maandVan(vandaag);
  const laatste = schuldenvrij(gegevens, vandaag, plannen).maand ?? maandPlus(eerste, 11);
  const maanden = [];
  for (let maand = eerste; maand <= laatste; maand = maandPlus(maand, 1)) {
    const afgelopen = gegevens.regelingen
      .filter((r) => plannen.get(r.id).status === 'gepland' && plannen.get(r.id).termijnen.at(-1).maand === maand)
      .map((r) => ({ id: r.id, naam: r.naam, ruimte: bedragInMaand(r.bedragen, maand) }));
    maanden.push({ ...maandOverzicht(gegevens, maand, vandaag, plannen), afgelopen });
  }
  return maanden;
}

// Alles wat je bij één regeling (schuldeiser) wilt zien.
export function regelingDetail(regeling, betalingen, vandaag) {
  const eigen = betalingenVan(betalingen, regeling.id);
  const rest = restschuld(regeling, betalingen);
  const plan = planRegeling(regeling, betalingen, vandaag);
  const maand = maandVan(vandaag);
  const eerste = plan.termijnen[0];
  return {
    rest,
    afbetaald: regeling.totaal - rest,
    extra: som(eigen.filter((b) => b.soort === 'extra'), (b) => b.centen),
    deel: regeling.totaal > 0 ? (regeling.totaal - rest) / regeling.totaal : 1,
    plan,
    maandbedrag: bedragInMaand(regeling.bedragen, eerste?.maand ?? maand),
    openTermijn: eerste?.maand === maand ? eerste.centen : 0,
    betaaldDezeMaand: eigen.some((b) => b.soort === 'termijn' && maandVan(b.datum) === maand),
  };
}

// Vat het vooruitzicht samen per kalenderjaar.
export function perJaar(maanden) {
  const jaren = new Map();
  for (const m of maanden) {
    const jaar = m.maand.slice(0, 4);
    if (!jaren.has(jaar)) jaren.set(jaar, []);
    jaren.get(jaar).push(m);
  }
  return [...jaren].map(([jaar, lijst]) => {
    const totaal = som(lijst, (m) => m.over);
    return { jaar, maanden: lijst, totaal, gemiddeld: Math.round(totaal / lijst.length) };
  });
}

// Losse uitgaven staan helemaal op zichzelf: totaal en per categorie voor één maand.
export function uitgavenInMaand(uitgaven, maand) {
  const perCategorie = {};
  let totaal = 0;
  for (const uitgave of uitgaven) {
    if (maandVan(uitgave.datum) !== maand) continue;
    perCategorie[uitgave.categorie] = (perCategorie[uitgave.categorie] ?? 0) + uitgave.centen;
    totaal += uitgave.centen;
  }
  return { totaal, perCategorie };
}
