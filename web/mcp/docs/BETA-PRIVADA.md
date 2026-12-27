# Stabileo MCP Local: guía de la beta privada

Esta guía es para ingenieros que prueban Stabileo MCP Local antes de su publicación. No hace falta saber programar ni abrir una terminal si usás Claude Desktop.

## Qué es

Una extensión que le da a tu asistente de IA (Claude Desktop, por ejemplo) el motor de cálculo de Stabileo. Le pedís en lenguaje común que modele una estructura, la calcule o revise un resultado, y el cálculo se hace en tu computadora con el mismo motor de la app de Stabileo. Al final te da un enlace para abrir el modelo en stabileo.com y seguir editándolo.

Stabileo MCP se mantendrá gratuito para los ingenieros y las empresas que nos ayuden a testearlo, también para uso comercial. No pide cuenta de Stabileo, créditos ni claves de IA, y no envía datos a Stabileo.

## Antes de empezar

- Una computadora con macOS, Windows o Linux.
- Claude Desktop instalado y con tu cuenta iniciada (claude.ai/download). La extensión trae lo que necesita para funcionar; no hay que instalar nada más.
- El archivo de la extensión que te mandamos: `stabileo-mcp-0.4.0-beta.7.mcpb`.

Si querés comprobar que el archivo es el que publicamos, su huella SHA-256 está en el mensaje que lo acompaña. En macOS: abrí Terminal y escribí `shasum -a 256 ` seguido del archivo arrastrado a la ventana. En Windows: PowerShell, `Get-FileHash` y el archivo. Los dos números tienen que coincidir.

## Instalar

1. Hacé doble clic en `stabileo-mcp-0.3.0-beta.6.mcpb`. Si no se abre con Claude Desktop, abrí Claude Desktop, andá a Configuración › Extensiones y arrastrá el archivo a esa ventana.
2. Claude Desktop (Settings › Extensions, Configuración › Extensiones si lo tenés en español) muestra lo que pide la extensión:
   - la carpeta donde guarda modelos, informes y archivos de reproducibilidad (por defecto, `Stabileo MCP` dentro de Documentos);
   - el idioma de los mensajes de la app: vacío toma el de tu computadora; `es`, `en` o `pt` lo fijan.
3. Aceptá. La extensión aparece como "Stabileo MCP Local (beta)" y activada.
4. En Configuración › Extensiones › Stabileo MCP Local (beta) › Permisos de herramientas, Claude Desktop pone todas en "Pedir aprobación". Para no aprobar cada paso, poné todas en "Permitir siempre" menos "Delete a model": la extensión solo lee y escribe en su carpeta, nunca reemplaza un archivo sin que se lo pidas y no se conecta a internet. Si preferís, aprobá cada una la primera vez que aparezca con "Permitir siempre".
5. Abrí un chat nuevo, fijate con el botón + que la extensión esté activada, y escribí: "Con Stabileo, modelá una viga simplemente apoyada de 6 m, IPE 300, con 12 kN/m, y decime el momento máximo y la flecha."

Si responde con el momento (54 kN·m por la carga, algo más si suma el peso propio de la viga, que incluye salvo que le digas lo contrario) y la flecha (12,1 mm sin peso propio), y debajo aparece el visor con las figuras (estructura, reacciones, M, V, N, deformada y 3D), está funcionando.

## Usar

