/* ==========================================================
   Finalegre — cuenta, copia en la nube, suscripción,
   huella y recordatorio.
   Todo es opcional: si no hay servidor (o no está configurado),
   la app sigue funcionando igual, solo en el dispositivo.
   app.js llama a window.iniciarCuenta(api) y usa lo que devuelve.
   ========================================================== */
window.iniciarCuenta = (api) => {
  "use strict";
  const { $, confirmar, mostrarToast, estado, leerPaquete, CLAVE_DATOS } = api;
  const CLAVE_CUENTA = "cuentas-claras:cuenta", CLAVE_SERVIDOR = "cuentas-claras:servidor", CLAVE_HUELLA = "cuentas-claras:huella", CLAVE_AVISO = "cuentas-claras:recordatorio";
  const DIA = 864e5;
  const NATIVA = !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());
  const plugin = (n) => (NATIVA && window.Capacitor.Plugins && window.Capacitor.Plugins[n]) || null;
  const BASE = api.IA_URL ? api.IA_URL.replace(/\/chat$/, "") : "";
  const conServidor = !!BASE && !window.claude && location.protocol !== "file:";

  const leer = (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
  const escribir = (k, v) => { try { v ? localStorage.setItem(k, JSON.stringify(v)) : localStorage.removeItem(k); } catch { /* sin espacio */ } };
  let cuenta = leer(CLAVE_CUENTA);                       // { token, correo, nube, version, ... }
  let servidor = conServidor ? leer(CLAVE_SERVIDOR) : null; // última configuración conocida (sirve sin conexión)
  const guardarCuenta = () => escribir(CLAVE_CUENTA, cuenta);

  async function pedir(metodo, ruta, cuerpo) {
    let r, j;
    try {
      r = await fetch(BASE + ruta, {
        method: metodo,
        headers: { ...(cuerpo ? { "Content-Type": "application/json" } : {}), ...cabecera() },
        body: cuerpo ? JSON.stringify(cuerpo) : undefined,
        signal: AbortSignal.timeout(25000),
      });
      j = await r.json();
    } catch { throw Object.assign(new Error("No hay conexión con el servidor. Intenta de nuevo."), { red: true }); }
    if (r.ok) return j;
    if (r.status === 401 && cuenta) { cuenta = null; guardarCuenta(); pintar(); }
    throw Object.assign(new Error(j.error || "Algo salió mal. Intenta de nuevo."), { codigo: j.codigo });
  }
  const cabecera = () => (cuenta ? { Authorization: `Bearer ${cuenta.token}` } : {});
  function recibirCuenta(c) { Object.assign(cuenta, { correo: c.correo, pruebaHasta: c.pruebaHasta, pagadoHasta: c.pagadoHasta, ia: c.ia, copia: c.copia }); guardarCuenta(); }

  /* ---------------- Prueba y suscripción ---------------- */
  function situacion() {
    // En la app de las tiendas el cobro debe pasar por Apple o Google: mientras no esté conectado, no se bloquea nada
    if (!servidor || !servidor.pagos || NATIVA || !estado()) return { cobra: false, activo: true };
    const ahora = Date.now();
    const pagadoHasta = cuenta?.pagadoHasta || 0;
    const local = (Date.parse(estado().ajustes.pruebaDesde) || ahora) + servidor.diasPrueba * DIA;
    const pruebaHasta = cuenta?.pruebaHasta ? Math.min(cuenta.pruebaHasta, local) : local;
    return { cobra: true, pago: pagadoHasta > ahora, pagadoHasta, pruebaHasta, activo: pagadoHasta > ahora || pruebaHasta > ahora };
  }
  /** Precios y días de prueba: los del servidor si ya cobra; si no, los de config.js. En la app de las tiendas no se muestran. */
  function oferta() {
    if (NATIVA) return null;
    if (servidor?.pagos && servidor.planes) return { ...servidor.planes, diasPrueba: servidor.diasPrueba, ia: servidor.ia?.pago };
    const p = api.PLAN;
    return p ? { mes: { nombre: "Mensual", precio: p.mes, dias: 30 }, anual: { nombre: "Anual", precio: p.anual, dias: 365 }, diasPrueba: p.diasPrueba } : null;
  }
  const fechaLarga = (t) => new Date(t).toLocaleDateString("es-CO", { day: "numeric", month: "long", year: "numeric" });
  const quedan = (t) => { const d = Math.ceil((t - Date.now()) / DIA); return d <= 1 ? "Queda 1 día" : `Quedan ${d} días`; };
  const pesos = (n) => "$\u00a0" + new Intl.NumberFormat("es-CO").format(n);

  /** true si se puede anotar. Si la prueba terminó, lleva a los planes. */
  function puedeAnotar() {
    if (situacion().activo) return true;
    abrirPlanes();
    return false;
  }
  function abrirPlanes() {
    const s = situacion(), o = oferta();
    if (!o) return;
    $("#planes-estado").textContent = !s.cobra ? `Los pagos todavía no están activos. Cuando se activen, empiezan tus ${o.diasPrueba} días de prueba y te avisamos aquí.` : s.pago ? `Tu suscripción va hasta el ${fechaLarga(s.pagadoHasta)}. Si renuevas hoy, los días se suman.`
      : s.activo ? `${quedan(s.pruebaHasta)} de prueba. Si pagas hoy, esos días no se pierden.`
      : "Tu prueba terminó. Tus datos siguen aquí: puedes verlos, corregirlos y descargarlos. Para anotar movimientos nuevos y usar la IA, elige un plan.";
    const { mes, anual } = o;
    const ahorro = Math.round(100 - (anual.precio / (mes.precio * 12)) * 100);
    $("#planes-lista").innerHTML = [["anual", anual, `Equivale a ${pesos(Math.round(anual.precio / 12))} al mes${ahorro > 0 ? ` · ahorras ${ahorro} %` : ""}`], ["mes", mes, `${mes.dias} días`]]
      .map(([id, p, nota]) => `<button type="button" class="plan" data-plan="${id}"${s.cobra ? "" : " disabled"}><span><strong>${p.nombre}</strong><small>${nota}</small></span><b>${pesos(p.precio)}</b></button>`).join("");
    $("#planes-ia").textContent = o.ia ? `Incluye ${o.ia} preguntas a la IA cada mes. El asistente guiado no tiene límite.` : "";
    if (!$("#dialogo-planes").open) $("#dialogo-planes").showModal();
  }
  $("#planes-lista").addEventListener("click", async (e) => {
    const b = e.target.closest("[data-plan]");
    if (!b) return;
    if (!cuenta) { $("#dialogo-planes").close(); return abrirEntrar(b.dataset.plan); }
    b.disabled = true;
    try { location.href = (await pedir("POST", "/pagos/crear", { plan: b.dataset.plan })).url; }
    catch (err) { mostrarToast(err.message); b.disabled = false; }
  });
  // Regreso desde Wompi: la dirección trae ?id=...
  const idPago = new URLSearchParams(location.search).get("id");
  if (idPago) history.replaceState(null, "", location.pathname + location.hash);
  async function revisarPago(intento = 0) {
    if (!idPago || !cuenta) return;
    try {
      const r = await pedir("POST", "/pagos/confirmar", { id: idPago });
      recibirCuenta(r.cuenta); pintar();
      if (r.estado === "PENDIENTE" && intento < 10) {
        if (!intento) mostrarToast("Tu pago está en proceso. Te avisamos aquí cuando se apruebe.");
        return void setTimeout(() => revisarPago(intento + 1), 6000);
      }
      mostrarToast(r.estado === "APROBADO" ? `¡Listo! Tu suscripción va hasta el ${fechaLarga(cuenta.pagadoHasta)}.`
        : r.estado === "PENDIENTE" ? "Tu pago sigue en proceso. Se activará solo cuando se apruebe." : "El pago no se aprobó. No te preocupes: puedes intentarlo de nuevo.");
    } catch (err) { mostrarToast(err.message); }
  }

  /* ---------------- Entrar con el correo ---------------- */
  let planPendiente = null, correoPendiente = "";
  function abrirEntrar(plan = null) {
    planPendiente = plan;
    $("#form-correo").hidden = false; $("#form-codigo").hidden = true;
    $("#form-correo").reset(); $("#form-codigo").reset(); error("");
    $("#dialogo-cuenta").showModal();
  }
  const error = (t) => { $("#cuenta-error").hidden = !t; $("#cuenta-error span").textContent = t; };
  async function conBoton(form, fn) {
    const b = $("button[type=submit]", form);
    b.disabled = true; error("");
    try { await fn(); } catch (err) { error(err.message); } finally { b.disabled = false; }
  }
  $("#form-correo").addEventListener("submit", (e) => {
    e.preventDefault();
    if (!$("#cuenta-acepto").checked) return error("Marca la casilla para autorizar el uso de tu correo.");
    conBoton(e.target, async () => {
      correoPendiente = $("#cuenta-correo").value.trim();
      await pedir("POST", "/cuenta/codigo", { correo: correoPendiente, autorizo: true });
      $("#form-correo").hidden = true; $("#form-codigo").hidden = false;
      $("#cuenta-enviado").textContent = `Enviamos un código de 6 números a ${correoPendiente}. Si no llega, revisa el correo no deseado.`;
      $("#cuenta-codigo").focus();
    });
  });
  $("#cuenta-otro").addEventListener("click", () => { $("#form-correo").hidden = false; $("#form-codigo").hidden = true; error(""); });
  $("#form-codigo").addEventListener("submit", (e) => {
    e.preventDefault();
    conBoton(e.target, async () => {
      const r = await pedir("POST", "/cuenta/entrar", { correo: correoPendiente, codigo: $("#cuenta-codigo").value, pruebaDesde: Date.parse(estado()?.ajustes.pruebaDesde) || undefined });
      cuenta = { token: r.token, nube: false, version: 0 };
      recibirCuenta(r.cuenta);
      $("#dialogo-cuenta").close();
      pintar(); api.renderNotaIA();
      if (r.cuenta.copia) await ofrecerRestaurar(true);
      else if (estado()) await ofrecerNube();
      if (planPendiente && estado()) abrirPlanes();
      else mostrarToast("Entraste a tu cuenta.");
    });
  });

  /* ---------------- Copia en la nube ---------------- */
  let temporizador = null, subiendo = false, otraVez = false;
  async function ofrecerNube() {
    if (estado().ajustes.demo) return; // los datos de ejemplo no se suben
    const si = await confirmar({
      titulo: "¿Guardar una copia en la nube?",
      texto: `Tus movimientos, ajustes y la conversación con el asistente se guardarán también en nuestro servidor, para que los recuperes si pierdes el teléfono. ${api.conPin() ? "Van cifrados con tu PIN: nosotros no podemos leerlos. Si olvidas el PIN, no se podrán recuperar." : "Van cifrados, pero sin PIN la llave la tiene nuestro servidor. Si activas un PIN, solo tú podrás leerlos."} Puedes apagarla cuando quieras.`,
      boton: "Sí, guardar copia", peligro: false,
    });
    if (si) { cuenta.nube = true; guardarCuenta(); pintar(); await subir(); }
  }
  /** Llamado por app.js después de cada cambio guardado. */
  function alGuardar() {
    if (!cuenta?.nube) return;
    cuenta.sucia = true; guardarCuenta();
    clearTimeout(temporizador);
    temporizador = setTimeout(subir, 4000);
  }
  async function subir() {
    clearTimeout(temporizador);
    if (!cuenta?.nube || estado()?.ajustes.demo) return;
    if (subiendo) { otraVez = true; return; }
    const paquete = localStorage.getItem(CLAVE_DATOS);
    if (!paquete) return;
    subiendo = true;
    try {
      cuenta.sucia = false;
      const r = await pedir("PUT", "/copia", { paquete, version: cuenta.version || 0 });
      Object.assign(cuenta, { version: r.version, copia: r }); guardarCuenta(); pintar();
    } catch (err) {
      if (cuenta) { cuenta.sucia = true; guardarCuenta(); }
      if (err.codigo === "conflicto") await resolverConflicto();
    } finally {
      subiendo = false;
      if (otraVez) { otraVez = false; alGuardar(); }
    }
  }
  async function traer() {
    const r = await pedir("GET", "/copia");
    if (!r.paquete) throw new Error("Aún no tienes una copia en la nube.");
    const p = JSON.parse(r.paquete);
    if (!p || typeof p !== "object" || !("cifrado" in p)) throw new Error("La copia no se puede leer.");
    return r;
  }
  function reemplazar(r) {
    localStorage.setItem(CLAVE_DATOS, r.paquete);
    escribir(CLAVE_HUELLA, null); // el PIN de la copia puede ser otro
    Object.assign(cuenta, { version: r.version, nube: true, sucia: false }); guardarCuenta();
    location.reload();
  }
  async function ofrecerRestaurar(alEntrar = false) {
    let r;
    try { r = await traer(); } catch (err) { return mostrarToast(err.message); }
    const hayDatos = !!leerPaquete();
    const cifrada = JSON.parse(r.paquete).cifrado ? " Para abrirla necesitarás el PIN con el que la guardaste." : "";
    const si = !hayDatos || await confirmar({
      titulo: "Tienes una copia en la nube",
      texto: `Es del ${fechaLarga(r.fecha)}. Si la traes, reemplaza los datos que hay ahora en este dispositivo.${cifrada}`,
      boton: "Traer la copia de la nube",
    });
    if (si) { await api.esperarGuardado(); return reemplazar(r); }
    if (alEntrar) mostrarToast("Dejamos los datos de este dispositivo. La copia en la nube sigue igual; la encuentras en Ajustes.");
  }
  let resolviendo = false;
  async function resolverConflicto() {
    if (resolviendo || !estado() || document.querySelector("dialog[open]")) return; // se reintenta con el próximo cambio
    resolviendo = true;
    try {
      const r = await traer();
      const nube = await confirmar({
        titulo: "Anotaste desde otro dispositivo",
        texto: `La copia en la nube es del ${new Date(r.fecha).toLocaleString("es-CO", { day: "numeric", month: "long", hour: "numeric", minute: "2-digit" })} y no coincide con lo que hay aquí. ¿Traes la de la nube? Reemplaza los datos de este dispositivo.`,
        boton: "Traer la de la nube",
      });
      if (nube) { await api.esperarGuardado(); return reemplazar(r); }
      const estos = await confirmar({ titulo: "¿Conservar los de este dispositivo?", texto: "La copia en la nube se reemplaza por lo que hay aquí.", boton: "Conservar los de aquí" });
      if (estos) { cuenta.version = r.version; guardarCuenta(); alGuardar(); }
    } catch (err) { console.warn("Copia:", err.message); } finally { resolviendo = false; }
  }
  async function borrarNube() {
    await pedir("DELETE", "/copia");
    Object.assign(cuenta, { nube: false, version: 0, copia: null, sucia: false }); guardarCuenta(); pintar();
  }

  /* ---------------- Tarjeta "Tu cuenta" en Ajustes ---------------- */
  function pintar() {
    const e = estado(), tarjeta = $("#tarjeta-cuenta");
    const conCuentas = !!servidor?.cuentas;
    $("#bienvenida-entrar").hidden = !conCuentas;
    tarjeta.hidden = !conCuentas;
    pintarHuella(); pintarRecordatorio();
    const o = oferta(), s = situacion();
    $("#bienvenida-plan").hidden = $("#tarjeta-plan").hidden = !o;
    if (o) {
      $("#bienvenida-plan").innerHTML = `<strong>${o.diasPrueba} días de prueba.</strong> Después, ${pesos(o.mes.precio)} al mes o ${pesos(o.anual.precio)} al año. No hacemos cobros automáticos.`;
      $("#plan-precios").innerHTML = `<div><dt>Prueba</dt><dd>${o.diasPrueba} días</dd></div><div><dt>Mensual</dt><dd>${pesos(o.mes.precio)}</dd></div><div><dt>Anual</dt><dd>${pesos(o.anual.precio)}</dd></div>`;
      $("#cuenta-plan").className = "aviso " + (!s.cobra ? "" : s.activo ? "aviso-bien" : "aviso-error");
      $("#cuenta-plan span").textContent = !s.cobra ? `Los pagos todavía no están activos. Cuando se activen, empiezan tus ${o.diasPrueba} días de prueba.`
        : s.pago ? `Suscripción activa hasta el ${fechaLarga(s.pagadoHasta)}. No se renueva sola.`
        : s.activo ? `Prueba: ${quedan(s.pruebaHasta).toLowerCase()}. No te cobraremos nada sin que tú lo pagues.` : "Tu prueba terminó. Elige un plan para seguir anotando.";
      $("#boton-planes").textContent = s.pago ? "Renovar" : "Ver planes";
    }
    if (!e || !conCuentas) { $("#aviso-prueba").hidden = true; return; }
    $("#cuenta-fuera").hidden = !!cuenta; $("#cuenta-dentro").hidden = !cuenta;
    if (cuenta) {
      $("#cuenta-correo-actual").textContent = cuenta.correo;
      $("#cuenta-ia").textContent = cuenta.ia ? `Preguntas a la IA este mes: ${cuenta.ia.usadas} de ${cuenta.ia.limite}.` : "";
      $("#ajuste-nube").checked = !!cuenta.nube;
      $("#nube-estado").textContent = cuenta.nube && cuenta.copia ? `Última copia: ${new Date(cuenta.copia.fecha).toLocaleString("es-CO", { day: "numeric", month: "long", hour: "numeric", minute: "2-digit" })}.`
        : "Para recuperar tus datos si pierdes el teléfono.";
      $("#boton-traer").hidden = !cuenta.copia;
    }
    const falta = s.cobra && !s.pago && (!s.activo || s.pruebaHasta - Date.now() < 4 * DIA);
    const vence = s.cobra && s.pago && s.pagadoHasta - Date.now() < 3 * DIA;
    $("#aviso-prueba").hidden = !(falta || vence) || !!e.ajustes.demo;
    $("#aviso-prueba-texto").textContent = vence ? `Tu suscripción termina el ${fechaLarga(s.pagadoHasta)}.` : s.activo ? `${quedan(s.pruebaHasta)} de prueba.` : "Tu prueba terminó. Tus datos siguen aquí y puedes verlos cuando quieras.";
  }
  $("#boton-entrar").addEventListener("click", () => abrirEntrar());
  $("#bienvenida-entrar").addEventListener("click", () => abrirEntrar());
  $("#boton-planes").addEventListener("click", abrirPlanes);
  $("#aviso-prueba-boton").addEventListener("click", abrirPlanes);
  $("#boton-traer").addEventListener("click", () => ofrecerRestaurar());
  $("#ajuste-nube").addEventListener("change", async (e) => {
    if (e.target.checked) { await ofrecerNube(); if (cuenta && !cuenta.nube && estado()?.ajustes.demo) mostrarToast("Los datos de ejemplo no se guardan en la nube."); return pintar(); }
    const si = await confirmar({ titulo: "¿Apagar la copia en la nube?", texto: "Borraremos de nuestro servidor la copia que tienes guardada. Tus datos quedan solo en este dispositivo.", boton: "Apagar y borrar" });
    try { if (si) await borrarNube(); } catch (err) { mostrarToast(err.message); }
    pintar();
  });
  $("#boton-salir").addEventListener("click", async () => {
    try { await pedir("POST", "/cuenta/salir"); } catch { /* igual se cierra aquí */ }
    cuenta = null; guardarCuenta(); pintar();
    mostrarToast("Cerraste tu sesión. Tus datos siguen en este dispositivo.");
  });
  $("#boton-borrar-cuenta").addEventListener("click", async () => {
    const s = situacion();
    const si = await confirmar({ titulo: "¿Eliminar tu cuenta?", texto: `Se borran tu correo y tu copia en la nube.${s.pago ? ` Perderás la suscripción que tienes hasta el ${fechaLarga(s.pagadoHasta)}.` : ""} Los datos de este dispositivo no se tocan. No se puede deshacer.`, boton: "Eliminar cuenta", pedir: { etiqueta: "Escribe ELIMINAR para confirmar", esperado: "ELIMINAR" } });
    if (!si) return;
    try { await pedir("POST", "/cuenta/borrar"); cuenta = null; guardarCuenta(); pintar(); mostrarToast("Tu cuenta fue eliminada."); }
    catch (err) { mostrarToast(err.message); }
  });

  /* ---------------- Huella o rostro ---------------- */
  // Web: una llave del propio dispositivo (WebAuthn con PRF) cifra el PIN; sin la huella no se puede abrir.
  // App de las tiendas: el PIN queda en el almacén seguro del teléfono (Keychain / Keystore).
  const biometria = () => plugin("NativeBiometric");
  let huellaPosible = false;
  const b64 = (b) => btoa(String.fromCharCode(...new Uint8Array(b)));
  const deB64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
  const azar = (n) => crypto.getRandomValues(new Uint8Array(n));
  (async () => {
    try {
      huellaPosible = biometria() ? (await biometria().isAvailable()).isAvailable
        : !NATIVA && api.hayCripto && !!window.PublicKeyCredential && await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
    } catch { huellaPosible = false; }
    pintarHuella();
  })();
  async function llaveDe(prf, usos) {
    const base = await crypto.subtle.importKey("raw", prf, "HKDF", false, ["deriveKey"]);
    return crypto.subtle.deriveKey({ name: "HKDF", hash: "SHA-256", salt: new Uint8Array(32), info: new TextEncoder().encode("finalegre-pin") }, base, { name: "AES-GCM", length: 256 }, false, usos);
  }
  async function pedirHuella(id, sal) {
    const c = await navigator.credentials.get({ publicKey: { challenge: azar(32), userVerification: "required", timeout: 60000, allowCredentials: [{ type: "public-key", id, transports: ["internal"] }], extensions: { prf: { eval: { first: sal } } } } });
    return c.getClientExtensionResults().prf?.results?.first;
  }
  async function activarHuella(pin) {
    if (biometria()) {
      await biometria().verifyIdentity({ title: "Finalegre", reason: "Activar el desbloqueo con huella o rostro" });
      await biometria().setCredentials({ username: "pin", password: pin, server: "finalegre" });
      return escribir(CLAVE_HUELLA, { nativa: true });
    }
    const sal = azar(32);
    const c = await navigator.credentials.create({ publicKey: {
      challenge: azar(32), rp: { name: "Finalegre" }, user: { id: azar(16), name: "Finalegre", displayName: "Finalegre" },
      pubKeyCredParams: [{ type: "public-key", alg: -7 }, { type: "public-key", alg: -257 }], timeout: 60000, attestation: "none",
      authenticatorSelection: { authenticatorAttachment: "platform", residentKey: "preferred", userVerification: "required" },
      extensions: { prf: { eval: { first: sal } } },
    } });
    const prf = c.getClientExtensionResults().prf;
    if (!prf?.enabled && !prf?.results) throw Object.assign(new Error("Este navegador aún no permite usar la huella de forma segura. Sigue usando tu PIN."), { propio: true });
    const secreto = prf.results?.first || await pedirHuella(c.rawId, sal);
    if (!secreto) throw Object.assign(new Error("Este navegador aún no permite usar la huella de forma segura. Sigue usando tu PIN."), { propio: true });
    const iv = azar(12);
    const datos = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await llaveDe(secreto, ["encrypt"]), new TextEncoder().encode(pin));
    escribir(CLAVE_HUELLA, { id: b64(c.rawId), sal: b64(sal), iv: b64(iv), datos: b64(datos) });
  }
  async function abrirConHuella() {
    const h = leer(CLAVE_HUELLA);
    if (!h || !leerPaquete()?.cifrado) return;
    let pin;
    try {
      if (h.nativa) {
        if (!biometria()) return;
        await biometria().verifyIdentity({ title: "Finalegre", reason: "Abrir tus cuentas" });
        pin = (await biometria().getCredentials({ server: "finalegre" })).password;
      } else {
        const secreto = await pedirHuella(deB64(h.id), deB64(h.sal));
        pin = new TextDecoder().decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv: deB64(h.iv) }, await llaveDe(secreto, ["decrypt"]), deB64(h.datos)));
      }
    } catch { return void ($("#pin-mensaje").textContent = "No pudimos leer tu huella o rostro. Usa tu PIN."); }
    await api.desbloquear(pin);
  }
  /** Se llama cuando el PIN cambia o se quita: la huella guardaba el PIN anterior. */
  function olvidarHuella() {
    const h = leer(CLAVE_HUELLA);
    if (!h) return false;
    if (h.nativa) biometria()?.deleteCredentials({ server: "finalegre" }).catch(() => {});
    escribir(CLAVE_HUELLA, null); pintarHuella();
    return true;
  }
  function pintarHuella() {
    const activa = !!leer(CLAVE_HUELLA);
    $("#fila-huella").hidden = !huellaPosible && !activa;
    $("#ajuste-huella").checked = activa;
    $("#boton-huella").hidden = !activa || !leerPaquete()?.cifrado;
  }
  $("#boton-huella").addEventListener("click", abrirConHuella);
  $("#ajuste-huella").addEventListener("change", async (e) => {
    if (!e.target.checked) { olvidarHuella(); return mostrarToast("Ahora solo se abre con el PIN."); }
    e.target.checked = false;
    if (!api.conPin()) return mostrarToast("Primero activa un PIN: la huella lo usa para abrir la app.");
    const pin = await confirmar({ titulo: "Abrir con huella o rostro", texto: "Confirma tu PIN. Lo seguirás necesitando si la huella falla. Cualquier huella o rostro registrado en este teléfono podrá abrir la app.", boton: "Continuar", peligro: false, pedir: { etiqueta: "Tu PIN", tipo: "password" } });
    if (!pin) return;
    if (!(await api.verificarPin(pin))) return mostrarToast("El PIN no es correcto.");
    try { await activarHuella(pin); mostrarToast("Listo. Ya puedes abrir la app con tu huella o rostro."); }
    catch (err) { mostrarToast(err.propio ? err.message : "No se activó la huella."); }
    pintarHuella();
  });

  /* ---------------- Recordatorio diario ---------------- */
  const local = () => plugin("LocalNotifications");
  const webPush = () => !NATIVA && !!servidor?.avisos && "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
  const enIphoneSinInstalar = /iPhone|iPad/.test(navigator.userAgent) && !navigator.standalone;
  function pintarRecordatorio() {
    const e = estado();
    $("#tarjeta-recordatorio").hidden = !(local() || webPush() || (servidor?.avisos && enIphoneSinInstalar));
    if (!e) return;
    const r = leer(CLAVE_AVISO)?.hora, hora = Number.isInteger(r) ? r : null;
    $("#ajuste-recordatorio").checked = hora !== null;
    $("#ajuste-recordatorio").disabled = !local() && !webPush();
    $("#recordatorio-hora").value = String(hora ?? 20);
    $("#recordatorio-nota").textContent = !local() && !webPush() ? "En iPhone, primero instala la app: toca Compartir y luego Agregar a inicio." : "Un aviso al día para que no se te olvide anotar.";
  }
  async function programar(hora) {
    if (local()) {
      if ((await local().requestPermissions()).display !== "granted") throw new Error("permiso");
      await local().schedule({ notifications: [{ id: 1, title: "¿En qué se fue tu plata hoy?", body: "Anota tus gastos de hoy. Te toma un minuto.", schedule: { on: { hour: hora, minute: 0 }, allowWhileIdle: true } }] });
      return;
    }
    if (await Notification.requestPermission() !== "granted") throw new Error("permiso");
    const reg = await navigator.serviceWorker.ready;
    const llave = deB64(servidor.avisos.replace(/-/g, "+").replace(/_/g, "/"));
    const s = await reg.pushManager.getSubscription() || await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: llave });
    await pedir("POST", "/avisos", { suscripcion: s.toJSON(), hora, zona: Intl.DateTimeFormat().resolvedOptions().timeZone });
  }
  async function quitarRecordatorio() {
    if (local()) return local().cancel({ notifications: [{ id: 1 }] });
    if (!webPush()) return;
    const s = await (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription();
    if (s) { await pedir("POST", "/avisos/quitar", { endpoint: s.endpoint }).catch(() => {}); await s.unsubscribe(); }
  }
  async function cambiarRecordatorio() {
    const quiere = $("#ajuste-recordatorio").checked, hora = +$("#recordatorio-hora").value;
    try {
      if (quiere) { await programar(hora); escribir(CLAVE_AVISO, { hora }); mostrarToast("Listo, te recordaremos cada día."); }
      else { escribir(CLAVE_AVISO, null); await quitarRecordatorio(); }
    } catch (err) {
      mostrarToast(err.message === "permiso" ? "Permite las notificaciones en los ajustes del teléfono para activar el recordatorio." : "No se pudo activar el recordatorio.");
    }
    pintarRecordatorio();
  }
  $("#ajuste-recordatorio").addEventListener("change", cambiarRecordatorio);
  $("#recordatorio-hora").addEventListener("change", () => { if ($("#ajuste-recordatorio").checked) cambiarRecordatorio(); });

  /* ---------------- Arranque ---------------- */
  async function actualizar() {
    if (!conServidor) return;
    try {
      const r = await fetch(BASE + "/config", { signal: AbortSignal.timeout(6000) });
      if (r.ok && /json/.test(r.headers.get("content-type") || "")) servidor = await r.json();
      else if (r.status === 404) servidor = null;
      escribir(CLAVE_SERVIDOR, servidor);
    } catch { /* sin conexión: vale la última configuración conocida */ }
    alAbrir();
    if (servidor?.cuentas && cuenta) {
      try { recibirCuenta(await pedir("GET", "/cuenta")); } catch { /* sigue lo último conocido */ }
      revisarPago();
      revisarNube();
    }
    pintar();
  }
  /** ¿Otro dispositivo guardó algo más nuevo, o quedó algo sin subir? */
  function revisarNube() {
    if (!cuenta?.nube || !estado()) return;
    if ((cuenta.copia?.version || 0) > (cuenta.version || 0)) setTimeout(resolverConflicto, 1200);
    else if (cuenta.sucia) subir();
  }
  // Otra pestaña entró, salió o subió una copia
  window.addEventListener("storage", (e) => { if (e.key === CLAVE_CUENTA) { cuenta = leer(CLAVE_CUENTA); pintar(); } });
  /** La app se abrió (o se desbloqueó): la prueba empieza el primer día que la app se ofrece con suscripción. */
  function alAbrir() {
    const e = estado();
    if (e && servidor?.pagos && !e.ajustes.pruebaDesde) { e.ajustes.pruebaDesde = new Date().toISOString(); api.guardar(); }
    pintar(); revisarNube();
  }
  let ultima = 0;
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) { if (cuenta?.sucia) subir(); } else if (Date.now() - ultima > 10 * 60000) { ultima = Date.now(); actualizar(); }
  });
  window.addEventListener("online", () => { if (cuenta?.sucia) subir(); });
  ultima = Date.now();
  actualizar();

  return {
    alAbrir, alGuardar, puedeAnotar, olvidarHuella, cabecera, pintar,
    hayAcceso: () => situacion().activo,
    nubeActiva: () => !!cuenta?.nube,
    preguntaHecha: () => { if (cuenta?.ia) { cuenta.ia.usadas++; guardarCuenta(); pintar(); } },
    borrarLocal: () => { if (cuenta) { delete cuenta.sucia; cuenta.nube = false; cuenta.version = 0; guardarCuenta(); } olvidarHuella(); },
  };
};
