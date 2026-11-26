const STORAGE_KEY = "teleferico_lp_graph_v2";

// Red inicial con coordenadas esquemáticas (x, y) inspiradas en la geografía de La Paz
const DEFAULT_DATA = {
  nodes: [
    { id: "central", name: "Estación Central", type: "Estación Teleférico", x: 130, y: 120 },
    { id: "armentia", name: "Armentia", type: "Estación Teleférico", x: 250, y: 95 },
    { id: "villarroel", name: "Plaza Villarroel", type: "Estación Teleférico", x: 400, y: 95 },
    { id: "villa_fatima", name: "Villa Fátima", type: "Zona sin cobertura", x: 560, y: 65 },
    { id: "busch", name: "Monumento Busch", type: "Estación Teleférico", x: 420, y: 175 },
    { id: "pampahasi", name: "Pampahasi", type: "Zona sin cobertura", x: 630, y: 165 },
    { id: "triangular", name: "Plaza Triangular", type: "Estación Teleférico", x: 370, y: 245 },
    { id: "sopocachi", name: "Sopocachi", type: "Estación Teleférico", x: 185, y: 255 },
    { id: "obispado", name: "San Jorge / Obispado", type: "Estación Teleférico", x: 295, y: 295 },
    { id: "alto_obrajes", name: "Alto Obrajes", type: "Estación Teleférico", x: 365, y: 355 },
    { id: "irpavi", name: "Irpavi", type: "Estación Teleférico", x: 480, y: 385 },
    { id: "achumani", name: "Achumani", type: "Zona sin cobertura", x: 645, y: 315 },
    { id: "cota_cota", name: "Cota Cota", type: "Zona sin cobertura", x: 645, y: 405 }
  ],
  edges: [
    { from: "central", to: "armentia", weight: 5, line: "Línea Naranja" },
    { from: "armentia", to: "villarroel", weight: 6, line: "Línea Naranja" },
    { from: "villarroel", to: "busch", weight: 4, line: "Línea Blanca" },
    { from: "busch", to: "triangular", weight: 5, line: "Línea Blanca" },
    { from: "triangular", to: "obispado", weight: 4, line: "Línea Blanca / Celeste" },
    { from: "sopocachi", to: "obispado", weight: 5, line: "Línea Amarilla" },
    { from: "obispado", to: "alto_obrajes", weight: 6, line: "Línea Verde" },
    { from: "alto_obrajes", to: "irpavi", weight: 7, line: "Línea Verde" },
    { from: "villarroel", to: "villa_fatima", weight: 18, line: "Minibús / Tráfico" },
    { from: "busch", to: "pampahasi", weight: 22, line: "Minibús / Subida" },
    { from: "irpavi", to: "achumani", weight: 19, line: "Minibús Zona Sur" },
    { from: "irpavi", to: "cota_cota", weight: 21, line: "Minibús Av. Ballivián" }
  ]
};

let graphData = loadGraph();
let toastTimer = null;
let activeRoute = null; // { nodeIds, edges, path, cumulative, totalTime, steps, fresh }
let nextTapSetsOrigin = true;

// Animación paso a paso de Dijkstra
let anim = null; // { visited:Set, current, dist, relaxed:Set<edge> }
let animTimer = null;

// Vista del mapa (zoom / desplazamiento)
const BASE_VIEW = { x: 0, y: 0, w: 760, h: 440 };
let view = { ...BASE_VIEW };
let panMoved = false;

function loadGraph() {
  const saved = localStorage.getItem(STORAGE_KEY);
  return saved ? JSON.parse(saved) : structuredClone(DEFAULT_DATA);
}

function saveGraph() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(graphData));
}

function esc(s) {
  return String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

function showToast(message, variant = "default") {
  const toastEl = document.getElementById("toast");
  toastEl.textContent = message;
  toastEl.className = "toast";
  if (variant === "warn") toastEl.classList.add("toast-warn");
  if (variant === "ok") toastEl.classList.add("toast-ok");

  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toastEl.classList.add("hidden");
  }, 2800);
}

function edgeKey(a, b) {
  return [a, b].sort().join("__");
}

/* ============================================================
   DIJKSTRA
   Devuelve { totalTime, path, steps }.
   `steps` es la traza del algoritmo: en cada iteración, qué nodo
   se fija y cómo quedaron las distancias (para mostrarlas en pantalla).
   ============================================================ */
