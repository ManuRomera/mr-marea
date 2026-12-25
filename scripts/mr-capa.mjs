// Capa MR de la línea MR Fantasía (generada por Trabajo FANTASIA/tools/mejorar.py; no editar en el módulo).
// Piel de dnd5e con modo oscuro, autoimportación en mundo vacío, portada del mundo, brillo de la marca en cada escena
// y diario de créditos. No toca la importación de main.mjs: actúa cuando el ajuste «edition» queda fijado.
const ID = "mr-marea";
const A = `modules/${ID}/assets/mr/`;
const L = (es, en) => (game.i18n.lang?.startsWith("es") ? es : en);
const tag = (x) => x?.flags?.[ID];
/** Caja [x, y, ancho, alto] en fracciones → baldosa. En v14 x/y son el ancla de la imagen (su centro); en v13, la esquina. */
const caja = (s, [x, y, w, h]) => { const c = game.release.generation >= 14 ? 0.5 : 0;
  return { x: Math.round((x + w * c) * s.width), y: Math.round((y + h * c) * s.height), width: Math.round(w * s.width), height: Math.round(h * s.height) }; };
let meta;
const capa = async () => (meta ??= await (await fetch(A + "capa.json")).json());

Hooks.once("init", () => {
  game.settings.register(ID, "piel", {
    name: L("Piel MR en fichas y tiradas", "MR skin on sheets and rolls"),
    hint: L("Da el aspecto de la aventura a las fichas, tiradas y diálogos de dnd5e. Respeta el modo claro u oscuro.",
      "Gives dnd5e sheets, roll cards and dialogs the adventure's look. Follows light or dark mode."),
    scope: "client", config: true, type: Boolean, default: true,
    onChange: (v) => document.body.classList.toggle("mrf-piel-on", v)
  });
  game.settings.register(ID, "dados", {
    name: L("Dados de la aventura (Dice So Nice)", "Adventure dice (Dice So Nice)"),
    hint: L("Propone los dados con los colores de esta aventura a quien no tenga los suyos elegidos.",
      "Offers dice in this adventure's colours to anyone who has not picked their own."),
    scope: "client", config: true, type: Boolean, default: true, requiresReload: true
  });
  game.settings.register(ID, "capa", { scope: "world", config: false, type: Boolean, default: false });
  Hooks.on("renderApplicationV2", (app) => {
    const el = app.element;
    if (el?.classList.contains("dnd5e2")) el.classList.add("mrf-piel");
    if (tag(app.document) && el?.classList.contains("journal-entry")) el.classList.add("mrf-diario");
  });
  Hooks.on("renderChatMessageHTML", (_m, html) => {
    if (html.matches?.(".dnd5e2") || html.querySelector?.(".dnd5e2, .dice-roll")) html.classList.add("mrf-piel");
  });
});

const mundoVacio = () => game.scenes.size <= 1 && !game.actors.size && !game.journal.size && !game.items.size;

async function ofrecer() {
  const m = await capa();
  const l = await foundry.applications.api.DialogV2.wait({
    window: { title: m.titulo[L("es", "en")], icon: "fa-solid fa-book-open" },
    content: `<p>${L("Este mundo está vacío. ¿Importo la aventura ahora? Crea escenas, reparto, diarios y ayudas, y la deja lista en MR- Dirección.",
      "This world is empty. Import the adventure now? It creates scenes, cast, journals and handouts, ready in MR Direction.")}</p>`,
    buttons: [
      { action: "es", label: "Castellano", icon: "fa-solid fa-file-import", default: L(true, false) },
      { action: "en", label: "English", icon: "fa-solid fa-file-import", default: L(false, true) },
      { action: "no", label: L("Ahora no", "Not now"), icon: "fa-solid fa-xmark" }
    ],
    rejectClose: false
  });
  if (l !== "es" && l !== "en") return;
  try { await game.modules.get(ID).api.install(l); } catch (e) { ui.notifications.error(String(e.message ?? e)); }
}

