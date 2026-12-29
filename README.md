# The Argent Library — interactive concept prototype

Two standalone, interactive library concepts for argentgryphon.com.

Public previews:

- **Prototype 01 — first person:** https://tlauen.github.io/argentgryphon-prototype/
- **Prototype 02 — overhead pixel RPG:** https://tlauen.github.io/argentgryphon-prototype/prototype-2.html

Source: https://github.com/tlauen/argentgryphon-prototype
The interface is English to match the existing site. No build system or framework is required.

## Run

On macOS, you can double-click `Start.command`, then open the displayed address.

Or run from Terminal:

```sh
cd /Users/torbjorn/Downloads/argent-library-prototype
python3 -m http.server 8765 --bind 127.0.0.1
```

Open http://127.0.0.1:8765 in a modern browser. Stop with Ctrl+C.
Serve the folder over HTTP; opening index.html directly does not allow the JSON fetches.
For a different computer, change the `cd` path to the copied folder.

## Explore

- Start in darkness; click **Utevo lux**, or press **L**, to cast light.
- **W / Up** walks forward; **S / Down** walks back. Touch buttons are provided.
- Click a nearby shelf or a named collection to inspect its volumes.
- **Browse all books** offers a searchable alternative to the spatial view.
- Public volumes open in a chapter reader. Original-source links are provided.
- **Explore as** previews how role-bound gates could look. Try Visitor, Companion,
  Illuminated, Lorekeeper, Oathsworn, and a Legion rank.

## What is implemented

- A low-resolution Canvas software raycaster: floor slabs, wooden ceiling, bookcases,
  stone piers and pointed arches, transparent iron gates, sconces, dynamic light and drifting dust.
- A long central aisle with collections on both sides, open shelves nearest the entrance,
  and role-bound chambers further in.
- Small original 32×32 pixel inventory books in varied colours with clasps and fittings.
- A searchable catalogue and a responsive chapter reader using the existing public texts.
- Keyboard and touch controls, native modal dialogs, and reduced-motion support.

## Source files

- `index.html`: page structure and accessible controls.
- `style.css`: responsive layout, local fonts and reader styling.
- `app.js`: shared catalogue, demo access model, pixel books and sanitised reader.
- `hall.js`: first-person raycaster and animation for prototype 01.
- `prototype-2.html`, `tiles.css`, `tiles.js`: overhead tile world and controls for prototype 02.
- `tibia-art.js`, `data/tibia-art.json`, `assets/tibia/`: selected original Tibia sprites,
  object composition and lossless loading atlas.
- `data/library.json`: public library snapshot; includes sealed metadata stubs.
- `data/ranks.json`: existing public rank definitions.
- `assets/`: locally downloaded crest, fonts and requested spell icon.

The copy of the public library contains **13 open volumes / 32 entries**, and **12 sealed
metadata entries**. Source HTML is stripped to permitted readable formatting before display.
No attempt was made to retrieve private texts, authenticate, or modify the live site.

## Handover / production integration

The project is deliberately dependency-free. The existing site owner can use the complete
prototype or lift the renderer and styling into the current site.

1. Review and approve the look, room arrangement and naming. The grouping of volumes into
   rooms is a proposed visual organisation, not a claim about the existing physical lore.
2. Replace the snapshot loader with the current source of public library/rank data.
3. Replace the demo role picker with the authenticated `/api/me` response, and obtain only
   authorised private volumes from the existing `/api/sealed` endpoint.
4. Have the server decide which exact volumes the user can access. The client role simulation
   is scenery only, not authentication or an access-control boundary.
5. Confirm the exact role model: Chancery and Legion are distinct branches; the demo models
   the publicly described rank progression. The Inner Sanctum has separate side gates for
   Oathsworn and Chevalier (also admitting Silverheart). Individual volumes still require their own server permissions.
6. Keep a list/catalogue alternative and check keyboard, touch and performance on target devices.
7. Review asset/content permissions before publication, then integrate into the site's
   existing deployment. The public review prototype is hosted separately on GitHub Pages.

