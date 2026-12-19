# GoedGestemd — Design Document

## 1. Concept & Naamgeving
**GoedGestemd** is een minimalistische, permanente gitaarstemmer voor iPhone (en desktop), gebouwd als statische Progressive Web App (PWA) zonder frameworks, build-stappen of backend.

- **Applicatienaam:** `GoedGestemd`
- **Korte naam (iOS beginscherm):** `GoedGestemd`
- **Taal:** Nederlands
- **Ontwerpdoel:** Rustig, direct leesbaar vanaf een gitaarstandaard, en volledig afgestemd op langdurig gebruik in zowel daglicht als schemerige oefenruimtes.

---

## 2. Kleurenpalet
De volledige interface, PWA-manifest en app-iconen zijn opgebouwd rond één vast vijfkleurenpalet:

| Kleurnaam | Hex | Rol in GoedGestemd |
| :--- | :--- | :--- |
| **Ash Grey (Light)** | `#CCDAD1` | Primaire typografie, actieve stemnaald (zuiver), primaire CTA-knop (`Start stemmen`) |
| **Ash Grey (Sage)** | `#9CAEA9` | Secundaire tekst, "zuiver"-accent (sweetspot, rand & glow), geselecteerde snaar |
| **Grey Olive** | `#788585` | Subtiele kaders, schaalverdeling, secundaire labels |
| **Dim Grey** | `#6F6866` | Sterkere randen, stemmeter-track accent, inactieve/stop-knop |
| **Deep Mocha** | `#38302E` | Hoofdachtergrond, iOS statusbalk (`theme-color`), icoonachtergrond |

> **Afgeleide oppervlakken:** Kaarten (`--surface: #433A38`) en subtiele hover/actieve vlakken (`--surface-alt: #4F4543`) zijn directe mengtinten tussen **Deep Mocha** (`#38302E`) en **Dim Grey** (`#6F6866`) zodat het palet volledig coherent blijft.

---

## 3. Typografie & Layout
- **Lettertype:** Systeemfont-stack (`-apple-system, BlinkMacSystemFont, "SF Pro Display", "Segoe UI", Roboto, sans-serif`) zodat de app op iOS native aanvoelt en geen externe fonts hoeft te downloaden.
- **Cijferuitlijning:** `font-variant-numeric: tabular-nums` op frequentie (`Hz`), afwijking (`ct`) en schaalverdeling (`-50 / 0 / +50`) voorkomt verspringen tijdens het stemmen.
- **Mobile-first & Safe Area:**
  - Maximale breedte `460px`, gecentreerd.
  - Gebruik van `100dvh` en `env(safe-area-inset-top)` / `env(safe-area-inset-bottom)` voor naadloze weergave onder de iPhone Dynamic Island / home-indicator in standalone PWA-modus.
  - Touch-vriendelijke knoppen zonder tekstselectie (`user-select: none`).

---

## 4. Visuele Status & Feedback
1. **Ruststand:** Toont `—` en de instructie *"Tik op Start om te stemmen"* met een rustige Deep Mocha kaart en een heldere Ash Grey `#CCDAD1` startknop.
2. **Luisterend / Off-tune:** De naald beweegt vloeiend over de `-50` tot `+50` cents-schaal; de status geeft direct aan of de snaar strakker (*te laag*) of losser (*te hoog*) gedraaid moet worden.
3. **Zuiver (`±5 cents`):** De stemmeter-sweetspot, de rand van de tunerkaart en de grote nootnaam lichten rustig op in **Sage** (`#9CAEA9`) en **Ash Grey** (`#CCDAD1`) met de melding **Zuiver!**.
4. **Snaarvergrendeling (Doel-modus):** Tikken op een van de zes standaard snaren (`E2`, `A2`, `D3`, `G3`, `B3`, `E4`) vergrendelt de referentiefrequentie; nogmaals tikken keert terug naar **Automatisch**.

---

## 5. Icoonontwerp
- **Vormtaal:** Minimalistische, symmetrische stemmeter-boog met een centrale naald en subtiel draaipunt — direct herkenbaar als stemapparaat zonder drukke details.
- **Kleurgebruik:** **Deep Mocha** (`#38302E`) achtergrond (maskable-proof met ruime veiligheidsmarge voor het iOS-squircle masker), **Grey Olive** (`#788585`) boog, **Sage** (`#9CAEA9`) middenzone/ankerpunt en **Ash Grey** (`#CCDAD1`) naald.
- **Bestanden:** `icon.svg` (vector favicon), `icon-192.png` (PWA + Apple Touch Icon), `icon-512.png` (hoge-resolutie PWA splash/maskable icon).

---

## 6. Technische Randvoorwaarden (iOS & GitHub Pages)
- **Zero-build statische bestanden:** Alle code (`index.html`, `styles.css`, `yin.js`, `app.js`, `manifest.json`, `sw.js`) staat in de root met uitsluitend relatieve `./`-paden, zodat hosting op `https://<user>.github.io/GoedGestemd/` direct werkt.
- **iOS Web Audio & Microfoon:** `navigator.mediaDevices.getUserMedia` en `AudioContext` worden strikt pas aangeroepen binnen de click-handler van de startknop, met echo-onderdrukking, ruisonderdrukking en AGC uitgeschakeld voor nauwkeurige YIN-pitchdetectie.
- **Offline werking:** De Service Worker (`sw.js`) cachet alle essentiële assets na het eerste bezoek voor offline gebruik in de oefenruimte.
