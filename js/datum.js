// Datums bewaren we als tekst: een dag is "2026-03-15", een maand is "2026-03".
// Zulke teksten kun je gewoon vergelijken met < en >, en er zijn geen tijdzone-problemen.

const twee = (n) => String(n).padStart(2, '0');

// De datum van vandaag volgens de klok van het toestel zelf (dus niet UTC).
export function lokaleDatum(d = new Date()) {
  return `${d.getFullYear()}-${twee(d.getMonth() + 1)}-${twee(d.getDate())}`;
}

export function maandVan(datum) {
  return datum.slice(0, 7);
}

// maandPlus("2026-12", 1) -> "2027-01"
export function maandPlus(maand, aantal) {
  const [jaar, nummer] = maand.split('-').map(Number);
  const totaal = jaar * 12 + (nummer - 1) + aantal;
  return `${Math.floor(totaal / 12)}-${twee((totaal % 12) + 1)}`;
}

// "2026-03" -> "maart 2026"
export function toonMaand(maand) {
  const [jaar, nummer] = maand.split('-').map(Number);
  return new Intl.DateTimeFormat('nl-NL', { month: 'long', year: 'numeric' }).format(new Date(jaar, nummer - 1, 1));
}

// "2026-03" -> "mrt"
export function toonMaandKort(maand) {
  const [jaar, nummer] = maand.split('-').map(Number);
  return new Intl.DateTimeFormat('nl-NL', { month: 'short' }).format(new Date(jaar, nummer - 1, 1)).replace('.', '');
}

// "2026-03-15" -> "15 maart 2026"
export function toonDatum(datum) {
  const [jaar, maand, dag] = datum.split('-').map(Number);
  return new Intl.DateTimeFormat('nl-NL', { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(jaar, maand - 1, dag));
}

export function dagenTussen(van, tot) {
  return Math.round((Date.parse(tot) - Date.parse(van)) / 86400000);
}

export function isMaand(tekst) {
  return typeof tekst === 'string' && /^(19|20|21)\d{2}-(0[1-9]|1[0-2])$/.test(tekst);
}

// Controleert ook of de dag echt bestaat: 30 februari wordt geweigerd.
export function isDatum(tekst) {
  if (typeof tekst !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(tekst) || !isMaand(tekst.slice(0, 7))) return false;
  const [jaar, maand, dag] = tekst.split('-').map(Number);
  return dag >= 1 && dag <= new Date(jaar, maand, 0).getDate();
}