async function marcas() {
  let cajas;
  try { cajas = await (await fetch(A + "marcas.json")).json(); } catch { return; }
  for (const s of game.scenes) {
    const c = cajas[tag(s)?.key];
    if (!c) continue;
    const ya = s.tiles.find((t) => t.flags?.[ID]?.marca), sitio = caja(s, c);
    if (ya) { if (ya.x !== sitio.x || ya.y !== sitio.y) await ya.update({ x: sitio.x, y: sitio.y }, { animate: false }); continue; } // la 1.5.0 la dejaba descolocada en v14
    await s.createEmbeddedDocuments("Tile", [{
      texture: { src: A + "mr-marca.webm", fit: "fill" }, ...sitio, elevation: 1000, locked: true,
      restrictions: { light: false, weather: false }, occlusion: { mode: 0, alpha: 0 }, video: { loop: true, autoplay: true, volume: 0 },
      flags: { [ID]: { marca: true } }
    }]);
  }
}

/** Primeros planos: objetos recortados como baldosas a elevación base × 100; main.mjs da a cada figura la altura de sus pies × 100,
 *  así quien pisa por detrás de la base queda tapado. También se añaden a los mundos importados con versiones anteriores. */
async function primerosPlanos() {
  const piezas = await (await fetch(A + "primer-plano.json")).json();
  for (const s of game.scenes) {
    const L_ = tag(s)?.frontal ? piezas[tag(s).key] : null;
    if (!L_?.length || s.tiles.some((t) => t.flags?.[ID]?.primerPlano !== undefined)) continue;
    await s.createEmbeddedDocuments("Tile", L_.map((p) => ({
      texture: { src: `modules/${ID}/assets/primer-plano/${p.image}`, fit: "fill" },
      ...caja(s, p.rect),
      elevation: Math.round(p.base * 10000) / 100, locked: true, restrictions: { light: false, weather: false }, occlusion: { mode: 0, alpha: 0 },
      flags: { [ID]: { primerPlano: p.base } }
    })));
  }
}

async function creditos(l) {
  if (game.journal.some((j) => tag(j)?.key === "creditos")) return;
  const m = await capa(), guia = game.journal.find((j) => tag(j)?.key === "guide");
  const e = (s) => foundry.utils.escapeHTML?.(s) ?? String(s);
  const filas = m.musica.map((c) => `<li><strong>${e(c.nombre)}</strong> — ${e(c.autor)} · ${e(c.licencia)} · <a href="${e(c.origen)}">${l === "es" ? "origen" : "source"}</a></li>`).join("");
  const html = `<div class="mr-pack-book"><h3>${l === "es" ? "Música y efectos" : "Music and sound effects"}</h3>
    <p>${l === "es" ? "Biblioteca Sonora MR. Todas con licencia libre para uso en mesa y publicación." : "MR Sound Library. All freely licensed for play and publication."}</p><ul>${filas}</ul>
    <h3>${l === "es" ? "Aventura" : "Adventure"}</h3><p>Manu Romera · MR. ${l === "es" ? "Producto no oficial: el sistema dnd5e y MR- Dirección se instalan por separado." : "Unofficial product: the dnd5e system and MR Direction are installed separately."}</p></div>`;
  await JournalEntry.create({
    name: l === "es" ? "Créditos" : "Credits", folder: guia?.folder?.id ?? null, ownership: { default: 2 },
    flags: { [ID]: { key: "creditos", lang: l } }, pages: [{ name: l === "es" ? "Créditos" : "Credits", type: "text", text: { content: html, format: 1 } }]
  });
}

/** Portada del mundo: si no tiene fondo ni descripción, pone los de la aventura. Nunca pisa lo que haya. */
async function portada(l) {
  const m = await capa(), cambios = {};
  const fondo = game.world._source?.background;
  if (!fondo || fondo === game.system.background) cambios.background = A + "portada-mundo.webp";
  if (!game.world.description?.trim()) cambios.description = m.sinopsis[l];
  if (!Object.keys(cambios).length) return;
  try {
    await foundry.utils.fetchJsonWithTimeout(foundry.utils.getRoute("setup"), {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "editWorld", id: game.world.id, ...cambios })
    });
  } catch (e) { console.warn(`${ID} | portada del mundo`, e); }
}

