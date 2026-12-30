import * as T from "../three.module.min.js";
import { OrbitControls } from "../OrbitControls.js";
import { GLTFLoader } from "../GLTFLoader.js";
import { createRenderer } from "./render.mjs";
import { icon } from "./icons.mjs";
import { template } from "./layout.mjs";
import { connectStock } from "./stock.mjs";

const hintById = {
  block:
    "Der Zylinderblock umschließt die Zylinder. Unter „Kolben“ siehst du die beweglichen Teile.",
  crank: "Die Pleuel übertragen die Bewegung der Kolben auf die Kurbelwelle.",
  cam: "Die Nockenwellen drehen sich mit halber Kurbelwellendrehzahl.",
  rotor:
    "Der Bremssattel drückt die Beläge auf die mit dem Rad rotierende Scheibe.",
  timing:
    "Zahnriemen und die Kette zwischen den Nockenwellen sind getrennt dargestellt.",
  gearbox:
    "Schematisches Sechsganggetriebe. Die Zahnradpaare zeigen keine Werksübersetzungen.",
};

export async function mountA3(element, actions, signal) {
  if (signal.aborted) return;
  const root = element.shadowRoot || element.attachShadow({ mode: "open" });
  root.innerHTML = template;
  const sheet = document.createElement("link");
  sheet.rel = "stylesheet";
  sheet.href = new URL("./style.css", import.meta.url).href;
  const styled = new Promise((resolve, reject) => {
    signal.addEventListener("abort", resolve, { once: true });
    sheet.onload = resolve;
    sheet.onerror = reject;
  });
  root.prepend(sheet);
  let resizeObserver, hoverTimer;
  const openStock = connectStock(root, actions, icon);
  const $ = (id) => root.getElementById(id),
    v = (...args) => new T.Vector3(...args);
  const groups = [
    ["body", "Karosserie"],
    ["engine", "Motor"],
    ["drive", "Antrieb"],
    ["wheels", "Räder"],
    ["brakes", "Bremsen"],
    ["susp", "Fahrwerk und Lenkung"],
    ["inside", "Innenraum"],
    ["cool", "Kühlung und Klima"],
    ["elec", "Elektrik"],
    ["exhaust", "Abgasanlage"],
    ["fuel", "Kraftstoff"],
    ["structure", "Rahmen"],
  ];
  const views = {
    full: "Auto",
    inner: "Innen",
    eng: "Motor",
    moving: "Kolben",
    under: "Unterbau",
  };
  const dir = {
    full: [-0.85, 0.48, 1.14],
    inner: [-0.86, 0.93, 1.13],
    eng: [-1.42, 1.14, 0.46],
    moving: [-1.55, 0.47, -0.78],
    under: [-0.47, -1.62, 1.05],
  };
  const pivots = {
    hood: [[-0.946, 0.92, 0], [0, 0, -1], 1.04],
    doorL: [[-0.84, 0, 0.81], [0, 1, 0], -0.82],
    doorR: [[-0.84, 0, -0.81], [0, 1, 0], 0.82],
    hatch: [[1.51, 1.35, 0], [0, 0, -1], -1.1],
  };
  const parts = [],
    hide = new Set(),
    scene = new T.Scene(),
    camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.005, 85);
  let renderer,
    orbit,
    selected,
    isolated = false,
    current = "full",
    system = "",
    query = "",
    amount = 0,
    opened = { hood: 0, doorL: 0, doorR: 0, hatch: 0 },
    anim = null,
    turn = 0,
    running = false,
    drag = false,
    frame = 0,
    last = 0,
    oldSize = "",
    fitPending = false;
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const narrow = matchMedia(
    "(max-width:780px), (max-height:510px) and (orientation:landscape)",
  );
  const selectColor = new T.MeshStandardMaterial({
    color: 0xff6a24,
    metalness: 0.25,
    roughness: 0.36,
    side: T.DoubleSide,
  });
  const ghost = new T.MeshStandardMaterial({
    color: 0x9eb7d5,
    transparent: true,
    opacity: 0.11,
    roughness: 0.7,
    metalness: 0,
    side: T.DoubleSide,
  });
  const loading = $("loading"),
    host = $("model");
  const btn = (label, sym, fn, on) => {
    let b = document.createElement("button");
    b.type = "button";
    b.innerHTML = (sym ? icon(sym) : "") + label;
    b.onclick = fn;
    if (on !== undefined) b.setAttribute("aria-pressed", String(!!on));
    return b;
  };
  for (let [el, name] of Object.entries({
    info: "info",
    brandIcon: "cube",
    mag: "search",
    close: "x",
    closemenu: "x",
    reset: "reset",
    plus: "plus",
    minus: "minus",
    fit: "fit",
    openmenu: "layers",
  }))
    $(el).insertAdjacentHTML("afterbegin", icon(name));
  root
    .querySelector(".explode label")
    .insertAdjacentHTML("afterbegin", icon("layers"));
  $("exit").onclick = actions.close;
  $("reset").ariaLabel = "Zurücksetzen";
  $("info").onclick = () => $("about").showModal();
  $("close").onclick = () => $("about").close();
  function menu(show) {
    element.classList.toggle("panel", show);
    if (!show) $("search").blur();
  }
  $("openmenu").onclick = () => menu(true);
  $("backdrop").onclick = $("closemenu").onclick = () => menu(false);
  function isCore(id) {
    return /^(crank$|crankgear|piston|conrod|cam|vi[12]|ve[12]|plug|inject|timing|tension|pump)/.test(
      id,
    );
  }
  function allowed(p) {
    switch (current) {
      case "full":
        return true;
      case "inner":
        return p.cat !== "body";
      case "under":
        return !["body", "inside", "structure", "wheels"].includes(p.cat);
      case "eng":
        return (
          (["engine", "drive", "elec"].includes(p.cat) &&
            !p.id.startsWith("shaft") &&
            !["battery", "ecu", "harness", "fuse", "mountL", "mountR"].includes(
              p.id,
            )) ||
          p.id === "manifold" ||
          p.id === "ac"
        );
      case "moving":
        return isCore(p.id);
    }
  }
  const pickable = [];
  function refresh() {
    pickable.length = 0;
    for (const p of parts) {
      p.node.visible = isolated
        ? p === selected
        : allowed(p) && !hide.has(p.id);
      if (p.node.visible && !p.context) pickable.push(...p.meshes);
      for (const m of p.meshes)
        m.material =
          p === selected
            ? renderer.material(selectColor)
            : p.context && selected && !isolated
              ? renderer.material(ghost)
              : m.normalMat;
    }
    invalidate();
  }
  function poseAt(obj, point, axis, theta) {
    obj.quaternion.setFromAxisAngle(v(...axis), theta);
    obj.position
      .copy(v(...point))
      .applyQuaternion(obj.quaternion)
      .negate()
      .add(v(...point));
  }
  // Only articulated nodes change during a frame. View and distance changes
  // still reset every part, including parts hidden in the previous view.
  const engineParts = [], hingedParts = [];
  function pose(nodes = parts) {
    for (const p of nodes) {
      const n = p.node;
      n.quaternion.identity();
      n.position.set(0, 0, 0);
      if (p.hinge) {
        let [pivot, axis, angle] = pivots[p.hinge];
        poseAt(n, pivot, axis, angle * opened[p.hinge]);
      }
      if (current === "moving" && turn) {
        const E = -1.372,
          H = 0.36,
          R = 0.0464,
          L = 0.144,
          az = [0, 0, -1];
        if (/^crank/.test(p.id)) poseAt(n, [E, H, 0], az, turn);
        if (p.id === "camEx" || p.id === "camgear" || p.id === "camIn")
          poseAt(
            n,
            [E + (p.id === "camIn" ? -0.053 : 0.053), 0.678, 0],
            az,
            turn * 0.5,
          );
        if (/^(piston|conrod)/.test(p.id)) {
          const i = +p.id.at(-1),
            s = i === 0 || i === 3 ? 1 : -1,
            dx = R * s * Math.sin(turn),
            dy = R * s * Math.cos(turn),
            dh = dy + Math.sqrt(L * L - dx * dx) - R * s - L;
          if (p.id.startsWith("piston")) n.position.y = dh;
          else {
            poseAt(n, [E, H + R * s, 0], az, -Math.asin(dx / L));
            n.position.add(v(dx, dy - R * s, 0));
          }
        }
      }
      if (amount) {
        let [x, y, z] = p.move;
        n.position.addScaledVector(v(x, z, -y), amount);
      }
      n.updateMatrixWorld(true);
    }
    invalidate();
  }
  function visibleBounds(only) {
    let box = new T.Box3();
    for (let p of parts)
      if (only ? p === only : p.node.visible)
        box.union(p.bounds.clone().applyMatrix4(p.node.matrixWorld));
    return box;
  }
  function frameModel(only = null, restore = false) {
    if (!orbit || !parts.length) return;
    let b = visibleBounds(only);
    if (b.isEmpty()) return;
    let center = b.getCenter(v()),
      direction = restore
        ? v(...dir[current]).normalize()
        : camera.position.clone().sub(orbit.target).normalize();
    if (
      only &&
      only.id.match(/^(rotor|caliper|pad|tyre|rim|hub|shock|knuckle)/)
    )
      direction = v(-0.42, 0.34, only.id.at(-2) === "L" ? 1 : -1).normalize();
    camera.position.copy(center).addScaledVector(direction, 9);
    orbit.target.copy(center);
    camera.lookAt(center);
    camera.updateMatrixWorld();
    let dx = 0,
      dy = 0;
    const inv = camera.matrixWorldInverse.clone();
    for (const p of parts)
      if (only ? p === only : p.node.visible) {
        let a = p.bounds
          .clone()
          .applyMatrix4(inv.clone().multiply(p.node.matrixWorld));
        dx = Math.max(dx, Math.abs(a.min.x), Math.abs(a.max.x));
        dy = Math.max(dy, Math.abs(a.min.y), Math.abs(a.max.y));
      }
    const W = host.clientWidth,
      H = host.clientHeight;
    let fillX = narrow.matches ? 0.92 : 0.89,
      fillY = narrow.matches ? 0.73 : 0.8;
    if (only) {
      fillX = 0.7;
      fillY = 0.64;
    }
    camera.zoom = Math.min(
      250,
      Math.max(
        0.15,
        Math.min((W * fillX) / (2 * dx * 100), (H * fillY) / (2 * dy * 100)),
      ),
    );
    camera.updateProjectionMatrix();
    orbit.update();
    invalidate();
  }
  function resize() {
    if (!renderer) return;
    const w = host.clientWidth,
      h = host.clientHeight;
    if (!w || !h || oldSize === w + "x" + h) return;
    oldSize = w + "x" + h;
    camera.left = -w / 200;
    camera.right = w / 200;
    camera.top = h / 200;
    camera.bottom = -h / 200;
    camera.updateProjectionMatrix();
    renderer.resize(w, h);
    const canvas = $("shade");
    canvas.width = w * 1.5;
    canvas.height = h * 1.5;
    frameModel(isolated || parts.some((p) => p.context) ? selected : null);
    invalidate();
  }
  function shade() {
    const canvas = $("shade"),
      ctx = canvas.getContext("2d"),
      w = canvas.width,
      h = canvas.height;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, w, h);
    if (
      isolated ||
      camera.position.y < orbit.target.y + 0.01 ||
      !["inner", "full"].includes(current) ||
      amount > 0.01 ||
      !parts.some((p) => p.node.visible && p.cat === "wheels")
    )
      return;
    const project = (p) => {
      const a = p.project(camera);
      return [((a.x + 1) * w) / 2, ((1 - a.y) * h) / 2];
    };
    const o = project(v(0, -0.014, 0)),
      xx = project(v(1, -0.014, 0)),
      zz = project(v(0, -0.014, 1));
    ctx.setTransform(
      xx[0] - o[0],
      xx[1] - o[1],
      zz[0] - o[0],
      zz[1] - o[1],
      ...o,
    );
    function spot(x, y, a, b, al) {
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(a, b);
      const g = ctx.createRadialGradient(0, 0, 0.03, 0, 0, 1);
      g.addColorStop(0, "rgba(15,27,42," + al + ")");
      g.addColorStop(0.64, "rgba(15,27,42," + al * 0.59 + ")");
      g.addColorStop(1, "rgba(15,27,42,0)");
      ctx.fillStyle = g;
      ctx.fillRect(-1, -1, 2, 2);
      ctx.restore();
    }
    spot(0.08, -0.03, 2.77, 1.31, 0.34);
    spot(0, 0, 2.42, 1.08, 0.32);
    for (let x of [-1.227, 1.351])
      for (let y of [-0.751, 0.751]) spot(x, y, 0.41, 0.224, 0.68);
  }
  function invalidate() {
    if (!signal.aborted && !frame) frame = requestAnimationFrame(draw);
  }
  function draw(t) {
    frame = 0;
    if (!orbit) return;
    if (anim) {
      let a = Math.min(1, (t - anim.start) / anim.duration);
      a = a * a * (3 - 2 * a);
      for (let key in opened)
        opened[key] = anim.begin[key] * (1 - a) + anim.end[key] * a;
      if (a >= 1) anim = null;
      pose(hingedParts);
    }
    if (running) {
      turn = (turn + Math.min(70, t - last) * 0.0027) % (4 * Math.PI);
      pose(engineParts);
      last = t;
    }
    if (fitPending) {
      fitPending = false;
      frameModel();
    }
    camera.updateMatrixWorld();
    shade();
    renderer.render(scene, camera, drag || !!anim || running);
  }
  function changeHinge(keys) {
    const to = { ...(anim?.end || opened) },
      open = keys.some((k) => !to[k]);
    for (const k of keys) to[k] = open ? 1 : 0;
    const before = { ...opened };
    opened = to;
    pose();
    frameModel();
    opened = before;
    anim = {
      start: performance.now(),
      duration: reduce ? 1 : 480,
      begin: before,
      end: to,
    };
    buttons();
    invalidate();
  }
  function clearFocus() {
    isolated = false;
    selected = null;
    for (const p of parts) p.context = false;
    $("selected").hidden = true;
    $("modes").hidden = false;
  }
  function stop() {
    running = false;
    turn = 0;
    anim = null;
  }
  function chooseView(key) {
    if (!parts.length) return;
    stop();
    current = key;
    hide.clear();
    clearFocus();
    amount = 0;
    opened = { hood: 0, doorL: 0, doorR: 0, hatch: 0 };
    system = "";
    query = "";
    $("search").value = "";
    $("distance").value = 0;
    $("pct").value = "0%";
    pose();
    refresh();
    buttons();
    populate();
    frameModel(null, true);
    $("list").scrollTop = 0;
    menu(false);
  }
  function toggleGroup(cat) {
    let g = parts.filter((p) => p.cat === cat);
    if (!g.some(allowed)) {
      current = "full";
      stop();
      pose();
      g.forEach((p) => hide.delete(p.id));
    } else {
      let mode = g.every((p) => !hide.has(p.id));
      for (let p of g) {
        if (mode) hide.add(p.id);
        else hide.delete(p.id);
      }
    }
    clearFocus();
    refresh();
    buttons();
    populate();
    frameModel();
  }
  function buttons() {
    const viewsEl = $("views");
    viewsEl.replaceChildren();
    for (const [k, n] of Object.entries(views))
      viewsEl.append(btn(n, null, () => chooseView(k), current === k));
    const opt = $("options"),
      modes = $("modes");
    opt.replaceChildren();
    modes.replaceChildren();
    const h = anim?.end || opened;
    if (current === "full") {
      opt.append(
        btn("Haube", "hood", () => changeHinge(["hood"]), h.hood),
        btn("Türen", "door", () => changeHinge(["doorL", "doorR"]), h.doorL),
        btn("Heckklappe", "hatch", () => changeHinge(["hatch"]), h.hatch),
      );
      modes.append(btn("Karosserie aus", "layers", () => chooseView("inner")));
    }
    if (["inner", "full"].includes(current)) {
      let off = parts
        .filter((p) => p.cat === "wheels")
        .every((p) => hide.has(p.id));
      modes.append(
        btn(
          off ? "Räder ein" : "Räder aus",
          "wheels",
          () => toggleGroup("wheels"),
          off,
        ),
      );
    }
    if (current === "inner")
      opt.append(
        btn("Bremsen", "brakes", () => preset("brakes")),
        btn("Innenraum", "inside", () => preset("inside")),
        btn("Rahmen", "structure", () => preset("structure")),
      );
    if (current === "under")
      opt.append(
        btn("Abgasanlage", "exhaust", () => preset("exhaust")),
        btn("Bremsen", "brakes", () => preset("brakes")),
      );
    if (current === "eng") {
      const b = hide.has("gearbox");
      opt.append(
        btn(
          b ? "Getriebe schließen" : "Getriebe öffnen",
          "drive",
          () => {
            if (b) hide.delete("gearbox");
            else hide.add("gearbox");
            clearFocus();
            buttons();
            refresh();
            populate();
          },
          b,
        ),
        btn("Kolben", "engine", () => chooseView("moving")),
      );
      modes.append(btn("Nur Motor", "engine", () => preset("engine")));
    }
    if (current === "moving") {
      opt.append(
        btn(
          running ? "Stopp" : "Animation starten",
          running ? "pause" : "play",
          () => {
            if (!running) {
              amount = 0;
              $("distance").value = 0;
              $("pct").value = "0%";
              if (selected) {
                clearFocus();
                refresh();
                populate();
              }
              pose();
              frameModel(null, true);
              last = performance.now();
            }
            running = !running;
            buttons();
            invalidate();
          },
          running,
        ),
        btn("Zurücksetzen", "reset", () => chooseView("moving")),
      );
    }
    $("modes").hidden = !!selected;
  }
  function preset(cat) {
    if (!parts.some((p) => p.cat === cat && allowed(p))) current = "full";
    clearFocus();
    stop();
    pose();
    hide.clear();
    for (const p of parts) if (p.cat !== cat) hide.add(p.id);
    system = cat;
    query = "";
    $("search").value = "";
    buttons();
    refresh();
    populate();
    frameModel(null, true);
    $("modes").replaceChildren(
      btn("Zurück", "reset", () => chooseView(current)),
    );
  }
  function select(p, fromList = false) {
    if (!p) return;
    if (running) running = false;
    if (selected === p && !fromList) {
      clearFocus();
      refresh();
      buttons();
      populate();
      frameModel();
      return;
    }
    for (const pt of parts) pt.context = false;
    if (fromList) {
      if (!allowed(p)) {
        current =
          p.cat === "engine" ? "eng" : p.cat === "body" ? "full" : "inner";
        if (!allowed(p)) current = "full";
        stop();
        pose();
        hide.clear();
      }
      hide.delete(p.id);
      isolated = false;
      menu(false);
      for (let q of parts) q.context = q !== p;
    }
    selected = p;
    showSelection();
    refresh();
    buttons();
    populate();
    if (fromList) frameModel(p);
  }
  function showSelection() {
    let p = selected;
    if (!p) return;
    const box = $("selected");
    box.hidden = false;
    box.replaceChildren();
    $("modes").hidden = true;
    const top = document.createElement("div");
    top.className = "selTop";
    const label = document.createElement("div");
    label.innerHTML =
      "<strong>" + p.name + '</strong><span lang="sq">' + p.sq + "</span>";
    let closeBtn = btn("", "x", () => {
      clearFocus();
      refresh();
      buttons();
      populate();
      frameModel();
    });
    closeBtn.ariaLabel = "Auswahl schließen";
    top.append(label, closeBtn);
    box.append(top);
    const hint =
      hintById[p.id] ||
      hintById[p.id.slice(0, 3)] ||
      hintById[p.id.slice(0, 5)];
    if (hint) {
      let note = document.createElement("p");
      note.className = "help";
      note.textContent = hint;
      box.append(note);
    }
    let actions = document.createElement("div");
    actions.className = "actionrow";
    actions.append(
      btn("Zoom", "fit", () => frameModel(p)),
      btn(
        isolated ? "Zurück" : "Isolieren",
        "cube",
        () => {
          isolated = !isolated;
          refresh();
          showSelection();
          frameModel(isolated ? p : null);
          populate();
        },
        isolated,
      ),
      btn("Ausblenden", "hide", () => {
        hide.add(p.id);
        clearFocus();
        refresh();
        buttons();
        populate();
        frameModel();
      }),
    );
    if (p.hinge) {
      const open = (anim?.end || opened)[p.hinge];
      actions.append(
        btn(open ? "Zu" : "Auf", null, () => {
          changeHinge([p.hinge]);
          showSelection();
        }),
      );
    }
    const stock = btn("Lager", null, () => openStock(p.name));
    stock.className = "stock-link";
    actions.append(stock);
    box.append(actions);
  }
  function plain(x) {
    return x
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/ß/g, "ss");
  }
  function populate() {
    const root = $("list"),
      top = $("listhead"),
      y = root.scrollTop;
    root.replaceChildren();
    top.replaceChildren();
    const eye = (arr, fn) => {
      const count = arr.filter((p) => p.node.visible).length;
      let b = btn("", count ? "show" : "hide", fn);
      b.className =
        "eye" + (count !== 0 && count !== arr.length ? " half" : "");
      b.ariaLabel =
        (count ? "Ausblenden · " : "Einblenden · ") +
        (arr.length > 1
          ? groups.find((x) => x[0] === arr[0].cat)[1]
          : arr[0].name);
      return b;
    };
    if (system || query)
      top.append(
        btn("Gruppen", "layers", () => {
          system = query = "";
          $("search").value = "";
          populate();
          root.scrollTop = 0;
        }),
      );
    if (hide.size || isolated)
      top.append(btn("Alle anzeigen", null, () => chooseView("full")));
    if (!system && !query) {
      for (const [cat, n] of groups) {
        let items = parts.filter((p) => p.cat === cat),
          el = document.createElement("div");
        el.className =
          "row" + (items.some((p) => p.node.visible) ? "" : " muted");
        let b = btn(
          '<span class="ic">' +
            icon(cat) +
            '</span><span class="catName">' +
            n +
            '</span><span class="amount">' +
            items.length +
            "</span>",
          null,
          () => {
            system = cat;
            populate();
            root.scrollTop = 0;
          },
        );
        el.append(
          b,
          eye(items, () => toggleGroup(cat)),
        );
        root.append(el);
      }
    } else {
      const term = plain(query);
      const matches = parts.filter((p) =>
        query
          ? p.searchText.includes(term)
          : p.cat === system,
      );
      for (let p of matches) {
        let el = document.createElement("div");
        el.className =
          "row" + (p === selected ? " chosen" : p.node.visible ? "" : " muted");
        el.append(
          btn(
            '<span class="catName">' +
              p.name +
              '<small lang="sq">' +
              p.sq +
              "</small></span>",
            null,
            () => select(p, true),
          ),
          eye([p], () => {
            let was = p.node.visible;
            clearFocus();
            if (was) hide.add(p.id);
            else {
              hide.delete(p.id);
              if (!allowed(p)) {
                stop();
                current = "full";
                pose();
              }
            }
            refresh();
            buttons();
            populate();
            frameModel();
          }),
        );
        root.append(el);
      }
      if (!matches.length)
        root.innerHTML =
          '<p class="empty">Kein Treffer. Probiere einen anderen Begriff.</p>';
    }
    root.scrollTop = y;
  }
  $("search").oninput = (e) => {
    query = e.target.value.trim();
    populate();
    $("list").scrollTop = 0;
  };
  $("reset").onclick = () => chooseView("full");
  $("distance").oninput = (e) => {
    if (!parts.length) return;
    running = false;
    amount = Number(e.target.value) * 0.01;
    $("pct").value = e.target.value + "%";
    if (selected) {
      clearFocus();
      refresh();
      populate();
    }
    buttons();
    pose();
    fitPending = true;
  };
  function zoom(f) {
    if (!orbit) return;
    camera.zoom = T.MathUtils.clamp(
      camera.zoom * f,
      orbit.minZoom,
      orbit.maxZoom,
    );
    camera.updateProjectionMatrix();
    invalidate();
  }
  $("plus").onclick = () => zoom(1.25);
  $("minus").onclick = () => zoom(0.8);
  $("fit").onclick = () => frameModel(isolated ? selected : null, true);
  root.addEventListener(
    "keydown",
    (e) => {
      if (e.key !== "Escape" || $("stock").open || $("about").open) return;
      if (element.classList.contains("panel")) {
        e.preventDefault();
        menu(false);
      } else if (selected) {
        e.preventDefault();
        clearFocus();
        buttons();
        refresh();
        populate();
        frameModel();
      }
    },
    { signal },
  );
  function input() {
    const canvas = renderer.canvas,
      ray = new T.Raycaster(),
      active = new Map();
    let start = null;
    function at(e) {
      const r = canvas.getBoundingClientRect();
      ray.setFromCamera(
        new T.Vector2(
          ((e.clientX - r.left) / r.width) * 2 - 1,
          (-(e.clientY - r.top) / r.height) * 2 + 1,
        ),
        camera,
      );
      const hit = ray.intersectObjects(pickable, false)[0];
      return hit?.object?.part;
    }
    canvas.addEventListener("pointerdown", (e) => {
      active.set(e.pointerId, 1);
      start = active.size === 1 ? [e.clientX, e.clientY] : null;
      $("hover").hidden = true;
      clearTimeout(hoverTimer);
    });
    canvas.addEventListener("pointermove", (e) => {
      if (start && Math.hypot(start[0] - e.clientX, start[1] - e.clientY) > 6)
        start = null;
      clearTimeout(hoverTimer);
      $("hover").hidden = true;
      if (!active.size && e.pointerType === "mouse")
        hoverTimer = setTimeout(() => {
          let p = at(e);
          if (p) {
            let tip = $("hover");
            tip.textContent = p.name;
            tip.hidden = false;
            tip.style.left =
              Math.min(e.clientX + 13, innerWidth - tip.offsetWidth - 8) + "px";
            tip.style.top = Math.min(e.clientY + 13, innerHeight - 49) + "px";
          }
        }, 160);
    });
    canvas.addEventListener("pointerleave", () => {
      clearTimeout(hoverTimer);
      $("hover").hidden = true;
    });
    canvas.addEventListener("pointerup", (e) => {
      active.delete(e.pointerId);
      if (
        start &&
        Math.hypot(start[0] - e.clientX, start[1] - e.clientY) <= 6
      ) {
        const p = at(e);
        if (p) select(p);
        else if (selected) {
          clearFocus();
          refresh();
          buttons();
          populate();
          frameModel();
        }
      }
      start = null;
    });
    canvas.addEventListener("pointercancel", (e) => {
      active.delete(e.pointerId);
      start = null;
    });
    orbit.addEventListener("change", invalidate);
    orbit.addEventListener("start", () => {
      drag = true;
    });
    orbit.addEventListener("end", () => {
      drag = false;
      invalidate();
    });
  }
  async function init() {
    const response = await fetch("/api/assembly/a3", {
      signal,
      cache: "no-store",
      credentials: "same-origin",
    });
    if (!response.ok) throw Error("3D-Modell nicht verfügbar");
    const [bytes] = await Promise.all([response.arrayBuffer(), styled]);
    if (signal.aborted) return;
    const gltf = await new GLTFLoader().parseAsync(bytes, "");
    if (signal.aborted) return;
    scene.add(gltf.scene);
    scene.updateMatrixWorld(true);
    renderer = createRenderer(host);
    for (const node of gltf.scene.children) {
      let meta = node.userData;
      let p = {
        ...meta,
        node,
        meshes: [],
        bounds: new T.Box3().setFromObject(node),
      };
      p.searchText = plain(p.name + " " + p.sq + " " + groups.find(([id]) => id === p.cat)[1]);
      if (p.hinge) hingedParts.push(p);
      if (/^(crank|piston|conrod|camEx$|camgear$|camIn$)/.test(p.id)) engineParts.push(p);
      parts.push(p);
      node.traverse((o) => {
        if (!o.isMesh) return;
        o.part = p;
        o.normalMat = renderer.material(o.material);
        o.material = o.normalMat;
        p.meshes.push(o);
      });
    }
    if (parts.length !== 211) throw Error("Modell unvollständig");
    camera.position.set(-5, 3, 7);
    orbit = new OrbitControls(camera, renderer.canvas);
    orbit.minZoom = 0.19;
    orbit.maxZoom = 290;
    orbit.rotateSpeed = 0.75;
    orbit.zoomSpeed = 1.1;
    orbit.screenSpacePanning = true;
    input();
    resize();
    resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(host);
    $("total").textContent = String(parts.length);
    $("openmenu").append(" (" + parts.length + ")");
    loading.hidden = true;
    chooseView("full");
  }

  signal.addEventListener(
    "abort",
    () => {
      stop();
      cancelAnimationFrame(frame);
      clearTimeout(hoverTimer);
      resizeObserver?.disconnect();
      orbit?.dispose();
      scene.traverse((obj) => {
        if (obj.isMesh) obj.geometry.dispose();
      });
      selectColor.dispose();
      ghost.dispose();
      renderer?.dispose();
      element.classList.remove("panel");
      root.replaceChildren();
    },
    { once: true },
  );
  await Promise.all([styled, init()]);
  if (!signal.aborted) $("exit").focus({ preventScroll: true });
}