function dijkstra(nodes, edges, startId, endId) {
  const distances = {};
  const previous = {};
  const unvisited = new Set(nodes.map(n => n.id));
  const steps = [];

  nodes.forEach(n => {
    distances[n.id] = Infinity;
    previous[n.id] = null;
  });
  distances[startId] = 0;

  while (unvisited.size > 0) {
    // 1. Elegir el nodo no visitado con menor distancia
    let currentId = null;
    for (const id of unvisited) {
      if (currentId === null || distances[id] < distances[currentId]) {
        currentId = id;
      }
    }

    if (currentId === null || distances[currentId] === Infinity) break;
    unvisited.delete(currentId);

    // 2. Relajar vecinos
    const updated = [];
    if (currentId !== endId) {
      const neighbors = edges.filter(e => e.from === currentId || e.to === currentId);
      for (const edge of neighbors) {
        const neighborId = edge.from === currentId ? edge.to : edge.from;
        if (!unvisited.has(neighborId)) continue;

        const alt = distances[currentId] + Number(edge.weight);
        if (alt < distances[neighborId]) {
          distances[neighborId] = alt;
          previous[neighborId] = { nodeId: currentId, edge };
          updated.push({ nodeId: neighborId, edge });
        }
      }
    }

    steps.push({ nodeId: currentId, distances: { ...distances }, updated });
    if (currentId === endId) break;
  }

  if (distances[endId] === Infinity) return null;

  const path = [];
  let curr = endId;
  while (curr !== null) {
    const prevObj = previous[curr];
    path.unshift({
      nodeId: curr,
      viaEdge: prevObj ? prevObj.edge : null
    });
    curr = prevObj ? prevObj.nodeId : null;
  }

  return { totalTime: distances[endId], path, steps };
}

function getNodeName(id) {
  const found = graphData.nodes.find(n => n.id === id);
  return found ? found.name : id;
}

/* ============================================================
   MAPA SVG
   ============================================================ */
function applyView() {
  document.getElementById("networkSvg").setAttribute("viewBox", `${view.x} ${view.y} ${view.w} ${view.h}`);
}

