<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/brand/stabileo-horizontal-color-fondo-oscuro.svg">
    <img src="docs/brand/stabileo-horizontal-color-fondo-claro.svg" alt="Stabileo" width="300" />
  </picture>
</p>

<p align="center">
  <strong>Cálculo estructural, en una pestaña del navegador.</strong><br>
  Una plataforma gratuita y de código abierto de cálculo y diseño estructural. El solver corre en
  tu propia computadora, dentro del navegador.
</p>

<p align="center">
  <a href="https://stabileo.com"><strong>Abrir el editor</strong></a> ·
  <a href="docs/guide/es/README.md"><strong>Leer la guía</strong></a> ·
  <a href="https://stabileo.com/es/research/">Research</a> ·
  <a href="https://stabileo.com/es/blog/">Blog</a> ·
  <a href="https://discord.gg/Q53rp7FKXA">Discord</a> ·
  <a href="README.md">Read in English</a>
</p>

<p align="center">
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-AGPL--3.0-blue.svg" alt="Licencia"></a>
  <a href="https://github.com/lambdaclass/stabileo/actions/workflows/ci.yml"><img src="https://github.com/lambdaclass/stabileo/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
  <a href="https://github.com/lambdaclass/stabileo/tags"><img src="https://img.shields.io/github/v/tag/lambdaclass/stabileo?label=version&sort=semver" alt="Versión"></a>
  <a href="https://github.com/lambdaclass/stabileo/stargazers"><img src="https://img.shields.io/github/stars/lambdaclass/stabileo?style=flat" alt="Estrellas"></a>
  <a href="https://discord.gg/Q53rp7FKXA"><img src="https://img.shields.io/badge/Discord-sumate-5865F2?logo=discord&logoColor=white" alt="Discord"></a>
</p>

<table>
  <tr>
    <td width="50%" valign="top"><img src="docs/media/stabileo-ai-shed.gif" alt="Stabileo IA arma un galpón de acero de 15 por 30 m con cabriadas Howe a partir de una frase; al aplicarlo, el solver lo calcula y las barras muestran su aprovechamiento" width="100%" /></td>
    <td width="50%" valign="top"><img src="docs/media/stabileo-ai-floor-plans.gif" alt="A partir de una imagen de las plantas de una casa de dos pisos, Stabileo IA arma su estructura de hormigón armado en PRO; al aplicarla, el solver la calcula y las losas muestran sus momentos flectores" width="100%" /></td>
  </tr>
  <tr>
    <td valign="top"><b>Un galpón a partir de una frase.</b> Se le pide un galpón a dos aguas de 15 × 30 m con cabriadas Howe y Stabileo IA arma el borrador; lo aplicás, el solver lo calcula y cada barra muestra su aprovechamiento (σ/fy).</td>
    <td valign="top"><b>Una estructura de hormigón a partir de los planos.</b> Con una imagen de las plantas de una casa, ubica los ejes sobre los muros y arma columnas, vigas y losas en PRO; el resultado muestra los momentos de las losas.</td>
  </tr>
</table>

<p align="center"><sub>
  Un adelanto de <strong>Stabileo IA</strong>, que está en desarrollo. Las dos grabaciones son la app
  misma: el panel, el borrador, el cálculo y los resultados. Las respuestas del asistente están
  guionadas, la espera se muestra acelerada junto a su duración real estimada y los avisos de la app
  están ocultos.
</sub></p>

