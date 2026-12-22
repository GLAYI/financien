// Startpunt van de app: kiest welk scherm je ziet en tekent dat opnieuw na elke wijziging.

import { start, fout } from './winkel.js';
import { icoon } from './ui.js';
import { lokaleDatum } from './datum.js';
import { startOffline } from './offline.js';
import { overzicht } from './schermen/overzicht.js';
import { uitgaven } from './schermen/uitgaven.js';
import { regelingen } from './schermen/regelingen.js';
import { vooruitzicht } from './schermen/vooruitzicht.js';
import { instellingen, herstel } from './schermen/instellingen.js';

const SCHERMEN = {
  overzicht: { titel: 'Overzicht', teken: overzicht },
  uitgaven: { titel: 'Uitgaven', teken: uitgaven },
  regelingen: { titel: 'Regelingen & lasten', teken: regelingen },
  vooruitzicht: { titel: 'Vooruitzicht', teken: vooruitzicht },
  instellingen: { titel: 'Instellingen', teken: instellingen },
};

const inhoud = document.getElementById('inhoud');
let getekendOp = null; // datum waarop het scherm voor het laatst is getekend

// Het adres (#uitgaven) bepaalt het scherm, zodat vegen naar "terug" ook werkt.
const huidig = () => (location.hash.slice(1) in SCHERMEN ? location.hash.slice(1) : 'overzicht');

function teken() {
  const naam = huidig();
  const focus = document.activeElement?.id;
  getekendOp = lokaleDatum();
  document.getElementById('titel').textContent = fout() ? 'Herstellen' : SCHERMEN[naam].titel;
  inhoud.replaceChildren(...(fout() ? herstel() : SCHERMEN[naam].teken(teken)).flat(Infinity).filter(Boolean));
  for (const link of document.querySelectorAll('[data-scherm]')) {
    if (link.dataset.scherm === naam) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
  if (focus) document.getElementById(focus)?.focus({ preventScroll: true });
}

function wissel() {
  document.querySelectorAll('dialog[open]').forEach((d) => d.close());
  teken();
  window.scrollTo(0, 0);
  inhoud.classList.remove('nieuw');
  void inhoud.offsetWidth; // start de animatie opnieuw
  inhoud.classList.add('nieuw');
}

for (const link of document.querySelectorAll('[data-scherm]')) link.prepend(icoon(link.dataset.scherm));

window.addEventListener('hashchange', wissel);
let breedte = window.innerWidth;
window.addEventListener('resize', () => {
  if (window.innerWidth === breedte) return; // alleen het toetsenbord ging open of dicht
  breedte = window.innerWidth;
  if (huidig() === 'vooruitzicht') teken();
});
// Kom je een dag later terug in de app, dan klopt "deze maand" en "vandaag" weer.
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && getekendOp !== lokaleDatum()) teken();
});

start(teken);
wissel();
startOffline();
