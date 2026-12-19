/*
 * Calculadora segura de Cuentas Claras (sin eval).
 * La usan el asistente con IA (como herramienta "calcular") y el modo básico.
 * Admite: + - * / ^ ( ) , números decimales con punto, "%" como "÷100",
 * y las funciones raiz(x), redondear(x, decimales).
 */
(function (raiz) {
  "use strict";

  function calcular(expresion) {
    const texto = String(expresion || "")
      .replace(/×/g, "*").replace(/÷/g, "/").replace(/−/g, "-")
      .replace(/\s+/g, "");
    if (!texto) throw new Error("Expresión vacía");
    if (texto.length > 300) throw new Error("Expresión demasiado larga");
    let i = 0;

    const ver = () => texto[i];
    const tomar = (c) => { if (texto[i] === c) { i++; return true; } return false; };

    function numero() {
      const ini = i;
      while (/[0-9.]/.test(texto[i] || "")) i++;
      const s = texto.slice(ini, i);
      if (!s || (s.match(/\./g) || []).length > 1) throw new Error("Número no válido cerca de la posición " + ini);
      return parseFloat(s);
    }
    function nombre() {
      const ini = i;
      while (/[a-záéíóú]/i.test(texto[i] || "")) i++;
      return texto.slice(ini, i).toLowerCase();
    }
    function primario() {
      if (tomar("(")) { const v = suma(); if (!tomar(")")) throw new Error("Falta cerrar un paréntesis"); return v; }
      if (/[a-z]/i.test(ver() || "")) {
        const f = nombre();
        if (!tomar("(")) throw new Error("Función sin paréntesis: " + f);
        const args = [suma()];
        while (tomar(",")) args.push(suma());
        if (!tomar(")")) throw new Error("Falta cerrar un paréntesis");
        if (f === "raiz" || f === "sqrt") return Math.sqrt(args[0]);
        if (f === "redondear" || f === "round") { const d = 10 ** (args[1] || 0); return Math.round(args[0] * d) / d; }
        throw new Error("Función desconocida: " + f);
      }
      return numero();
    }
    function postfijo() {
      let v = primario();
      while (tomar("%")) v = v / 100;
      return v;
    }
    function unario() {
      if (tomar("-")) return -unario();
      if (tomar("+")) return unario();
      return potencia();
    }
    function potencia() {
      const base = postfijo();
      if (tomar("^")) return Math.pow(base, unario()); // asociativa a la derecha
      return base;
    }
    function producto() {
      let v = unario();
      for (;;) {
        if (tomar("*")) v *= unario();
        else if (tomar("/")) { const d = unario(); if (d === 0) throw new Error("División entre cero"); v /= d; }
        else return v;
      }
    }
    function suma() {
      let v = producto();
      for (;;) {
        if (tomar("+")) v += producto();
        else if (tomar("-")) v -= producto();
        else return v;
      }
    }

    const resultado = suma();
    if (i < texto.length) throw new Error("No entendí la expresión cerca de: " + texto.slice(i, i + 10));
    if (!Number.isFinite(resultado)) throw new Error("El resultado no es un número válido");
    return Math.round(resultado * 1e10) / 1e10;
  }

  // Formato colombiano: 1.234.567,89
  function formatear(n, decimales = 2) {
    return new Intl.NumberFormat("es-CO", { maximumFractionDigits: decimales }).format(n);
  }

  const api = { calcular, formatear };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else raiz.CalculoCC = api;
})(typeof window !== "undefined" ? window : globalThis);