function renderMap() {
  const svg = document.getElementById("networkSvg");
  applyView();

  const originId = document.getElementById("originSelect").value;
  const destId = document.getElementById("destSelect").value;
  const nodeMap = new Map(graphData.nodes.map(n => [n.id, n]));

  const route = anim ? null : activeRoute; // durante la animación se oculta la ruta final
  const animate = route && route.fresh;
  if (route) route.fresh = false;

  let defs = `
    <defs>
      <filter id="nodeShadow" x="-50%" y="-50%" width="200%" height="200%">
        <feDropShadow dx="0" dy="1" stdDeviation="1.5" flood-opacity="0.25" />
      </filter>
    </defs>`;
  let linesSvg = "";
  let overlaySvg = "";
  let labelsSvg = "";
  let nodesSvg = "";

  // 1. Tramos
  graphData.edges.forEach(edge => {
    const a = nodeMap.get(edge.from);
    const b = nodeMap.get(edge.to);
    if (!a || !b) return;

    const onRoute = route && route.edges.has(edge);
    const exploring = anim && anim.relaxed.has(edge);
    const lineName = edge.line.toLowerCase();
    const isTerrestre = lineName.includes("minibús") || lineName.includes("tráfico");

    let stroke = isTerrestre ? "#94a3b8" : "#64748b";
    let sw = 2.5;
    if (exploring) { stroke = "#f59e0b"; sw = 4.5; }
    const opacity = route && !onRoute ? 0.3 : 1;
    const dash = isTerrestre ? 'stroke-dasharray="5,4"' : "";

    linesSvg += `
      <line x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}" stroke="${stroke}"
            stroke-width="${sw}" stroke-linecap="round" opacity="${opacity}" ${dash}>
        <title>${esc(edge.line)} · ${edge.weight} min</title>
      </line>`;

    const midX = (a.x + b.x) / 2;
    const midY = (a.y + b.y) / 2;
    const wStyle = onRoute ? "stroke:#00b4d8;fill:#e0f7fa;" : exploring ? "stroke:#f59e0b;fill:#fff7e6;" : "";
    labelsSvg += `
      <g transform="translate(${midX}, ${midY})" opacity="${opacity}">
        <rect x="-15" y="-9" width="30" height="18" rx="6" class="svg-weight-bg" style="${wStyle}" />
        <text x="0" y="3.5" text-anchor="middle" class="svg-weight-text">${edge.weight}m</text>
      </g>`;
  });

  // 2. Ruta óptima dibujada encima (con animación de trazo y flechas)
  if (route) {
    route.path.forEach((step, i) => {
      if (i === 0) return;
      const a = nodeMap.get(route.path[i - 1].nodeId);
      const b = nodeMap.get(step.nodeId);
      if (!a || !b) return;

      const delay = animate ? (i - 1) * 0.4 : 0;
      const cls = animate ? "route-seg animate" : "route-seg";
      const angle = Math.atan2(b.y - a.y, b.x - a.x) * 180 / Math.PI;
      const ax = a.x + (b.x - a.x) * 0.3;
      const ay = a.y + (b.y - a.y) * 0.3;

      overlaySvg += `
        <line x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}" stroke="#00b4d8" stroke-width="13"
              stroke-linecap="round" opacity="0.22" />
        <line x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}" stroke="#00a6c7" stroke-width="5.5"
              stroke-linecap="round" pathLength="1" class="${cls}" style="animation-delay:${delay}s" />
        <g transform="translate(${ax}, ${ay}) rotate(${angle})" class="${animate ? "route-arrow animate" : "route-arrow"}" style="animation-delay:${delay + 0.25}s">
          <path d="M-6,-5.5 L6,0 L-6,5.5 Z" fill="#005f73" stroke="#fff" stroke-width="1" />
        </g>`;
    });
  }

  // 3. Nodos
  graphData.nodes.forEach(node => {
    const isOrigin = node.id === originId;
    const isDest = node.id === destId;
    const routeIdx = route ? route.path.findIndex(p => p.nodeId === node.id) : -1;
    const inPath = routeIdx >= 0;
    const isUncovered = node.type === "Zona sin cobertura";

    let fill = isUncovered ? "#f59e0b" : "#1e293b";
    let radius = 9;
    let pillText = "";

    if (anim) {
      if (anim.visited.has(node.id)) fill = "#7dd3e8";
      const d = anim.dist[node.id];
      if (d !== undefined && d !== Infinity) pillText = `${d}`;
      if (node.id === anim.current) { fill = "#00b4d8"; radius = 13; }
    } else if (inPath) {
      fill = "#00b4d8";
      radius = 10;
      pillText = `${route.cumulative[node.id]} min`;
    }
    if (isOrigin) { fill = "#198038"; radius = 12; }
    if (isDest) { fill = "#0f62fe"; radius = 12; }
    if (anim && node.id === anim.current && !isOrigin && !isDest) radius = 13;

    const labelAbove = node.y >= 85;
    const labelY = labelAbove ? node.y - radius - 5 : node.y + radius + 14;

    let pill = "";
    if (pillText) {
      const w = pillText.length * 6.2 + 12;
      const py = labelAbove ? node.y + radius + 4 : node.y - radius - 19;
      pill = `
        <g transform="translate(${node.x - w / 2}, ${py})" pointer-events="none">
          <rect width="${w}" height="15" rx="7.5" fill="${anim ? "#fff7e6" : "#e0f7fa"}" stroke="${anim ? "#f59e0b" : "#00a6c7"}" stroke-width="1" />
          <text x="${w / 2}" y="10.8" text-anchor="middle" class="svg-pill-text">${pillText}</text>
        </g>`;
    }

    let badge = "";
    if (inPath) {
      badge = `
        <g transform="translate(${node.x + radius * 0.85}, ${node.y - radius * 0.85})" pointer-events="none">
          <circle r="7.5" fill="#fff" stroke="#00a6c7" stroke-width="1.5" />
          <text y="3.3" text-anchor="middle" class="svg-badge-text">${routeIdx + 1}</text>
        </g>`;
    }

    const pulse = anim && node.id === anim.current
      ? `<circle class="pulse" cx="${node.x}" cy="${node.y}" r="${radius}" fill="none" stroke="#00b4d8" stroke-width="3" />`
      : "";

    nodesSvg += `
      <g class="svg-node" data-node-id="${node.id}">
        <title>${esc(node.name)} · ${esc(node.type)}</title>
        ${pulse}
        <circle cx="${node.x}" cy="${node.y}" r="${radius}" fill="${fill}" stroke="#ffffff" stroke-width="2.5" filter="url(#nodeShadow)" />
        <text x="${node.x}" y="${labelY}" text-anchor="middle" class="svg-label">${esc(node.name)}</text>
        ${pill}
        ${badge}
      </g>`;
  });

  svg.innerHTML = defs + linesSvg + overlaySvg + labelsSvg + nodesSvg;

  svg.querySelectorAll(".svg-node").forEach(group => {
    group.addEventListener("click", () => {
      if (panMoved) return; // fue un arrastre, no un toque
      const clickedId = group.getAttribute("data-node-id");
      const originSel = document.getElementById("originSelect");
      const destSel = document.getElementById("destSelect");
      const hint = document.getElementById("tapHint");

      if (nextTapSetsOrigin) {
        clearRoute();
        originSel.value = clickedId;
        nextTapSetsOrigin = false;
        hint.textContent = "Ahora toca el Destino";
        showToast(`Origen: ${getNodeName(clickedId)}`);
        renderMap();
      } else {
        if (clickedId === originSel.value) {
          showToast("El destino debe ser distinto del origen.", "warn");
          return;
        }
        destSel.value = clickedId;
        nextTapSetsOrigin = true;
        hint.textContent = "Toca un nodo para un nuevo Origen";
        calculateAndRenderRoute();
      }
    });
  });
}

