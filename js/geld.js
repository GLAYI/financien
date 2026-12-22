// Geld: we rekenen altijd in hele centen. € 12,34 is dus het getal 1234.
// Reden: computers maken kleine afrondingsfouten met kommagetallen (0.1 + 0.2 is niet precies 0.3).

const opmaak = new Intl.NumberFormat('nl-NL', { style: 'currency', currency: 'EUR' });

// 123456 -> "€ 1.234,56"
export function toonGeld(centen) {
  return opmaak.format(centen / 100);
}

// Maakt van een getal (uit Excel) of een tekst ("€ 1.234,56") een aantal centen.
// Geeft null terug als het geen duidelijk bedrag is.
export function naarCenten(waarde) {
  if (typeof waarde === 'number') {
    if (!Number.isFinite(waarde)) return null;
    // toPrecision haalt de kleine afrondingsfout van kommagetallen weg.
    const centen = Math.round(Number((waarde * 100).toPrecision(15)));
    return Number.isSafeInteger(centen) ? centen + 0 : null;
  }
  if (typeof waarde !== 'string') return null;

  const tekst = waarde.replace(/[€\s]/g, '');
  const vormen = [
    // Nederlands: 1.234,56 of 1234,5 of 1.234
    { patroon: /^-?(\d{1,3}(\.\d{3})+|\d+)(,\d{1,2})?$/, schoon: (t) => t.replace(/\./g, '').replace(',', '.') },
    // Met een punt als decimaalteken: 12.50 of 1,234.56
    { patroon: /^-?(\d{1,3}(,\d{3})+|\d+)\.\d{1,2}$/, schoon: (t) => t.replace(/,/g, '') },
  ];
  const vorm = vormen.find((v) => v.patroon.test(tekst));
  return vorm ? naarCenten(Number(vorm.schoon(tekst))) : null;
}