**Estado:** el Básico y PRO están disponibles y los usan estudiantes, docentes e ingenieros. El
diseño según norma (planillas de armado, detallado, uniones), el modo Educativo y Stabileo IA están
en desarrollo. **¿Querés ayudar?** Tomá un *issue* con la etiqueta [good first issue](https://github.com/lambdaclass/stabileo/labels/good%20first%20issue) o
[help wanted](https://github.com/lambdaclass/stabileo/labels/help%20wanted), reproducí un paper en [Stabileo Research](research/CONTRIBUTING.md),
revisá la traducción a tu idioma o vení a charlar a [Discord](https://discord.gg/Q53rp7FKXA). Ver
[Colaborar](#colaborar).

---

## Qué es

Stabileo es un programa de cálculo y diseño estructural que funciona en cualquier navegador actual.
Modelás, cargás, resolvés y leés resultados en 2D y en 3D. El motor de cálculo está escrito en Rust
y compilado a WebAssembly, así que corre en tu propia computadora: el modelo no se manda a un
servidor para calcularlo. Usarlo es gratis; con una cuenta gratuita, además, guardás tus proyectos
en la nube y los abrís desde cualquier computadora.

Nació en los cursos de estructuras de la [FIUBA](http://www.fi.uba.ar/) (Universidad de Buenos
Aires) y conserva ese origen: además de dar el resultado, **muestra el desarrollo**: el grado de
hiperestaticidad, la matriz de rigidez paso a paso, qué teoría de torsión corresponde a una
sección y por qué.

## Los modos

| Modo | Estado | Qué hace |
|------|--------|----------|
| **Básico** | Disponible | Estructuras de barras en 2D y en 3D. Diagramas de esfuerzo axil, corte y momento, tensiones y funciones avanzadas: análisis cinemático, análisis de sección, segundo orden, pandeo, análisis modal, colapso plástico, líneas de influencia y el método de las rigideces paso a paso. Los modelos se cargan desde plantillas de Excel, se guardan en un archivo o en tu cuenta, o viajan en un link. |
| **PRO** | Disponible | Elementos finitos y modelos complejos: losas y tabiques como placas y cáscaras, vínculos, generación de cargas según norma, importación desde AutoCAD (DXF), Excel o IFC, y análisis dinámico, por etapas y no lineal. El diseño según norma (armado, detallado y uniones) es un interruptor aparte dentro de PRO, todavía en desarrollo y apagado por defecto. |
| **Research** | Disponible | Papers publicados y benchmarks clásicos reproducidos sobre el motor de Stabileo, cada uno se corre en el navegador y se compara con su fuente. |
| **Herramientas y juegos** | Disponible | Calculadoras y diagramas en vivo, incluido el círculo de Mohr en 2D y 3D, y un juego para practicar cuál es el diagrama correcto. |
| **Educativo** | En desarrollo | El docente arma el ejercicio dentro de la app y lo reparte como un link. El alumno lo resuelve sin el resultado a la vista y le devuelve sus respuestas en un archivo o un código corto. |
| **Stabileo IA** | En desarrollo | Un asistente que arma, revisa y explica modelos, sobre el mismo modelo estructurado y el mismo solver que usás vos. El panel ya está en el editor y funciona con tu propia clave de Anthropic (Claude) u OpenAI, que queda solo en tu navegador; en PRO también lee imágenes de planos y arma la estructura de hormigón sobre una grilla. El servicio de IA propio de Stabileo llega más adelante. La IA propone; el solver decide. |

<table>
  <tr>
    <td width="50%"><img src="docs/guide/es/img/basic-2d-moments.webp" alt="Diagrama de momentos de un pórtico en Básico 2D" /></td>
    <td width="50%"><img src="docs/guide/es/img/basic-kinematic.webp" alt="Análisis cinemático que encuentra un mecanismo que la fórmula del grado no ve" /></td>
  </tr>
  <tr>
    <td><sub>Básico 2D: el diagrama de momentos de un pórtico, con la tabla de resultados.</sub></td>
    <td><sub>Análisis cinemático: la fórmula del grado da cero y la matriz de rigidez encuentra el mecanismo.</sub></td>
  </tr>
  <tr>
    <td width="50%"><img src="web/public/screenshots/3d-industrial-800.webp" alt="Una nave industrial de acero en Básico 3D, con las barras coloreadas según su esfuerzo axil" /></td>
    <td width="50%"><img src="docs/screenshots/pro-building-es.webp" alt="Un edificio de hormigón armado de siete pisos en Stabileo PRO, con los momentos flectores de las losas como mapa de color" /></td>
  </tr>
  <tr>
    <td><sub>Básico 3D: una nave industrial, con las barras coloreadas según el axil.</sub></td>
    <td><sub>PRO: un edificio de hormigón de siete pisos, con los momentos de las losas como mapa de color.</sub></td>
  </tr>
</table>

## Verificado, en números

<!-- readme-facts:start -->
- **616** tests que comparan el motor con fuentes publicadas: benchmarks como NAFEMS y MacNeal–Harder, manuales de verificación, problemas de libro y la respuesta de otros programas ([`engine/tests/validation`](engine/tests/validation)).
- **29** papers y benchmarks clásicos reproducidos en [Stabileo Research](https://stabileo.com/es/research/), que corren en el navegador; **4** de ellos comparados figura por figura con el paper publicado. El catálogo tiene **79** papers ([`research/papers.yaml`](research/papers.yaml)).
- **32** ejemplos listos para calcular en PRO, desde un primer pórtico plano hasta una torre de 3.414 barras.
- La interfaz en **16** idiomas: español, inglés, portugués, alemán, francés, turco, italiano, chino, neerlandés, ruso, indonesio, japonés, vietnamita, coreano, polaco y húngaro.
<!-- readme-facts:end -->

Estos números los mide desde el repositorio [`scripts/readme-facts.py`](scripts/readme-facts.py),
y la CI falla cuando quedan desactualizados (`make readme.facts` los reescribe).

Cada página de Research corre en el navegador y pone sus números al lado de los del paper,
diferencias incluidas:

<table>
<tr>
<td width="33%" valign="top"><a href="https://stabileo.com/es/research/mechanics/gay-neto-2014/"><img src="web/public/research-thumbs/gay-neto-2014.svg" alt="Un riser levantado del fondo marino" width="100%"></a><br><b>Un riser levantado del fondo marino</b><br><sub>Una línea de 835 m que se levanta del fondo: una barra geométricamente exacta con contacto con el fondo, comparada elemento por elemento con el código de los autores.</sub></td>
<td width="33%" valign="top"><a href="https://stabileo.com/es/research/fracture/shauer-2025/"><img src="web/public/research-thumbs/shauer-2025.webp" alt="Fractura por campo de fase en una placa entallada" width="100%"></a><br><b>Fractura por campo de fase</b><br><sub>Una fisura AT2 se forma y avanza en una placa entallada, comparada paso a paso con el código del autor.</sub></td>
<td width="33%" valign="top"><a href="https://stabileo.com/es/research/benchmarks/mattiasson-elastica/"><img src="web/public/research-thumbs/mattiasson-elastica.svg" alt="Elástica de un voladizo" width="100%"></a><br><b>Mattiasson: elástica de un voladizo</b><br><sub>Un voladizo se enrolla bajo una carga en la punta; el solver corrotacional contra integrales elípticas y la tabla de Mattiasson.</sub></td>
</tr>
<tr>
<td width="33%" valign="top"><a href="https://stabileo.com/es/research/mechanics/heyman-1966/"><img src="web/public/research-thumbs/heyman-1966.svg" alt="Qué tan delgado puede ser un arco de piedra" width="100%"></a><br><b>¿Qué tan delgado puede ser un arco de piedra?</b><br><sub>El espesor mínimo de un arco de mampostería según Heyman y la carga de colapso de un anillo, con un programa lineal sobre todos los mecanismos de rótulas.</sub></td>
<td width="33%" valign="top"><a href="https://stabileo.com/es/research/benchmarks/dadeppo-arch-1975/"><img src="web/public/research-thumbs/dadeppo-arch-1975.svg" alt="Arco profundo de DaDeppo y Schmidt" width="100%"></a><br><b>Arco profundo de DaDeppo y Schmidt</b><br><sub>Un arco de 215° con carga en la clave, seguido con el solver de longitud de arco y comparado con la carga límite publicada.</sub></td>
<td width="33%" valign="top"><a href="https://stabileo.com/es/research/optimization/andreassen-2011/"><img src="web/public/research-thumbs/andreassen-2011.svg" alt="Optimización topológica de una viga MBB" width="100%"></a><br><b>Optimización topológica de una viga MBB</b><br><sub>El material se redistribuye con SIMP y los dos filtros se comparan con el código de los autores.</sub></td>
</tr>
</table>

## App de escritorio (alfa)

Stabileo también funciona como app en Windows, macOS y Linux, con el mismo motor y tus proyectos
como archivos `.ded` en el disco. Es una alfa sin firmar, para quienes la prueban, y se actualiza
sola.

- **macOS:** `brew install --cask lambdaclass/tap/stabileo`
- **Windows** (PowerShell): `irm https://raw.githubusercontent.com/lambdaclass/stabileo/desktop-update-feed/install.ps1 | iex`
- **Linux:** `curl -fsSL https://raw.githubusercontent.com/lambdaclass/stabileo/desktop-update-feed/install.sh | sh`

Paso a paso, con el aviso de la primera apertura: [docs/desktop/INSTALL.es.md](docs/desktop/INSTALL.es.md).
Descargas: [versiones preliminares de escritorio](https://github.com/lambdaclass/stabileo/releases?q=desktop-v&expanded=true).

## Documentación

**La [guía de Stabileo](docs/guide/es/README.md)** explica cómo usar cada modo y la teoría que hay
detrás. Está escrita para leerse como un apunte, y no hace falta saber de GitHub ni de programación
para recorrerla: se abre un capítulo y se sigue con los enlaces del final de cada página.

| | Español | English |
|---|---|---|
| Índice | [Guía](docs/guide/es/README.md) | [Guide](docs/guide/en/README.md) |
| 1 | [Primeros pasos](docs/guide/es/01-primeros-pasos.md) | [Getting started](docs/guide/en/01-getting-started.md) |
| 2 | [Modo Básico en 2D](docs/guide/es/02-basico-2d.md) | [Basic mode in 2D](docs/guide/en/02-basic-2d.md) |
| 3 | [Modo Básico en 3D](docs/guide/es/03-basico-3d.md) | [Basic mode in 3D](docs/guide/en/03-basic-3d.md) |
| 4 | [Funciones avanzadas](docs/guide/es/04-funciones-avanzadas.md) | [Advanced tools](docs/guide/en/04-advanced-tools.md) |
| 5 | [Modo PRO](docs/guide/es/05-pro.md) | [PRO mode](docs/guide/en/05-pro.md) |
| 6 | [Fundamentos teóricos](docs/guide/es/06-fundamentos-teoricos.md) | [Theory](docs/guide/en/06-theory.md) |

La documentación técnica y para colaboradores (referencia del solver, verificación, benchmarks,
hojas de ruta) está en inglés y se indexa en [docs/README.md](docs/README.md). Las pruebas formales
están en [lean/](lean/) y [verify/](verify/), y los papers en [research/](research/).

## Por qué existe

Muchos paquetes comerciales de cálculo estructural cuestan miles de dólares por año, funcionan en
un solo sistema operativo, necesitan instalación y servidores de licencias, y son cerrados. Los
solvers de código abierto como [OpenSees](https://opensees.berkeley.edu/) son potentes, pero se
manejan con scripts y no tienen una interfaz visual propia.

- **Cálculo local.** El solver corre en tu navegador mediante WebAssembly: el modelo se resuelve en
  tu computadora, no en un servidor.
- **Recálculo en vivo.** Con el cálculo en tiempo real activado, si movés un nodo, cambiás una
  carga o una sección, el modelo se vuelve a resolver y los resultados se actualizan.
- **Resultados explicados.** Las herramientas avanzadas muestran fórmulas, datos y pasos
  intermedios. El análisis cinemático, el análisis de sección y el método de las rigideces paso a
  paso dejan ver *por qué* un resultado es el que es, incluso cuando la fórmula que te enseñaron no
  aplica.
- **Código abierto.** El motor y la interfaz se publican bajo AGPL-3.0 y pueden auditarse y
  modificarse.

## El blog

Notas largas sobre cómo funciona el solver y las decisiones detrás, en español, inglés y
portugués. Cada número se calcula con el motor antes de escribir el texto, y varias notas tienen
el editor embebido sobre el modelo del que hablan. Dos para empezar:

- [Lo que el software gratuito calcula, y lo que no te explica](https://stabileo.com/es/blog/conceptual-side-advanced-tools/): dónde se detienen las herramientas gratuitas
- [La frontera de determinismo](https://stabileo.com/es/blog/the-determinism-boundary/): por qué un agente de IA no debe calcular

**[Leer todas las notas en el blog →](https://stabileo.com/es/blog/)**

## Cómo está hecho

- **Motor:** Rust, compilado a WebAssembly. Método de las rigideces para barras, elementos MITC4 y
  DKT para placas y cáscaras, factorización de Cholesky dispersa para modelos grandes.
- **Interfaz:** Svelte 5 y TypeScript, Three.js para el 3D, KaTeX para las ecuaciones del paso a
  paso.
- **Verificación:** contrastado con soluciones analíticas, benchmarks de NAFEMS, el ANSYS
  Verification Manual, Code_Aster y problemas de libro. Ver [BENCHMARKS.md](docs/BENCHMARKS.md) y
  [Verificado, en números](#verificado-en-números).
- **Resultados certificados:** después de resolver, el motor puede demostrar cotas de cuánto se
  alejan sus respuestas de la solución exacta, con la validez de esos controles demostrada en Lean.
  Ver [CERTIFY.md](testing/docs/CERTIFY.md).

<details>
<summary><strong>Qué puede resolver el motor</strong></summary>

El motor implementa más de lo que cualquier modo expone hoy; los modos de arriba dicen qué se puede
usar desde la interfaz.

- Estática lineal 2D y 3D, segundo orden (P-Δ), pandeo lineal, modal, espectral, historia en el
  tiempo, respuesta armónica y cargas móviles
- Análisis no lineal corrotacional y de material, análisis plástico, elementos viga-columna de
  fibras
- Construcción por etapas, pretensado y postesado, cables, contacto y gap, interacción
  suelo-estructura no lineal
- Imperfecciones iniciales, tensiones residuales, fluencia y retracción
- Cáscaras: MITC4 (ANS + EAS-7), MITC9, cáscara sólida SHB8-ANS y cáscaras curvas
- Reducción de modelos de Guyan y de Craig-Bampton
- Combinaciones de carga, envolventes, análisis de sección, recuperación de tensiones y
  diagnóstico cinemático

</details>

## Biblioteca formal en Lean 4

| Directorio | Qué es |
|---|---|
| [`lean/`](lean/) | `StructLean`: una biblioteca de Lean 4 con licencia MIT para mecánica estructural, ingeniería sísmica, análisis límite y reglamentos. 19 bibliotecas, 1.674 declaraciones demostradas, ningún `sorry` y 11 verificadores de certificados. Otros proyectos de Lake pueden depender de ella con `subDir = "lean"`; ver [lean/README.md](lean/README.md). |
| [`verify/`](verify/) | `Certify`: demostraciones de que los certificados de resultados que emite el solver de Rust de Stabileo son correctos. Ver [CERTIFY.md](testing/docs/CERTIFY.md). |
| [`research/`](research/) | Stabileo Research: papers publicados reproducidos como experimentos que corren en el navegador, y los 19 papers abiertos de Stabileo ([research/papers/](research/papers/)) con DOI de Zenodo y sellos de tiempo en Bitcoin (OpenTimestamps). |

## Correrlo localmente

```bash
git clone https://github.com/lambdaclass/stabileo.git
cd stabileo/web
npm install
npm run wasm      # compila el motor Rust en web/src/lib/wasm (requiere Rust y wasm-pack)
npm run dev       # http://localhost:4000
```

Requiere Node.js 22 (`.nvmrc`). Los detalles del build, de los tests y del backend de cuentas están
en el [README en inglés](README.md#run-it-locally).

## Privacidad

Los cálculos corren en tu computadora, y el autoguardado, las preferencias y los proyectos abiertos
quedan en tu navegador. Un modelo llega a nuestros servidores solo cuando lo guardás en tu cuenta o
lo adjuntás a un comentario, y la parte del modelo sobre la que preguntás va al proveedor de IA
cuando usás Stabileo IA.

- **Uso anónimo** (qué herramientas se usan, nada de tus modelos y sin vincularlo a tu cuenta):
  está activado con una cuenta y, sin cuenta, solo se comparte si lo elegís; lo cambiás en
  Configuración o en tu perfil.
- **Proyectos guardados:** se usan, anonimizados, para mejorar Stabileo solo si lo permitís. Viene
  apagado, y lo activás al registrarte o en tu perfil.
- **Cookies publicitarias** (el píxel de Meta y Google Tag Manager): se cargan solo si las aceptás.

Cada punto, con cuánto tiempo se guarda y cómo ejercer tus derechos, está en la
[política de privacidad](https://stabileo.com/es/privacy/).

## Colaborar

Stabileo se construye a la vista, con quienes lo usan. Los reportes, las ideas, las discusiones y
el código son bienvenidos.

**El mejor lugar para empezar es nuestro [Discord](https://discord.gg/Q53rp7FKXA)**: ahí charlamos
sobre el proyecto, respondemos dudas y discutimos lo que viene, en español y en inglés. Sumate y
saludá.

Cuatro formas de sumarte sin conocer el resto del código:

- **Tomar un *issue* etiquetado.** [good first issue](https://github.com/lambdaclass/stabileo/labels/good%20first%20issue) para un primer pull request,
  [help wanted](https://github.com/lambdaclass/stabileo/labels/help%20wanted) para los que piden un poco más de contexto.
- **Reproducir un paper en Stabileo Research.** Una carpeta en `research/` y una entrada en el
  catálogo, en un pull request: ver [research/CONTRIBUTING.md](research/CONTRIBUTING.md).
- **Revisar una traducción.** Si usás la interfaz en tu idioma y algo suena mal, avisanos; cada
  idioma está en [`web/src/lib/i18n/locales/`](web/src/lib/i18n/locales/).
- **Reportar lo que falla.** Un modelo que da un resultado raro, que se niega a calcular o que te
  confunde es el *issue* más útil. Adjuntá el link para compartir el modelo.

Todos los canales están reunidos en **[linktr.ee/stabileo](https://linktr.ee/stabileo)**:

| Canal | Idioma | Para qué |
|---|---|---|
| [Discord](https://discord.gg/Q53rp7FKXA) | Español · inglés | Charlar y participar del proyecto |
| [WhatsApp](https://wa.me/5491138563881) | Español · inglés | Contacto directo con el equipo |
| [X](https://x.com/Stabileoapp) | Inglés | Novedades y actualizaciones |
| [Instagram](https://www.instagram.com/stabileoapp/) | Español | Novedades de funciones |
| [LinkedIn](https://www.linkedin.com/company/stabileo) | Español | Novedades del proyecto |

**Código.** Los pull requests son bienvenidos. Para cambios grandes, abrí primero un *issue* para
discutir el enfoque. La [documentación técnica](docs/README.md) es el punto de partida, y
[CONTRIBUTING.md](CONTRIBUTING.md) dice qué corre la CI en cada tipo de cambio.

## Seguridad

Para reportar una vulnerabilidad, escribí a security@lambdaclass.com.

## Licencia

[AGPL-3.0](LICENSE). La biblioteca de Lean en [lean/](lean/) es MIT ([lean/LICENSE](lean/LICENSE)).

## Hecho por

Stabileo está respaldado por [Ergodic Group](https://ergodicgroup.com/) y lo desarrolla
[LambdaClass](https://lambdaclass.com), su brazo de desarrollo.

- **Bautista Chesta**: Ingeniero civil (FIUBA), UX/UI y gestión del proyecto
- **Diego Kingston**: Doctor en Ingeniería (UBA), integración producto–solver
- **Federico Carrone**: Fundador de [LambdaClass](https://lambdaclass.com), líder del solver

Con aportes de matemáticos, físicos, ingenieros en computación y científicos de la computación de
[LambdaClass](https://lambdaclass.com).