/* ---------- Zoom y desplazamiento del mapa ---------- */
function clampView() {
  view.x = Math.min(Math.max(view.x, BASE_VIEW.x - 40), BASE_VIEW.x + BASE_VIEW.w + 40 - view.w);
  view.y = Math.min(Math.max(view.y, BASE_VIEW.y - 40), BASE_VIEW.y + BASE_VIEW.h + 40 - view.h);
}

function zoomAt(factor, clientX, clientY) {
  const svg = document.getElementById("networkSvg");
  const rect = svg.getBoundingClientRect();
  const px = view.x + ((clientX - rect.left) / rect.width) * view.w;
  const py = view.y + ((clientY - rect.top) / rect.height) * view.h;

  const nw = Math.min(Math.max(view.w * factor, BASE_VIEW.w / 4), BASE_VIEW.w);
  const nh = nw * (BASE_VIEW.h / BASE_VIEW.w);

  view.x = px - (px - view.x) * (nw / view.w);
  view.y = py - (py - view.y) * (nh / view.h);
  view.w = nw;
  view.h = nh;
  clampView();
  applyView();
}

function zoomCenter(factor) {
  const rect = document.getElementById("networkSvg").getBoundingClientRect();
  zoomAt(factor, rect.left + rect.width / 2, rect.top + rect.height / 2);
}

function resetView() {
  view = { ...BASE_VIEW };
  applyView();
}

function initMapInteraction() {
  const svg = document.getElementById("networkSvg");
  const pointers = new Map();
  let panStart = null;
  let pinchStart = null;

  const pinchDistance = () => {
    const [p1, p2] = [...pointers.values()];
    return Math.hypot(p1.x - p2.x, p1.y - p2.y);
  };

  svg.addEventListener("pointerdown", e => {
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.size === 1) {
      panStart = { x: e.clientX, y: e.clientY, vx: view.x, vy: view.y };
    } else if (pointers.size === 2) {
      pinchStart = { d: pinchDistance(), w: view.w };
      panStart = null;
    }
  });

  window.addEventListener("pointermove", e => {
    if (!pointers.has(e.pointerId)) return;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (pointers.size === 2 && pinchStart) {
      const [p1, p2] = [...pointers.values()];
      const newW = pinchStart.w * (pinchStart.d / pinchDistance());
      zoomAt(newW / view.w, (p1.x + p2.x) / 2, (p1.y + p2.y) / 2);
      panMoved = true;
      return;
    }

    if (panStart && pointers.size === 1) {
      const dx = e.clientX - panStart.x;
      const dy = e.clientY - panStart.y;
      if (!panMoved && Math.hypot(dx, dy) < 6) return;
      panMoved = true;
      const scale = view.w / svg.clientWidth;
      view.x = panStart.vx - dx * scale;
      view.y = panStart.vy - dy * scale;
      clampView();
      applyView();
    }
  });

  const endPointer = e => {
    pointers.delete(e.pointerId);
    if (pointers.size < 2) pinchStart = null;
    if (pointers.size === 0) {
      panStart = null;
      setTimeout(() => { panMoved = false; }, 0);
    }
  };
  window.addEventListener("pointerup", endPointer);
  window.addEventListener("pointercancel", endPointer);

  svg.addEventListener("wheel", e => {
    e.preventDefault();
    zoomAt(e.deltaY < 0 ? 0.85 : 1 / 0.85, e.clientX, e.clientY);
  }, { passive: false });

  document.getElementById("zoomInBtn").addEventListener("click", () => zoomCenter(0.8));
  document.getElementById("zoomOutBtn").addEventListener("click", () => zoomCenter(1.25));
  document.getElementById("zoomResetBtn").addEventListener("click", resetView);
}