Changing a demo rank can animate/open the corresponding gate but never supplies private
text. Even a demo Warden sees only public texts and sealed book metadata.

## Sources and credits

Public snapshots downloaded 2026-12-21:

- Website and crest: https://argentgryphon.com/
- Library: https://argentgryphon.com/sources/journal.json
- Ranks: https://argentgryphon.com/sources/ranks.json
- Existing public code: https://github.com/equoez/AGWeb
- Local EB Garamond / Cinzel font files: existing site's `/fonts/` directory.
- Requested Light spell icon: TibiaWiki / Tibia (CipSoft), supplied reference:
  https://static.wikia.nocookie.net/tibia/images/4/48/Light.gif/revision/latest?cb=20111113182636&path-prefix=en&format=original
  The image host supplies WebP data despite the `.gif` URL; saved unchanged as `light.gif`.
- Book art reference supplied by the user: https://tibia.fandom.com/wiki/Books
  This page refused automated access. Prototype 01 retains procedural pixel books. Prototype 02 now uses the original
  Tibia book PNGs supplied by the user.

Existing site content, crest and Tibia assets retain their respective owners' rights.
The public GitHub project had no declared licence when checked. This is a review concept, not a licence grant for the source material.

## Verification

The browser smoke test passed on 2026-12-21 in headless Chromium, covering darkness/light,
walking, 25 catalogue entries, search, chapter reading/navigation, sealed volumes, role
previews, both public wings, the Legion gate, keyboard controls and a 390 px mobile layout.
There were no JavaScript errors or failed network requests during the tested flows.
Screenshots are in `previews/`.

Optional: rerun the test while the local server is running:

```sh
npm install
npx playwright install chromium --only-shell
npm test
```

Playwright is a development-only test dependency. The prototype itself needs no npm
installation. `ARGENT_LIBRARY_URL` can override the local URL. Screenshots go to the
system temporary directory, or `ARGENT_SCREENSHOT_DIR` when supplied.

## GitHub Pages

The runtime uses relative asset and data URLs and works under a repository subpath.
The `.nojekyll` file allows GitHub Pages to serve these static files directly.

This prototype uses the public repository `tlauen/argentgryphon-prototype`, with `main`
and `/ (root)` as the GitHub Pages source. The existing library repository remains private.

To reproduce this setup:

1. Put `index.html`, `style.css`, `app.js`, `.nojekyll`, `assets/` and `data/` in the
   repository root, preserving any existing work elsewhere in the repository.
2. In **Settings → Pages**, select **Deploy from a branch**, then the appropriate
   branch (usually `main`) and **/ (root)**. Save.
3. Wait for the Pages build/deployment to complete, then use the URL GitHub displays.

No npm build step is needed. The demo role selector remains a demonstration on Pages;
real Discord login and private-text access require the existing authenticated server.

## Prototype 02 — playable pixel library

A traveller explores the archive from an oblique overhead view inspired by classic tile
RPGs such as Tibia. Environment, character and inventory book art use the original Tibia
sprites supplied by the user, composed locally in Canvas. This is a standalone browser prototype, with no connection to a game server.

- Move in four directions with WASD or the arrow keys. Tap the direction buttons on mobile.
- Click/tap a floor tile to follow a path there; furniture and walls block movement.
- Click a bookcase to walk up to it and browse it, or use E / Inspect nearby.
- The reading desk near the entrance opens a public volume directly.
- Cast Utevo lux to light the area around the traveller.
- Public rooms are nearest the entrance. Deeper gates physically block unauthorised demo ranks.
- A miniature map tracks the traveller. Reading a book preserves the character's position.
- Switching to an unauthorised role inside a sealed room returns the traveller to the aisle.
- Prototype switching links are available at the top of both pages.

