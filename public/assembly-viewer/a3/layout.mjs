export const template = `<header><button type="button" id="exit" aria-label="Zurück zur Werkstatt" title="Zurück zur Werkstatt">←</button><div class="brand"><div id="brandIcon"></div>3D-Explorer</div><div class="headerBtns"><button id="info" aria-label="Modellhinweise" title="Modellhinweise"></button><button id="reset">Zurücksetzen</button></div></header>
<main>
<section class="workspace">
<div class="vehicle"><div><h1>Audi A3 <span>8P</span></h1><p>2.0 FSI <i></i> 110 kW <i></i> 3-Türer</p></div><div id="views"></div></div>
<div class="stage">
<div id="model" aria-label="Interaktives Fahrzeugmodell"><canvas id="shade"></canvas></div>
<div id="loading" role="status"><div class="loader"></div><strong>3D-Modell wird geladen</strong><progress value="0" max="1"></progress></div>
<div id="tools"><button id="plus" title="Vergrößern" aria-label="Vergrößern"></button><button id="minus" title="Verkleinern" aria-label="Verkleinern"></button><button id="fit" title="Ansicht einpassen" aria-label="Ansicht einpassen"></button></div>
<div id="modes"></div>
<div id="selected" hidden></div>
<div id="hover" hidden></div>
</div>
<div class="dock"><div id="options"></div>
<div class="explode"><label for="distance">Teile trennen</label><input id="distance" type="range" min="0" max="100" step="1" value="0"><output id="pct" for="distance">0%</output></div></div>
<div id="note">Ziehen zum Drehen · Mit zwei Fingern zoomen · Bauteil antippen</div>
</section>
<aside><div id="paneltop"><h2>Bauteile <span id="total"></span></h2><button id="closemenu" aria-label="Schließen"></button></div>
<div class="find"><span id="mag"></span><input id="search" type="search" placeholder="Deutsch oder Albanisch" aria-label="Bauteile suchen"></div>
<div id="listhead"></div><div id="list"></div></aside>
<div id="backdrop"></div><button id="openmenu">Bauteile</button>
</main>
<dialog id="about" aria-labelledby="infoTitle">
  <div class="modalhead"><h2 id="infoTitle">Modellhinweise</h2><button id="close" aria-label="Schließen"></button></div>
  <p>Audi A3 8P · 2.0 FSI mit Schaltgetriebe und Frontantrieb. Die 211 Bauteile und Baugruppen lassen sich einzeln auswählen.</p>
  <p>Maße, Einbauorte und Bewegungen sind vereinfacht. Einzelne Befestigungen, Leitungen und Kleinteile fehlen. Das Modell ist keine Werkszeichnung.</p>
  <p>Die Lagersuche vergleicht Bezeichnungen. Vor dem Einbau die Teilenummer und Fahrzeugvariante prüfen. Es findet kein FIN-Abgleich statt.</p>
</dialog>
<dialog id="stock" aria-labelledby="stockTitle">
 <div class="modalhead"><h2 id="stockTitle">Im Lager suchen</h2><button id="closeStock" aria-label="Schließen"></button></div>
 <strong id="stockPart"></strong>
 <label for="stockInput">Artikelname oder Artikelnummer</label>
 <input id="stockInput" type="search" autocomplete="off" />
 <p>Treffer nach Bezeichnung oder Artikelnummer. Die Passgenauigkeit bitte separat prüfen.</p>
 <div id="stockList"></div>
</dialog>`;