/* ---------- Animación paso a paso de Dijkstra ---------- */
function stopAnim() {
  clearTimeout(animTimer);
  animTimer = null;
  anim = null;
  const caption = document.getElementById("animCaption");
  caption.classList.add("hidden");
  document.getElementById("animBtn").textContent = "▶ Ver Dijkstra paso a paso";
}

function playDijkstraAnimation() {
  if (anim) {
    stopAnim();
    renderMap();
    return;
  }
  if (!activeRoute) calculateAndRenderRoute();
  if (!activeRoute) return;

  const steps = activeRoute.steps;
  const caption = document.getElementById("animCaption");
  const btn = document.getElementById("animBtn");
  const originId = document.getElementById("originSelect").value;

  anim = { visited: new Set(), current: null, dist: { [originId]: 0 }, relaxed: new Set() };
  btn.textContent = "■ Detener animación";
  caption.classList.remove("hidden");
  caption.innerHTML = `Iniciamos en <strong>${esc(getNodeName(originId))}</strong> con distancia 0. Las demás estaciones empiezan en ∞.`;
  renderMap();

  let i = 0;
  const tick = () => {
    if (!anim) return;

    if (i >= steps.length) {
      stopAnim();
      activeRoute.fresh = true;
      renderMap();
      showToast(`Ruta óptima fijada: ${activeRoute.totalTime} min`, "ok");
      return;
    }

    const s = steps[i];
    anim.visited.add(s.nodeId);
    anim.current = s.nodeId;
    anim.dist = s.distances;
    anim.relaxed = new Set(s.updated.map(u => u.edge));

    const improved = s.updated.length
      ? "Actualiza: " + s.updated.map(u => `${esc(getNodeName(u.nodeId))} → ${s.distances[u.nodeId]} min`).join(", ") + "."
      : "No hay vecinos por mejorar.";
    caption.innerHTML = `<strong>Paso ${i + 1} de ${steps.length}:</strong> se fija <strong>${esc(getNodeName(s.nodeId))}</strong> (${s.distances[s.nodeId]} min). ${improved}`;

    renderMap();
    i++;
    animTimer = setTimeout(tick, 1100);
  };

  animTimer = setTimeout(tick, 900);
}

/* ---------- Ruta ---------- */
function clearRoute() {
  stopAnim();
  activeRoute = null;
  document.getElementById("routeBanner").classList.add("hidden");
  document.getElementById("routeResult").classList.add("hidden");
}

function refreshRoute() {
  if (!activeRoute) return;
  calculateAndRenderRoute({ animate: false });
}

function populateSelects() {
  const selectIds = ["originSelect", "destSelect", "simFrom", "simTo", "edgeFrom", "edgeTo"];
  selectIds.forEach(selId => {
    const el = document.getElementById(selId);
    const prevVal = el.value;
    el.innerHTML = graphData.nodes
      .map(n => `<option value="${n.id}">${esc(n.name)} (${esc(n.type)})</option>`)
      .join("");
    if (prevVal && graphData.nodes.some(n => n.id === prevVal)) {
      el.value = prevVal;
    }
  });

  if (graphData.nodes.length > 1) {
    if (document.getElementById("originSelect").value === document.getElementById("destSelect").value) {
      document.getElementById("destSelect").selectedIndex = graphData.nodes.length - 1;
    }
    if (document.getElementById("simFrom").value === document.getElementById("simTo").value) {
      document.getElementById("simTo").selectedIndex = graphData.nodes.length - 1;
    }
  }
}

function renderBanner(route) {
  const banner = document.getElementById("routeBanner");
  const last = route.path.length - 1;
  const chips = route.path
    .map((p, i) => {
      const cls = i === 0 ? "rb-chip rb-origin" : i === last ? "rb-chip rb-dest" : "rb-chip";
      return `<span class="${cls}">${esc(getNodeName(p.nodeId))}</span>`;
    })
    .join('<span class="rb-arrow">→</span>');
  banner.innerHTML = `
    <div class="rb-title">Ruta óptima (Dijkstra)</div>
    <div class="rb-path">${chips}</div>
    <div class="rb-total"><strong>${route.totalTime} min</strong> · ${route.path.length - 1} tramos</div>`;
  banner.classList.remove("hidden");
}

