# Financiën

Persoonlijke app voor inkomen, vaste lasten, regelingen en losse uitgaven. Alles blijft op je eigen toestel: geen account, geen server, geen externe verzoeken.

## Op internet zetten met GitHub Pages

1. Maak een account op github.com en installeer [GitHub Desktop](https://desktop.github.com).
2. Wil je je e-mailadres niet openbaar in de code? Zet op github.com bij **Settings → Emails** "Keep my email addresses private" aan en kies in GitHub Desktop bij **File → Options → Git** het `noreply`-adres.
3. Kies in GitHub Desktop **File → New repository**. Noem hem `financien`, laat "Initialize with a README" uit en "Git ignore" op **None**, en klik op **Create repository**.
4. Klik op **Show in Explorer** en kopieer de hele inhoud van deze map daarheen, ook `.gitignore` en `.nojekyll`. Werk voortaan in die nieuwe map.
5. Controleer onder **Changes** dat er geen Excel-bestand of back-up tussen staat. Vul bij Summary iets in en klik op **Commit to main**.
   Klik daarna op **Publish repository** en zet "Keep this code private" uit. Met een gratis account werkt Pages alleen met openbare code.
6. Ga op github.com naar de repository: **Settings → Pages**. Kies bij Source **Deploy from a branch**, daarna `main` en `/ (root)`, en klik op **Save**.
7. Na een paar minuten staat de app op `https://JOUW-NAAM.github.io/financien/`.

Sleep geen bestanden naar de GitHub-website: daar houdt `.gitignore` niets tegen. Bewaar je echte Excel-bestand en back-ups buiten deze map.

## Zet op beginscherm (iPhone)

1. Open het adres in **Safari**.
2. Tik op **Deel** en kies **Zet op beginscherm**. Staat er "Open als webapp", laat dat dan aan.
3. Open de app **vanaf je beginscherm** en importeer daar je Excel-bestand. Zet het eerst in de app Bestanden, bijvoorbeeld via iCloud Drive of AirDrop.

Safari en de app op je beginscherm delen geen gegevens. Verwijder je de app van je beginscherm, dan ben je je gegevens kwijt. Maak dus eerst een back-up via het icoon rechtsboven.

## Controleren op je iPhone

- [ ] De app opent schermvullend en niets valt achter de notch of de onderkant.
- [ ] Bij een bedrag verschijnt het numerieke toetsenbord met een komma.
- [ ] Datum en maand kiezen werkt.
- [ ] De import vindt het juiste aantal regelingen, lasten en betalingen.
- [ ] Back-up maken en "Bewaar in Bestanden" werkt, en het bestand is te vinden.
- [ ] In vliegtuigmodus opent de app en staan je gegevens er nog.

## De app aanpassen

1. Start de lokale server en open `http://localhost:8123/`:

   ```powershell
   powershell -ExecutionPolicy Bypass -File hulp\server.ps1
   ```

2. Pas de code aan en controleer de tests op `http://localhost:8123/tests/`.
3. **Verhoog `VERSIE` in `sw.js`.** Zonder nieuw nummer blijft je iPhone de oude versie tonen. Nieuwe bestanden zet je ook in de lijst `BESTANDEN`.
4. Klik in GitHub Desktop op **Commit** en **Push**. De app meldt daarna zelf dat er een nieuwe versie is.

Een update vervangt alleen de app, niet je gegevens.

## Indeling

| Map of bestand | Inhoud |
|---|---|
| `js/rekenen.js` | Alle berekeningen |
| `js/acties.js` | Wijzigingen aan de gegevens |
| `js/importeren.js` | Excel lezen |
| `js/opslag.js` | Bewaren, back-up en controle |
| `js/schermen/` | Eén bestand per scherm |
| `sw.js` | Offline werken en updates |
| `tests/` | Automatische tests met verzonnen gegevens |
| `vendor/` | SheetJS 0.20.3 van cdn.sheetjs.com (licentie: Apache 2.0) |
