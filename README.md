# Wortstube – tu vocabulario alemán en el iPhone

Web-app personal (PWA) para **buscar** palabras en cualquier idioma, **guardarlas** con artículo, plural y formas, y **practicarlas**, también sin conexión. Los datos se guardan en tu propia **Google Sheet** y solo se puede acceder a ellos con tu **clave secreta**. La interfaz está en alemán; el código, en inglés.

```
deutscher-wortschatz-web-app/
├── index.html                  ← la app
├── manifest.webmanifest        ← instalación en el iPhone
├── sw.js                       ← modo sin conexión (CACHE_VERSION)
├── css/styles.css              ← diseño
├── js/
│   ├── app.js                  ← arranque y navegación (#/, #/words, #/practice, #/lookup …)
│   ├── store.js                ← datos locales + cola de sincronización
│   ├── api.js                  ← conexión con Google Sheets (URL + secret)
│   ├── quiz.js                 ← ejercicios y elección inteligente de palabras
│   ├── article-rules.js        ← reglas de artículos (-ung → die, -chen → das …)
│   ├── actions.js              ← añadir palabra con control de duplicados
│   ├── base-vocab.js           ← carga del vocabulario base
│   ├── ui.js, util.js          ← piezas comunes
│   └── views/                  ← pantallas: home, words, word, practice, lookup, edit, settings
├── data/base-vocabulary.json   ← vocabulario base (187 palabras)
├── apps-script/Code.gs         ← backend de la Google Sheet (con const SECRET)
├── icons/                      ← iconos
├── wortstube-vocabulary.xlsx   ← hoja inicial con 881 palabras (no se sube: .gitignore)
└── .gitignore
```

---

## 1. Probarla en el portátil

```bash
cd ruta/a/deutscher-wortschatz-web-app
python -m http.server 8000
```

Abre **http://localhost:8000** en Chrome o Edge. Para verla como en el iPhone: F12 → icono del móvil (*Toggle device toolbar*). Sin conexión a Google Sheets la app ya funciona en modo local (*Basiswortschatz laden* y a practicar). Para el diccionario hace falta el paso 2.

> No abras `index.html` con doble clic: los módulos JavaScript necesitan un servidor, aunque sea local.

## 2. Conectar tu Google Sheet (una sola vez, ~10 minutos)

1. **Sube `wortstube-vocabulary.xlsx`** a Google Drive, ábrelo y elige **Archivo → Guardar como Hojas de cálculo de Google**. Trabaja siempre con esa copia de Google.
   - Trae **881 palabras A1–C2**: 489 sustantivos, 211 verbos, 128 adjetivos y 53 adverbios y otras. Incluye las 187 del vocabulario base.
   - Es un vocabulario compilado para Wortstube, **no la lista oficial del Goethe-Institut**. Los niveles son orientativos.
   - Pestañas `Words` y `Settings`: no cambies sus nombres ni los de las columnas. La pestaña `Info` se puede borrar.
2. En la hoja: **Extensiones → Apps Script**. Borra lo que haya en `Code.gs` y pega el contenido de `apps-script/Code.gs`.
3. **Crea tu clave secreta.** En la línea

   ```js
   const SECRET = 'CHANGE-ME-to-a-long-random-phrase';
   ```

   sustituye el texto por una frase aleatoria de **al menos 32 caracteres**. Formas fáciles de generarla:
   - En la app: *Einstellungen → Zufälligen Schlüssel erzeugen*. La crea, la rellena en el campo y la copia al portapapeles.
   - O en PowerShell:
     `-join ((48..57)+(65..90)+(97..122) | Get-Random -Count 40 | % {[char]$_})`

   Guarda con el icono del disquete. Mientras siga el valor `CHANGE-ME…`, el servidor rechaza todas las peticiones.
4. Elige la función **`setup`** y pulsa **Ejecutar**. Google pedirá permisos: *Configuración avanzada → Ir a … (no seguro)*; es tu propio script. El registro debe decir `SECRET looks fine`.
5. **Implementar → Nueva implementación** → tipo **Aplicación web**:
   - *Ejecutar como*: **Yo**
   - *Quién tiene acceso*: **Cualquier usuario**
   - **Implementar** y copia la URL que termina en `/exec`.
6. En la app: ⚙️ **Einstellungen** → pega la URL y la misma clave en **Geheimer Schlüssel** → **Verbinden & testen**.

**Ojo:** si en modo local ya pulsaste *Basiswortschatz laden*, borra antes los datos locales (*Einstellungen → Lokale Daten auf diesem Gerät löschen*). Si no, esas palabras se subirían duplicadas.

### Privacidad: cómo te protege la clave

- **Todas las peticiones llevan la clave** (leer, guardar, sincronizar, buscar). Sin ella, el servidor responde *Falscher Schlüssel* y no devuelve nada. La comparación se hace en tiempo constante, para que no se pueda adivinar carácter a carácter.
- **«Cualquier usuario»** solo significa que el iPhone puede llamar al script sin iniciar sesión en Google. La hoja sigue siendo privada en tu Drive.
- **La clave solo está** en `Code.gs`, dentro de tu cuenta de Google, y en la app de cada dispositivo que conectes. **No se sube a GitHub**: el código público no la contiene, y `.gitignore` excluye la hoja.
- **El enlace de configuración lleva la clave dentro.** Envíatelo solo a ti y bórralo después.
- **Si la clave se filtra:** cámbiala en `Code.gs` y publica una versión nueva (paso siguiente). Luego introduce la nueva clave en la app de cada dispositivo.

