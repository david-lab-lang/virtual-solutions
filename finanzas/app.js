/* ==========================================================
   Cuentas Claras — lógica de la app
   Sin dependencias. Los datos viven en este dispositivo
   (localStorage) y se cifran con AES-GCM si hay PIN.
   ========================================================== */
(() => {
  "use strict";

  const CLAVE_DATOS = "cuentas-claras:datos";
  const CLAVE_INTENTOS = "cuentas-claras:intentos";
  const CONFIG = window.CUENTAS_CLARAS || {};
  const IA_URL = typeof CONFIG.iaUrl === "string" ? CONFIG.iaUrl : "/api/chat";
  const LARGO_PIN = 6;

  /* ---------------- Tipos de movimiento ---------------- */
  const TIPOS = {
    recibir: {
      nombre: "Recibir", sustantivo: "ingreso", corto: "Salario, pagos", grupo: "entrada",
      explica: "Dinero que llega a ti: salario, pagos de clientes, regalos. Aumenta tu dinero disponible.",
      monto: "¿Cuánto recibiste?",
      categorias: ["Salario", "Pago de cliente", "Ingreso del negocio", "Transferencia", "Regalo", "Reembolso", "Saldo inicial", "Otro"],
    },
    vender: {
      nombre: "Vender", sustantivo: "venta", corto: "Productos o bienes", grupo: "entrada",
      explica: "Vendiste algo: un producto, un servicio o algo que ya no usas. Aumenta tu dinero disponible.",
      monto: "¿Por cuánto vendiste?",
      categorias: ["Producto", "Servicio", "Artículo usado", "Vehículo", "Otro"],
    },
    comprar: {
      nombre: "Comprar", sustantivo: "compra", corto: "Gastos del día", grupo: "salida",
      explica: "Compras del día a día. Sale de tu dinero disponible.",
      monto: "¿Cuánto pagaste?",
      categorias: ["Mercado", "Restaurantes", "Transporte", "Hogar", "Salud", "Ropa", "Educación", "Entretenimiento", "Tecnología", "Insumos del negocio", "Mercancía para vender", "Otro"],
    },
    pagar: {
      nombre: "Pagar", sustantivo: "pago", corto: "Cuentas y deudas", grupo: "salida",
      explica: "Pagos fijos o deudas: arriendo, servicios, tarjeta de crédito, préstamos. Sale de tu dinero disponible.",
      monto: "¿Cuánto pagaste?",
      categorias: ["Arriendo", "Servicios públicos", "Tarjeta de crédito", "Préstamo", "Celular e internet", "Suscripciones", "Impuestos", "Seguros", "Proveedores", "Nómina", "Arriendo del local", "Otro"],
    },
    guardar: {
      nombre: "Guardar", sustantivo: "ahorro", corto: "Apartar ahorro", grupo: "interno",
      explica: "Apartas dinero para ahorrar. Sigue siendo tuyo: pasa de “disponible” a “ahorrado”, así no lo gastas sin querer.",
      monto: "¿Cuánto vas a guardar?",
      categorias: ["Fondo de emergencia", "Meta personal", "Vacaciones", "Educación", "Vivienda", "Otro"],
    },
    invertir: {
      nombre: "Invertir", sustantivo: "inversión", corto: "Hacerlo crecer", grupo: "interno",
      explica: "Pones dinero a trabajar: CDT, fondos, acciones, un negocio. Pasa de “disponible” a “invertido”.",
      monto: "¿Cuánto vas a invertir?",
      categorias: ["CDT", "Fondo de inversión", "Acciones", "Criptomonedas", "Negocio propio", "Finca raíz", "Otro"],
    },
    liquidar: {
      nombre: "Liquidar", sustantivo: "liquidación", corto: "Volver a efectivo", grupo: "interno",
      explica: "Retiras dinero de una inversión o de tu ahorro y vuelve a estar disponible. Si ganaste rendimientos, se suman a tu total.",
      monto: "¿Cuánto sacas?",
      categorias: [],
    },
  };
  const ORDEN_TIPOS = ["recibir", "vender", "comprar", "pagar", "guardar", "invertir", "liquidar"];
  const NOMBRE_CUENTA = { disponible: "Disponible", ahorro: "Ahorro", inversion: "Inversión" };

  /* ---------------- Estado ---------------- */
  let estado = null;            // datos descifrados en memoria
  let sesion = { clave: null, sal: null };
  let vista = "inicio";
  let ultimaActividad = Date.now();
  let ultimoCambio = Date.now();
  let colaGuardado = Promise.resolve();
  const filtros = { tipo: "todos", texto: "", mes: "todos" };
  let periodoMeses = 1;
  let chat = [];
  let pinEscrito = "";

  const $ = (sel, raiz = document) => raiz.querySelector(sel);
  const $$ = (sel, raiz = document) => [...raiz.querySelectorAll(sel)];

  function estadoNuevo() {
    return {
      version: 1,
      nombre: "",
      moneda: "COP",
      movimientos: [],
      ajustes: { ocultar: false, compartirIA: true, bloqueoMin: 5 },
      creado: new Date().toISOString(),
    };
  }

  function normalizarEstado(d) {
    const base = estadoNuevo();
    if (!d || typeof d !== "object") throw new Error("Formato no válido");
    const movs = Array.isArray(d.movimientos) ? d.movimientos : [];
    return {
      version: 1,
      nombre: String(d.nombre || "").slice(0, 40),
      moneda: ["COP", "MXN", "USD", "EUR"].includes(d.moneda) ? d.moneda : "COP",
      ajustes: { ...base.ajustes, ...(d.ajustes || {}) },
      creado: d.creado || base.creado,
      movimientos: movs
        .filter((m) => m && TIPOS[m.tipo] && Number.isFinite(+m.monto) && +m.monto > 0 && !isNaN(new Date(m.fecha)))
        .map((m) => ({
          id: String(m.id || nuevoId()),
          tipo: m.tipo,
          monto: redondear(+m.monto),
          recibido: m.tipo === "liquidar" && Number.isFinite(+m.recibido) && +m.recibido >= 0 ? redondear(+m.recibido) : undefined,
          origen: m.tipo === "liquidar" ? (m.origen === "ahorro" ? "ahorro" : "inversion") : undefined,
          categoria: String(m.categoria || "Otro").slice(0, 40),
          nota: String(m.nota || "").slice(0, 80),
          fecha: new Date(m.fecha).toISOString(),
          creado: m.creado || new Date().toISOString(),
        })),
    };
  }

  const nuevoId = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));
  const redondear = (n) => Math.round(n * 100) / 100;

  /* ---------------- Dinero y fechas ---------------- */
  const formatos = {};
  function formato(clave, opciones) {
    const id = estado.moneda + clave;
    if (!formatos[id]) {
      const dec = estado.moneda === "COP" ? 0 : 2;
      formatos[id] = new Intl.NumberFormat("es-CO", {
        style: "currency", currency: estado.moneda,
        minimumFractionDigits: 0, maximumFractionDigits: dec, ...opciones,
      });
    }
    return formatos[id];
  }
  const dinero = (n) => formato("n").format(n).replace(/\s/g, " ");
  const dineroCorto = (n) => formato("c", { notation: "compact", maximumFractionDigits: 1 }).format(n);

  function leerMonto(texto) {
    let s = String(texto || "").toLowerCase().trim();
    let multiplicador = 1;
    if (/\bmill(on|ones)?\b|\bm\b/.test(s)) multiplicador = 1e6;
    else if (/\bmil\b|\bk\b/.test(s)) multiplicador = 1e3;
    s = s.replace(/[^\d.,]/g, "");
    if (!s) return NaN;
    const ultPunto = s.lastIndexOf("."), ultComa = s.lastIndexOf(",");
    let decimal = null;
    if (ultPunto >= 0 && ultComa >= 0) decimal = ultPunto > ultComa ? "." : ",";
    else {
      const sep = ultPunto >= 0 ? "." : ultComa >= 0 ? "," : null;
      if (sep) {
        const partes = s.split(sep);
        if (!(partes.length > 1 && partes[partes.length - 1].length === 3)) decimal = sep;
      }
    }
    let valor;
    if (decimal) {
      const i = s.lastIndexOf(decimal);
      valor = parseFloat(s.slice(0, i).replace(/[.,]/g, "") + "." + s.slice(i + 1).replace(/[.,]/g, ""));
    } else valor = parseFloat(s.replace(/[.,]/g, ""));
    return redondear(valor * multiplicador);
  }

  const aInputFecha = (d) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
  const claveMes = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
  const claveDia = (d) => `${claveMes(d)}-${String(d.getDate()).padStart(2, "0")}`;
  const nombreMes = (clave, largo = false) => {
    const [a, m] = clave.split("-").map(Number);
    const txt = new Date(a, m - 1, 1).toLocaleDateString("es-CO", { month: largo ? "long" : "short", year: largo ? "numeric" : undefined });
    return txt.charAt(0).toUpperCase() + txt.slice(1).replace(".", "");
  };
  function etiquetaDia(d) {
    const hoy = new Date();
    const ayer = new Date(); ayer.setDate(hoy.getDate() - 1);
    if (claveDia(d) === claveDia(hoy)) return "Hoy";
    if (claveDia(d) === claveDia(ayer)) return "Ayer";
    return d.toLocaleDateString("es-CO", { weekday: "short", day: "numeric", month: "short", year: d.getFullYear() !== hoy.getFullYear() ? "numeric" : undefined }).replace(/\./g, "");
  }
  const hora = (d) => d.toLocaleTimeString("es-CO", { hour: "numeric", minute: "2-digit" });

  const escapar = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  /* ---------------- Cálculos ---------------- */
  function efecto(m) {
    switch (m.tipo) {
      case "recibir": case "vender": return { disponible: m.monto, ahorro: 0, inversion: 0 };
      case "comprar": case "pagar": return { disponible: -m.monto, ahorro: 0, inversion: 0 };
      case "guardar": return { disponible: -m.monto, ahorro: m.monto, inversion: 0 };
      case "invertir": return { disponible: -m.monto, ahorro: 0, inversion: m.monto };
      case "liquidar": {
        const r = m.recibido ?? m.monto;
        return m.origen === "ahorro" ? { disponible: r, ahorro: -m.monto, inversion: 0 } : { disponible: r, ahorro: 0, inversion: -m.monto };
      }
    }
    return { disponible: 0, ahorro: 0, inversion: 0 };
  }
  const cambioTotal = (m) => { const e = efecto(m); return e.disponible + e.ahorro + e.inversion; };
  const rendimiento = (m) => (m.tipo === "liquidar" ? (m.recibido ?? m.monto) - m.monto : 0);

  function saldos(excluirId = null) {
    const s = { disponible: 0, ahorro: 0, inversion: 0 };
    for (const m of estado.movimientos) {
      if (m.id === excluirId) continue;
      const e = efecto(m);
      s.disponible += e.disponible; s.ahorro += e.ahorro; s.inversion += e.inversion;
    }
    for (const k in s) s[k] = redondear(s[k]);
    s.total = redondear(s.disponible + s.ahorro + s.inversion);
    return s;
  }

  function resumenRango(desde, hasta = new Date(8.64e15)) {
    const r = { entradas: 0, salidas: 0, guardado: 0, invertido: 0, liquidado: 0, rendimientos: 0, categorias: {}, cantidad: 0 };
    for (const m of estado.movimientos) {
      const f = new Date(m.fecha);
      if (f < desde || f > hasta) continue;
      r.cantidad++;
      const g = TIPOS[m.tipo].grupo;
      if (g === "entrada") r.entradas += m.monto;
      else if (g === "salida") { r.salidas += m.monto; r.categorias[m.categoria] = (r.categorias[m.categoria] || 0) + m.monto; }
      else if (m.tipo === "guardar") r.guardado += m.monto;
      else if (m.tipo === "invertir") r.invertido += m.monto;
      else if (m.tipo === "liquidar") { r.liquidado += m.monto; r.rendimientos += rendimiento(m); }
    }
    r.balance = r.entradas - r.salidas + r.rendimientos;
    return r;
  }
  const inicioMes = (atras = 0) => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth() - atras, 1); };

  const ordenados = () => [...estado.movimientos].sort((a, b) => new Date(b.fecha) - new Date(a.fecha));

  /* ---------------- Cifrado ---------------- */
  const hayCripto = !!(window.crypto && crypto.subtle && window.isSecureContext);
  function aB64(buf) {
    const bytes = new Uint8Array(buf); let s = "";
    for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return btoa(s);
  }
  const deB64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

  async function derivarClave(pin, sal) {
    const base = await crypto.subtle.importKey("raw", new TextEncoder().encode(pin), "PBKDF2", false, ["deriveKey"]);
    return crypto.subtle.deriveKey(
      { name: "PBKDF2", salt: sal, iterations: 310000, hash: "SHA-256" },
      base, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]
    );
  }
  async function descifrar(paquete, clave) {
    const plano = await crypto.subtle.decrypt({ name: "AES-GCM", iv: deB64(paquete.iv) }, clave, deB64(paquete.datos));
    return JSON.parse(new TextDecoder().decode(plano));
  }
  function leerPaquete() {
    try { return JSON.parse(localStorage.getItem(CLAVE_DATOS)); } catch { return null; }
  }

  async function persistir() {
    if (!estado) return;
    let paquete;
    if (sesion.clave) {
      const iv = crypto.getRandomValues(new Uint8Array(12));
      const ct = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, sesion.clave, new TextEncoder().encode(JSON.stringify(estado)));
      paquete = { v: 1, cifrado: true, sal: aB64(sesion.sal), iv: aB64(iv), datos: aB64(ct) };
    } else {
      paquete = { v: 1, cifrado: false, datos: estado };
    }
    localStorage.setItem(CLAVE_DATOS, JSON.stringify(paquete));
  }
  function guardar() {
    ultimoCambio = Date.now();
    actualizarEnVivo();
    colaGuardado = colaGuardado.then(persistir).catch((e) => {
      console.error(e);
      mostrarToast("No pudimos guardar el cambio. Revisa el espacio del navegador.");
    });
    return colaGuardado;
  }

  async function verificarPin(pin) {
    const p = leerPaquete();
    if (!p || !p.cifrado) return false;
    try { await descifrar(p, await derivarClave(pin, deB64(p.sal))); return true; } catch { return false; }
  }

  /* ---------------- Pantallas ---------------- */
  function mostrarPantalla(id) {
    for (const p of ["pantalla-bloqueo", "pantalla-bienvenida", "app"]) $("#" + p).hidden = p !== id;
  }

  function abrirApp() {
    mostrarPantalla("app");
    document.body.classList.toggle("oculto-dinero", !!estado.ajustes.ocultar);
    actualizarBotonOcultar();
    ultimaActividad = Date.now();
    const desdeHash = location.hash.slice(1);
    irA(["inicio", "movimientos", "analisis", "asistente", "ajustes"].includes(desdeHash) ? desdeHash : "inicio", false);
    if (!chat.length) iniciarChat();
    renderTodo();
    setTimeout(comprobarIA, 0);
  }

  /* ---------- Bloqueo con PIN ---------- */
  function construirTeclado() {
    const t = $("#teclado");
    const teclas = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "", "0", "borrar"];
    t.innerHTML = teclas.map((k) => k === "" ? "<span></span>" :
      k === "borrar" ? `<button type="button" class="tecla-texto" data-tecla="borrar" aria-label="Borrar">Borrar</button>` :
      `<button type="button" data-tecla="${k}">${k}</button>`).join("");
    t.addEventListener("click", (e) => {
      const b = e.target.closest("[data-tecla]");
      if (b) teclaPin(b.dataset.tecla);
    });
  }
  function pintarPuntos() {
    $$("#pin-puntos span").forEach((s, i) => s.classList.toggle("lleno", i < pinEscrito.length));
  }
  function leerIntentos() {
    try { return JSON.parse(localStorage.getItem(CLAVE_INTENTOS)) || { n: 0, hasta: 0 }; } catch { return { n: 0, hasta: 0 }; }
  }
  function esperaRestante() { return Math.max(0, leerIntentos().hasta - Date.now()); }

  function mostrarBloqueo(mensaje = "") {
    if (controlIA) controlIA.abort();
    estado = null; sesion = { clave: null, sal: null }; chat = [];
    pinEscrito = ""; pintarPuntos();
    $$("dialog[open]").forEach((d) => d.close());
    limpiarVistas();
    mostrarPantalla("pantalla-bloqueo");
    $("#pin-mensaje").textContent = mensaje;
    revisarEspera();
  }
  function revisarEspera() {
    const ms = esperaRestante();
    $$("#teclado button").forEach((b) => (b.disabled = ms > 0));
    if (ms > 0) {
      $("#pin-mensaje").textContent = `Demasiados intentos. Espera ${Math.ceil(ms / 1000)} s.`;
      setTimeout(revisarEspera, 1000);
    } else if (/Demasiados/.test($("#pin-mensaje").textContent)) {
      $("#pin-mensaje").textContent = "";
    }
  }
  async function teclaPin(k) {
    if (esperaRestante() > 0) return;
    if (k === "borrar") pinEscrito = pinEscrito.slice(0, -1);
    else if (pinEscrito.length < LARGO_PIN) pinEscrito += k;
    pintarPuntos();
    if (pinEscrito.length === LARGO_PIN) await intentarDesbloqueo(pinEscrito);
  }
  async function intentarDesbloqueo(pin) {
    $("#pin-mensaje").textContent = "Verificando…";
    $$("#teclado button").forEach((b) => (b.disabled = true));
    const p = leerPaquete();
    try {
      const sal = deB64(p.sal);
      const clave = await derivarClave(pin, sal);
      const datos = await descifrar(p, clave);
      estado = normalizarEstado(datos);
      sesion = { clave, sal };
      localStorage.removeItem(CLAVE_INTENTOS);
      pinEscrito = ""; pintarPuntos();
      $("#pin-mensaje").textContent = "";
      $$("#teclado button").forEach((b) => (b.disabled = false));
      abrirApp();
    } catch {
      const i = leerIntentos();
      i.n += 1;
      if (i.n >= 5) i.hasta = Date.now() + 30000 * 2 ** (i.n - 5);
      localStorage.setItem(CLAVE_INTENTOS, JSON.stringify(i));
      pinEscrito = ""; pintarPuntos();
      const puntos = $("#pin-puntos");
      puntos.classList.remove("error"); void puntos.offsetWidth; puntos.classList.add("error");
      $$("#teclado button").forEach((b) => (b.disabled = false));
      $("#pin-mensaje").textContent = i.n >= 5 ? "" : `PIN incorrecto. Te quedan ${5 - i.n} intentos antes de una espera.`;
      revisarEspera();
    }
  }
  document.addEventListener("keydown", (e) => {
    if ($("#pantalla-bloqueo").hidden) return;
    if (/^\d$/.test(e.key)) teclaPin(e.key);
    else if (e.key === "Backspace") teclaPin("borrar");
  });

  function bloquearAhora() {
    if (!sesion.clave) {
      mostrarToast("Activa un PIN en Ajustes para poder bloquear la app.");
      irA("ajustes");
      return;
    }
    colaGuardado.then(() => mostrarBloqueo("App bloqueada. Tus datos están cifrados."));
  }

  // Bloqueo automático por inactividad
  ["pointerdown", "keydown", "scroll", "touchstart"].forEach((ev) =>
    document.addEventListener(ev, () => (ultimaActividad = Date.now()), { passive: true })
  );
  function revisarInactividad() {
    if (!estado || !sesion.clave) return;
    const min = +estado.ajustes.bloqueoMin;
    if (min > 0 && Date.now() - ultimaActividad > min * 60000) {
      colaGuardado.then(() => mostrarBloqueo("Se bloqueó por inactividad."));
    }
  }
  setInterval(revisarInactividad, 10000);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) revisarInactividad(); });

  /* ---------- Bienvenida ---------- */
  $("#form-bienvenida").addEventListener("submit", (e) => {
    e.preventDefault();
    estado = estadoNuevo();
    estado.nombre = $("#bienvenida-nombre").value.trim();
    estado.moneda = $("#bienvenida-moneda").value;
    const saldo = leerMonto($("#bienvenida-saldo").value);
    if (saldo > 0) {
      estado.movimientos.push({ id: nuevoId(), tipo: "recibir", monto: saldo, categoria: "Saldo inicial", nota: "Dinero con el que empecé", fecha: new Date().toISOString(), creado: new Date().toISOString() });
    }
    guardar();
    abrirApp();
  });
  $("#boton-demo").addEventListener("click", () => {
    estado = estadoNuevo();
    estado.nombre = $("#bienvenida-nombre").value.trim() || "Laura";
    estado.moneda = $("#bienvenida-moneda").value;
    estado.movimientos = datosDemo(estado.moneda);
    guardar();
    abrirApp();
    mostrarToast("Cargamos datos de ejemplo. Puedes borrarlos en Ajustes.");
  });

  function datosDemo(moneda) {
    const factor = { COP: 1, MXN: 1 / 220, USD: 1 / 4000, EUR: 1 / 4400 }[moneda] || 1;
    const v = (n) => (moneda === "COP" ? Math.round(n / 1000) * 1000 : Math.round(n * factor));
    let semilla = 7;
    const azar = () => ((semilla = (semilla * 16807) % 2147483647) / 2147483647);
    const movs = [];
    const ahora = new Date();
    const agregar = (tipo, monto, categoria, nota, fecha, extra = {}) => {
      if (fecha > ahora) return;
      movs.push({ id: nuevoId(), tipo, monto: v(monto), categoria, nota, fecha: fecha.toISOString(), creado: fecha.toISOString(), ...extra });
    };
    const dia = (mesAtras, d, h = 10) => new Date(ahora.getFullYear(), ahora.getMonth() - mesAtras, d, h, Math.floor(azar() * 59));
    agregar("recibir", 2800000, "Saldo inicial", "Dinero con el que empecé", dia(5, 1, 8));
    for (let m = 5; m >= 0; m--) {
      agregar("recibir", 2600000, "Salario", "Quincena 1", dia(m, 1, 9));
      agregar("recibir", 2600000, "Salario", "Quincena 2", dia(m, 15, 9));
      agregar("pagar", 1350000, "Arriendo", "Apartamento", dia(m, 3, 12));
      agregar("pagar", 230000 + azar() * 90000, "Servicios públicos", "Luz, agua y gas", dia(m, 6, 18));
      agregar("pagar", 89000, "Celular e internet", "Plan hogar", dia(m, 7, 8));
      agregar("pagar", 45000, "Suscripciones", "Música y películas", dia(m, 9, 21));
      if (m % 2 === 0) agregar("pagar", 420000, "Tarjeta de crédito", "Cuota", dia(m, 12, 11));
      for (let s = 0; s < 4; s++) {
        agregar("comprar", 160000 + azar() * 140000, "Mercado", "Mercado de la semana", dia(m, 2 + s * 7, 17));
        agregar("comprar", 40000 + azar() * 50000, "Transporte", "Gasolina y taxis", dia(m, 4 + s * 7, 8));
        if (azar() > 0.4) agregar("comprar", 35000 + azar() * 90000, "Restaurantes", "Almuerzo fuera", dia(m, 5 + s * 7, 13));
      }
      if (azar() > 0.5) agregar("comprar", 60000 + azar() * 200000, "Entretenimiento", "Cine y salida", dia(m, 20, 20));
      if (azar() > 0.6) agregar("comprar", 90000 + azar() * 250000, "Ropa", "", dia(m, 22, 16));
      if (azar() > 0.5) agregar("vender", 120000 + azar() * 400000, "Artículo usado", "Venta en línea", dia(m, 18, 15));
      agregar("guardar", 600000, "Fondo de emergencia", "Ahorro del mes", dia(m, 16, 10));
      agregar("invertir", 400000, m % 2 ? "CDT" : "Fondo de inversión", "", dia(m, 16, 11));
    }
    agregar("comprar", 1250000, "Tecnología", "Computador portátil (abono)", dia(2, 25, 14));
    agregar("liquidar", 800000, "CDT", "CDT a 90 días", dia(1, 20, 10), { origen: "inversion", recibido: v(800000) + v(21000) });
    return movs;
  }

  /* ---------------- Navegación ---------------- */
  function irA(destino, enfocar = true) {
    vista = destino;
    $$("[data-vista]").forEach((v) => (v.hidden = v.dataset.vista !== destino));
    $$(".navegacion [data-ir]").forEach((b) => {
      if (b.dataset.ir === destino) b.setAttribute("aria-current", "page");
      else b.removeAttribute("aria-current");
    });
    $("#boton-nuevo").hidden = destino === "asistente" || destino === "ajustes";
    if (history.replaceState) history.replaceState(null, "", "#" + destino);
    if (enfocar) window.scrollTo({ top: 0 });
    if (destino === "analisis") renderAnalisis();
    if (destino === "inicio" && estado) graficoEvolucion($("#grafico-evolucion"));
    if (destino === "asistente") { renderChat(); comprobarIA(); }
  }
  document.addEventListener("click", (e) => {
    const b = e.target.closest("[data-ir]");
    if (b) irA(b.dataset.ir);
  });

  /* ---------------- Render general ---------------- */
  function renderTodo() {
    if (!estado) return;
    renderInicio();
    renderMovimientos();
    if (vista === "analisis") renderAnalisis();
    renderAjustes();
  }
  function limpiarVistas() {
    ["#lista-recientes", "#lista-movimientos", "#grafico-evolucion", "#grafico-flujo", "#grafico-categorias", "#resumen-crecimiento", "#chat-mensajes", "#indicadores-mes", "#indicadores-filtro", "#indicadores-analisis"].forEach((s) => ($(s).innerHTML = ""));
    ["#saldo-total", "#saldo-disponible", "#saldo-ahorrado", "#saldo-invertido"].forEach((s) => ($(s).textContent = ""));
  }

  function iconoTipo(tipo) { return `<svg class="i" aria-hidden="true"><use href="#t-${tipo}"/></svg>`; }

  function botonesTipo(contenedor, grande = false) {
    contenedor.innerHTML = ORDEN_TIPOS.map((t) => `
      <button type="button" class="tipo-boton" data-nuevo="${t}">
        <span class="tipo-icono">${iconoTipo(t)}</span>
        <span>${TIPOS[t].nombre}${grande ? `<small>${TIPOS[t].corto}</small>` : ""}</span>
      </button>`).join("");
  }

  /* ---------- Inicio ---------- */
  function renderInicio() {
    const s = saldos();
    const hoy = new Date();
    $("#fecha-hoy").textContent = hoy.toLocaleDateString("es-CO", { weekday: "long", day: "numeric", month: "long" });
    const h = hoy.getHours();
    const saludo = h < 12 ? "Buenos días" : h < 19 ? "Buenas tardes" : "Buenas noches";
    $("#titulo-inicio").textContent = estado.nombre ? `${saludo}, ${estado.nombre}` : saludo;

    // Rojo cuando un saldo queda negativo
    [["#saldo-total", s.total], ["#saldo-disponible", s.disponible], ["#saldo-ahorrado", s.ahorro], ["#saldo-invertido", s.inversion]].forEach(([sel, v]) => {
      $(sel).textContent = v < 0 ? "−" + dinero(Math.abs(v)) : dinero(v);
      $(sel).classList.toggle("negativo", v < 0);
    });

    const mes = resumenRango(inicioMes(0));
    const cambio = mes.balance;
    $("#saldo-sub").innerHTML = mes.cantidad
      ? `${cambio >= 0 ? "Subió" : "Bajó"} <span class="dinero ${cambio < 0 ? "negativo" : "positivo"}">${cambio < 0 ? "−" : "+"}${dinero(Math.abs(cambio))}</span> este mes`
      : "Aún no hay movimientos este mes";

    const partes = [["disponible", "var(--serie-1)"], ["ahorro", "var(--serie-2)"], ["inversion", "var(--serie-3)"]]
      .filter(([k]) => s[k] > 0);
    const reparto = $("#reparto");
    reparto.innerHTML = partes.map(([k, c]) => `<span style="flex-grow:${s[k]};background:${c}" title="${NOMBRE_CUENTA[k]}"></span>`).join("");
    const base = Math.max(s.disponible, 0) + Math.max(s.ahorro, 0) + Math.max(s.inversion, 0) || 1;
    reparto.setAttribute("aria-label", partes.map(([k]) => `${NOMBRE_CUENTA[k]} ${Math.round((s[k] / base) * 100)}%`).join(", ") || "Sin saldo");

    $("#indicadores-mes").innerHTML = indicadores([
      ["Entradas", mes.entradas, "sube"],
      ["Salidas", mes.salidas, "baja"],
      ["Apartado", mes.guardado + mes.invertido, ""],
    ]);

    const recientes = ordenados().slice(0, 5);
    $("#lista-recientes").innerHTML = recientes.length
      ? recientes.map(itemMovimiento).join("")
      : `<li class="vacio">${iconoTipo("recibir")}Todavía no hay movimientos.<br>Toca <strong>Nuevo movimiento</strong> para empezar.</li>`;

    graficoEvolucion($("#grafico-evolucion"));
  }

  function indicadores(lista) {
    return lista.map(([nombre, valor, clase]) => `
      <div class="indicador"><dt>${clase === "sube" ? `<svg class="i sube"><use href="#i-arriba"/></svg>` : clase === "baja" ? `<svg class="i baja"><use href="#i-abajo"/></svg>` : ""}${nombre}</dt>
      <dd class="dinero ${clase === "baja" || clase === "neg" ? "negativo" : clase === "sube" ? "positivo" : ""}">${typeof valor === "number" ? dinero(valor) : valor}</dd></div>`).join("");
  }

  function textoMonto(m) {
    const g = TIPOS[m.tipo].grupo;
    if (g === "entrada") return `<span class="positivo">+${dinero(m.monto)}</span>`;
    if (g === "salida") return `<span class="negativo">−${dinero(m.monto)}</span>`;
    if (m.tipo === "liquidar") {
      const r = rendimiento(m);
      return `<span class="interno">${dinero(m.recibido ?? m.monto)}</span>${r ? `<small class="${r > 0 ? "positivo" : "baja"}">${r > 0 ? "+" : "−"}${dinero(Math.abs(r))} ${r > 0 ? "ganado" : "perdido"}</small>` : ""}`;
    }
    return `<span class="interno">${dinero(m.monto)}</span>`;
  }
  function rutaMovimiento(m) {
    if (m.tipo === "guardar") return "Disponible → Ahorro";
    if (m.tipo === "invertir") return "Disponible → Inversión";
    if (m.tipo === "liquidar") return `${NOMBRE_CUENTA[m.origen]} → Disponible`;
    return null;
  }
  function itemMovimiento(m) {
    const f = new Date(m.fecha);
    const sub = [TIPOS[m.tipo].nombre, rutaMovimiento(m) || m.nota, hora(f)].filter(Boolean).map(escapar).join(" · ");
    return `<li><button type="button" class="mov" data-mov="${escapar(m.id)}">
      <span class="mov-icono">${iconoTipo(m.tipo)}</span>
      <span class="mov-texto"><strong>${escapar(m.categoria)}</strong><span>${sub}</span></span>
      <span class="mov-monto dinero">${textoMonto(m)}</span>
    </button></li>`;
  }

  /* ---------- Movimientos ---------- */
  function construirFiltros() {
    $("#chips-tipo").innerHTML = [["todos", "Todos"], ...ORDEN_TIPOS.map((t) => [t, TIPOS[t].nombre])]
      .map(([v, n]) => `<button type="button" class="chip" data-filtro="${v}" aria-pressed="${filtros.tipo === v}">${n}</button>`).join("");
  }
  $("#chips-tipo").addEventListener("click", (e) => {
    const b = e.target.closest("[data-filtro]");
    if (!b) return;
    filtros.tipo = b.dataset.filtro;
    $$("#chips-tipo .chip").forEach((c) => c.setAttribute("aria-pressed", c === b));
    renderMovimientos();
  });
  $("#buscar").addEventListener("input", (e) => { filtros.texto = e.target.value; renderMovimientos(); });
  $("#filtro-mes").addEventListener("change", (e) => { filtros.mes = e.target.value; renderMovimientos(); });

  function renderMovimientos() {
    // Opciones de mes
    const meses = [...new Set(estado.movimientos.map((m) => claveMes(new Date(m.fecha))))].sort().reverse();
    const sel = $("#filtro-mes");
    const opciones = `<option value="todos">Todos los meses</option>` + meses.map((k) => `<option value="${k}">${nombreMes(k, true)}</option>`).join("");
    if (sel.dataset.opciones !== opciones) {
      sel.innerHTML = opciones; sel.dataset.opciones = opciones;
      if (!meses.includes(filtros.mes)) filtros.mes = "todos";
      sel.value = filtros.mes;
    }

    const txt = normalizar(filtros.texto);
    const lista = ordenados().filter((m) =>
      (filtros.tipo === "todos" || m.tipo === filtros.tipo) &&
      (filtros.mes === "todos" || claveMes(new Date(m.fecha)) === filtros.mes) &&
      (!txt || normalizar(`${m.categoria} ${m.nota} ${TIPOS[m.tipo].nombre}`).includes(txt))
    );

    let entradas = 0, salidas = 0;
    lista.forEach((m) => { const g = TIPOS[m.tipo].grupo; if (g === "entrada") entradas += m.monto; if (g === "salida") salidas += m.monto; });
    $("#indicadores-filtro").innerHTML = indicadores([
      ["Movimientos", String(lista.length), ""],
      ["Entradas", entradas, "sube"],
      ["Salidas", salidas, "baja"],
    ]);

    if (!lista.length) {
      $("#lista-movimientos").innerHTML = `<li class="vacio">${iconoTipo("comprar")}${estado.movimientos.length ? "No hay movimientos con estos filtros." : "Aún no registras movimientos."}</li>`;
      return;
    }
    let html = "", diaActual = null;
    const netoDia = {};
    lista.forEach((m) => { const k = claveDia(new Date(m.fecha)); netoDia[k] = (netoDia[k] || 0) + cambioTotal(m); });
    for (const m of lista) {
      const f = new Date(m.fecha), k = claveDia(f);
      if (k !== diaActual) {
        diaActual = k;
        const n = netoDia[k];
        html += `<li class="dia-cabecera"><span>${escapar(etiquetaDia(f))}</span><span class="dinero num ${n < 0 ? "negativo" : n > 0 ? "positivo" : ""}">${n === 0 ? "" : (n > 0 ? "+" : "−") + dinero(Math.abs(n))}</span></li>`;
      }
      html += itemMovimiento(m);
    }
    $("#lista-movimientos").innerHTML = html;
  }

  /* ---------- Detalle, edición y borrado ---------- */
  let detalleId = null;
  document.addEventListener("click", (e) => {
    const b = e.target.closest("[data-mov]");
    if (b) abrirDetalle(b.dataset.mov);
  });
  function abrirDetalle(id) {
    const m = estado.movimientos.find((x) => x.id === id);
    if (!m) return;
    detalleId = id;
    const f = new Date(m.fecha);
    const filas = [
      ["Tipo", TIPOS[m.tipo].nombre],
      ["Categoría", m.categoria],
      [m.tipo === "liquidar" ? "Valor retirado" : "Valor",
        TIPOS[m.tipo].grupo === "salida" ? "−" + dinero(m.monto) : TIPOS[m.tipo].grupo === "entrada" ? "+" + dinero(m.monto) : dinero(m.monto),
        TIPOS[m.tipo].grupo === "salida" ? "negativo" : TIPOS[m.tipo].grupo === "entrada" ? "positivo" : ""],
    ];
    if (m.tipo === "liquidar") {
      filas.push(["Recibido", dinero(m.recibido ?? m.monto)]);
      const r = rendimiento(m);
      if (r) filas.push([r > 0 ? "Ganancia" : "Pérdida", (r > 0 ? "+" : "−") + dinero(Math.abs(r)), r > 0 ? "positivo" : "negativo"]);
    }
    if (rutaMovimiento(m)) filas.push(["Movimiento", rutaMovimiento(m)]);
    filas.push(["Fecha", f.toLocaleDateString("es-CO", { weekday: "long", day: "numeric", month: "long", year: "numeric" })], ["Hora", hora(f)]);
    if (m.nota) filas.push(["Nota", m.nota]);
    $("#titulo-detalle").textContent = TIPOS[m.tipo].nombre;
    $("#detalle-datos").innerHTML = filas.map(([a, b, c]) => `<div><dt>${escapar(a)}</dt><dd class="${c || ""}">${escapar(b)}</dd></div>`).join("");
    $("#dialogo-detalle").showModal();
  }
  $("#detalle-editar").addEventListener("click", () => {
    $("#dialogo-detalle").close();
    abrirFormulario(estado.movimientos.find((x) => x.id === detalleId));
  });
  $("#detalle-borrar").addEventListener("click", async () => {
    const m = estado.movimientos.find((x) => x.id === detalleId);
    if (!m) return;
    $("#dialogo-detalle").close();
    const ok = await confirmar({ titulo: "¿Eliminar este movimiento?", texto: `${TIPOS[m.tipo].nombre} · ${m.categoria} · ${dinero(m.monto)}. Tus saldos se recalcularán.`, boton: "Eliminar" });
    if (!ok) return;
    const indice = estado.movimientos.indexOf(m);
    estado.movimientos.splice(indice, 1);
    guardar(); renderTodo();
    mostrarToast("Movimiento eliminado.", "Deshacer", () => {
      estado.movimientos.splice(indice, 0, m);
      guardar(); renderTodo();
      mostrarToast("Listo, lo recuperamos.");
    });
  });

  /* ---------- Formulario de movimiento ---------- */
  const dlgMov = $("#dialogo-movimiento");
  let origenLiquidar = "inversion";

  function abrirSelectorTipo() {
    $("#titulo-dialogo-mov").textContent = "Nuevo movimiento";
    $("#mov-paso-tipo").hidden = false;
    $("#form-movimiento").hidden = true;
    $("#mov-atras").hidden = true;
    dlgMov.showModal();
  }
  function categoriasPara(tipo) {
    if (tipo === "liquidar") return origenLiquidar === "ahorro" ? TIPOS.guardar.categorias : TIPOS.invertir.categorias;
    return TIPOS[tipo].categorias;
  }
  function llenarCategorias(tipo, seleccion) {
    const cats = categoriasPara(tipo);
    const lista = seleccion && !cats.includes(seleccion) ? [...cats, seleccion] : cats;
    $("#mov-categoria").innerHTML = lista.map((c) => `<option>${escapar(c)}</option>`).join("");
    if (seleccion) $("#mov-categoria").value = seleccion;
  }
  function elegirOrigen(origen) {
    origenLiquidar = origen;
    $$("#mov-origen button").forEach((b) => b.setAttribute("aria-pressed", b.dataset.origen === origen));
    llenarCategorias("liquidar");
    ayudaMonto();
  }
  $("#mov-origen").addEventListener("click", (e) => { const b = e.target.closest("[data-origen]"); if (b) elegirOrigen(b.dataset.origen); });

  function abrirFormulario(tipoOMov) {
    const editando = typeof tipoOMov === "object" ? tipoOMov : null;
    const tipo = editando ? editando.tipo : tipoOMov;
    const t = TIPOS[tipo];
    $("#mov-id").value = editando ? editando.id : "";
    $("#mov-tipo").value = tipo;
    $("#titulo-dialogo-mov").textContent = editando ? `Editar · ${t.nombre}` : t.nombre;
    $("#mov-explicacion span").textContent = t.explica;
    $("#mov-monto-etiqueta").textContent = t.monto;
    $("#campo-origen").hidden = tipo !== "liquidar";
    $("#campo-recibido").hidden = tipo !== "liquidar";
    if (tipo === "liquidar") elegirOrigen(editando?.origen || (saldos().inversion > 0 || saldos().ahorro <= 0 ? "inversion" : "ahorro"));
    llenarCategorias(tipo, editando?.categoria);
    $("#mov-monto").value = editando ? formatoEntrada(editando.monto) : "";
    $("#mov-recibido").value = editando && editando.recibido != null && editando.recibido !== editando.monto ? formatoEntrada(editando.recibido) : "";
    $("#mov-nota").value = editando?.nota || "";
    $("#mov-fecha").value = aInputFecha(editando ? new Date(editando.fecha) : new Date());
    $("#mov-error").hidden = true;
    $("#mov-guardar").textContent = editando ? "Guardar cambios" : `Registrar ${t.sustantivo}`;
    $("#mov-paso-tipo").hidden = true;
    $("#form-movimiento").hidden = false;
    $("#mov-atras").hidden = !!editando;
    ayudaMonto();
    if (!dlgMov.open) dlgMov.showModal();
    setTimeout(() => $("#mov-monto").focus(), 50);
  }
  const formatoEntrada = (n) => new Intl.NumberFormat("es-CO", { maximumFractionDigits: 2 }).format(n);

  function ayudaMonto() {
    const tipo = $("#mov-tipo").value;
    if (!tipo || !estado) return;
    const s = saldos($("#mov-id").value || null);
    const valor = leerMonto($("#mov-monto").value);
    const partes = [];
    if (valor > 0) partes.push(`= ${dinero(valor)}`);
    const cuenta = tipo === "liquidar" ? origenLiquidar : TIPOS[tipo].grupo === "entrada" ? null : "disponible";
    if (cuenta) partes.push(`${NOMBRE_CUENTA[cuenta]}: ${dinero(s[cuenta])}`);
    $("#mov-monto-ayuda").textContent = partes.join(" · ");
    if (tipo === "liquidar") {
      const rec = leerMonto($("#mov-recibido").value);
      const r = rec > 0 && valor > 0 ? rec - valor : 0;
      $("#mov-recibido-ayuda").textContent = r > 0 ? `Ganancia de ${dinero(r)}. Se sumará a tu total.` : r < 0 ? `Pérdida de ${dinero(-r)}. Se restará de tu total.` : "Si ganaste intereses o rendimientos, escribe el total que recibiste.";
    }
  }
  $("#mov-monto").addEventListener("input", ayudaMonto);
  $("#mov-recibido").addEventListener("input", ayudaMonto);
  ["#mov-monto", "#mov-recibido"].forEach((s) => $(s).addEventListener("blur", (e) => {
    const v = leerMonto(e.target.value);
    if (v > 0) e.target.value = formatoEntrada(v);
  }));

  document.addEventListener("click", (e) => {
    const b = e.target.closest("[data-nuevo]");
    if (!b || !estado) return;
    abrirFormulario(b.dataset.nuevo);
  });
  $("#boton-nuevo").addEventListener("click", abrirSelectorTipo);
  $("#mov-atras").addEventListener("click", abrirSelectorTipo);

  $("#form-movimiento").addEventListener("submit", (e) => {
    e.preventDefault();
    const tipo = $("#mov-tipo").value;
    const id = $("#mov-id").value || null;
    const monto = leerMonto($("#mov-monto").value);
    const fecha = new Date($("#mov-fecha").value);
    const error = (txt) => { $("#mov-error span").textContent = txt; $("#mov-error").hidden = false; };

    if (!(monto > 0)) return error("Escribe un valor mayor que cero.");
    if (monto > 1e13) return error("Ese valor es demasiado grande. Revisa los ceros.");
    if (isNaN(fecha)) return error("Elige una fecha válida.");
    if (fecha - Date.now() > 24 * 3600 * 1000) return error("La fecha no puede estar en el futuro.");

    const mov = {
      id: id || nuevoId(), tipo, monto,
      categoria: $("#mov-categoria").value, nota: $("#mov-nota").value.trim().slice(0, 80),
      fecha: fecha.toISOString(),
      creado: id ? estado.movimientos.find((m) => m.id === id)?.creado : new Date().toISOString(),
    };
    if (tipo === "liquidar") {
      mov.origen = origenLiquidar;
      const rec = leerMonto($("#mov-recibido").value);
      mov.recibido = rec >= 0 && $("#mov-recibido").value.trim() ? rec : monto;
    }

    // Control: no permitir mover más dinero del que hay en la cuenta de origen
    const s = saldos(id);
    const ef = efecto(mov);
    for (const k of ["disponible", "ahorro", "inversion"]) {
      if (ef[k] < 0 && s[k] + ef[k] < -0.005) {
        return error(`No tienes suficiente en ${NOMBRE_CUENTA[k].toLowerCase()}: tienes ${dinero(Math.max(s[k], 0))}. Si recibiste dinero que no has registrado, regístralo primero.`);
      }
    }

    if (id) {
      const i = estado.movimientos.findIndex((m) => m.id === id);
      estado.movimientos[i] = mov;
    } else {
      estado.movimientos.push(mov);
    }
    guardar(); renderTodo();
    dlgMov.close();
    const n = saldos();
    mostrarToast(id ? "Cambios guardados." : `Listo: ${TIPOS[tipo].sustantivo} de ${dinero(monto)}. Tu total: ${dinero(n.total)}`);
  });

  /* ---------------- Gráficos ---------------- */
  function escalaBonita(min, max, pasos = 4) {
    if (min === max) { max = min + 1; min = min - 1; }
    const rango = max - min;
    const bruto = rango / pasos;
    const mag = 10 ** Math.floor(Math.log10(bruto));
    const paso = [1, 2, 2.5, 5, 10].map((x) => x * mag).find((x) => x >= bruto);
    const lo = Math.floor(min / paso) * paso, hi = Math.ceil(max / paso) * paso;
    const ticks = [];
    for (let v = lo; v <= hi + paso / 2; v += paso) ticks.push(Math.round(v * 100) / 100);
    return { lo, hi, ticks };
  }
  function posicionTooltip(cont, svg, x, y, vbW, vbH) {
    const r = svg.getBoundingClientRect();
    return { left: (x / vbW) * r.width, top: (y / vbH) * r.height };
  }

  function graficoEvolucion(cont) {
    const DIAS = 30;
    const hoy = new Date(); hoy.setHours(23, 59, 59, 999);
    const inicio = new Date(hoy); inicio.setDate(hoy.getDate() - (DIAS - 1)); inicio.setHours(0, 0, 0, 0);
    let acumulado = 0;
    const porDia = {};
    for (const m of estado.movimientos) {
      const f = new Date(m.fecha);
      if (f < inicio) acumulado += cambioTotal(m);
      else if (f <= hoy) { const k = claveDia(f); porDia[k] = (porDia[k] || 0) + cambioTotal(m); }
    }
    const puntos = [];
    for (let i = 0; i < DIAS; i++) {
      const d = new Date(inicio); d.setDate(inicio.getDate() + i);
      acumulado += porDia[claveDia(d)] || 0;
      puntos.push({ d, v: redondear(acumulado), cambio: porDia[claveDia(d)] || 0 });
    }
    if (!estado.movimientos.length) { cont.innerHTML = `<p class="vacio">Aquí verás cómo cambia tu dinero día a día.</p>`; return; }

    const W = Math.max(300, Math.round(cont.clientWidth || 600)), H = 220, ml = 58, mr = 10, mt = 12, mb = 26;
    const vals = puntos.map((p) => p.v);
    const esc = escalaBonita(Math.min(0, ...vals), Math.max(...vals));
    const x = (i) => ml + (i / (DIAS - 1)) * (W - ml - mr);
    const y = (v) => mt + (1 - (v - esc.lo) / (esc.hi - esc.lo)) * (H - mt - mb);
    const linea = puntos.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(p.v).toFixed(1)}`).join("");
    const area = `${linea}L${x(DIAS - 1)},${y(Math.max(esc.lo, 0))}L${x(0)},${y(Math.max(esc.lo, 0))}Z`;
    const marcasX = (W < 460 ? [0, 14, 29] : [0, 7, 14, 21, 29]).map((i) => `<text x="${x(i)}" y="${H - 6}" text-anchor="${i === 0 ? "start" : i === 29 ? "end" : "middle"}">${puntos[i].d.toLocaleDateString("es-CO", { day: "numeric", month: "short" }).replace(".", "")}</text>`).join("");

    cont.innerHTML = `
      <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Evolución de tu dinero total en los últimos 30 días: de ${escapar(dinero(puntos[0].v))} a ${escapar(dinero(puntos[DIAS - 1].v))}">
        <defs><linearGradient id="degradado-saldo" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1d4ed8" stop-opacity=".14"/><stop offset="1" stop-color="#1d4ed8" stop-opacity="0"/></linearGradient></defs>
        <g class="rejilla">${esc.ticks.map((t) => `<line x1="${ml}" x2="${W - mr}" y1="${y(t)}" y2="${y(t)}"/>`).join("")}</g>
        <g class="eje">${esc.ticks.map((t) => `<text x="${ml - 8}" y="${y(t) + 4}" text-anchor="end" class="dinero">${escapar(dineroCorto(t))}</text>`).join("")}${marcasX}</g>
        <path class="area-serie" d="${area}"/>
        <path class="linea-serie" d="${linea}"/>
        <line class="guia" y1="${mt}" y2="${H - mb}" visibility="hidden"/>
        <circle class="marcador" r="5" visibility="hidden"/>
        <rect class="golpe" x="${ml}" y="0" width="${W - ml - mr}" height="${H}"/>
      </svg>
      <div class="tooltip" hidden></div>
      <details class="tabla-datos"><summary>Ver como tabla</summary>
        <table class="tabla"><thead><tr><th>Día</th><th>Cambio</th><th>Total</th></tr></thead><tbody>
        ${puntos.filter((p) => p.cambio).reverse().map((p) => `<tr><td>${escapar(etiquetaDia(p.d))}</td><td class="dinero ${p.cambio < 0 ? "negativo" : "positivo"}">${p.cambio > 0 ? "+" : "−"}${escapar(dinero(Math.abs(p.cambio)))}</td><td class="dinero">${escapar(dinero(p.v))}</td></tr>`).join("") || `<tr><td colspan="3">Sin cambios en estos días</td></tr>`}
        </tbody></table></details>`;

    const svg = $("svg", cont), guia = $(".guia", svg), punto = $(".marcador", svg), tip = $(".tooltip", cont);
    const mover = (ev) => {
      const r = svg.getBoundingClientRect();
      const vx = ((ev.clientX - r.left) / r.width) * W;
      const i = Math.max(0, Math.min(DIAS - 1, Math.round(((vx - ml) / (W - ml - mr)) * (DIAS - 1))));
      const p = puntos[i];
      guia.setAttribute("x1", x(i)); guia.setAttribute("x2", x(i)); guia.setAttribute("visibility", "visible");
      punto.setAttribute("cx", x(i)); punto.setAttribute("cy", y(p.v)); punto.setAttribute("visibility", "visible");
      const pos = posicionTooltip(cont, svg, x(i), y(p.v), W, H);
      tip.hidden = false;
      tip.style.left = Math.min(Math.max(pos.left, 70), r.width - 70) + "px";
      tip.style.top = pos.top + "px";
      tip.innerHTML = `<strong class="dinero">${escapar(dinero(p.v))}</strong>${escapar(etiquetaDia(p.d))}${p.cambio ? ` · <span class="dinero ${p.cambio < 0 ? "negativo" : "positivo"}">${p.cambio > 0 ? "+" : "−"}${escapar(dineroCorto(Math.abs(p.cambio)))}</span>` : ""}`;
    };
    const salir = () => { guia.setAttribute("visibility", "hidden"); punto.setAttribute("visibility", "hidden"); tip.hidden = true; };
    const golpe = $(".golpe", svg);
    golpe.addEventListener("pointermove", mover);
    golpe.addEventListener("pointerdown", mover);
    golpe.addEventListener("pointerleave", salir);
  }

  function barraSuperior(x, y, w, h, r) {
    if (h <= 0) return "";
    r = Math.min(r, w / 2, h);
    return `M${x},${y + h}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h}Z`;
  }

  function graficoFlujo(cont, numMeses) {
    const meses = [];
    for (let i = numMeses - 1; i >= 0; i--) {
      const desde = inicioMes(i), hasta = new Date(inicioMes(i - 1) - 1);
      const r = resumenRango(desde, hasta);
      meses.push({ clave: claveMes(desde), entradas: r.entradas, salidas: r.salidas, balance: r.balance });
    }
    const W = Math.max(300, Math.round(cont.clientWidth || 640)), H = 240, ml = 58, mr = 8, mt = 12, mb = 28;
    const max = Math.max(1, ...meses.flatMap((m) => [m.entradas, m.salidas]));
    const esc = escalaBonita(0, max);
    const y = (v) => mt + (1 - (v - esc.lo) / (esc.hi - esc.lo)) * (H - mt - mb);
    const ancho = (W - ml - mr) / meses.length;
    const anchoBarra = Math.min(28, (ancho - 16) / 2);
    const barras = meses.map((m, i) => {
      const cx = ml + ancho * i + ancho / 2;
      const x1 = cx - anchoBarra - 1, x2 = cx + 1;
      return `<g data-i="${i}">
        <rect class="barra-hover" x="${ml + ancho * i + 2}" y="${mt}" width="${ancho - 4}" height="${H - mt - mb}" rx="8" opacity="0"/>
        <path d="${barraSuperior(x1, y(m.entradas), anchoBarra, y(0) - y(m.entradas), 4)}" fill="var(--entrada)"/>
        <path d="${barraSuperior(x2, y(m.salidas), anchoBarra, y(0) - y(m.salidas), 4)}" fill="var(--salida)"/>
        <text x="${cx}" y="${H - 8}" text-anchor="middle">${escapar(nombreMes(m.clave))}</text>
        <rect class="golpe" x="${ml + ancho * i}" y="0" width="${ancho}" height="${H}"/>
      </g>`;
    }).join("");
    cont.innerHTML = `
      <div class="leyenda"><span><span class="punto" style="background:var(--entrada)"></span>Entradas (recibir y vender)</span><span><span class="punto" style="background:var(--salida)"></span>Salidas (comprar y pagar)</span></div>
      <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Entradas y salidas de los últimos ${numMeses} meses">
        <g class="rejilla">${esc.ticks.map((t) => `<line x1="${ml}" x2="${W - mr}" y1="${y(t)}" y2="${y(t)}"/>`).join("")}</g>
        <g class="eje">${esc.ticks.map((t) => `<text x="${ml - 8}" y="${y(t) + 4}" text-anchor="end" class="dinero">${escapar(dineroCorto(t))}</text>`).join("")}${barras}</g>
      </svg>
      <div class="tooltip" hidden></div>
      <details class="tabla-datos"><summary>Ver como tabla</summary>
        <table class="tabla"><thead><tr><th>Mes</th><th>Entradas</th><th>Salidas</th><th>Balance</th></tr></thead><tbody>
        ${meses.map((m) => `<tr><td>${escapar(nombreMes(m.clave, true))}</td><td class="dinero">${escapar(dinero(m.entradas))}</td><td class="dinero negativo">${m.salidas ? "−" : ""}${escapar(dinero(m.salidas))}</td><td class="dinero ${m.balance < 0 ? "negativo" : ""}">${m.balance < 0 ? "−" : ""}${escapar(dinero(Math.abs(m.balance)))}</td></tr>`).join("")}
        </tbody></table></details>`;
    const svg = $("svg", cont), tip = $(".tooltip", cont);
    $$("g[data-i]", svg).forEach((g) => {
      const m = meses[+g.dataset.i];
      const hover = $(".barra-hover", g);
      const mostrar = () => {
        $$(".barra-hover", svg).forEach((h) => h.setAttribute("opacity", 0));
        hover.setAttribute("opacity", 1);
        const r = svg.getBoundingClientRect();
        const cx = ml + ancho * +g.dataset.i + ancho / 2;
        const pos = posicionTooltip(cont, svg, cx, y(Math.max(m.entradas, m.salidas)), W, H);
        tip.hidden = false;
        tip.style.left = Math.min(Math.max(pos.left + 30, 90), r.width - 90) + "px";
        tip.style.top = Math.max(pos.top, 60) + "px";
        tip.innerHTML = `<strong>${escapar(nombreMes(m.clave, true))}</strong>
          <span class="fila"><span class="punto" style="background:var(--entrada)"></span>Entradas&nbsp;<span class="dinero">${escapar(dinero(m.entradas))}</span></span>
          <span class="fila"><span class="punto" style="background:var(--salida)"></span>Salidas&nbsp;<span class="dinero negativo">−${escapar(dinero(m.salidas))}</span></span>
          <span class="fila">Balance&nbsp;<span class="dinero ${m.balance < 0 ? "negativo" : "positivo"}">${m.balance >= 0 ? "+" : "−"}${escapar(dinero(Math.abs(m.balance)))}</span></span>`;
      };
      const golpe = $(".golpe", g);
      golpe.addEventListener("pointerenter", mostrar);
      golpe.addEventListener("pointerdown", mostrar);
      golpe.addEventListener("pointerleave", () => { hover.setAttribute("opacity", 0); tip.hidden = true; });
    });
  }

  function graficoCategorias(cont, r) {
    const lista = Object.entries(r.categorias).sort((a, b) => b[1] - a[1]);
    if (!lista.length) { cont.innerHTML = `<p class="vacio">No hay compras ni pagos en este periodo.</p>`; return; }
    const top = lista.slice(0, 6);
    const resto = lista.slice(6).reduce((s, [, v]) => s + v, 0);
    if (resto) top.push(["Otras categorías", resto]);
    const max = top[0][1];
    cont.innerHTML = `<ul class="barras-h">${top.map(([c, v]) => `
      <li><div class="fila"><span>${escapar(c)} <span class="suave">· ${Math.round((v / r.salidas) * 100)}%</span></span><span class="dinero negativo">−${escapar(dinero(v))}</span></div>
      <div class="pista" aria-hidden="true"><div class="relleno" style="width:${Math.max(2, (v / max) * 100)}%"></div></div></li>`).join("")}</ul>`;
  }

  /* ---------- Análisis ---------- */
  $("#periodo").addEventListener("click", (e) => {
    const b = e.target.closest("[data-meses]");
    if (!b) return;
    periodoMeses = +b.dataset.meses;
    $$("#periodo button").forEach((x) => x.setAttribute("aria-pressed", x === b));
    renderAnalisis();
  });
  function renderAnalisis() {
    if (!estado) return;
    const r = resumenRango(inicioMes(periodoMeses - 1));
    const tasa = r.entradas > 0 ? Math.round(((r.entradas - r.salidas) / r.entradas) * 100) : null;
    $("#indicadores-analisis").innerHTML = indicadores([
      ["Entradas", r.entradas, "sube"],
      ["Salidas", r.salidas, "baja"],
      ["Te quedó", `${r.balance < 0 ? "−" : ""}${dinero(Math.abs(r.balance))}`, r.balance < 0 ? "neg" : ""],
    ]);
    graficoFlujo($("#grafico-flujo"), Math.max(6, periodoMeses));
    graficoCategorias($("#grafico-categorias"), r);
    const s = saldos();
    let consejo;
    if (tasa === null) consejo = "Registra tus ingresos para ver qué porcentaje logras guardar.";
    else if (tasa >= 20) consejo = `Te quedó el ${tasa}% de lo que entró. ¡Vas muy bien! Lo recomendado es al menos 20%.`;
    else if (tasa >= 0) consejo = `Te quedó el ${tasa}% de lo que entró. Intenta llegar al 20% revisando tu categoría de mayor gasto.`;
    else consejo = `Gastaste más de lo que entró (${-tasa}% más). Revisa tus gastos más grandes para equilibrar.`;
    $("#resumen-crecimiento").innerHTML = `
      <dl class="detalle">
        <div><dt>Ahorrado hoy</dt><dd class="dinero">${escapar(dinero(s.ahorro))}</dd></div>
        <div><dt>Invertido hoy</dt><dd class="dinero">${escapar(dinero(s.inversion))}</dd></div>
        <div><dt>Apartaste en el periodo</dt><dd class="dinero">${escapar(dinero(r.guardado + r.invertido))}</dd></div>
        <div><dt>Liquidaste en el periodo</dt><dd class="dinero">${escapar(dinero(r.liquidado))}</dd></div>
        <div><dt>Rendimientos ganados</dt><dd class="dinero ${r.rendimientos > 0 ? "positivo" : r.rendimientos < 0 ? "negativo" : ""}">${escapar(dinero(r.rendimientos))}</dd></div>
      </dl>
      <p class="aviso ${tasa !== null && tasa < 0 ? "aviso-error" : tasa >= 20 ? "aviso-bien" : ""}" style="margin-top:16px"><svg class="i"><use href="#i-${tasa !== null && tasa < 0 ? "alerta" : "info"}"/></svg><span>${escapar(consejo)}</span></p>`;
  }

  /* ---------------- Ajustes ---------------- */
  function renderAjustes() {
    $("#ajuste-nombre").value = estado.nombre;
    $("#ajuste-moneda").value = estado.moneda;
    $("#ajuste-ocultar").checked = !!estado.ajustes.ocultar;
    $("#ajuste-compartir").checked = !!estado.ajustes.compartirIA;
    $("#ajuste-bloqueo").value = String(estado.ajustes.bloqueoMin);
    const activo = !!sesion.clave;
    $("#estado-pin").className = "aviso " + (activo ? "aviso-bien" : "");
    $("#estado-pin").innerHTML = activo
      ? `<svg class="i"><use href="#i-escudo"/></svg><span><strong>PIN activo.</strong> Tus datos están cifrados en este dispositivo y la app se bloquea sola.</span>`
      : hayCripto
        ? `<svg class="i"><use href="#i-info"/></svg><span><strong>Sin PIN.</strong> Cualquiera con acceso a este dispositivo podría ver tus datos. Te recomendamos activarlo.</span>`
        : `<svg class="i"><use href="#i-alerta"/></svg><span>El PIN requiere abrir la app desde una dirección segura (https).</span>`;
    $("#boton-pin").textContent = activo ? "Cambiar PIN" : "Activar PIN";
    $("#boton-pin").disabled = !hayCripto;
    $("#boton-quitar-pin").hidden = !activo;
    $("#boton-bloquear").title = activo ? "Bloquear ahora" : "Activa un PIN para bloquear";
  }
  $("#ajuste-nombre").addEventListener("change", (e) => { estado.nombre = e.target.value.trim().slice(0, 40); guardar(); renderInicio(); });
  $("#ajuste-moneda").addEventListener("change", (e) => { estado.moneda = e.target.value; guardar(); renderTodo(); mostrarToast("Moneda actualizada. Los valores no se convierten."); });
  $("#ajuste-ocultar").addEventListener("change", (e) => { estado.ajustes.ocultar = e.target.checked; guardar(); });
  $("#ajuste-compartir").addEventListener("change", (e) => { estado.ajustes.compartirIA = e.target.checked; guardar(); renderNotaIA(); });
  $("#ajuste-bloqueo").addEventListener("change", (e) => { estado.ajustes.bloqueoMin = +e.target.value; guardar(); });

  $("#boton-ocultar").addEventListener("click", () => {
    document.body.classList.toggle("oculto-dinero");
    actualizarBotonOcultar();
  });
  function actualizarBotonOcultar() {
    const oculto = document.body.classList.contains("oculto-dinero");
    const b = $("#boton-ocultar");
    b.setAttribute("aria-pressed", oculto);
    b.setAttribute("aria-label", oculto ? "Mostrar saldos" : "Ocultar saldos");
    b.title = oculto ? "Mostrar saldos" : "Ocultar saldos";
    $("use", b).setAttribute("href", oculto ? "#i-ojo-no" : "#i-ojo");
  }
  $("#boton-bloquear").addEventListener("click", bloquearAhora);

  // PIN
  $("#boton-pin").addEventListener("click", async () => {
    if (sesion.clave) {
      const actual = await confirmar({ titulo: "Cambiar PIN", texto: "Para tu seguridad, primero confirma tu PIN actual.", boton: "Continuar", peligro: false, pedir: { etiqueta: "PIN actual", tipo: "password" } });
      if (!actual) return;
      if (!(await verificarPin(actual))) return mostrarToast("El PIN actual no es correcto.");
    }
    $("#form-pin").reset();
    $("#pin-error").hidden = true;
    $("#pin-titulo").textContent = sesion.clave ? "Nuevo PIN" : "Crea tu PIN";
    $("#dialogo-pin").showModal();
  });
  $("#form-pin").addEventListener("submit", async (e) => {
    e.preventDefault();
    const a = $("#pin-nuevo").value, b = $("#pin-repetir").value;
    const err = (t) => { $("#pin-error span").textContent = t; $("#pin-error").hidden = false; };
    if (!/^\d{6}$/.test(a)) return err("El PIN debe tener exactamente 6 números.");
    if (/^(\d)\1{5}$/.test(a) || "0123456789".includes(a) || "9876543210".includes(a)) return err("Ese PIN es muy fácil de adivinar. Elige otro.");
    if (a !== b) return err("Los dos PIN no coinciden.");
    const sal = crypto.getRandomValues(new Uint8Array(16));
    sesion = { clave: await derivarClave(a, sal), sal };
    await guardar();
    $("#dialogo-pin").close();
    renderAjustes();
    mostrarToast("PIN guardado. Tus datos ahora están cifrados.");
  });
  $("#boton-quitar-pin").addEventListener("click", async () => {
    const pin = await confirmar({ titulo: "¿Quitar el PIN?", texto: "Tus datos dejarán de estar cifrados y cualquiera con acceso a este dispositivo podrá verlos.", boton: "Quitar PIN", pedir: { etiqueta: "Escribe tu PIN actual para confirmar", tipo: "password" } });
    if (!pin) return;
    if (!(await verificarPin(pin))) return mostrarToast("El PIN no es correcto.");
    sesion = { clave: null, sal: null };
    await guardar();
    renderAjustes();
    mostrarToast("PIN eliminado.");
  });

  // Exportar / importar
  async function descargar(nombre, contenido, tipo) {
    // Dentro de claude.ai las descargas pasan por la plataforma
    if (window.claude && typeof window.claude.use === "function") {
      try {
        const d = await Promise.race([window.claude.use("downloads"), new Promise((r) => setTimeout(() => r(null), 3000))]);
        if (d) {
          await d.save({ filename: nombre, data: new Blob([contenido], { type: tipo }) });
          return;
        }
      } catch (err) {
        if (err && err.code) { mostrarToast("No se descargó el archivo."); return; }
      }
    }
    const url = URL.createObjectURL(new Blob([contenido], { type: tipo }));
    const a = Object.assign(document.createElement("a"), { href: url, download: nombre });
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  const fechaArchivo = () => new Date().toISOString().slice(0, 10);
  $("#boton-exportar").addEventListener("click", async () => {
    const ok = await confirmar({ titulo: "Descargar copia de seguridad", texto: "El archivo incluye todos tus movimientos y no está cifrado. Guárdalo en un lugar seguro y no lo compartas.", boton: "Descargar", peligro: false });
    if (ok) descargar(`cuentas-claras-${fechaArchivo()}.json`, JSON.stringify(estado, null, 2), "application/json");
  });
  $("#boton-csv").addEventListener("click", () => {
    const celda = (v) => {
      let s = String(v ?? "");
      if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;   // evita fórmulas maliciosas en Excel
      return /[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const num = (n) => (n == null ? "" : String(n).replace(".", ","));
    const filas = [["Fecha", "Hora", "Tipo", "Categoría", "Nota", "Valor", "Recibido", "Origen", "Efecto en total"]];
    for (const m of ordenados()) {
      const f = new Date(m.fecha);
      filas.push([claveDia(f), hora(f), TIPOS[m.tipo].nombre, m.categoria, m.nota, num(m.monto), num(m.recibido), m.origen ? NOMBRE_CUENTA[m.origen] : "", num(redondear(cambioTotal(m)))]);
    }
    descargar(`movimientos-${fechaArchivo()}.csv`, "\ufeff" + filas.map((f) => f.map(celda).join(";")).join("\r\n"), "text/csv;charset=utf-8");
  });
  $("#boton-importar").addEventListener("click", () => $("#archivo-importar").click());
  $("#archivo-importar").addEventListener("change", async (e) => {
    const archivo = e.target.files[0];
    e.target.value = "";
    if (!archivo) return;
    try {
      if (archivo.size > 10 * 1024 * 1024) throw new Error("grande");
      const nuevo = normalizarEstado(JSON.parse(await archivo.text()));
      const ok = await confirmar({ titulo: "¿Restaurar esta copia?", texto: `Se reemplazarán tus datos actuales por los de la copia (${nuevo.movimientos.length} movimientos). Esta acción no se puede deshacer.`, boton: "Restaurar" });
      if (!ok) return;
      nuevo.ajustes = { ...nuevo.ajustes };
      estado = nuevo;
      guardar(); renderTodo();
      mostrarToast("Copia restaurada.");
    } catch {
      mostrarToast("Ese archivo no es una copia válida de Cuentas Claras.");
    }
  });
  $("#boton-borrar").addEventListener("click", async () => {
    const txt = await confirmar({ titulo: "¿Borrar todo?", texto: "Se eliminarán todos tus movimientos, tu PIN y tus ajustes de este dispositivo. No se puede deshacer. Te sugerimos descargar una copia antes.", boton: "Borrar todo", pedir: { etiqueta: "Escribe BORRAR para confirmar", esperado: "BORRAR" } });
    if (!txt) return;
    localStorage.removeItem(CLAVE_DATOS);
    localStorage.removeItem(CLAVE_INTENTOS);
    location.hash = "";
    location.reload();
  });

  /* ---------------- Diálogos genéricos ---------------- */
  document.addEventListener("click", (e) => {
    const b = e.target.closest("[data-cerrar]");
    if (b) b.closest("dialog").close();
  });
  $$("dialog").forEach((d) => d.addEventListener("click", (e) => { if (e.target === d) d.close(); }));

  function confirmar({ titulo, texto, boton = "Sí, continuar", peligro = true, pedir = null }) {
    const d = $("#dialogo-confirmar");
    $("#confirmar-titulo").textContent = titulo;
    $("#confirmar-texto").textContent = texto;
    $("#confirmar-si").textContent = boton;
    $("#confirmar-si").className = "boton " + (peligro ? "boton-peligro" : "boton-oscuro");
    const campo = $("#confirmar-campo"), entrada = $("#confirmar-entrada");
    campo.hidden = !pedir;
    entrada.value = "";
    if (pedir) {
      $("#confirmar-etiqueta").textContent = pedir.etiqueta;
      entrada.type = pedir.tipo || "text";
      entrada.inputMode = pedir.tipo === "password" ? "numeric" : "text";
    }
    const validar = () => { $("#confirmar-si").disabled = !!pedir && (pedir.esperado ? entrada.value.trim().toUpperCase() !== pedir.esperado : !entrada.value); };
    entrada.oninput = validar;
    validar();
    d.showModal();
    if (pedir) setTimeout(() => entrada.focus(), 50);
    return new Promise((res) => {
      const fin = (v) => { d.removeEventListener("close", alCerrar); $("#confirmar-si").onclick = null; $("#confirmar-no").onclick = null; res(v); };
      const alCerrar = () => fin(false);
      d.addEventListener("close", alCerrar);
      $("#confirmar-no").onclick = () => d.close();
      $("#confirmar-si").onclick = () => { const v = pedir ? entrada.value : true; d.removeEventListener("close", alCerrar); d.close(); fin(v); };
    });
  }

  let temporizadorToast;
  function mostrarToast(texto, accion, alHacer) {
    const t = $("#toast"), b = $("#toast-accion");
    $("#toast-texto").textContent = texto;
    b.hidden = !accion;
    if (accion) { b.textContent = accion; b.onclick = () => { t.hidden = true; alHacer(); }; }
    t.hidden = false;
    clearTimeout(temporizadorToast);
    temporizadorToast = setTimeout(() => (t.hidden = true), accion ? 6000 : 3500);
  }

  /* ---------------- Tiempo real ---------------- */
  function actualizarEnVivo() {
    const seg = Math.round((Date.now() - ultimoCambio) / 1000);
    const txt = seg < 45 ? "ahora" : seg < 3600 ? `hace ${Math.round(seg / 60)} min` : `hace ${Math.round(seg / 3600)} h`;
    $("#en-vivo").textContent = `En vivo · actualizado ${txt}`;
  }
  setInterval(() => { if (estado) { actualizarEnVivo(); if (vista === "inicio") renderInicio(); } }, 30000);

  // Sincroniza entre pestañas/ventanas abiertas al instante
  window.addEventListener("storage", async (e) => {
    if (e.key !== CLAVE_DATOS || !estado) return;
    if (!e.newValue) return location.reload();
    try {
      const p = JSON.parse(e.newValue);
      if (p.cifrado) {
        if (!sesion.clave || aB64(sesion.sal) !== p.sal) return mostrarBloqueo("El PIN cambió en otra ventana. Ingrésalo de nuevo.");
        estado = normalizarEstado(await descifrar(p, sesion.clave));
      } else {
        sesion = { clave: null, sal: null };
        estado = normalizarEstado(p.datos);
      }
      ultimoCambio = Date.now();
      actualizarEnVivo();
      renderTodo();
      mostrarToast("Actualizado con cambios de otra ventana.");
    } catch (err) { console.error(err); }
  });

  /* ---------------- Asistente ---------------- */
  const SUGERENCIAS = [
    "¿Cómo funciona la app?", "Dame un consejo para ahorrar", "¿Cuánto es el 20% de 15 millones?",
    "Si invierto 5 millones al 11% anual, ¿cuánto tendré en 2 años?", "Quiero ahorrar 6 millones en 12 meses",
    "¿En qué gasto más?", "¿Puedo gastar 200 mil?", "¿Cómo llevo las cuentas de mi negocio?",
  ];
  let modoIA = null;            // "claude" | "servidor" | "basico"
  let sampleIA = null;          // Claude dentro de claude.ai
  let comprobandoIA = null;
  let contextoIA = null;        // instrucciones + guía, para la IA
  let ultimoTema = null;        // memoria corta del modo básico
  let indiceConsejo = 0;
  let pensando = false;
  let controlIA = null;

  function iniciarChat() {
    const nombre = estado.nombre ? `, ${estado.nombre}` : "";
    chat = [{ rol: "ia", texto: `¡Hola${nombre}! Soy tu asistente financiero. Puedo revisar tus números contigo, explicarte cálculos paso a paso (porcentajes, intereses, metas de ahorro, cuotas), darte ideas para ahorrar y enseñarte a usar la app. ¿Por dónde empezamos?` }];
    $("#sugerencias").innerHTML = SUGERENCIAS.map((s) => `<button type="button" class="chip" data-sugerencia="${escapar(s)}">${escapar(s)}</button>`).join("");
    renderNotaIA();
  }
  function renderNotaIA() {
    if (!estado) return;
    const conIA = modoIA === "claude" || modoIA === "servidor";
    $("#nota-ia").textContent = conIA
      ? (estado.ajustes.compartirIA
        ? "Para personalizar sus respuestas, la IA recibe un resumen de tus saldos y movimientos recientes (sin tus notas). Puedes desactivarlo en Ajustes. Sus respuestas son orientativas y no reemplazan la asesoría de un profesional."
        : "No estás compartiendo tu resumen con la IA: solo recibe tus preguntas. Sus respuestas son orientativas y no reemplazan la asesoría de un profesional.")
      : "Modo básico: respuestas automáticas a partir de tus datos, sin IA. Son orientativas y no reemplazan la asesoría de un profesional financiero.";
  }
  function formatearRespuesta(texto) {
    const bloques = escapar(texto)
      .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
      .replace(/(^|[\s(¿¡])\*([^*\n]+?)\*(?=[\s.,;:!?)]|$)/gm, "$1<em>$2</em>")
      .split(/\n{2,}/);
    return bloques.map((b) => {
      const lineas = b.split("\n").filter((l) => l.trim());
      if (!lineas.length) return "";
      if (lineas.every((l) => /^\s*[-•*]\s+/.test(l))) return `<ul>${lineas.map((l) => `<li>${l.replace(/^\s*[-•*]\s+/, "")}</li>`).join("")}</ul>`;
      if (lineas.every((l) => /^\s*\d+[.)]\s+/.test(l))) return `<ol>${lineas.map((l) => `<li>${l.replace(/^\s*\d+[.)]\s+/, "")}</li>`).join("")}</ol>`;
      return `<p>${lineas.join("<br>")}</p>`;
    }).join("");
  }
  const PUNTOS = `<span class="escribiendo" aria-label="Escribiendo"><span></span><span></span><span></span></span>`;
  function htmlBurbuja(m) {
    return `<div class="burbuja ${m.rol === "yo" ? "burbuja-yo" : "burbuja-ia"}">${m.texto ? formatearRespuesta(m.texto) : PUNTOS}</div>`;
  }
  function renderChat() {
    const c = $("#chat-mensajes");
    c.innerHTML = chat.map(htmlBurbuja).join("");
    c.scrollTop = c.scrollHeight;
  }
  function actualizarUltimaBurbuja() {
    const c = $("#chat-mensajes");
    const ultima = c.lastElementChild;
    const m = chat[chat.length - 1];
    if (!ultima || !m) return renderChat();
    const pegado = c.scrollHeight - c.scrollTop - c.clientHeight < 80;
    ultima.innerHTML = m.texto ? formatearRespuesta(m.texto) : PUNTOS;
    if (pegado) c.scrollTop = c.scrollHeight;
  }

  /* ---------- Conexión con la IA ---------- */
  function comprobarIA() {
    if (modoIA) { actualizarInsignia(); return Promise.resolve(); }
    if (!comprobandoIA) {
      comprobandoIA = (async () => {
        // 1) Dentro de claude.ai: Claude directamente
        if (window.claude && typeof window.claude.use === "function") {
          try {
            const s = await Promise.race([window.claude.use("sample"), new Promise((r) => setTimeout(() => r(null), 6000))]);
            if (s) { sampleIA = s; modoIA = "claude"; return; }
          } catch { /* sigue */ }
        }
        // 2) El servidor propio (finanzas/servidor)
        if (IA_URL && location.protocol !== "file:") {
          try {
            const ctrl = new AbortController();
            const t = setTimeout(() => ctrl.abort(), 4000);
            const r = await fetch(IA_URL, { method: "GET", signal: ctrl.signal });
            clearTimeout(t);
            const j = r.ok ? await r.json() : null;
            if (j && j.ok) { modoIA = "servidor"; return; }
          } catch { /* sigue */ }
        }
        modoIA = "basico";
      })().then(actualizarInsignia);
    }
    return comprobandoIA;
  }
  function actualizarInsignia() {
    const conIA = modoIA === "claude" || modoIA === "servidor";
    $("#modo-ia").textContent = modoIA ? (conIA ? "IA conectada" : "Modo básico") : "Conectando…";
    $("#modo-ia").title = conIA ? "Respuestas generadas con inteligencia artificial (Claude)" : "Respuestas automáticas a partir de tus datos, sin IA";
    renderNotaIA();
  }

  async function cargarContextoIA() {
    if (contextoIA) return contextoIA;
    const instrucciones = await fetch("instrucciones-ia.md").then((r) => (r.ok ? r.text() : "")).catch(() => "");
    await guiaLista;
    contextoIA = `${instrucciones}\n\n## GUÍA DE LA APP\n\n${GUIA.map((t) => `### ${t.titulo}\n${t.respuesta}`).join("\n\n")}`;
    return contextoIA;
  }

  function resumenParaIA() {
    const s = saldos();
    const mes = resumenRango(inicioMes(0));
    const ant = resumenRango(inicioMes(1), new Date(inicioMes(0) - 1));
    const hoy = new Date();
    return {
      fecha_hoy: claveDia(hoy),
      moneda: estado.moneda,
      nombre: estado.nombre || null,
      saldos: s,
      mes_actual: { entradas: mes.entradas, salidas: mes.salidas, guardado: mes.guardado, invertido: mes.invertido, rendimientos: mes.rendimientos, gastos_por_categoria: mes.categorias },
      mes_anterior: { entradas: ant.entradas, salidas: ant.salidas, gastos_por_categoria: ant.categorias },
      ultimos_movimientos: ordenados().slice(0, 20).map((m) => ({ fecha: m.fecha.slice(0, 10), tipo: m.tipo, categoria: m.categoria, monto: m.monto, ...(m.tipo === "liquidar" ? { origen: m.origen, recibido: m.recibido } : {}) })),
    };
  }

  function historialParaIA() {
    const h = chat.filter((m) => m.texto && !m.aviso).map((m) => ({ role: m.rol === "yo" ? "user" : "assistant", content: m.texto }));
    while (h.length && h[0].role !== "user") h.shift();
    return h.slice(-14);
  }

  const HERRAMIENTA_CALCULAR = {
    name: "calcular",
    description: "Calcula con exactitud una expresión aritmética. Úsala para TODA operación antes de dar una cifra. Escribe los números sin separador de miles y con punto decimal (15000000*0.2, no 15.000.000×0,2). Operadores: + - * / ^ ( ) y % (equivale a ÷100). Funciones: raiz(x), redondear(x, decimales).",
    inputSchema: {
      type: "object",
      properties: {
        expresion: { type: "string", description: "Expresión a calcular, por ejemplo (1+0.11)^2*5000000" },
        que_calcula: { type: "string", description: "Qué representa el cálculo, en pocas palabras" },
      },
      required: ["expresion"],
    },
    execute: ({ expresion }) => {
      const resultado = window.CalculoCC.calcular(expresion);
      return { expresion, resultado, resultado_formateado: window.CalculoCC.formatear(resultado) };
    },
  };

  async function preguntarClaude(alEscribir) {
    const contexto = await cargarContextoIA();
    const historial = historialParaIA();
    const ultimo = historial[historial.length - 1];
    const datos = estado.ajustes.compartirIA ? JSON.stringify(resumenParaIA()) : "El usuario eligió no compartir su resumen financiero.";
    ultimo.content = `<instrucciones>\n${contexto}\n</instrucciones>\n\n<resumen_financiero>\n${datos}\n</resumen_financiero>\n\nResponde al último mensaje del usuario siguiendo las instrucciones, teniendo en cuenta la conversación anterior.\n\n<mensaje_usuario>\n${ultimo.content}\n</mensaje_usuario>`;
    controlIA = new AbortController();
    const r = await sampleIA(historial, {
      modelTier: "default",
      cache: false,
      tools: [HERRAMIENTA_CALCULAR],
      signal: controlIA.signal,
      onText: ({ text }) => { if (text && !/^Thinking/i.test(text)) alEscribir(text); },
    });
    return r.text;
  }

  async function preguntarServidor() {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 120000);
    try {
      const r = await fetch(IA_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mensajes: historialParaIA(), resumen: estado.ajustes.compartirIA ? resumenParaIA() : null }),
        signal: ctrl.signal,
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok || !j.respuesta) throw new Error(j.error || "Sin respuesta");
      return j.respuesta;
    } finally { clearTimeout(t); }
  }

  $("#sugerencias").addEventListener("click", (e) => {
    const b = e.target.closest("[data-sugerencia]");
    if (b) enviarPregunta(b.dataset.sugerencia);
  });
  $("#chat-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const v = $("#chat-entrada").value.trim();
    if (v) enviarPregunta(v);
  });

  async function enviarPregunta(texto) {
    if (pensando || !estado) return;
    pensando = true;
    $("#chat-entrada").value = "";
    chat.push({ rol: "yo", texto });
    const respuesta = { rol: "ia", texto: "" };
    chat.push(respuesta);
    renderChat();
    await comprobarIA();
    try {
      if (modoIA === "claude") {
        try {
          respuesta.texto = await preguntarClaude((parcial) => { respuesta.texto = parcial; actualizarUltimaBurbuja(); });
        } catch (err) {
          console.warn("Claude:", err);
          if (err && err.code === "not_granted") {
            sampleIA = null; modoIA = "basico"; actualizarInsignia();
            respuesta.texto = responderLocal(texto) + "\n\n*Para conversar con la IA, acepta el permiso cuando la app lo pida. Mientras tanto te respondo en modo básico.*";
          } else if (err && err.code === "rate_limited") {
            respuesta.texto = responderLocal(texto) + "\n\n*La IA está recibiendo muchas preguntas; te respondí en modo básico. Intenta de nuevo en un momento.*";
          } else {
            respuesta.texto = (err && err.text) || responderLocal(texto) + "\n\n*No pude conectarme a la IA, así que te respondí en modo básico.*";
          }
        }
      } else if (modoIA === "servidor") {
        try { respuesta.texto = await preguntarServidor(); }
        catch (err) {
          console.warn("Servidor IA:", err);
          respuesta.texto = responderLocal(texto) + "\n\n*No pude conectarme a la IA, así que te respondí en modo básico.*";
        }
      } else {
        await new Promise((r) => setTimeout(r, 400));
        respuesta.texto = responderLocal(texto);
      }
    } finally {
      if (!respuesta.texto) respuesta.texto = "No tengo una respuesta para eso. ¿Puedes decirlo de otra forma?";
      pensando = false;
      controlIA = null;
      if (estado) renderChat();
    }
  }

  /* ---------- Asistente básico (sin IA) ---------- */
  const normalizar = (s) => String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");

  // Guía de uso compartida con el asistente de IA (guia.json)
  let GUIA = [];
  const guiaLista = fetch("guia.json").then((r) => r.json()).then((j) => { GUIA = Array.isArray(j.temas) ? j.temas : []; }).catch(() => {});

  function buscarGuia(t) {
    let mejor = null, puntos = 0;
    for (const tema of GUIA) {
      let p = 0;
      for (const c of tema.claves || []) if (t.includes(c)) p += c.split(" ").length;
      if (p > puntos) { puntos = p; mejor = tema; }
    }
    return mejor ? { tema: mejor, puntos } : null;
  }

  const CONSEJOS = [
    "**Págate primero.** Apenas recibas tu ingreso, usa **Guardar** para apartar tu ahorro. Lo que queda es lo que puedes gastar.",
    "**La regla de las 48 horas.** Antes de una compra que no tenías planeada, espera dos días. Si después sigues queriéndola, cómprala; muchas veces el antojo pasa.",
    "**Revisa tus suscripciones.** Música, películas, apps, gimnasio… Cancela las que no usaste el mes pasado. Pequeños cobros sumados hacen una gran diferencia en el año.",
    "**Fondo de emergencia primero.** Antes de invertir, junta entre 3 y 6 meses de tus gastos. Así un imprevisto no te obliga a endeudarte.",
    "**Ataca la deuda más cara.** Si tienes varias deudas, paga el mínimo en todas y lo que sobre ponlo en la de mayor interés (normalmente la tarjeta de crédito).",
    "**Ponle nombre a tu ahorro.** Ahorrar \"para las vacaciones de junio\" funciona mejor que ahorrar \"por si acaso\". Usa la categoría de meta al Guardar.",
    "**Haz el mercado con lista.** Comprar con lista y sin hambre reduce el gasto en mercado entre un 10% y un 20%.",
    "**Aumenta tu ahorro cuando aumente tu ingreso.** Si te suben el sueldo, guarda al menos la mitad del aumento antes de acostumbrarte a gastarlo.",
    "**Revisa tus gastos cada domingo.** Cinco minutos en **Movimientos** te muestran a tiempo si te estás pasando en alguna categoría.",
    "**Separa el dinero del negocio.** Si tienes un negocio, no mezcles: págate un \"sueldo\" fijo y deja el resto para el negocio.",
    "**Cuidado con las cuotas.** Una compra a muchas cuotas con tarjeta puede costarte bastante más que su precio. Si puedes, págala de contado o a una sola cuota.",
    "**Automatiza.** Si tu banco lo permite, programa una transferencia automática a tu cuenta de ahorro el día de pago.",
  ];

  // Convierte números escritos a la colombiana dentro de una expresión: "2.500.000 x 3" → "2500000*3"
  function expresionDesdeTexto(s) {
    return s.replace(/(\d[\d.,]*)\s*(millones|millon|mil)?/g, (_, n, mult) => String(leerMonto(n + (mult ? " " + mult : ""))))
      .replace(/[x×]/g, "*").replace(/÷/g, "/").replace(/\s+/g, "");
  }
  const f$ = (n) => dinero(n);
  const fN = (n, d = 2) => window.CalculoCC.formatear(n, d);

  function responderCalculo(t) {
    const C = window.CalculoCC;
    if (!C) return null;
    const montos = [...t.matchAll(/(\d[\d.,]*)\s*(millones|millon|mil|k)?(?!\s*%)/g)].map((m) => leerMonto(m[0])).filter((n) => n > 0);
    const pct = (t.match(/(\d+(?:[.,]\d+)?)\s*%/) || [])[1];
    const porcentaje = pct ? parseFloat(pct.replace(",", ".")) : NaN;

    // 1) Regla 50/30/20 aplicada a un ingreso
    const pideReparto = /50.?30.?20|regla|ese consejo|aplica|reparto|repart|distribu|organizo|presupuesto/.test(t) || (ultimoTema === "consejo" && /salario|sueldo|gano|ingreso|me pagan/.test(t));
    if (pideReparto && montos.length && /salario|sueldo|gano|ingreso|me pagan|recibo|de \d|50.?30.?20|consejo|regla/.test(t)) {
      const ingreso = Math.max(...montos);
      const n = C.calcular(`${ingreso}*0.5`), g = C.calcular(`${ingreso}*0.3`), a = C.calcular(`${ingreso}*0.2`);
      ultimoTema = "reparto";
      return `Apliquemos la **regla 50/30/20** a un ingreso de **${f$(ingreso)}**.\n\n` +
        `**Qué sabemos:** tu ingreso mensual es ${f$(ingreso)}.\n\n` +
        `**Cómo se calcula:** para sacar un porcentaje, multiplicas el ingreso por el porcentaje dividido entre 100 (50% = 0,50).\n\n` +
        `**Paso a paso:**\n1. Necesidades (50%): ${fN(ingreso)} × 0,50 = **${f$(n)}**\n2. Gustos (30%): ${fN(ingreso)} × 0,30 = **${f$(g)}**\n3. Ahorro e inversión (20%): ${fN(ingreso)} × 0,20 = **${f$(a)}**\n\n` +
        `**Comprobación:** ${fN(n)} + ${fN(g)} + ${fN(a)} = ${fN(C.calcular(`${n}+${g}+${a}`))} ✔\n\n` +
        `**Qué significa para ti:** si apartas ${f$(a)} cada mes, en un año tendrías ${fN(a)} × 12 = **${f$(C.calcular(`${a}*12`))}** ahorrados. Usa **Guardar** el día que recibas tu pago.`;
    }

    // 2) Interés compuesto: "si invierto X al Y% por N años/meses"
    if (/invier|invertir|invierte|cdt|interes|rinde|rendimiento|crece/.test(t) && montos.length && porcentaje > 0) {
      const capital = montos[0];
      const nPer = (t.match(/(\d+)\s*(anos?|meses?)/) || []);
      const cantidad = nPer[1] ? parseInt(nPer[1], 10) : 1;
      const enMeses = /mes/.test(nPer[2] || "");
      const anos = enMeses ? cantidad / 12 : cantidad;
      const tasa = porcentaje / 100;
      const factor = C.calcular(`(1+${tasa})^${anos}`);
      const final = C.calcular(`${capital}*${factor}`);
      const ganancia = C.calcular(`${final}-${capital}`);
      ultimoTema = "interes";
      const plazo = enMeses ? `${cantidad} meses` : `${cantidad} ${cantidad === 1 ? "año" : "años"}`;
      return `Calculemos cuánto crecería tu inversión con **interés compuesto**.\n\n` +
        `**Qué sabemos:**\n- Inviertes: ${f$(capital)}\n- Tasa: ${fN(porcentaje)}% efectivo anual\n- Tiempo: ${plazo}${enMeses ? ` (= ${fN(anos, 4)} años)` : ""}\n\n` +
        `**Cómo se calcula:** con interés compuesto ganas intereses sobre los intereses. La fórmula es: valor final = inversión × (1 + tasa)^años.\n\n` +
        `**Paso a paso:**\n1. Pasamos la tasa a decimal: ${fN(porcentaje)} ÷ 100 = ${fN(tasa, 4)}\n2. Sumamos 1: 1 + ${fN(tasa, 4)} = ${fN(1 + tasa, 4)}\n3. Elevamos a los años: ${fN(1 + tasa, 4)}^${fN(anos, 4)} = ${fN(factor, 6)}\n4. Multiplicamos por la inversión: ${fN(capital)} × ${fN(factor, 6)} = **${f$(final)}**\n\n` +
        `**Resultado:** tendrías **${f$(final)}**, es decir, una ganancia de **${f$(ganancia)}**.\n\n` +
        `Ten en cuenta que es una estimación antes de impuestos y comisiones, y que solo inversiones como un CDT tienen tasa fija garantizada.`;
    }

    // 3) Porcentaje de un valor: "20% de 15 millones"
    const mPct = t.match(/(\d+(?:[.,]\d+)?)\s*%\s*(?:de|del)\s+(?:un |una |mi |mis )?[a-z\s]*?(\d[\d.,]*\s*(?:millones|millon|mil|k)?)/);
    if (mPct) {
      const p = parseFloat(mPct[1].replace(",", ".")), base = leerMonto(mPct[2]);
      const r = C.calcular(`${base}*${p}/100`);
      ultimoTema = "porcentaje";
      return `Calculemos el **${fN(p)}% de ${f$(base)}**.\n\n` +
        `**Cómo se calcula:** "por ciento" significa "de cada 100". Entonces multiplicamos el valor por ${fN(p)} y dividimos entre 100.\n\n` +
        `**Paso a paso:**\n1. ${fN(base)} × ${fN(p)} = ${fN(C.calcular(`${base}*${p}`))}\n2. ${fN(C.calcular(`${base}*${p}`))} ÷ 100 = **${fN(r)}**\n\n` +
        `**Resultado:** el ${fN(p)}% de ${f$(base)} es **${f$(r)}**.\n\n` +
        `Truco mental: el 10% se saca quitando un cero (${f$(C.calcular(`${base}/10`))}); el ${fN(p)}% es ${fN(C.calcular(`${p}/10`))} veces eso.`;
    }

    // 4) Meta de ahorro: "ahorrar X en N meses"
    const mMeta = t.match(/(?:ahorrar|juntar|reunir|completar|meta de)\s+(?:unos |un |una )?(\d[\d.,]*\s*(?:millones|millon|mil|k)?).*?(\d+)\s*(meses?|anos?)/);
    if (mMeta) {
      const meta = leerMonto(mMeta[1]);
      const meses = /ano/.test(mMeta[3]) ? parseInt(mMeta[2], 10) * 12 : parseInt(mMeta[2], 10);
      const mensual = C.calcular(`${meta}/${meses}`);
      const semanal = C.calcular(`${meta}/(${meses}*52/12)`);
      const s = saldos();
      ultimoTema = "meta";
      return `Armemos tu **plan de ahorro**.\n\n` +
        `**Qué sabemos:** la meta es ${f$(meta)} y tienes ${meses} meses.\n\n` +
        `**Cómo se calcula:** repartimos la meta en partes iguales: meta ÷ número de meses.\n\n` +
        `**Paso a paso:**\n1. ${fN(meta)} ÷ ${meses} = **${f$(mensual)} al mes**\n2. Si prefieres por semana: ${meses} meses son unas ${fN(C.calcular(`${meses}*52/12`), 1)} semanas, entonces ${fN(meta)} ÷ ${fN(C.calcular(`${meses}*52/12`), 1)} ≈ **${f$(semanal)} a la semana**\n\n` +
        `**Qué significa para ti:** cada mes registra un **Guardar** de ${f$(mensual)} con la categoría de tu meta.` +
        (s.ahorro > 0 ? ` Ya tienes ${f$(s.ahorro)} ahorrados; si los usas para esta meta, te faltarían ${f$(Math.max(0, C.calcular(`${meta}-${s.ahorro}`)))}.` : "");
    }

    // 5) Operación directa: "cuánto es 2.500.000 - 800.000"
    const mOp = t.replace(/^(cuanto es|cuanto da|calcula(me)?|resuelve|cuanto son|y)\s*/, "").replace(/[?¿=]/g, "").trim();
    if (/^[\d\s.,+\-*x×/÷^()%]+$/.test(mOp) && /\d\s*[+\-*x×/÷^]\s*\d/.test(mOp)) {
      try {
        const expr = expresionDesdeTexto(mOp);
        const r = C.calcular(expr);
        ultimoTema = "operacion";
        const legible = expr.replace(/\*/g, " × ").replace(/\//g, " ÷ ").replace(/\+/g, " + ").replace(/(\d)-/g, "$1 − ").replace(/(\d+(?:\.\d+)?)/g, (n) => fN(parseFloat(n)));
        return `**${legible} = ${fN(r)}**\n\n` +
          `Recuerda el orden de las operaciones: primero lo que está entre paréntesis, luego potencias, después multiplicaciones y divisiones, y al final sumas y restas.`;
      } catch { /* no era una operación válida */ }
    }
    return null;
  }

  function responderLocal(pregunta) {
    const t = normalizar(pregunta);
    const s = saldos();
    const mes = resumenRango(inicioMes(0));
    const ant = resumenRango(inicioMes(1), new Date(inicioMes(0) - 1));
    const numero = (t.match(/\d[\d.,]*\s*(mil|millones|millon|k|m)?\b/) || [])[0];
    const monto = numero ? leerMonto(numero) : NaN;
    const topCat = Object.entries(mes.categorias).sort((a, b) => b[1] - a[1]);

    // Cálculos explicados paso a paso
    const calculo = responderCalculo(t);
    if (calculo) return calculo;

    // ¿Puedo gastar X?
    if (/(puedo|alcanza|me da|podria).*(gast|compr|pag|permit)|me alcanza|alcanzo/.test(t) && monto > 0) {
      ultimoTema = "gastar";
      if (monto <= s.disponible) {
        const queda = s.disponible - monto;
        const pct = s.disponible ? Math.round((monto / s.disponible) * 100) : 0;
        return `Sí, te alcanza. Tienes **${dinero(s.disponible)}** disponibles.\n\n**Paso a paso:**\n1. Lo que te quedaría: ${fN(s.disponible)} − ${fN(monto)} = **${dinero(queda)}**\n2. Qué parte de tu disponible es: ${fN(monto)} ÷ ${fN(s.disponible)} × 100 ≈ **${pct}%**${pct > 50 ? "\n\nComo es más de la mitad de lo disponible, piénsalo bien si aún tienes pagos pendientes este mes." : ""}`;
      }
      const falta = monto - s.disponible;
      return `Con tu dinero disponible no alcanza: tienes **${dinero(s.disponible)}**, así que te faltan ${fN(monto)} − ${fN(s.disponible)} = **${dinero(falta)}**.` +
        (s.ahorro + s.inversion >= falta ? `\n\nPodrías liquidar parte de tu ahorro o inversión, pero te recomiendo hacerlo solo si es algo necesario.` : `\n\nTe sugiero guardar un poco cada mes hasta completarlo. Pregúntame "quiero ahorrar ${fN(falta, 0)} en 6 meses" y te armo el plan.`);
    }

    // Preguntas sobre cómo usar la app → guía
    const guia = buscarGuia(t);
    const esDeUso = /\b(app|aplicacion)\b|como (puedo|hago|uso|se |funciona|registro|agrego|anoto|empiezo|llevo|separo|protejo|cambio|veo)|para que sirve|donde (veo|esta|encuentro)|se puede|olvid|que pasa si/.test(t);
    if (guia && (esDeUso || guia.puntos >= 2)) { ultimoTema = "guia"; return guia.tema.respuesta; }

    // Explicaciones de conceptos
    if (/que (es|son|significa|quiere decir)|para que (sirve|es)|diferencia|explica/.test(t)) {
      ultimoTema = "concepto";
      if (/ahorr|guard/.test(t) && /invert|invers/.test(t)) return "**Guardar** es apartar dinero para tenerlo seguro y disponible pronto (por ejemplo, un fondo de emergencia).\n\n**Invertir** es poner dinero a trabajar para que crezca (CDT, fondos, acciones), aceptando que puede tardar o variar.\n\nUna buena regla: primero arma tu fondo de emergencia (3 a 6 meses de gastos) y luego invierte.";
      if (/interes compuesto/.test(t)) return "El **interés compuesto** es ganar intereses sobre los intereses.\n\nEjemplo: inviertes $1.000.000 al 10% anual.\n1. Año 1: 1.000.000 × 1,10 = $1.100.000\n2. Año 2: 1.100.000 × 1,10 = $1.210.000 (ganaste 110.000, no solo 100.000)\n\nMientras más tiempo, más se nota. Pregúntame \"si invierto 5 millones al 11% por 3 años\" y te muestro la cuenta.";
      if (/inflacion/.test(t)) return "La **inflación** es cuánto suben los precios en general. Si la inflación es 5%, lo que hoy cuesta $100.000 costará unos $105.000 en un año.\n\nPor eso el dinero guardado sin rendimiento pierde valor con el tiempo, y conviene que tus ahorros de largo plazo estén en algo que rinda al menos la inflación.";
      if (/cdt/.test(t)) return "Un **CDT** (Certificado de Depósito a Término) es una inversión en la que le prestas dinero al banco por un plazo fijo y al final te devuelve el dinero con intereses. Es de bajo riesgo, pero no puedes sacarlo antes del plazo.";
      if (/fondo de emergencia/.test(t)) return "Un **fondo de emergencia** es dinero guardado para imprevistos: una enfermedad, quedarte sin trabajo o un daño en casa. Lo ideal es que cubra de 3 a 6 meses de tus gastos.";
      for (const tipo of ORDEN_TIPOS) {
        if (t.includes(tipo) || t.includes(normalizar(TIPOS[tipo].nombre).slice(0, 5))) {
          return `**${TIPOS[tipo].nombre}:** ${TIPOS[tipo].explica}`;
        }
      }
    }

    // Seguridad (personalizado con el estado del PIN)
    if (/segur|pin\b|privacidad|mis datos|cifr|robar|hack|contrasena/.test(t)) {
      ultimoTema = "seguridad";
      return `Tu información se guarda **solo en este dispositivo**, no en nuestros servidores.\n\n- ${sesion.clave ? "Tienes un PIN activo: tus datos están cifrados y la app se bloquea sola." : "Aún no tienes PIN. Actívalo en Ajustes para cifrar tus datos."}\n- Puedes ocultar tus saldos con el ícono del ojo.\n- Descarga una copia de seguridad en Ajustes de vez en cuando.`;
    }

    // Consejos: cada vez uno distinto
    if (/consejo|tip|recomiend|recomendacion|ahorrar mas|como ahorr|mejorar|otro|otra idea|que mas/.test(t) && (/consejo|tip|recomend|ahorr|mejor|idea/.test(t) || ultimoTema === "consejo")) {
      const primera = ultimoTema !== "consejo" && indiceConsejo === 0;
      ultimoTema = "consejo";
      if (primera) {
        indiceConsejo = 0;
        const base = mes.entradas || ant.entradas;
        let txt = "Empecemos por la base, la regla **50/30/20**:\n\n- 50% para necesidades (arriendo, mercado, servicios).\n- 30% para gustos (salidas, compras personales).\n- 20% para ahorrar o invertir.";
        if (base) txt += `\n\nCon tus entradas de este mes (${dinero(base)}), tu meta de ahorro sería ${fN(base)} × 0,20 = **${dinero(base * 0.2)}**.`;
        if (topCat[0]) txt += `\n\nTu mayor gasto este mes es **${topCat[0][0]}** (${dinero(topCat[0][1])}). Reducirlo un 10% te liberaría ${fN(topCat[0][1])} × 0,10 = **${dinero(topCat[0][1] * 0.1)}**.`;
        txt += "\n\n¿Quieres que lo aplique a otro ingreso? Escríbeme, por ejemplo, \"aplícalo a un salario de 3 millones\". O pídeme **otro consejo**.";
        indiceConsejo = 1;
        return txt;
      }
      const c = CONSEJOS[(indiceConsejo - 1) % CONSEJOS.length];
      indiceConsejo++;
      return `${c}\n\n¿Te doy otro consejo?`;
    }

    // Gastos
    if (/gast|en que se (va|me va)|compr|salid|donde se va/.test(t)) {
      ultimoTema = "gastos";
      if (!mes.salidas) return "Este mes todavía no registras compras ni pagos.";
      const comparacion = ant.salidas ? ` El mes pasado gastaste ${dinero(ant.salidas)}, así que vas ${mes.salidas > ant.salidas ? "por encima" : "por debajo"} por ${dinero(Math.abs(mes.salidas - ant.salidas))}.` : "";
      return `Este mes llevas **${dinero(mes.salidas)}** en compras y pagos.${comparacion}\n\nTus categorías más grandes:\n\n${topCat.slice(0, 3).map(([c, v]) => `- ${c}: ${dinero(v)} (${Math.round((v / mes.salidas) * 100)}%)`).join("\n")}`;
    }

    // Saldo
    if (/saldo|cuanto (tengo|dinero|plata|hay)|disponible|mi dinero|total|plata/.test(t)) {
      ultimoTema = "saldo";
      return `Tienes **${dinero(s.total)}** en total:\n\n- Disponible para usar: ${dinero(s.disponible)}\n- Ahorrado: ${dinero(s.ahorro)}\n- Invertido: ${dinero(s.inversion)}` +
        (mes.cantidad ? `\n\nEste mes tu dinero ${mes.balance >= 0 ? "subió" : "bajó"} ${dinero(Math.abs(mes.balance))}.` : "");
    }

    // Ingresos
    if (/ingres|gane|recibi|entr(o|ada)|vend|cuanto gano/.test(t)) {
      ultimoTema = "ingresos";
      return `Este mes han entrado **${dinero(mes.entradas)}** (lo que recibiste y vendiste).` + (ant.entradas ? ` El mes pasado fueron ${dinero(ant.entradas)}.` : "");
    }

    // Inversión
    if (/invers|invert|rendimient|cdt|accion/.test(t)) {
      ultimoTema = "inversion";
      return `Tienes **${dinero(s.inversion)}** invertidos.` + (mes.rendimientos ? ` Este mes has ganado ${dinero(mes.rendimientos)} en rendimientos.` : "") +
        "\n\nSi quieres saber cuánto podría crecer, pregúntame por ejemplo: \"si invierto 5 millones al 11% anual por 2 años\".";
    }

    // Ahorro
    if (/ahorr|guard/.test(t)) {
      ultimoTema = "ahorro";
      const tasa = mes.entradas ? Math.round(((mes.guardado + mes.invertido) / mes.entradas) * 100) : null;
      return `Tienes **${dinero(s.ahorro)}** ahorrados.` + (tasa !== null ? ` Este mes apartaste el ${tasa}% de lo que entró${tasa >= 20 ? ", ¡muy bien!" : "; lo ideal es llegar al 20%."}` : "") +
        "\n\nSi tienes una meta, dime cuánto y en cuánto tiempo (\"quiero ahorrar 4 millones en 8 meses\") y te armo el plan.";
    }

    // Últimos movimientos
    if (/ultim|reciente|movimiento|historial/.test(t)) {
      ultimoTema = "movimientos";
      const ult = ordenados().slice(0, 5);
      if (!ult.length) return "Aún no tienes movimientos registrados.";
      return "Tus últimos movimientos:\n\n" + ult.map((m) => `- ${etiquetaDia(new Date(m.fecha))}: ${TIPOS[m.tipo].nombre} · ${m.categoria} · ${dinero(m.monto)}`).join("\n");
    }

    if (guia) { ultimoTema = "guia"; return guia.tema.respuesta; }
    if (/^(hola|buen|hey|que tal)/.test(t)) return "¡Hola! ¿En qué te ayudo? Puedo revisar tus números, explicarte un cálculo o darte ideas para ahorrar.";
    if (/gracias/.test(t)) return "¡Con gusto! Aquí estoy cuando lo necesites.";

    return "En modo básico entiendo preguntas como estas:\n\n- ¿Cuánto es el 15% de 2 millones?\n- Si invierto 5 millones al 11% anual, ¿cuánto tendré en 2 años?\n- Quiero ahorrar 6 millones en 12 meses\n- Aplica la regla 50/30/20 a un salario de 3 millones\n- ¿Puedo gastar 150 mil?\n- Dame otro consejo\n- ¿Cómo llevo las cuentas de mi negocio?\n\nPara conversar libremente, el asistente necesita estar conectado a la IA.";
  }

  // Los gráficos se dibujan al ancho real para que el texto se lea bien
  let temporizadorAncho;
  window.addEventListener("resize", () => {
    clearTimeout(temporizadorAncho);
    temporizadorAncho = setTimeout(() => {
      if (!estado) return;
      if (vista === "inicio") graficoEvolucion($("#grafico-evolucion"));
      if (vista === "analisis") renderAnalisis();
    }, 200);
  });

  /* ---------------- Arranque ---------------- */
  function iniciar() {
    construirTeclado();
    construirFiltros();
    botonesTipo($("#tipos-rapidos"));
    botonesTipo($("#tipos-dialogo"), true);
    const p = leerPaquete();
    if (!p) return mostrarPantalla("pantalla-bienvenida");
    if (p.cifrado) {
      if (!hayCripto) {
        mostrarPantalla("pantalla-bloqueo");
        $("#pin-mensaje").textContent = "Abre la app desde una dirección segura (https) para desbloquearla.";
        return;
      }
      return mostrarBloqueo();
    }
    try {
      estado = normalizarEstado(p.datos);
      abrirApp();
    } catch {
      mostrarPantalla("pantalla-bienvenida");
    }
  }
  iniciar();
})();
