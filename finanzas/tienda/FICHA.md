# Cuentas Claras · Ficha para las tiendas

Textos listos para copiar en App Store Connect y Google Play Console, las respuestas de privacidad y la guía para pasar la revisión.

Los campos entre corchetes `[ ]` hay que completarlos antes de enviar la app. **Una app con datos de relleno es rechazada.**

---

## 1. Datos comunes

| Campo | Valor |
|---|---|
| Nombre del desarrollador | Virtual Solutions · [razón social] |
| Categoría principal | Finanzas |
| Categoría secundaria (Apple) | Productividad |
| Idioma principal | Español (Latinoamérica / México en Apple; es-419 en Google) |
| Precio | Descarga sin costo con **suscripción** dentro de la app. Precio propuesto: $ 5.900 al mes o $ 49.900 al año (por confirmar) |
| Clasificación | Apple: 4+ · Google: "Para todos", con público objetivo de 18 años o más |
| URL de la política de privacidad | [https://tu-dominio.com/cuentas-claras/privacidad.html] (publicar `privacidad.html`) |
| URL de los términos (EULA) | [https://tu-dominio.com/cuentas-claras/terminos.html] (publicar `terminos.html`; en App Store Connect va en "Contrato de licencia" o en la descripción) |
| URL de soporte | [https://tu-dominio.com/cuentas-claras] o el WhatsApp 301 663 1593 en una página |
| Correo de contacto | [correo de contacto] |

---

## 2. App Store (Apple)

**Nombre** (máx. 30): `Cuentas Claras: tu dinero`

**Subtítulo** (máx. 30): `Ve en qué se va tu dinero`

**Texto promocional** (máx. 170, se puede cambiar sin nueva revisión):
> Nuevo: el diagnóstico te dice qué estás haciendo mal con tu dinero, con tus propias cifras. Y ahora llevas lo que debes en tarjeta sin contar nada dos veces.

**Palabras clave** (máx. 100, separadas por comas, sin espacios):
```
presupuesto,gastos,ahorro,finanzas,deudas,tarjeta,control,dinero,billetera,cuentas,ingresos,metas
```

**Descripción** (máx. 4000):

```
¿Sabes a dónde se fue tu dinero este mes? Cuentas Claras te lo muestra, y además te dice qué estás haciendo mal y cómo corregirlo.

TODO TU DINERO, EN UNA SOLA MIRADA
• Saldo en vivo dividido en Disponible, Ahorrado e Invertido.
• Lo que debes en tarjeta de crédito, ya restado de tu total.
• Gastos en rojo, ingresos en verde, agrupados por día.

DIAGNÓSTICO: QUÉ ESTÁS HACIENDO MAL
La app revisa tus movimientos y te lo dice en palabras simples:
• Si gastaste más de lo que entró.
• Si te pagaste primero o solo ahorraste lo que sobró.
• Tus gastos hormiga: muchas compras pequeñas que juntas pesan, y cuánto te costarían en un año.
• Cuánto de tu ingreso se va en deudas y cuánto pagaste en intereses.
• Qué categoría subió frente al mes pasado.
• Cuánto de tus gastos cubre ya tu ingreso pasivo.

REGISTRA EN SEGUNDOS
Ocho tipos de movimiento con su explicación: Recibir, Vender, Comprar, Pagar, Pagar tarjeta, Guardar, Invertir y Liquidar. Escribe "1,5 millones" o "200 mil" y la app lo entiende. Si pagas con tarjeta de crédito, el gasto se cuenta una sola vez y la deuda queda a la vista.

UN ASISTENTE QUE TE EXPLICA
Pregúntale por tus gastos, tus ahorros o cualquier cálculo. Te explica paso a paso, como un profesor: porcentajes, metas de ahorro, interés compuesto, cuotas. También te enseña a usar la app.

ANÁLISIS CLARO
Entradas y salidas por mes, en qué categorías se va tu dinero y cómo crecen tu ahorro y tus inversiones.

TUS DATOS SE QUEDAN CONTIGO
• Sin cuentas ni registro, y sin pedir datos de tu banco.
• Tus movimientos se guardan solo en tu teléfono.
• Protégelos con un PIN: se cifran y la app se bloquea sola.
• Oculta tus saldos con un toque cuando estés en público.
• Copia de seguridad y exportación a Excel (CSV) cuando quieras.
• El asistente con IA es opcional y te pide permiso antes de enviar cualquier cosa.

PARA TU CASA Y TU NEGOCIO
Categorías para gastos personales y para pequeños negocios: ventas, insumos, proveedores, nómina y arriendo del local.

Cuentas Claras es una herramienta para organizar tu dinero y aprender a manejarlo. No es un banco, no mueve dinero real y no reemplaza la asesoría de un profesional financiero.
```

**Notas para el revisor** (App Review Information → Notes):
```
Cuentas Claras is a personal budgeting tool. It does not connect to banks, move money, offer loans, or provide regulated financial services. No account or login is needed.

To review quickly: on the welcome screen tap "Usar datos de ejemplo" to load sample data. All screens (Inicio, Movimientos, Análisis with Diagnóstico, Asistente, Ajustes) are then filled.

Data is stored only on the device (encrypted with AES-GCM when the user sets a PIN). The optional AI assistant (Asistente tab) asks for explicit permission before sending anything; it sends the question and, only if the user agrees in a second prompt, a summary without name or notes, to our server and to Anthropic (Claude) to generate the answer. Declining keeps the assistant in an offline guided mode ("Guiado") with tappable options. AI answers have a "Reportar respuesta" button.

Contact: [nombre] · [teléfono] · [correo]
```

---

## 3. Google Play

**Título** (máx. 30): `Cuentas Claras: tu dinero`

**Descripción breve** (máx. 80): `Ve en qué se va tu dinero y qué haces mal. Sin cuentas ni datos del banco.`

**Descripción completa** (máx. 4000): usa la misma descripción de Apple (cabe completa).

**Gráfico de funciones** (obligatorio, 1024 × 500): pendiente de diseñar con el logo y la frase "Ve en qué se va tu dinero".

**Ícono**: 512 × 512 PNG. Apple pide 1024 × 1024 sin transparencia. Pendiente de exportar a partir del logo.

---

## 4. Capturas de pantalla

En `tienda/capturas/`:

| Carpeta | Tamaño | Para |
|---|---|---|
| `iphone-6.9/` | 1290 × 2796 | App Store, iPhone de 6,9" (obligatorio; Apple las reduce para pantallas menores) |
| `android/` | 1080 × 1920 | Google Play, teléfono |

Orden sugerido:
1. Todo tu dinero, claro y al instante (Inicio).
2. Descubre en qué se te va el dinero (Diagnóstico).
3. Cada peso, en su lugar (Movimientos).
4. Un asistente que te explica (Asistente).
5. Registra en segundos (Comprar con tarjeta).
6. Tus datos se quedan contigo (PIN).

Si la app tiene versión para iPad, Apple pedirá también capturas de 13" (2064 × 2752).

---

## 5. Privacidad declarada en cada tienda

Responde siempre lo mismo que dice `privacidad.html`. Si las respuestas no coinciden con lo que hace la app, la rechazan.

### Apple · App Privacy ("etiquetas nutricionales")

- **¿Recoges datos?** Sí, por el asistente con IA.
  - Apple considera "recogido" lo que sale del teléfono. Aunque nuestro servidor no lo guarde, el proveedor de IA lo procesa.
- **Datos que se declaran:**
  - *Información financiera → Otra información financiera*: el resumen opcional.
  - *Contenido del usuario → Otro contenido del usuario*: las preguntas al asistente.
- **Uso:** Funcionalidad de la app.
- **¿Vinculados a la identidad?** No.
- **¿Rastreo?** No.

Si se publica una versión sin IA, se puede declarar "No se recogen datos".

### Google · Seguridad de los datos

- **¿Recoge o comparte datos?** Recoge: Información financiera (otra) y Mensajes de la app (otros mensajes). Comparte con el proveedor de IA para procesarlos.
- **Uso:** Funcionalidad de la app.
- **Opcional:** Sí, el usuario puede negarse.
- **Cifrado en tránsito:** Sí (HTTPS).
- **¿Se pueden borrar?** No se guardan en nuestro servidor. Los del teléfono se borran desde Ajustes → Borrar todo.

---

## 6. Cómo pasar la revisión

### Apple (la más exigente con apps de finanzas)

| Regla | Qué pide | Estado |
|---|---|---|
| 4.2 Funcionalidad mínima | No aceptan una página web dentro de una app. Debe sentirse nativa y funcionar sin internet. | **Pendiente:** empaquetar los archivos dentro de la app (Capacitor), no cargar una URL. Sumar funciones nativas: Face ID para desbloquear, recordatorio diario y compartir la copia de seguridad. |
| 2.1 App completa | Nada de textos de relleno ni enlaces rotos. El servidor de IA debe estar encendido durante la revisión. | **Pendiente:** completar los `[ ]` de la política y de esta ficha. |
| 2.3 Metadatos exactos | Las capturas y la descripción deben mostrar lo que hace la app. | Listo. |
| 5.1.1 Privacidad | Enlace a la política en la tienda y dentro de la app. Sin cuentas no hay que ofrecer "borrar cuenta". | Listo (Ajustes → Tus datos). |
| 5.1.2 Datos y terceros | Decir con claridad qué se comparte con una IA de terceros y pedir permiso explícito antes. | Listo: dos permisos separados en el primer uso, apagables en Ajustes. |
| 5.1.1(ix) Sectores regulados | Las apps de servicios financieros deben publicarse desde una empresa, no una persona. Un presupuesto personal suele aceptarse, pero publicar como organización evita el riesgo. | **Recomendado:** cuenta de organización (requiere número D-U-N-S, gratis). |
| 3.1.1 Pagos | Si un día se cobra por la IA o por funciones premium dentro de la app, debe usarse la compra integrada de Apple. | Aplica si se cobra. |
| Descargo | Dejar claro que no es asesoría financiera. | Listo (asistente y descripción). |

### Google Play

| Requisito | Estado |
|---|---|
| Cuenta personal creada después de nov. 2023: prueba cerrada con al menos 12 personas durante 14 días seguidos antes de publicar. Las cuentas de organización no la necesitan. | **Pendiente.** |
| Formulario de *Seguridad de los datos* (punto 5) y URL de la política. | Textos listos. |
| *Declaración de funciones financieras* (Contenido de la app): indicar que es una herramienta de presupuesto, sin préstamos, pagos, inversión real ni criptoactivos. | Pendiente de llenar en la consola. |
| Política de contenido generado por IA: poder reportar respuestas ofensivas desde la app. | Listo ("Reportar respuesta"). |
| Público objetivo 18+, cuestionario de clasificación (IARC) y declaración de anuncios (no tiene). | Pendiente en la consola. |
| Nivel de API objetivo: el que exija Google al momento de publicar. | Se define al empaquetar. |
| Acceso a la app: no requiere inicio de sesión. | Listo. |

**Antes de enviar a cualquiera de las dos**, prueba en un teléfono real:
1. Instalar.
2. Usar sin internet.
3. Crear y quitar el PIN.
4. Cerrar y abrir la app.
5. Descargar y restaurar una copia de seguridad.
6. Usar el asistente con y sin permiso.
