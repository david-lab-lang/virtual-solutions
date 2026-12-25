/*
 * Configuración de Finalegre.
 *
 * iaUrl: dirección del servidor del asistente con IA (ver servidor/README.md).
 *   - "/api/chat" si la app se sirve desde el mismo servidor Node incluido.
 *   - Una URL completa (https://tu-servidor.com/api/chat) si el servidor está en otro lugar.
 *   - "" para usar solo el asistente básico que funciona sin conexión.
 *
 * contactoReportes: número de WhatsApp (con indicativo, sin +) que recibe los
 *   reportes de respuestas de la IA ("Reportar respuesta" en el asistente).
 *
 * plan: precios (en pesos, con impuestos) y días de prueba que muestra la app
 *   mientras el servidor no cobra. Cuando los pagos están activos mandan los del
 *   servidor (PRECIO_MES, PRECIO_ANUAL y DIAS_PRUEBA): mantenlos iguales.
 */
window.CUENTAS_CLARAS = {
  iaUrl: "/api/chat",
  contactoReportes: "573016631593",
  plan: { mes: 9900, anual: 79900, diasPrueba: 7 }
};
