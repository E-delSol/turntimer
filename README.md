# TurnTimer

Temporizador de turnos para juegos de mesa. Aplicación web estática, mobile-first
y offline-first, pensada para un móvil o una tablet compartidos en el centro de
la mesa.

## Funcionalidades

- Configuración de partidas: nombre, jugadores (2–8), colores, tiempo por turno
  (predefinido o personalizado), avisos sonoros y cambio de turno manual o
  automático.
- Temporizador basado en marcas de tiempo: no acumula desviaciones y se recupera
  después de recargar la página.
- Avisos visuales y sonoros configurables, pausa, reinicio y paso de turno.
- Configuraciones guardadas en el navegador: iniciar, editar, duplicar y eliminar.
- PWA instalable con funcionamiento sin conexión después de la primera carga.

## Estructura

```text
/
├── index.html              Inicio
├── setup.html              Configurar partida
├── saved-games.html        Configuraciones guardadas
├── timer.html              Temporizador
├── time-out.html           Tiempo agotado
├── manifest.json           Manifest de la PWA
├── service-worker.js       Caché offline
├── assets/
│   ├── fonts/              Fuentes locales (woff2)
│   └── icons/              Iconos de la PWA
├── css/
│   ├── tokens.css          Tokens de diseño
│   ├── base.css            Reset y tipografía
│   └── components.css      Componentes y layout
├── js/
│   ├── app.js              Tema y Service Worker
│   ├── timer.js            Lógica pura del temporizador
│   ├── settings.js         Configuración y sesión
│   ├── storage.js          Persistencia en LocalStorage
│   ├── audio.js            Web Audio API
│   └── ui/                 Controladores de cada pantalla
└── tests/
    └── timer.test.js       Pruebas de la lógica del temporizador
```

> La especificación del producto, el sistema de diseño y los prototipos de
> Stitch se mantienen localmente y no forman parte del repositorio público.

## Desarrollo local

La aplicación usa módulos ES y un Service Worker, así que debe servirse por HTTP
(no abrir los archivos con `file://`).

```bash
python3 -m http.server 8765
```

Abrir `http://127.0.0.1:8765/`.

Para evitar que el Service Worker sirva versiones antiguas mientras se desarrolla,
usar una ventana de incógnito o borrar los datos del sitio.

## Pruebas

```bash
npm test
```

Las pruebas cubren la lógica pura del temporizador (`js/timer.js`) con
`node --test`, sin depender del DOM.

## Publicación en GitHub Pages

1. Subir el repositorio a GitHub.
2. Ir a **Settings → Pages**.
3. En **Build and deployment**, elegir **Deploy from a branch**.
4. Seleccionar la rama principal (`main` o `master`, según el repositorio) y la
   carpeta raíz (`/`).
5. Guardar y esperar a que GitHub Pages publique el sitio.

Todos los recursos usan rutas relativas, por lo que funciona tanto en la raíz
del dominio como en una subruta del tipo
`https://usuario.github.io/repositorio/`.

## Offline y actualizaciones

- En la primera visita el Service Worker guarda en caché las pantallas, estilos,
  scripts, fuentes e iconos.
- Después de eso la aplicación abre sin conexión y las configuraciones se guardan
  en LocalStorage.
- Al modificar archivos cacheados, incrementar `CACHE_NAME` en
  `service-worker.js` para forzar la actualización del caché.
- Las configuraciones guardadas no se eliminan al actualizar la aplicación.

## Persistencia

Las claves de LocalStorage están versionadas con el prefijo `turntimer:v1:`:

- `turntimer:v1:configs` — configuraciones guardadas.
- `turntimer:v1:session` — partida en curso (para recuperarla al recargar).
- `turntimer:v1:settings` — preferencias de la aplicación.
- `turntimer-theme` — tema claro u oscuro.

## Accesibilidad

HTML semántico, etiquetas accesibles, navegación por teclado, foco visible,
estados que no dependen solo del color y respeto por `prefers-reduced-motion`.
