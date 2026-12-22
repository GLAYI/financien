// Scherm 2: losse uitgaven. Die staan bewust helemaal los van "over deze maand".

import { el, kaart, maakFormulier, maandkiezer, meld, regel, toonGeld } from '../ui.js';
import { haal, wijzig } from '../winkel.js';
import { CATEGORIEEN } from '../opslag.js';
import { lokaleDatum, maandVan, toonDatum } from '../datum.js';
import { uitgavenInMaand } from '../rekenen.js';
import { bewaarItem } from '../acties.js';
import { uitgaveVelden, leesUitgave, wijzigUitgave } from '../formulieren.js';

let gekozenMaand = null; // null = deze maand
let laatsteCategorie = CATEGORIEEN[0];

export function uitgaven(vernieuw) {
  const vandaag = lokaleDatum();
  const dezeMaand = maandVan(vandaag);
  const maand = gekozenMaand ?? dezeMaand;
  const lijst = haal().uitgaven
    .filter((u) => maandVan(u.datum) === maand)
    .sort((a, b) => b.datum.localeCompare(a.datum));
  const { totaal, perCategorie } = uitgavenInMaand(haal().uitgaven, maand);
  const laatsteMaand = haal().uitgaven.reduce((m, u) => (maandVan(u.datum) > m ? maandVan(u.datum) : m), dezeMaand);

  const formulier = maakFormulier(
    uitgaveVelden({ centen: 0, categorie: laatsteCategorie, datum: vandaag, notitie: '' }),
    'Uitgave toevoegen',
    (v) => {
      const uitgave = leesUitgave(v);
      laatsteCategorie = uitgave.categorie;
      gekozenMaand = maandVan(uitgave.datum) === dezeMaand ? null : maandVan(uitgave.datum);
      document.activeElement?.blur(); // toetsenbord weg
      meld(`${toonGeld(uitgave.centen)} bij ${uitgave.categorie}`, wijzig((g) => bewaarItem(g, 'uitgaven', uitgave)));
    },
  );

  return [
    kaart(formulier),
    maandkiezer(maand, (m) => { gekozenMaand = m === dezeMaand ? null : m; vernieuw(); }, { max: laatsteMaand }),
    kaart(
      el('h2', {}, 'Totaal uitgegeven'),
      el('p', { class: 'middel' }, toonGeld(totaal)),
      CATEGORIEEN.map((categorie) => {
        const centen = perCategorie[categorie] ?? 0;
        const balk = el('span', { class: 'balk-vulling' });
        balk.style.width = `${totaal ? (centen / totaal) * 100 : 0}%`;
        return el('div', { class: 'categorie' },
          regel(categorie, toonGeld(centen)),
          el('span', { class: 'balk dun', 'aria-hidden': 'true' }, balk));
      })),
    lijst.length > 0 && kaart(
      el('h2', {}, 'Uitgaven'),
      lijst.map((u) => regel(u.categorie, toonGeld(u.centen), {
        onder: [toonDatum(u.datum), u.notitie].filter(Boolean).join(' · '),
        onclick: () => wijzigUitgave(u),
      }))),
  ];
}