- Pedí las cosas como se las pedirías a un colega: "un pórtico de dos aguas de 20 m de luz", "agregá viento lateral de 0,8 kN/m en la columna izquierda", "compará con HEB 200".
- Para dimensionar: "dame la envolvente de momentos de las vigas con la combinación que manda", "¿cuánto vale el momento a 2 m del apoyo?", "¿qué L/δ tiene la viga?". Las cargas puntuales sobre una barra no necesitan agregar un nudo.
- Para revisar un número que sacaste a mano o con otro programa: "verificá que la reacción en el apoyo izquierdo es 36 kN". La respuesta dice si coincide, con qué tolerancia y si el motor demostró una cota de error para ese número.
- Debajo de cada respuesta, el visor muestra las mismas figuras que exporta Stabileo: cargas y reacciones con sus valores, M, V y N con sus máximos, la deformada con la flecha en el tramo, y los modos de vibración y de pandeo. La pestaña 3D deja girar el modelo.
- Para seguir en la app: "dame el enlace para abrirlo en Stabileo". El enlace abre el modelo en Stabileo PRO; para editarlo y calcularlo ahí, la app te pide una cuenta gratuita de Stabileo (entrás con Google). La extensión en sí no pide cuenta.
- Para guardar: "guardá el modelo como galpón.ded" o "hacé un informe en PDF". Los archivos quedan en la carpeta que elegiste.

Los modelos de una conversación viven en la memoria de la extensión mientras Claude Desktop está abierto. Al cerrar Claude Desktop, o al reiniciar, actualizar o desinstalar la extensión, se pierden: no vuelven en la sesión siguiente. Antes, pedí que guarde cada modelo que quieras conservar ("guardá el modelo como galpón.ded"); para retomarlo otro día, "abrí galpón.ded". Un archivo que se llegó a escribir queda escrito aunque canceles la operación que lo escribía; si reemplazaba otro, el contenido anterior no vuelve.

## Actualizar

Cuando te mandemos una versión nueva, hacé doble clic en el archivo `.mcpb` nuevo: reemplaza al anterior. Tu carpeta y tus archivos no se tocan. Cerrá y volvé a abrir Claude Desktop para que todas las conversaciones usen la versión nueva.

Para saber qué versión tenés: Configuración › Extensiones › Stabileo MCP Local.

## Desinstalar

Configuración › Extensiones › Stabileo MCP Local (beta) › Desinstalar (Uninstall). La carpeta con tus modelos e informes queda; borrala a mano si ya no la querés.

## Si algo falla

| Lo que pasa | Qué hacer |
|---|---|
| El asistente no menciona Stabileo ni usa sus herramientas | Revisá que la extensión esté activada en Configuración › Extensiones. Cerrá y volvé a abrir Claude Desktop. Pedí explícitamente "con Stabileo". |
| Un cálculo tarda mucho | Los modelos de más de unas mil barras tardan decenas de segundos en modal o pandeo. Detené la respuesta en Claude Desktop: el cálculo se cancela y los modelos de la sesión se conservan. A los diez minutos se detiene solo. |
| La respuesta dice que "la sesión necesita recuperación" | El proceso de cálculo anterior todavía no terminó y ningún otro puede tocar la sesión mientras tanto. Esperá unos segundos y volvé a pedirlo. Si sigue, cerrá y abrí Claude Desktop. |
| La respuesta trae un aviso sobre una operación anterior (`supervisor_notices`) | Dice qué hizo de verdad una operación que cancelaste o que se detuvo: si se llegó a confirmar, si no tuvo efecto, o qué archivos creó o reemplazó. Nada se deshace en silencio y un archivo reemplazado no recupera su contenido anterior. |
| Aparece una carpeta `recovered-<fecha>` | Después de una falla, la sesión no se pudo reponer con certeza y cada modelo quedó guardado ahí. Pedí "abrí recovered-…/m1-revision-3.ded" para seguir; la respuesta indicó cuál de ellos podía ser un modelo borrado o un cambio que no se confirmó. |
| Claude Desktop dice que la extensión se detuvo | Desactivala y volvé a activarla en Configuración › Extensiones, o reiniciá Claude Desktop. Si vuelve a pasar con el mismo modelo, guardalo y mandanos el archivo. |
| "… está fuera de la carpeta" | La extensión solo lee y escribe en la carpeta que elegiste. Mové el archivo ahí, o cambiá la carpeta en Configuración › Extensiones › Stabileo MCP Local. |
| "… ya existe" | Pedí otro nombre, o pedí explícitamente que lo reemplace. |
| Un resultado dice "sin equilibrio" o "no converge" | El modelo tiene barras que solo trabajan a tracción o compresión y la iteración no llegó a una solución. Ese resultado no es válido: revisá apoyos y cargas, o cambiá esas barras a comunes. |
| Un número no coincide con tu cálculo | Pedí "verificá" con tu valor. La respuesta muestra la diferencia, la convención de signos y la cota de error. Si seguís viendo una diferencia que no se explica, mandanos el modelo. |

