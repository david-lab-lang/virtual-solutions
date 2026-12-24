# Finalegre para App Store y Google Play

Esta carpeta convierte la app web (`finanzas/`) en una app de iPhone y de Android con **Capacitor**. La app es la misma: Capacitor la mete dentro de una app nativa para que se pueda publicar en las tiendas.

## Qué necesitas

| Para | Necesitas |
|---|---|
| Android (Google Play) | Un computador con Windows, Mac o Linux, [Node.js](https://nodejs.org) y [Android Studio](https://developer.android.com/studio). |
| iPhone (App Store) | **Un Mac** con Xcode (gratis en la Mac App Store) y Node.js. Sin Mac se puede usar un servicio de compilación en la nube (por ejemplo, Ionic Appflow o Codemagic). |
| Las dos | El servidor de IA ya publicado en tu hosting, con https (ver `../servidor/`). |

## Pasos (una sola vez)

```bash
cd finanzas/movil
npm install
npx cap add android
npx cap add ios        # solo en Mac
```

## Cada vez que cambies la app

```bash
# Pon la dirección real de tu servidor de IA
URL_IA=https://tu-dominio.com/api/chat npm run android   # abre Android Studio
URL_IA=https://tu-dominio.com/api/chat npm run ios       # abre Xcode (Mac)
```

El script copia la app web a `www/`, pone la dirección de la IA en `config.js` y sincroniza los proyectos nativos.

**En el servidor**, permite que la app nativa llame a la IA:

```
ORIGEN_PERMITIDO=https://tu-dominio.com,https://localhost,capacitor://localhost
```

(`https://localhost` es el origen de la app en Android y `capacitor://localhost` el de iPhone.)

## Huella, rostro y recordatorio

Los complementos ya están en `package.json` y la app los usa sola cuando corre dentro de la app nativa. **Falta probarlos en un teléfono real.**

- **iPhone:** en `ios/App/App/Info.plist` agrega `NSFaceIDUsageDescription` con el texto "Para abrir tus cuentas sin escribir el PIN".
- **Android:** no hay que agregar nada; al sincronizar se incluyen los permisos.

## Cobros dentro de la app de las tiendas

Apple y Google exigen su propio sistema de compras para suscripciones digitales, así que la app nativa **no muestra los planes de Wompi ni bloquea nada**. Conectar esas compras queda pendiente hasta tener las cuentas de desarrollador. No publiques la app nativa como versión de pago antes de eso.

## Ícono y pantalla de carga

Los íconos están en `../iconos/`:
- `icono-1024.png`: el que piden App Store y Google Play (sin transparencia).
- `icono-512.png` y `icono-maskable-512.png`: para Android y para instalar la app web.
- `icono.svg`: el original, por si quieren cambiarlo.

Para generar todos los tamaños nativos de una vez:

```bash
npm install -D @capacitor/assets
mkdir -p assets && cp ../iconos/icono-1024.png assets/icon.png
npx capacitor-assets generate --iconBackgroundColor '#0a1830' --splashBackgroundColor '#f4f7fb'
```

## Publicar

- **Android:** en Android Studio usen *Build → Generate Signed App Bundle* para crear el `.aab`. Súbanlo a Google Play Console. Una cuenta personal nueva necesita 12 personas probándola durante 14 días antes de publicar.
- **iPhone:** en Xcode usen *Product → Archive → Distribute App* para subirla a App Store Connect. Para pruebas, TestFlight.
- Textos, capturas y respuestas para la revisión: `../tienda/FICHA.md`.

## Importante: los datos del usuario

Los datos se guardan en el almacenamiento del navegador interno de la app.

- En una app instalada desde la tienda es mucho más estable que en Safari.
- Aun así, el sistema puede borrarlos si el teléfono se queda sin espacio, o el usuario puede borrarlos al desinstalar la app.

Por eso la app recuerda hacer una copia de seguridad cada 30 días.

Una mejora futura es guardar también una copia automática en los archivos del teléfono con `@capacitor/filesystem`.
