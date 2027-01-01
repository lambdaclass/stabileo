# Stabileo MCP Local (beta)

Análisis estructural para asistentes de IA, en tu computadora. Stabileo MCP Local le da a un asistente compatible con Model Context Protocol (Claude Desktop, Claude Code, Codex, Cursor y otros) las herramientas para armar modelos 3D de pórticos, reticulados, losas y muros y calcularlos con el motor de código abierto de [Stabileo](https://stabileo.com), que corre localmente como WebAssembly.

- Sin costo durante la beta, también para uso comercial. Código abierto bajo AGPL-3.0, como el resto de Stabileo.
- Sin cuenta de Stabileo, sin créditos y sin claves de ningún proveedor de IA.
- Sin telemetría: el servidor no abre ninguna conexión de red.
- Cada resultado indica si el motor demostró una cota de su error ("certificado") o no.
- El modelo se abre en la app web de Stabileo para seguir editándolo.

<!-- until-published -->
> Todavía no está en npm. Las condiciones de la versión publicada se van a informar antes del lanzamiento.
<!-- /until-published -->

Estado: beta. Antes de usar un resultado, leé [lo que no hace](docs/LIMITATIONS.md).

## Qué hace

| | |
|---|---|
| Armar | 13 generadores de Stabileo PRO (reticulados, galpones, pórticos planos y espaciales, emparrillados, bóvedas, cúpulas), modelos escritos barra por barra, losas y muros con aberturas y suelo elástico, o un archivo de Stabileo |
| Cambiar | Nudos, barras, secciones, articulaciones, barras que trabajan solo a tracción, apoyos, cargas nodales y en barras, asentamientos, casos de carga y combinaciones; diafragmas rígidos, peso propio y masa; deshacer |
| Calcular | Estático lineal (todos los casos y combinaciones), modal, pandeo lineal y P-Delta con un caso o una combinación nombrados, y espectro de respuesta con el espectro que des |
| Revisar | Los Diagnósticos de la app sobre el modelo; números de otro programa o de un cálculo a mano contrastados con el modelo |
| Intercambiar | Leer y escribir modelos de SAP2000, ETABS, STAAD.Pro, SAF e IFC; comparar un modelo de SAP2000 o ETABS con los resultados de ese programa; escribir un script de OpenSees que verifica los resultados con otro motor |
| Guardar | Paquetes reproducibles que se repiten bit a bit, memorias de cálculo en PDF, archivos .ded y un link que abre el modelo en Stabileo |

No verifica barras, uniones ni fundaciones por reglamento y no genera cargas de viento ni sismo. No ofrece materiales no lineales, construcción por etapas ni cargas móviles.

## Instalación

Claude Desktop: abrí el archivo `.mcpb` de la [última versión](https://github.com/lambdaclass/stabileo/releases?q=mcp). Trae todo lo que necesita.

Los demás asistentes necesitan Node.js 20 o posterior ([nodejs.org](https://nodejs.org)) y una línea:

```bash
claude mcp add --scope user stabileo -- npx -y @stabileo/mcp   # Claude Code
codex mcp add stabileo -- npx -y @stabileo/mcp                 # Codex
```

Cursor, VS Code, Gemini CLI y cualquier otro cliente, la actualización y la desinstalación: [docs/INSTALL.md](docs/INSTALL.md) (en inglés).

Para comprobar una instalación:

```bash
npx -y @stabileo/mcp --doctor
```

## Archivos

El servidor lee y escribe en una sola carpeta: `Stabileo MCP` en Documentos, o la que indique `STABILEO_MCP_DIR`. Nunca lee ni escribe fuera de ella y no reemplaza un archivo salvo que se le pida.

## Documentación

[Instalación](docs/INSTALL.md) · [Herramientas](docs/TOOLS.md) · [Limitaciones de ingeniería](docs/LIMITATIONS.md) · [Privacidad](docs/PRIVACY.md) · [Seguridad](docs/SECURITY.md) · [Arquitectura](docs/ARCHITECTURE.md) · [Compatibilidad](docs/COMPATIBILITY.md) · [Cambios](docs/CHANGELOG.md)

## Licencia

GNU Affero General Public License v3.0. Los paquetes de terceros incluidos y sus licencias están en `THIRD_PARTY_NOTICES.md` dentro del paquete.