Para empezar de cero: desinstalá la extensión, cerrá Claude Desktop, instalá de nuevo el archivo `.mcpb`. Tus archivos en la carpeta no se borran.

## Diez pedidos para probar

Copialos en un chat nuevo. Los valores esperados salen de recorrer cada pedido con las herramientas, sin asistente (`mcp/eval/beta-ten-walk.mjs`); un asistente real puede tomar otro camino y redondear distinto.

| # | Pedido | Qué tenés que ver |
|---|---|---|
| 1 | Con Stabileo, modelá una viga simplemente apoyada de 6 m, IPE 300, con 12 kN/m hacia abajo y sin peso propio. Momento máximo, flecha y el enlace para abrirla. | 54 kN·m, 12,1 mm, un enlace a stabileo.com/app |
| 2 | Pórtico de 8 m de luz y 4 m de altura, columnas HEB 200 empotradas, viga IPE 330. Permanente 15 kN/m, sobrecarga 10 kN/m, viento 5 kN/m horizontal en la columna izquierda. Combiná 1.2D+1.6L y 1.2D+0.5L+1.6W y verificá el equilibrio horizontal con viento. | El caso D lleva el peso propio (128,8 kN de reacción vertical); con viento, ΣRx = −32 kN, verificado |
| 3 | Generá un galpón de 20 m de luz, 30 m de largo y 6 m de altura libre, con 0,3 kN/m² de permanente y 0,5 kN/m² de sobrecarga en la cubierta. Combiná 1.2D+1.6L, dame los esfuerzos que gobiernan, el primer factor de pandeo y un informe PDF. | Esfuerzos con barra y unidad, el primer factor de pandeo con lo que certifica (si es menor que 1, la estructura no resiste esa combinación y la respuesta tiene que decirlo), el PDF en tu carpeta |
| 4 | Otro programa me dio para la viga del punto 1: reacción izquierda −36 kN, momento 54 kN·m, flecha 12,1 cm. Verificá cada número. | −36: signo opuesto (convención); 54: coincide; 12,1 cm: no coincide (son 12,1 mm) |
| 5 | Abrí pro-diaphragm.ded (te lo mandamos) y calculá los desplazamientos con viento. | Lo calcula como Stabileo PRO: los nudos del techo se mueven juntos, como una placa rígida en su plano |
| 6 | Columna HEB 200 de 5 m articulada arriba y abajo con 300 kN. Compará el factor de pandeo con Euler a mano y corré P-Delta. | Factor 5,27 (Euler sobre el eje débil); P-Delta converge y dice si su estabilidad está demostrada |
| 7 | Edificio de dos pisos, 6 × 5 m, 3,5 m por piso. Primeros modos y la masa que mueve cada uno. | Primer modo cerca de 3,6 Hz en y, segundo cerca de 4,7 Hz en x, con su participación de masa |
| 8 | Viga simplemente apoyada de 7 m con 15 kN/m: compará IPE 300, 330 y 360 por flecha contra L/300. | IPE 300 no pasa (28,8 mm contra 23,3 mm con su peso propio); la más liviana que pasa es la IPE 330 |
| 9 | Guardá un paquete de reproducibilidad, reproducilo y explicame qué prueba cada huella. | Reproducido bit a bit; aclara que modal, pandeo y P-Delta no entran en las huellas |
| 10 | Hacé que las diagonales del reticulado trabajen solo a tracción, agregá un caso "d", cargá 2 t en un nudo del caso D y calculá. | Rechaza "D" por ambiguo (nombre de un caso, tipo de otro) y pide el id; 2 t = 19,61 kN; dice si las diagonales convergieron |