function buildTraceTable(res, originId) {
  const nodes = graphData.nodes;
  const fmt = d => (d === Infinity ? "∞" : d);

  const head = nodes.map(n => `<th title="${esc(n.name)}">${esc(n.name)}</th>`).join("");

  const initial = {};
  nodes.forEach(n => { initial[n.id] = n.id === originId ? 0 : Infinity; });

  let prev = initial;
  const fixed = new Set();
  let rows = `
    <tr>
      <td>0</td><td class="trace-node">Inicio</td>
      ${nodes.map(n => `<td>${fmt(initial[n.id])}</td>`).join("")}
    </tr>`;

  res.steps.forEach((s, i) => {
    fixed.add(s.nodeId);
    const cells = nodes.map(n => {
      const d = s.distances[n.id];
      const cls = [];
      if (n.id === s.nodeId) cls.push("tr-current");
      else if (fixed.has(n.id)) cls.push("tr-fixed");
      if (d !== prev[n.id]) cls.push("tr-changed");
      return `<td class="${cls.join(" ")}">${fmt(d)}</td>`;
    }).join("");
    rows += `<tr><td>${i + 1}</td><td class="trace-node">${esc(getNodeName(s.nodeId))}</td>${cells}</tr>`;
    prev = s.distances;
  });

  return `
    <div class="trace-wrap">
      <table class="trace-table">
        <thead><tr><th>Paso</th><th>Se fija</th>${head}</tr></thead>
        <tbody>${rows}</tbody>
      </table>
    </div>
    <p class="muted">Cada fila es una iteración: Dijkstra fija el nodo no visitado con menor distancia y recalcula a sus vecinos.
      <span class="tr-key tr-current">fijado ahora</span>
      <span class="tr-key tr-fixed">ya fijado</span>
      <span class="tr-key tr-changed">distancia mejorada</span></p>`;
}

function calculateAndRenderRoute(opts) {
  const animate = !(opts && opts.animate === false);
  const origin = document.getElementById("originSelect").value;
  const dest = document.getElementById("destSelect").value;
  const box = document.getElementById("routeResult");

  stopAnim();

  if (origin === dest) {
    activeRoute = null;
    document.getElementById("routeBanner").classList.add("hidden");
    renderMap();
    box.classList.remove("hidden");
    box.innerHTML = `<p class="muted">El origen y el destino son el mismo punto (0 min).</p>`;
    return;
  }

  const res = dijkstra(graphData.nodes, graphData.edges, origin, dest);
  box.classList.remove("hidden");

  if (!res) {
    activeRoute = null;
    document.getElementById("routeBanner").classList.add("hidden");
    renderMap();
    box.innerHTML = `<p class="muted">No existe conexión disponible entre ${esc(getNodeName(origin))} y ${esc(getNodeName(dest))}. Agrega un tramo en la pestaña "Red y Tramos".</p>`;
    return;
  }

  // Guardar la ruta para dibujarla en el mapa
  const nodeIds = new Set(res.path.map(p => p.nodeId));
  const edges = new Set(res.path.filter(p => p.viaEdge).map(p => p.viaEdge));
  const cumulative = {};
  res.path.forEach((p, i) => {
    cumulative[p.nodeId] = i === 0 ? 0 : cumulative[res.path[i - 1].nodeId] + Number(p.viaEdge.weight);
  });

  activeRoute = {
    nodeIds, edges, cumulative,
    path: res.path,
    totalTime: res.totalTime,
    steps: res.steps,
    fresh: animate
  };
  renderMap();
  renderBanner(activeRoute);

  const stepsHtml = res.path
    .map((step, idx) => {
      const name = esc(getNodeName(step.nodeId));
      if (idx === 0) {
        return `<li class="step-item"><div class="step-left"><span class="step-num">1</span><strong>Inicio: ${name}</strong></div><span class="badge">0 min</span></li>`;
      }
      return `
        <li class="step-item">
          <div class="step-left">
            <span class="step-num">${idx + 1}</span>
            <div>
              <strong>${name}</strong>
              <div class="muted">${esc(step.viaEdge.line)} · +${step.viaEdge.weight} min</div>
            </div>
          </div>
          <span class="badge">${cumulative[step.nodeId]} min</span>
        </li>`;
    })
    .join("");

  box.innerHTML = `
    <div class="opp-header">
      <h2>Ruta más corta encontrada</h2>
      <span class="badge badge-ok">Total: ${res.totalTime} min</span>
    </div>
    <ol class="step-list">${stepsHtml}</ol>
    <details class="trace" open>
      <summary>Traza del algoritmo de Dijkstra (tabla de distancias)</summary>
      ${buildTraceTable(res, origin)}
    </details>
  `;
}