The tile map and collision/pathfinding are in `tiles.js`. Original graphics are loaded
and assembled by `tibia-art.js` from `data/tibia-art.json` and `assets/tibia/`. The two
prototypes share public data and the same sanitised book reader through `app.js`.
No private text is introduced by the second prototype.

Run `npm run test:tiles` while the local HTTP server is running to verify keyboard and
click navigation, furniture and gate collision, actual touch events in a mobile browser
context, the chapter reader, rank changes, and the 390 px layout. The original prototype
has a separate regression test, `npm test`.

## User-selected Tibia art

Prototype 02 uses 110 original 32×32 PNG files from the supplied `Tibia-sprites` folder.
The original PNGs are copied unchanged and remain in `assets/tibia/`, with source-file
SHA-256 values in `data/tibia-art.json`. Only the selected files are included, rather
than the entire sprite collection.

- Floors: `00208.png` and `00209.png`, laid in a checkerboard; the red carpet is
  restored along the central aisle.
- Walls: the older white plaster and brown timber set (`00053`–`00068`, selected parts).
- Bookcases: the south-facing `03166`–`03175` family, assembled from native left,
  middle and right sections.
- Traveller: the eight unchanged PNG frames from the supplied `karakter animasjon`
  folder, two for each direction. Each frame lasts 210 ms, matching the supplied GIFs.
  Movement advances in four visible 8 px steps per tile; the first supplied pose is
  used while standing. Reduced motion keeps that pose and moves directly by tiles.
- Desks, chairs, lamps, plants, wall hangings and inventory books also use supplied art.

`atlas.png` packs the selected PNGs without rescaling or changing their pixels, so normal
scene startup fetches one image instead of dozens. Composition uses native 32 px cells
and bottom-right object anchors. The supplied character-animation PNGs are rendered unchanged;
source PNGs are never overwritten. Metadata records the selected source sprite numbers
and item/outfit identifiers for an implementer to review.

Tibia art belongs to CipSoft. This asset replacement was requested by the user for the
prototype; source asset rights are unchanged.

To rebuild the lossless atlas from the committed PNGs after installing the test tools,
run `npm run build:atlas`. The script verifies the source-file hashes first. Neither
GitHub Pages nor normal visitors need to run this development command.

## Archive furnishings and doorway revision

- The east-room bookcase and plant sit against the outer wall at x=26. All five
  eastern thresholds at x=19 are clear, including directly after each door.
- Table lights use the two native `00395` / `00396` frames (source item 2918).
- The end-of-hall statue combines `00531`–`00534` (source item 2027). Only its anchor
  tile forms the solid pedestal. Its upper and left overlap tiles are walkable,
  and the statue is drawn over the traveller there.
- Outside cells use the supplied `00136`–`00151` void set, instead of solid black.
- Wall lamps use the requested south-facing `02968`–`02971` and east-facing
  `02973`–`02975` frames. Standing lights use `02664` between the doors.
- Door frames use the white plaster / brown timber family: source items 1628
  (closed) and 1630 (open). The incorrectly selected bamboo-frame family is removed.
  Public-room door objects are present and permanently open; restricted rooms continue
  to use the existing demo rank rules.
- Two entrance display tables carry the original Argent Gryphon shield (`00296`)
  unchanged and at its native pixel size. There is no wall-mounted adaptation.
  The traveller uses the user-supplied two-frame animation in all four directions.

The sprite manifest and atlas requests are revisioned together to prevent old cached
art from being mixed with a newly deployed scene.

## Bookcase south ends and taller game area

Each room has two south-facing shelf rows assembled from the original left, middle
and right sections in `03166`–`03175`. East-room doorways remain clear.

The game area and its controls share one grid column; the sidebar spans both rows. This
removes the empty strip caused by the taller sidebar holding the controls below the
shorter game view. The game view uses the available screen height after the header and controls.
Canvas width and height follow the actual display area, so larger screens can show
more tiles while every tile stays square. Mobile retains touch
controls directly below the game view. Layout checks cover 768, 820, 1024 and 1440 px.

## Room furnishings and table comparison

