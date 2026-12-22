// Acties veranderen de gegevens. Elke actie geeft een NIEUWE versie terug en laat de oude heel.
// Gaat er iets mis, dan is er dus nooit iets half aangepast.

import { restschuld } from './rekenen.js';

export const nieuwId = () => crypto.randomUUID();

const opVolgorde = (bedragen) => bedragen.sort((a, b) => (a.vanaf ?? '').localeCompare(b.vanaf ?? ''));

// Een nieuw bedrag dat geldt vanaf een maand. Eerdere maanden houden het oude bedrag.
export function nieuwBedragVanaf(bedragen, maand, centen) {
  return opVolgorde([...bedragen.filter((b) => b.vanaf !== maand), { vanaf: maand, centen }]);
}

// Een typefout herstellen: vervangt een bestaande regel. Ook de ingangsmaand mag je verbeteren.
export function corrigeerBedrag(bedragen, vanaf, centen, nieuweVanaf = vanaf) {
  const andere = bedragen.filter((b) => b.vanaf !== vanaf);
  if (andere.some((b) => b.vanaf === nieuweVanaf)) throw new Error('maand-bestaat-al');
  return opVolgorde([...andere, { vanaf: nieuweVanaf, centen }]);
}

export function verwijderBedrag(bedragen, vanaf) {
  return bedragen.filter((b) => b.vanaf !== vanaf);
}

// Voegt een item toe aan een lijst (posten, regelingen, uitgaven), of vervangt het met hetzelfde id.
export function bewaarItem(gegevens, lijst, item) {
  const bestaat = gegevens[lijst].some((x) => x.id === item.id);
  const nieuw = bestaat ? gegevens[lijst].map((x) => (x.id === item.id ? item : x)) : [...gegevens[lijst], item];
  return { ...gegevens, [lijst]: nieuw };
}

export function verwijderItem(gegevens, lijst, id) {
  return { ...gegevens, [lijst]: gegevens[lijst].filter((x) => x.id !== id) };
}

// Zet het vinkje "betaald" van een vaste last aan of uit voor één maand.
export function vinkLast(gegevens, id, maand, betaald) {
  const ids = (gegevens.afgevinkt[maand] ?? []).filter((x) => x !== id);
  return { ...gegevens, afgevinkt: { ...gegevens.afgevinkt, [maand]: betaald ? [...ids, id] : ids } };
}

// Stoppen: vanaf deze maand telt het niet meer mee, eerdere maanden blijven kloppen.
export function stoptVanaf(bedragen, maand) {
  return [...bedragen.filter((b) => b.vanaf === null || b.vanaf < maand), { vanaf: maand, centen: 0 }];
}

// Mag dit bedrag geboekt worden? Bij wijzigen telt de oude versie van de betaling zelf niet mee.
export function controleerBetaling(gegevens, betaling) {
  const regeling = gegevens.regelingen.find((r) => r.id === betaling.regelingId);
  if (!regeling) return { ok: false, reden: 'onbekende-regeling' };
  const rest = restschuld(regeling, gegevens.betalingen.filter((b) => b.id !== betaling.id));
  if (!Number.isSafeInteger(betaling.centen) || betaling.centen <= 0) return { ok: false, reden: 'ongeldig-bedrag', rest };
  if (betaling.centen > rest) return { ok: false, reden: 'hoger-dan-restschuld', rest };
  return { ok: true, rest };
}

// Voegt een betaling toe, of vervangt de betaling met hetzelfde id.
export function bewaarBetaling(gegevens, betaling) {
  const controle = controleerBetaling(gegevens, betaling);
  if (!controle.ok) throw new Error(controle.reden);
  const bestaat = gegevens.betalingen.some((b) => b.id === betaling.id);
  const betalingen = bestaat
    ? gegevens.betalingen.map((b) => (b.id === betaling.id ? betaling : b))
    : [...gegevens.betalingen, betaling];
  return { ...gegevens, betalingen };
}

export function verwijderBetaling(gegevens, id) {
  return { ...gegevens, betalingen: gegevens.betalingen.filter((b) => b.id !== id) };
}

// "Volledig afgelost": boekt de hele restschuld als extra aflossing.
export function losVolledigAf(gegevens, regelingId, datum) {
  const regeling = gegevens.regelingen.find((r) => r.id === regelingId);
  if (!regeling) throw new Error('onbekende-regeling');
  const centen = restschuld(regeling, gegevens.betalingen);
  return bewaarBetaling(gegevens, {
    id: nieuwId(), regelingId, datum, centen, soort: 'extra', notitie: 'Volledig afgelost',
  });
}

// Verwijdert een regeling samen met haar betalingen.
export function verwijderRegeling(gegevens, id) {
  return {
    ...gegevens,
    regelingen: gegevens.regelingen.filter((r) => r.id !== id),
    betalingen: gegevens.betalingen.filter((b) => b.regelingId !== id),
  };
}

const sleutel = (post) => `${post.soort}|${post.naam.trim().toLowerCase()}`;

// Een import vervangt posten, regelingen en betalingen. Uitgaven blijven altijd staan.
// Vinkjes van vaste lasten verhuizen mee als er een last met dezelfde naam is.
export function pasImportToe(gegevens, geimporteerd) {
  const nieuweIds = new Map(geimporteerd.posten.map((p) => [sleutel(p), p.id]));
  const oudNaarNieuw = new Map(gegevens.posten.map((p) => [p.id, nieuweIds.get(sleutel(p))]));
  const afgevinkt = Object.fromEntries(
    Object.entries(gegevens.afgevinkt).map(([maand, ids]) => [
      maand,
      [...new Set(ids.map((id) => oudNaarNieuw.get(id)).filter(Boolean))],
    ]),
  );
  const { posten, regelingen, betalingen } = geimporteerd;
  return { ...gegevens, posten, regelingen, betalingen, afgevinkt };
}
