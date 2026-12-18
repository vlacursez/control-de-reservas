# Control de Reservas

Aplicación web para controlar **alquileres, préstamos y compras de vestidos**: calcula la fecha límite de entrega, los días de retraso y la multa, filtra los clientes vencidos o por vencer y prepara el aviso por WhatsApp. Funciona en computador y celular.

> Los datos incluidos en este repositorio son **ficticios** (Cliente Demo 01…11, teléfonos 555).

## Versión en línea

Abre `index.html` (GitHub Pages): <https://vlacursez.github.io/control-de-reservas/>

- Los datos se guardan **solo en el navegador del dispositivo** (localStorage). No hay servidor ni cuenta.
- Para cargar datos: botón **Importar Excel** con tu archivo, o prueba con `ejemplo/registro_ejemplo.xlsx`.
- Botón 📲 en cada cliente vencido: abre WhatsApp con el mensaje listo (fecha del alquiler, fecha en que venció el plazo y multa acumulada). Debes pulsar «Enviar».

## Funciones

- Mismas columnas del Excel de control: cliente, dirección, teléfono, tipo, clase de vestido, fecha de alquiler, fecha límite, retorno real, días previstos, días de retraso, estado y multa.
- Filtros: búsqueda, tipo, clase, estado, rangos de fecha y «por vencer en X horas».
- Configuración editable: multa por día, plazo de devolución, clases, tipos, nombre del negocio y plantilla del mensaje.
- Diseño responsive (tarjetas en celular) y modo claro/oscuro.

## Versión local con envío automático (carpeta `local/`)

`local/servidor_notificaciones.js` es un servicio sin dependencias (Node.js 18+) que revisa los registros cada minuto y envía **un aviso por alquiler** cuando pasa a estado *Vencido*.

1. Instala Node.js y ejecuta `local/iniciar_notificaciones.bat` (o `node servidor_notificaciones.js`).
2. Abre `http://localhost:3000` (desde el celular, la dirección de red que muestra la consola).
3. Por defecto corre en **modo simulación** (no envía nada). Para envío real copia `config.ejemplo.json` a `config.json` y completa un proveedor:
   - **Meta WhatsApp Cloud API**: token, Phone Number ID y una plantilla aprobada. Texto sugerido:
     `Hola {{1}}, le saludamos de Tienda de vestidos. Su alquiler se realizó el {{2}} y el plazo de entrega venció el {{3}}. A la fecha lleva {{4}} día(s) de retraso y la multa acumulada es de {{5}}. Por favor realice la devolución lo antes posible. ¡Gracias!`
   - **Twilio**: Account SID, Auth Token y número remitente.
4. Protege el acceso con `"clave"` en `config.json` si lo usas en red, o pon `"accesoRed": false`.

### Seguridad

- **Nunca subas `config.json`, `datos.json` ni archivos Excel con clientes reales**: ya están en `.gitignore`.
- Si un token se publica por error, revócalo de inmediato en el proveedor.

## Estructura

```
index.html                 App web (GitHub Pages, datos en el navegador)
local/                     Versión local + servicio de notificaciones automáticas
ejemplo/registro_ejemplo.xlsx   Excel de ejemplo con datos ficticios
```