**Si cambias `Code.gs` (también la clave):** *Implementar → Gestionar implementaciones → ✏️ → Versión: Nueva versión → Implementar*. La URL no cambia.

Para probar el diccionario dentro del editor de Apps Script, ejecuta `testLookup` y mira el registro.

## 3. Publicar en GitHub Pages (gratis)

1. Crea un repositorio, por ejemplo `wortstube`, y sube el contenido de esta carpeta a la raíz. Gracias a `.gitignore`, la hoja `.xlsx` no se sube.
2. **Settings → Pages → Branch: main / (root) → Save**.
3. En 1–2 minutos estará en `https://TU-USUARIO.github.io/wortstube/`.

## 4. Instalar en el iPhone

1. Abre la URL de GitHub Pages en **Safari** → **Compartir → Añadir a pantalla de inicio**.
2. Abre Wortstube desde el icono → ⚙️ *Einstellungen*. Lo más cómodo:
   - En el portátil: *Einstellungen → Einrichtungslink fürs iPhone kopieren* y envíatelo (por ejemplo, un mensaje a ti mismo).
   - En el iPhone: pega ese enlace en el campo **Web-App-URL**. La app separa sola la URL y la clave. Pulsa **Verbinden & testen** y borra el mensaje.

> En iOS, la app instalada y Safari guardan sus datos por separado. Por eso la conexión se configura **dentro de la app instalada**.

## 5. Actualizar la app

Tras cambiar archivos, sube `CACHE_VERSION` en `sw.js` (por ejemplo `wortstube-v1.1.1`) y súbelo a GitHub. El iPhone carga la versión nueva la segunda vez que abras la app.

## Importar las palabras de la app antigua

*Einstellungen → Importieren (Excel oder CSV)* acepta el Excel que exportaba la app Flutter (columnas Typ, Niveau, Wort, Übersetzung, Artikel …) y también archivos con las columnas en inglés de esta app. Las palabras repetidas se saltan.

---

## Cómo funciona por dentro

**Sin conexión primero.** Todo se guarda al instante en el dispositivo (`localStorage`, clave `wortstube.data.v1`). Cada cambio entra en una cola que se envía a la hoja: unos segundos después de cada cambio, al abrir la app, al recuperar cobertura y cada 5 minutos. Si un mismo registro cambia en dos sitios, gana el cambio más reciente (`updated`). Las palabras borradas se marcan con `deleted` y se eliminan de la hoja a los 60 días. Practicar no necesita nunca internet; buscar en el diccionario sí.

**Columnas de la hoja `Words`:** `id, type, level, word, article, plural, genitive, translation, definition, example, present, preterite, perfect, preposition, comparative, superlative, note, forms, stage, articleStreak, correct, wrong, lastPracticed, created, updated, deleted`. `type` vale `noun`, `verb`, `adjective`, `adverb` u `other`.

**Diccionario (`lookup`).** Si escribes una palabra alemana, se busca directamente en **Wiktionary**: artículo, plural, genitivo, declinación, conjugación, comparativo, definición y ejemplo. Las formas flexionadas llevan a la forma base (`ging` → `gehen`). Si es de otro idioma, **Google Translate** (integrado en Apps Script) la traduce y Wiktionary completa la gramática. Cuando Wiktionary no confirma el resultado, la app avisa: *«Nur maschinell übersetzt – bitte prüfen»*.

**Duplicados.** Misma palabra, mismo tipo y mismo artículo → comparación lado a lado con tres opciones:
- *Ersetzen*: conserva tu progreso.
- *Nicht hinzufügen*.
- *Neu anlegen, altes löschen*.

Las palabras con distinto artículo no cuentan como duplicado (der/die See).

**Práctica (`quiz.js`).** Tú eliges tipo de palabra, nivel y longitud de ronda (sin fin, 10, 20 o 50). Dentro de esa selección, la app prioriza las palabras que peor dominas, las que fallas a menudo y las que hace tiempo que no ves.

| Palabra | Nivel bajo | Cuando ya la dominas |
|---|---|---|
| Sustantivo | der / die / das | Artículo declinado en una frase (Nom/Akk/Dat/Gen, determinado, indeterminado y plural), plural, escribirla con artículo desde el español |
| Verbo | Significado (test) | Escribirlo, Perfekt, Präteritum, preposición |
| Adjetivo | Significado (test) | Escribirlo, comparativo, superlativo |

Un sustantivo pasa a la declinación cuando aciertas su artículo **3 veces seguidas** (`articleStreak`); un fallo lo devuelve al principio. La racha y el récord (`record`) se sincronizan entre dispositivos.

## Datos de Wiktionary

Las definiciones y ejemplos proceden de [de.wiktionary.org](https://de.wiktionary.org) bajo licencia CC BY-SA 4.0. Es un uso personal y la app indica la fuente.
