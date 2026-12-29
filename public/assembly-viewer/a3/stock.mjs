// Look up labels only. The geometry contains no OE/FIN fitment data.
export function termFor(name) {
  return name
    .replace(
      /\s+(?:vorn|hinten|links|rechts|unten|oben|der |und |\d+).*$/iu,
      "",
    )
    .trim();
}
function normalize(value) {
  return value
    .toLowerCase()
    .replace(/ß/g, "ss")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}
export function lookup(items, query) {
  const tokens = normalize(query).split(" ").filter(Boolean);
  if (!tokens.length) return [];
  return items.filter(({ name, sku }) => {
    const text = normalize(name + " " + sku);
    return tokens.every((token) => text.includes(token));
  });
}
export function connectStock(root, actions, icon) {
  const byId = (id) => root.getElementById(id);
  const dialog = byId("stock"),
    input = byId("stockInput"),
    list = byId("stockList");
  byId("closeStock").innerHTML = icon("x");
  byId("closeStock").onclick = () => dialog.close();
  function search() {
    const matches = lookup(actions.inventory(), input.value);
    list.replaceChildren();
    if (!matches.length) {
      list.textContent = input.value.trim()
        ? "Keine Treffer. Suchbegriff ändern oder Artikelnummer eingeben."
        : "Bitte einen Suchbegriff eingeben.";
      return;
    }
    for (const { id, name, sku, quantity } of matches.slice(0, 40)) {
      const row = document.createElement("button"),
        detail = document.createElement("small");
      row.type = "button";
      row.textContent = name;
      detail.textContent =
        sku + " · Bestand " + quantity + " · Artikel öffnen →";
      row.append(detail);
      row.onclick = () => {
        dialog.close();
        actions.openPart(id);
      };
      list.append(row);
    }
    if (matches.length > 40)
      list.append("Erste 40 Treffer. Suche bitte eingrenzen.");
  }
  input.oninput = search;
  return (name) => {
    byId("stockPart").textContent = name;
    input.value = termFor(name);
    search();
    dialog.showModal();
    input.focus();
    input.select();
  };
}