/** Party Corner Portraits +: los personajes del grupo, fijos en la esquina con un busto sacado de su figura de cuerpo entero;
 *  los PNJ, con la misma imagen, aparecen solos cuando su figura está en la escena (modo «por escena»). Solo añade lo que falta. */
const PCP = "party-corner-portraits-plus";
async function retratos() {
  if (!game.modules.get(PCP)?.active || !game.settings.settings.has(`${PCP}.config`)) return;
  for (let i = 0; i < 20 && !game.settings.get(PCP, "config")?.initialized; i++) await new Promise((r) => setTimeout(r, 250)); // que el módulo se prepare antes
  const cfg = foundry.utils.deepClone(game.settings.get(PCP, "config") ?? {}); cfg.order ??= []; cfg.actors ??= {};
  // fuera los que ya no existen (una reimportación borra y vuelve a crear los actores)
  const vivos = cfg.order.filter((id) => game.actors.has(id));
  let cambia = vivos.length !== cfg.order.length; cfg.order = vivos;
  for (const id of Object.keys(cfg.actors)) if (!game.actors.has(id)) { delete cfg.actors[id]; cambia = true; }
  if (!cfg.mrFantasia) { cfg.scene = { ...(cfg.scene ?? {}), mode: "scene" }; cfg.mrFantasia = ID; cambia = true; }
  for (const a of game.actors.filter((x) => tag(x)?.figure)) {
    if (cfg.order.includes(a.id)) continue;
    cfg.order.push(a.id);
    cfg.actors[a.id] = { ...(cfg.actors[a.id] ?? {}), source: "custom", media: `modules/${ID}/${tag(a).figure}`, fit: "cover",
      x: 50, y: 6, zoom: 1.9, hoverSource: "portrait", pinned: a.type === "character", excluded: false };
    cambia = true;
  }
  if (cambia) await game.settings.set(PCP, "config", cfg);
}

let enCurso = null;
async function trasImportar() {
  const l = game.settings.get(ID, "edition");
  if (!game.user.isGM || !["es", "en"].includes(l)) return;
  await marcas(); await primerosPlanos(); await creditos(l); await portada(l); await retratos();
  if (game.settings.get(ID, "capa")) return;
  await game.settings.set(ID, "capa", true);
  const m = await capa(), primera = game.scenes.find((s) => tag(s)?.key === m.primera), dir = game.modules.get("mr-direccion");
  if (primera) await (dir?.active && dir.api?.dispatch ? dir.api.dispatch("activate", primera.id) : primera.activate());
}
const capaTrasImportar = () => (enCurso ??= trasImportar().catch((e) => console.warn(`${ID} | capa`, e)).finally(() => (enCurso = null)));

Hooks.on("updateSetting", (s) => { if (s.key === `${ID}.edition`) capaTrasImportar(); });
Hooks.on("createSetting", (s) => { if (s.key === `${ID}.edition`) capaTrasImportar(); });

Hooks.once("ready", async () => {
  document.body.classList.toggle("mrf-piel-on", game.settings.get(ID, "piel"));
  if (!game.user.isGM) return;
  if (game.settings.get(ID, "edition")) return capaTrasImportar();
  if (mundoVacio()) ofrecer();
});

/* Dice So Nice: colores de la aventura. Solo colores sobre los dados de serie, sin modelos ni texturas propias. */
Hooks.once("diceSoNiceReady", (dice3d) => dice3d.addColorset({
  name: ID, description: game.modules.get(ID).title, category: "MR Fantasía", material: "plastic", ...{"foreground": "#f6ecd8", "background": "#17313a", "edge": "#2a666a", "outline": "#17313a"}
}, game.settings.get(ID, "dados") ? "preferred" : "default"));