Room floors use `02173`–`02181`, with separate edge and corner pieces. Southwest
wall ends retain a full vertical wall; the neighbouring horizontal wall closes the corner. Four hall decorations combine the requested
banner and wall-hanging families. Chalkboards `02964`/`02965` open a catalogue for
the room beside them. The stationary archivist uses `03606`, away from the door.

Reading tables use the supplied Small Table image unchanged, with book `00514`
in place of the paper and the animated candle. `bord-variantar.html` compares that
table, both native `00375`–`00378` table pairs, and the book alone at the same scale.
The larger-looking table has not replaced the selected Small Table in the game.

The selected reading table is `00523` (native item 2319). The book `00514` is
drawn at 24 px, twice its former width and height. The comparison page shows all
three table options with that book and candle.

Room chairs use the requested north-facing `00522` (native item 2358), aligned
south of each reading table. The previous green chair sprite is removed.

Every doorway has one room-catalogue board to its north and one wall lamp to its
south, on both sides of the hall. No other boards or wall lamps are placed.

The hall reading table uses book `01220`; room tables retain `00514`. Ground
beneath the room-side wall bases matches the yellow room floor. Exposed outer
south/east wall bases and the exterior use void instead of hall checkerboard.

## Bygg ditt eige hus

Opne `builder.html`, eller vel **Bygg huset** i prototype 2. Byggjaren opnar det
standardkartet første gong og den lokale kladden din ved neste besøk.

1. Vel grafikk frå paletten og trykk eller dra over rutene. Golv og teppe er eit
   eige lag; du kan endre golvet utan å fjerne møblar eller veggar. Gult golv og
   teppe har automatiske kantar. For gult golv kan du òg velje kantdelane sjølv.
2. Bruk **Flytt** for å dra ein ting, eller trykk på tingen og deretter ei ledig
   rute. **Fjern ting** beheld golvet. Statuen flyttar/fjernar alle fire rutene sine.
3. Vel **Personar og start** for å flytte startstaden eller mannen i svart kappe.
   Tavler, lamper og banner blir plasserte på eksisterande veggar.
4. Under **Rom og tilgang** vel du samling, side og tilgang for nye dører og
   bokhyller. Tilgang er framleis berre ei demonstrering av roller, ikkje Discord.
5. **Prøv huset** opnar kladden i ei ny fane. Den vanlege prototypen er uendra.
   **Last ned kart** gir ei JSON-fil du kan sende vidare; **Opne kartfil** les henne
   inn att. Import, tømming og henting av standardkartet kan angrast.

Kladden blir lagra etter kvar handling i `localStorage` i denne nettlesaren.
Nedlasting gir ei eiga kopi du kan ta vare på eller opne på ei anna maskin. Ingen
endringar blir sende til ein server eller skrivne til GitHub. På mobil bruker du
**Dra kartet** for å sveipe utsnittet og storleikveljaren for å zoome.

`library-map.js` byggjer originalkartet og teiknar spritane for både spelet og
byggjaren. `map-file.js` validerer kartformatet `argent-library-map`, utgåve 1, med
separate golv, teppe, ting, veggpynt og startstad. Importerte kart kan berre vise til
kjende ressursar og samlingsmetadata; dei inneheld ikkje kode eller boktekstar.
Standardkartet er 29 × 36 ruter, og import støttar opptil 64 × 64.

`npm run test:builder` testar teikning, angre/gjer om, flytting, golv under møblar,
startstad, tilgang i eiga førehandsvising, uendra offentleg prototype, nedlasting
og import, ugyldige filer, lagring ved ny lasting, statuar, nullstilling og mobil.

## First light and screen sizing

Prototype 02 starts immediately by candlelight, with **Utevo lux** switched off.
Movement and **Utani hur** are available as soon as the graphics load. Utevo lux
remains an optional light toggle next to the movement controls.

The first-person view has a large **Utevo lux** button centred inside the game
window. The entrance prompt stays gone when the light is later switched off.