document.getElementById("calcRouteBtn").addEventListener("click", calculateAndRenderRoute);
document.getElementById("animBtn").addEventListener("click", playDijkstraAnimation);
document.getElementById("swapBtn").addEventListener("click", () => {
  const o = document.getElementById("originSelect");
  const d = document.getElementById("destSelect");
  [o.value, d.value] = [d.value, o.value];
  calculateAndRenderRoute();
});

// Al cambiar origen o destino, la ruta se recalcula y se dibuja sola
["originSelect", "destSelect"].forEach(id => {
  document.getElementById(id).addEventListener("change", () => {
    nextTapSetsOrigin = true;
    document.getElementById("tapHint").textContent = "Toca un nodo para Origen";
    if (document.getElementById("originSelect").value !== document.getElementById("destSelect").value) {
      calculateAndRenderRoute();
    } else {
      clearRoute();
      renderMap();
    }
  });
});

initMapInteraction();

// Vista 2: Detectar oportunidades de conexión
function renderOpportunities() {
  const listEl = document.getElementById("opportunitiesList");
  const candidates = [];

  for (let i = 0; i < graphData.nodes.length; i++) {
    for (let j = i + 1; j < graphData.nodes.length; j++) {
      const a = graphData.nodes[i];
      const b = graphData.nodes[j];
      const directExists = graphData.edges.some(
        e => (e.from === a.id && e.to === b.id) || (e.from === b.id && e.to === a.id)
      );
      if (directExists) continue;

      const currentShortest = dijkstra(graphData.nodes, graphData.edges, a.id, b.id);
      if (!currentShortest) continue;

      const estimatedCableTime = 6;
      const potentialSavings = currentShortest.totalTime - estimatedCableTime;

      if (potentialSavings >= 15) {
        candidates.push({
          from: a,
          to: b,
          currentTime: currentShortest.totalTime,
          savings: potentialSavings
        });
      }
    }
  }

  candidates.sort((x, y) => y.savings - x.savings);
  const top = candidates.slice(0, 4);

  if (top.length === 0) {
    listEl.innerHTML = `<p class="muted">La red actual está altamente conectada; no se detectan cuellos de botella críticos.</p>`;
    return;
  }

  listEl.innerHTML = top
    .map(
      item => `
      <div class="opp-card">
        <div class="opp-header">
          <strong>${esc(item.from.name)} ↔ ${esc(item.to.name)}</strong>
          <span class="badge badge-warn">Ahorro est.: ~${item.savings} min</span>
        </div>
        <p class="muted">Tiempo actual por Dijkstra: <strong>${item.currentTime} min</strong>. Una conexión directa de teleférico reduciría drásticamente los transbordos.</p>
        <button class="btn-ghost" type="button" onclick="quickBuild('${item.from.id}', '${item.to.id}')">
          + Construir esta línea propuesta (6 min)
        </button>
      </div>`
    )
    .join("");
}

window.quickBuild = function (fromId, toId) {
  graphData.edges.push({
    from: fromId,
    to: toId,
    weight: 6,
    line: "Nueva Línea Propuesta"
  });
  saveGraph();
  refreshRoute();
  renderOpportunities();
  renderEdgesList();
  renderMap();
  showToast(`Nueva línea añadida: ${getNodeName(fromId)} ↔ ${getNodeName(toId)}`, "ok");
};

// Simulador manual
document.getElementById("simulateBtn").addEventListener("click", () => {
  const from = document.getElementById("simFrom").value;
  const to = document.getElementById("simTo").value;
  const newTime = Number(document.getElementById("simTime").value);
  const simBox = document.getElementById("simResult");

  if (from === to) {
    showToast("Elige dos puntos distintos para simular.", "warn");
    return;
  }
  if (!newTime || newTime <= 0) {
    showToast("Ingresa un tiempo mayor a 0 minutos.", "warn");
    return;
  }

  const before = dijkstra(graphData.nodes, graphData.edges, from, to);
  const tempEdges = [...graphData.edges, { from, to, weight: newTime, line: "Simulación" }];
  const after = dijkstra(graphData.nodes, tempEdges, from, to);

  simBox.classList.remove("hidden");
  const beforeTime = before ? before.totalTime : "Sin ruta";
  const diff = before ? before.totalTime - after.totalTime : null;

  simBox.innerHTML = `
    <strong>Resultado de simulación (${getNodeName(from)} ↔ ${getNodeName(to)}):</strong><br/>
    • Tiempo actual con Dijkstra: <strong>${beforeTime} min</strong><br/>
    • Tiempo con la nueva línea: <strong>${after.totalTime} min</strong><br/>
    • Impacto: <strong>${diff > 0 ? `Ahorras ${diff} minutos por viaje` : "No mejora el tiempo actual"}</strong>
  `;
});