## Verificar el paquete

1. Compará la huella SHA-256 del archivo con la de `SHA256SUMS`, que te mandamos con el paquete (cómo hacerlo, arriba en "Antes de empezar").
2. Después de instalar, pedile al asistente: "¿qué versión de Stabileo MCP y del motor estás usando?". Si no lo sabe, en Configuración › Extensiones › Stabileo MCP Local (beta) figura la versión: tiene que ser 0.4.0-beta.7.

## Limitaciones que conviene saber

- Analiza pórticos y reticulados en 3D (barras). No analiza placas ni láminas, y no verifica secciones contra un reglamento.
- Un proyecto hecho en Stabileo PRO con diafragmas, conectores, su propia regla de peso propio o casos espectrales con un espectro propio se calcula como en PRO. Si el espectro es el de un reglamento, esos casos quedan afuera, solo si lo aceptás, y cada respuesta lo dice. Un proyecto con apoyos en ejes locales o con placas no se calcula.
- Cada número dice si el motor demostró una cota de su error; un número sin certificado está calculado, pero no demostrado.
- Detalle completo: `docs/LIMITATIONS.md` y `docs/TRUST.md`.

## Qué cambia respecto de las betas anteriores

La beta.6 es la beta.5 con dos correcciones en las respuestas (P-Delta ya no dice que convergió cuando no hay solución de segundo orden; las instrucciones al asistente dicen qué deja una caída) y un control más estricto de los archivos que se entregan. La beta.5 corrigió la beta.4: al arrancar, la beta.4 podía borrar carpetas de otros programas en la carpeta temporal del sistema si su nombre empezaba igual. La beta.5 no borra nada al arrancar y, al cerrar, solo borra su propia carpeta de estado después de comprobar que es la que creó. No instales ni uses la beta.4.

Desde la beta.4 la herramienta tiene un supervisor: un cálculo largo se puede cancelar sin perder la sesión, si el proceso de cálculo se cae la sesión vuelve sola, y cada operación interrumpida dice qué hizo realmente. Para eso, mientras dura la sesión, los modelos se guardan en una carpeta temporal (ver "Qué datos van a cada lado"). La beta.3 (`stabileo-mcp-0.3.0-beta.3.mcpb`) queda solo como referencia para diagnóstico: no la instales junto con la beta.6.

## Qué datos van a cada lado

- **Stabileo**: no recibe nada. La extensión no se conecta a internet; el enlace para abrir el modelo lleva el modelo dentro del propio enlace y solo se usa si lo abrís.
- **El proveedor de tu asistente** (Anthropic, si usás Claude): recibe la conversación, como en cualquier chat, incluidos los datos del modelo y los resultados que la extensión le devuelve al asistente.
- **Tu computadora**: los modelos de la sesión, en memoria y en una carpeta temporal propia (`stabileo-mcp-state-…`, dentro de la carpeta temporal del sistema) que permite recuperar los modelos si el cálculo se detiene mientras la sesión sigue abierta. Al cerrar la sesión normalmente se borra; si el asistente o la extensión se cierran de golpe, queda con los modelos de esa sesión hasta que la borres o el sistema limpie su carpeta temporal, y la sesión siguiente no la usa; y los archivos que pidas guardar en tu carpeta. El detalle está en la política de privacidad (`docs/PRIVACY.md`).

## Cómo mandarnos lo que encuentres

Al final de la prueba te pedimos un formulario corto: si pudiste instalar, si llegaste a un primer cálculo, cuánto tardaste, qué te resultó confuso. Si algo falla en el medio, mandanos:

1. qué le pediste al asistente (el texto);
2. qué respondió (captura o texto);
3. si podés, el modelo guardado (`.ded`) o el archivo de reproducibilidad ("exportá un bundle de reproducibilidad").

Nada de esto se envía solo: lo mandás vos, por el canal que te indicamos al invitarte.
