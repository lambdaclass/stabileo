# Ficha: acero, CIRSOC 301-2018 (y AISC 360 / EN 1993 como madres)

- **Vigencia:** CIRSOC 301-2018 en vigor por Res. MOP 112/2023. `docs/codes/CIRSOC/SOURCES.md` todavía lo llama "fuera de alcance": registrar la resolución.
- **Madre:** ANSI/AISC 360-10 (lo dice el prefacio), con reglas que conserva de AISC LRFD 1999 (CIRSOC 301-2005).
- **AISC 360-22, 341-22, 358-22:** gratis en aisc.org (devolvió 403 a la auditoría; se leyó 360-16 de una copia universitaria).
- **EN 1993:** primera generación en Public.Resource.Org; anexo alemán en el boletín de Baja Sajonia (γM1 = 1,1).
- **Último control de vigencia:** 29-nov-2026.

## Fuentes

| Fuente | Tipo (peso) | Acceso |
|---|---|---|
| CIRSOC 301-2018, INTI (archivo actual distinto del convertido, mismos números página por página; tablas B.4.1a/b y p. 140 son imágenes, renderizadas) | oficial (3) | gratis |
| Ejemplos INTI-CIRSOC (F-24 con Fy = 235) | comentario oficial (2) | gratis |
| AISC 360-16 (copia universitaria) | copia fiel (2) | gratis |
| EN 1993-1-1 y anexo alemán | legal / oficial | gratis |

## Veredicto

Los valores propios de CIRSOC coinciden con el texto oficial pero no llegan a peso 6 porque AISC los cambió después de 2010: la madre no los confirma. Falta leer AISC 360-22.

## Discrepancias y pendientes

- Corregido el 29-nov: aplastamiento de bulones con desgarro (J.3.10) en las tipologías; agujero M24 = 27 mm; placa base sin A2 toma √(A2/A1) = 1 (tomaba 2); área de corte de tubos h − 3t (AISC) y A·h/(b+h) (EN).
- Pendientes:
  - arrancamiento de anclajes con hef = 300 mm por defecto, sin factores de borde ni fisuración (+84 % contra un anclaje típico de 200 mm);
  - columna en uniones de momento: falta aplastamiento y pandeo del alma (J.10.3, J.10.5) y la mitad de J.10.1 cerca del extremo;
  - rotura en sección neta en las rutas AISC y EC3;
  - temperatura crítica de incendio (no usa la ec. 4.22 de EN 1993-1-2, hasta 9 °C del lado inseguro);
  - esbelteces kL/r ≤ 200 y L/r ≤ 300;
  - cinco filas de la Tabla B.4.1 (casos 11, 17, 19, 21, 22; el 22 inseguro; hoy sólo se lee el 14);
  - F-24: el repo usa Fy = 240 y los ejemplos de INTI 235 (la norma IRAM es paga);
  - el mapa de cláusulas y el archivo de capacidades describen el checker viejo.
- **Erratas para avisar a INTI-CIRSOC** (E-02 y E-03 de `_auditorias/2026-11/ERRATAS.md`): F.5.3 salta en Lr (forma continua: Fyf − Fr·(…), como F5-3 de AISC 360-16; el ejemplo 14 de INTI usa la impresa) y dos FL para alas laminadas (0,7 Fy en la Tabla B.4.1b, Fyf − 69 en F.2/F.3). Se reportan al cerrar la auditoría.
- Auditoría completa: `_auditorias/2026-11/steel/`.
