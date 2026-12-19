# GoedGestemd

Een simpele, gratis gitaarstemmer die gewoon werkt — zonder reclame, abonnementen of gezeur.

## Waarom dit bestaat
Ik was er helemaal klaar mee dat veel gitaarstemmer-apps in de App Store tegenwoordig vol zit met betaalmuren, pro-abonnementen of schreeuwerige advertenties, alleen maar om zes snaren te stemmen. En om zelf een iPhone-app te sideloaden moet je ofwel jaarlijks betalen voor een Apple Developer-account, of elke 7 dagen opnieuw bouwen.

Dus heb ik, of eigenlijk mijn agent, **GoedGestemd** gemaakt: een simpele web-app die je gratis via Safari gebruikt (of op je beginscherm zet als app) en die daarna zelfs offline werkt.

---

## Direct gebruiken
Open deze link op je telefoon of laptop:

**🔗 [joeymondeel.github.io/goedgestemd](https://joeymondeel.github.io/goedgestemd/)**

### Op je iPhone zetten (aanrader)
1. Open [joeymondeel.github.io/goedgestemd](https://joeymondeel.github.io/goedgestemd/) in **Safari**.
2. Tik onderin op het **Deel-icoon** → **Zet op beginscherm**.
3. Open de app vanaf je beginscherm en tik op **Start stemmen** (geef één keer toegang tot de microfoon).

### Hoe werkt het?
- **Automatisch:** Sla een snaar aan; de stemmer herkent zelf welke noot je speelt (en hint als eerste op de `E2`).
- **Snaar vastzetten:** Tik op `E2`, `A2`, `D3`, `G3`, `B3` of `E4` om op één specifieke snaar te focussen. Nogmaals tikken gaat weer terug naar automatisch.
- **Voortgang & audio-feedback:** Zodra een snaar zuiver staat hoor je een subtiel belletje, verschijnt er een vinkje op die snaar en schuift hij door naar de volgende snaar.
- **3 stijlen:** Kies rechtsboven tussen **Salie**, **Warm Hout** of **Nacht** — je keuze wordt onthouden.

---

## Zelf hosten / Forken
Wil je je eigen versie aanpassen of op je eigen url en of GitHub-account zetten?

1. Klik rechtsboven op **Fork** om de repository naar jouw GitHub te kopiëren.
2. Kleuren of extra stijlen pas je modulair aan in één bestand: [themes.js](./themes.js).
3. Ga in jouw fork naar **Settings → Pages**.
4. Kies bij **Source**: `Deploy from a branch`, selecteer `main` en `/ (root)` en klik op **Save**.
5. Na ongeveer een minuut staat jouw stemmer live op `https://<jouw-gebruikersnaam>.github.io/goedgestemd/`.

---
