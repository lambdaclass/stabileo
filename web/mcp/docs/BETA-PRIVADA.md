# Stabileo MCP Local: guía de la beta privada

Esta guía es para ingenieros que prueban Stabileo MCP Local antes de su publicación. No hace falta saber programar ni abrir una terminal si usás Claude Desktop.

## Qué es

Una extensión que le da a tu asistente de IA (Claude Desktop, por ejemplo) el motor de cálculo de Stabileo. Le pedís en lenguaje común que modele una estructura, la calcule o revise un resultado, y el cálculo se hace en tu computadora con el mismo motor de la app de Stabileo. Al final te da un enlace para abrir el modelo en stabileo.com y seguir editándolo.

Durante la beta no tiene costo, tampoco para uso comercial. Las condiciones de la versión publicada se van a informar antes del lanzamiento. No pide cuenta de Stabileo, créditos ni claves de IA, y no envía datos a Stabileo.

## Antes de empezar

- Una computadora con macOS, Windows o Linux.
- Claude Desktop instalado y con tu cuenta iniciada (claude.ai/download). La extensión trae lo que necesita para funcionar; no hay que instalar nada más.
- El archivo de la extensión que te mandamos: `stabileo-mcp-0.3.0-beta.3.mcpb`.

Si querés comprobar que el archivo es el que publicamos, su huella SHA-256 está en el mensaje que lo acompaña. En macOS: abrí Terminal y escribí `shasum -a 256 ` seguido del archivo arrastrado a la ventana. En Windows: PowerShell, `Get-FileHash` y el archivo. Los dos números tienen que coincidir.

## Instalar

1. Hacé doble clic en `stabileo-mcp-0.3.0-beta.3.mcpb`. Si no se abre con Claude Desktop, abrí Claude Desktop, andá a Configuración › Extensiones y arrastrá el archivo a esa ventana.
2. Claude Desktop (Settings › Extensions, Configuración › Extensiones si lo tenés en español) muestra lo que pide la extensión:
   - la carpeta donde guarda modelos, informes y archivos de reproducibilidad (por defecto, `Stabileo MCP` dentro de Documentos);
   - el idioma de los mensajes de la app (`es` para español).
3. Aceptá. La extensión aparece como "Stabileo MCP Local (beta)" y activada.
4. Abrí un chat nuevo y escribí: "Con Stabileo, modelá una viga simplemente apoyada de 6 m, IPE 300, con 12 kN/m, y decime el momento máximo y la flecha."

Si responde con el momento (54 kN·m por la carga, algo más si suma el peso propio de la viga, que incluye salvo que le digas lo contrario), la flecha y un enlace para abrir el modelo, está funcionando.

## Usar

- Pedí las cosas como se las pedirías a un colega: "un pórtico de dos aguas de 20 m de luz", "agregá viento lateral de 0,8 kN/m en la columna izquierda", "compará con HEB 200".
- Para revisar un número que sacaste a mano o con otro programa: "verificá que la reacción en el apoyo izquierdo es 36 kN". La respuesta dice si coincide, con qué tolerancia y si el motor demostró una cota de error para ese número.
- Para seguir en la app: "dame el enlace para abrirlo en Stabileo".
- Para guardar: "guardá el modelo como galpón.ded" o "hacé un informe en PDF". Los archivos quedan en la carpeta que elegiste.

Los modelos de una conversación viven en la memoria de la extensión mientras Claude Desktop está abierto. Si querés conservarlos, pedí que los guarde en un archivo; para retomarlos otro día, "abrí galpón.ded".

## Actualizar

Cuando te mandemos una versión nueva, hacé doble clic en el archivo `.mcpb` nuevo: reemplaza al anterior. Tu carpeta y tus archivos no se tocan. Cerrá y volvé a abrir Claude Desktop para que todas las conversaciones usen la versión nueva.

Para saber qué versión tenés: Configuración › Extensiones › Stabileo MCP Local.

## Desinstalar

Configuración › Extensiones › Stabileo MCP Local (beta) › Desinstalar (Uninstall). La carpeta con tus modelos e informes queda; borrala a mano si ya no la querés.

## Si algo falla

| Lo que pasa | Qué hacer |
|---|---|
| El asistente no menciona Stabileo ni usa sus herramientas | Revisá que la extensión esté activada en Configuración › Extensiones. Cerrá y volvé a abrir Claude Desktop. Pedí explícitamente "con Stabileo". |
| Un cálculo tarda mucho | Los modelos de más de unas mil barras tardan decenas de segundos en modal o pandeo. Si pasan más de dos minutos, cerrá y volvé a abrir Claude Desktop (los modelos que no guardaste en un archivo se pierden). |
| Claude Desktop dice que la extensión se detuvo | Desactivala y volvé a activarla en Configuración › Extensiones, o reiniciá Claude Desktop. Si vuelve a pasar con el mismo modelo, guardalo y mandanos el archivo. |
| "… está fuera de la carpeta" | La extensión solo lee y escribe en la carpeta que elegiste. Mové el archivo ahí, o cambiá la carpeta en Configuración › Extensiones › Stabileo MCP Local. |
| "… ya existe" | Pedí otro nombre, o pedí explícitamente que lo reemplace. |
| Un resultado dice "sin equilibrio" o "no converge" | El modelo tiene barras que solo trabajan a tracción o compresión y la iteración no llegó a una solución. Ese resultado no es válido: revisá apoyos y cargas, o cambiá esas barras a comunes. |
| Un número no coincide con tu cálculo | Pedí "verificá" con tu valor. La respuesta muestra la diferencia, la convención de signos y la cota de error. Si seguís viendo una diferencia que no se explica, mandanos el modelo. |

Para empezar de cero: desinstalá la extensión, cerrá Claude Desktop, instalá de nuevo el archivo `.mcpb`. Tus archivos en la carpeta no se borran.

## Qué datos van a cada lado

- **Stabileo**: no recibe nada. La extensión no se conecta a internet; el enlace para abrir el modelo lleva el modelo dentro del propio enlace y solo se usa si lo abrís.
- **El proveedor de tu asistente** (Anthropic, si usás Claude): recibe la conversación, como en cualquier chat, incluidos los datos del modelo y los resultados que la extensión le devuelve al asistente.
- **Tu computadora**: los modelos en memoria mientras dura la sesión, y los archivos que pidas guardar en tu carpeta.

## Cómo mandarnos lo que encuentres

Al final de la prueba te pedimos un formulario corto: si pudiste instalar, si llegaste a un primer cálculo, cuánto tardaste, qué te resultó confuso. Si algo falla en el medio, mandanos:

1. qué le pediste al asistente (el texto);
2. qué respondió (captura o texto);
3. si podés, el modelo guardado (`.ded`) o el archivo de reproducibilidad ("exportá un bundle de reproducibilidad").

Nada de esto se envía solo: lo mandás vos, por el canal que te indicamos al invitarte.