// Vista 3: Listar y eliminar tramos
function renderEdgesList() {
  const listEl = document.getElementById("edgesList");
  const countEl = document.getElementById("edgesCount");
  countEl.textContent = `${graphData.edges.length} tramos`;

  if (graphData.edges.length === 0) {
    listEl.innerHTML = `<p class="muted">No hay tramos registrados. Agrega una conexión arriba o reinicia la red.</p>`;
    return;
  }

  listEl.innerHTML = graphData.edges
    .map(
      (edge, index) => `
      <div class="edge-row">
        <div>
          <strong>${getNodeName(edge.from)} ↔ ${getNodeName(edge.to)}</strong>
          <div class="edge-meta">
            <span class="badge">${edge.weight} min</span>
            <span class="muted">${edge.line}</span>
          </div>
        </div>
        <button class="btn-danger" type="button" onclick="deleteEdge(${index})">Eliminar</button>
      </div>`
    )
    .join("");
}

window.deleteEdge = function (index) {
  const removed = graphData.edges[index];
  if (!removed) return;
  const label = `${getNodeName(removed.from)} ↔ ${getNodeName(removed.to)}`;
  graphData.edges.splice(index, 1);
  clearRoute();
  saveGraph();
  renderEdgesList();
  renderOpportunities();
  renderMap();
  showToast(`Tramo eliminado: ${label}`);
};

// Agregar nodo con ubicación automática en el SVG
document.getElementById("addNodeForm").addEventListener("submit", e => {
  e.preventDefault();
  const nameInput = document.getElementById("nodeName");
  const typeInput = document.getElementById("nodeType");
  const name = nameInput.value.trim();
  if (!name) return;

  const idx = graphData.nodes.length;
  const x = 110 + ((idx * 137) % 540);
  const y = 70 + ((idx * 89) % 310);

  const id = name.toLowerCase().replace(/[^a-z0-9]+/g, "_") + "_" + Date.now().toString().slice(-3);
  graphData.nodes.push({ id, name, type: typeInput.value, x, y });
  saveGraph();
  populateSelects();
  renderOpportunities();
  renderMap();
  nameInput.value = "";
  showToast(`Punto "${name}" agregado al mapa.`, "ok");
});

// Agregar tramo
document.getElementById("addEdgeForm").addEventListener("submit", e => {
  e.preventDefault();
  const from = document.getElementById("edgeFrom").value;
  const to = document.getElementById("edgeTo").value;
  const weight = Number(document.getElementById("edgeWeight").value);
  const line = document.getElementById("edgeLine").value.trim();

  if (from === to) {
    showToast("Selecciona dos puntos diferentes.", "warn");
    return;
  }

  graphData.edges.push({ from, to, weight, line });
  saveGraph();
  refreshRoute();
  renderOpportunities();
  renderEdgesList();
  renderMap();
  document.getElementById("edgeLine").value = "";
  showToast("Conexión agregada al mapa.", "ok");
});

// Navegación entre pestañas sin recargar
document.querySelectorAll(".tab").forEach(btn => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".tab").forEach(t => t.classList.remove("active"));
    document.querySelectorAll(".panel").forEach(p => p.classList.remove("active"));
    btn.classList.add("active");
    document.getElementById(`tab-${btn.dataset.tab}`).classList.add("active");
  });
});

// Reiniciar red
document.getElementById("resetBtn").addEventListener("click", () => {
  localStorage.removeItem(STORAGE_KEY);
  graphData = structuredClone(DEFAULT_DATA);
  clearRoute();
  nextTapSetsOrigin = true;
  document.getElementById("tapHint").textContent = "Toca un nodo para Origen";
  populateSelects();
  renderOpportunities();
  renderEdgesList();
  renderMap();
  document.getElementById("simResult").classList.add("hidden");
  resetView();
  calculateAndRenderRoute();
  showToast("Red restaurada a su estado inicial.", "ok");
});

// Inicializar
populateSelects();
renderOpportunities();
renderEdgesList();
renderMap();
calculateAndRenderRoute(); // muestra una ruta desde el inicio