`tiles.js` measures the available screen height and the control bar, including when
fonts load or the window changes size. Canvas pixel dimensions vary with both the
width and height of the display; they are no longer fixed at 384 or 640 pixels wide.
Large views can include void beyond the map edges. Short screens use a compact
control row. `npm run test:start` checks the centred first-person prompt, immediate dark Tibia entry,
light toggling, live resizing and viewport fit at seven screen sizes.

Byggjaren har eigne val for **Vegg · nord–sør**, **Vegg · aust–vest** og
**Hjørnestolpe · nordvest** (native item 1283). Desse beheld den valde veggdelen
uavhengig av naboveggane; det automatiske veggvalet finst framleis. `wallPiece`
blir lagra i kartfila og følgjer med ved flytting, angre, import og førehandsvising.

## Standardkart

`data/default-map.json` er kartfila brukaren leverte 21. desember 2026
(`argent-bibliotek-2026-12-21 (2).json`). Seinare er to ståande lys lagde til
ved statuen i nordenden, på (11,1) og (16,1). Dei to lysa vart flytta frå
(11,31) og (16,31), som igjen er vanlege golvruter. Nordveggen har eitt banner på
(14,0), rett bak statuen; dei to tidlegare nordbannera er fjerna. `library-map.js`
lastar og validerer henne før spelet og byggjaren startar. Både den offentlege
prototypen, ein ny byggjekladd og **Hent standardkartet** bruker denne fila.
Eksisterande lokale kladdar blir bevarte.

## Stødig spelrute, nye banner og statue

Spelruta held storleiken medan spelaren går og tekstane endrar seg. Storleiken blir
berre rekna på nytt ved endra nettlesarvindauge eller første ferdige fontlasting.
Desktop-ruta har høgst 1,8 i breidd/høgd, og sidepanelet rullar innanfor same høgd
som spelruta og kontrollane. Introduksjonen kjem ikkje att når lyset blir sløkt,
heller ikkje i førstepersonsprototypen.

Skjolda på bord er flytta fire originale pikslar sørover og fire mot venstre.
`assets/griffin-banner.png` er den uendra PNG-fila brukaren leverte. Byggjaren
tilbyr henne som veggpynt. Gamle banner er tekne bort frå standardkartet og frå
paletten. Eksisterande nettlesarkladdar får ei eingongs, angrbar opprydding av
berre dei gamle bannera.

E ved statuen viser «Roderic Rivershaw, Founder & Keeper of Records» over statuen
og i tekstfeltet. Heile fotavtrykket kan inspiserast. `tests/scene-details.cjs`
kontrollerer stabil storleik, proporsjonar, lys, bannerryddejobben, skjolda og
statueinnskrifta. Byggjartesten kontrollerer nytt banner i kartfil og førehandsvising,
og at oppryddinga bevarer resten av kladden og kan angrast.

Begge nye bannerretningane finst under Lys og pynt: sør frå
`griffin banner tibia.png` og aust frå `east64.png`. Begge PNG-filene er brukte
uendra og blir tekne med ved lagring, import og førehandsvising.

## Bannerplassering, statuedjupn og lyskjelder

Bannera blir plasserte på sjølve veggflata: sørbanneret blir flytta 16 pikslar ned
og austbanneret 16 mot høgre for å kompensere for lufta i dei leverte 64 px-bileta.
Alle veggflater på ei rad blir teikna før pynten på rada. Byggjar og spel deler
den same teiknerekkjefølgja. Bileta er framleis uendra.

Det er mogleg å gå på dei øvre rutene og venstreruta i statuefotavtrykket. Berre
sjølve ankerruta i sokkelen blokkerer. Djupnesortering etter rad og deretter kolonne
legg statuen framfor spelaren både bak og til venstre for han.
Stearinlys på bord, ståande lys og begge retningar av vegglamper lyser no opp
omgivnadene uavhengig av Utevo lux. Ein felles mørkemaske blir lyst opp av kvar
kjelde, med varme glødar og svak flakking (av ved redusert rørsle).

`tests/light-and-depth.cjs` kontrollerer bannerposisjon og teiknerekkjefølgje,
gåing bak statuen og at kvar lyskjeldefamilie gir målbar lysauke på golvet når
Utevo lux er av. Ei gyldig lokal førehandsvising kan starte utan standardkartet
frå nettet; standardkartlastaren prøver på nytt ved korte nettverksfeil.

## Figuren sine eigne animasjonar

`assets/character-animation/` inneheld `nord1/2.png`, `sor1/2.png`,
`aust1/2.png` og `vest1/2.png`, kopierte uendra frå brukarens mappe
`karakter animasjon`. Filreferansar, SHA-256 og GIF-timing (210 ms per ramme) er
registrerte i `data/tibia-art.json`. Ingen fargemaske eller omfarging blir brukt.
Dei gamle native figur- og maskerammene er fjerna frå atlaset.

Gåsyklusen held fram gjennom fleire steg. Stopp og blokkert vegg gir første
ramme, og rolleendringar nullstiller rørsla. Det visuelle steget er delt i fire
8 px hopp for ei mindre glatt rørsle. Namnet **Archivist** blir teikna over mannen
i svart kappe i same stil som **Traveller**.

`npm run test:character` kontrollerer filintegritet, begge rammene i kvar retning,
pikselsteg, ståpositur, kollisjon, namneetikettar og dei flytta lysa i nord.

## Utani hur · haste

Prototype 02 har ein eigen **Utani hur**-knapp ved lysspelet. Knappen eller **H**
slår haste av/på etter at biblioteket er starta. Haste er uavhengig av Utevo lux
og aukar både farten med tastane og trykk-for-å-gå. Vanleg steg er 210 ms, haste
120 ms. Dei same leverte figurfilene og fire synlege pikselsteg blir brukte;
gåsyklusen får tilsvarande høgare tempo. Eit pågåande steg beheld si eiga lengd,
slik at byte av fart ikkje flyttar figuren bakover.

`assets/haste.gif` er ikonet brukaren lenkja til:
https://static.wikia.nocookie.net/tibia/images/d/dc/Haste.gif/revision/latest?cb=20111113182333&path-prefix=en&format=original
Knappane er samla i ei eiga spellgruppe, med aktiv-status og «Utani hur!» over
figuren ved aktivering. `npm run test:haste` kontrollerer ikon, aktivering, H,
berøring, lys-uavhengigheit og målt fart med både tastar og klikkrute.

The traveller sits 6 native pixels higher and 9 pixels left on chair tiles; the nameplate and spell speech follow the same offset.


## Current authored-library preview

`prototype-2.html` now uses the author's native Argent Library map. The window
is square, defaults to 608 × 608, and remembers the visitor's preferred size.
The rank selector sits below the character card and above the minimap. The
Archivist answers from up to three tiles away; stairs display a speech prompt
next to Traveller. Lower floors are visible through openings.

The Pages edition is fully static: `data/argent-world.json` and
`assets/argent-world-atlas.png` provide the map and its referenced sprite pixels.
`data/argent-books.json` includes the three public volumes (12 texts) and anonymous
sealed placeholders for the other collections. No member-only text, private
book title or private slug is included in this export. Preview ranks demonstrate
the map's doors; they are not Discord authentication.

All visitor-facing controls and guidance are in English. The old browser-builder
link has been removed from this page; authoring happens in the local map editor.

To smoke-test a static server, run `tests/argent-library.cjs` with
`ARGENT_STATIC_PREVIEW=1` and `ARGENT_TEST_URL` pointing to the published page.

Stairs and ladders require standing on their exact tile before E can change
floor. Clicking a stair walks onto it without activating it. Knightly tables
block movement; Knightly chairs and stairs raise Traveller, the nameplate and
the speech anchor 6 pixels up and 9 pixels left without changing map coordinates.
