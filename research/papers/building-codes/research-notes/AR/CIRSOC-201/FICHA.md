# Ficha: CIRSOC 201 (Argentina, hormigón) y su madre ACI 318

- **Edición que implementa Stabileo:** CIRSOC 201-2025 (julio 2025), en vigor desde el 22-ene-2026 (Res. 11/2026). Adopta ACI 318-19 con actualizaciones parciales de ACI 318-25 (lo dice su prefacio).
- **Edición anterior:** CIRSOC 201-2005, en vigor de 2013 (Res. SOP 247/2012) a enero de 2026. Adopta ACI 318-05 (no 318-02). **Está gratis en INTI**; el repo la lista como rechazada por "texto no aportado", lo cual ya no es cierto.
- **Sismo:** CIRSOC 201-2025 §18.1 y §21.2.4 mandan a INPRES-CIRSOC 103 Parte II "2026", de linaje neozelandés (NZS 3101), no al cap. 18 de ACI. En INTI hay una Parte II **edición abril 2021, "APROBADO"**; falta ver si es la que CIRSOC llama "2026". El repo dice que no existe edición 2021.
- **Madre:** ACI 318-19 (ACI 318-25 ya publicado). Hijas: SNI 2847:2019 (ACI 318M-14), NSR-10 Título C (318S-08), E.060, NCh 430 + DS 60, NSCP 2015, SBC 304.
- **Último control de vigencia:** 29-nov-2026.

## Fuentes

| Fuente | Tipo (peso) | Acceso | URL |
|---|---|---|---|
| CIRSOC 201-2025 | oficial (3) | gratis | icomunicacion.inti.gob.ar/2025/cirsoc/Reglamento_CIRSOC_201-25.pdf |
| CIRSOC 201-2005 | oficial (3) | gratis | inti.gob.ar/assets/uploads/files/cirsoc/vigencia-2013/area100/area100a/reglamento201completo.pdf |
| INPRES-CIRSOC 103 Parte II, abril 2021 | oficial (3) | gratis | inti.gob.ar/…/06_Area100_06-Reglamento-IC-103-Parte-II-2021_APROBADO.pdf |
| SNI 2847:2019 (ACI 318M-14 MOD) | legal derivada (2) | gratis | lmsspada.kemdiktisaintek.go.id (copia del ministerio) |
| S.K. Ghosh, cambios ACI 318-14 → 318-19 (ICC) | comentario (2) | gratis | iccsafe.org/wp-content/uploads/An-Overview-of-Changes-from-ACI-318-14-to-ACI-318-19.pdf |
| StructurePoint, impacto de ACI 318-19 | manual (2) | gratis | structurepoint.org/pdfs/StructurePoint_Software_Impact_of_changes_from_ACI_318-14_to_ACI-318-19.pdf |
| ACI 318-25, folleto del seminario | oficial cualitativo | gratis | concrete.org/Portals/0/Files/PDF/Seminar_318-25_ConcreteDesignStandard.pdf |
| ACI 318-19 | oficial (3) | pago; gratis vía ACI Faculty Network | concrete.org |

## Veredicto

CIRSOC es oficial y gratis, así que la mayoría de los valores ya tienen la fuente de mayor peso. Lo que falta para `checked` es una segunda y tercera fuente: ACI 318-19 (pedirla por el Faculty Network como docente de FIUBA) y SNI 2847 / NSR-10 Título C.

## Discrepancias y pendientes

- **El PDF de CIRSOC 201-2025 que sirve INTI hoy** (31,2 MB) tiene el mismo texto que el convertido en el repo (13,9 MB): comparados palabra por palabra el 29-nov, sólo cambia la hoja de firmas GEDO, que trae la copia del repo. No es una reedición.
- **Probable errata en §11.6.1** (E-01 de `_auditorias/2026-11/ERRATAS.md`): el umbral 0,04·φ·αc·λ·√f'c·Acv es ~12 veces menor que el de ACI 318-19 (0,5·φ·αc·λ, igual coeficiente en SI); el origen probable es la edición métrica ACI 318M-19, que terceros citan con el mismo 0,04. Stabileo aplica el texto oficial (más armadura, nunca menos). Se reporta al cerrar la auditoría.
- Corregido el 29-nov en `feat/code-sources-audit`: vigas ≤ 250 mm con Vu > φVc piden estribo mínimo; umbral de tabiques con αc; tope 1,4 al segundo orden; columna inestable sobre 0,75·Pc; √f'c ≤ 8,3 MPa en punzonado y cabezales; empalme a compresión 0,07·fy·db; gancho de estribo max(6db; 75 mm).
- Hallazgo descartado: βdns = 0,6 por defecto lo permite el comentario C 6.6.4.4.4.
- Pendientes: corte bidireccional (22.5.1.11, falta implementarlo); recubrimiento de columnas zunchadas (cuando se diseñen); los valores 2005 que no coinciden (β1 a 30 MPa, 25·db en losas, 1,33·dagg, s ≤ 400 mm, ldc 0,04, Branson, φ sísmico de 103-II) para cuando se habilite 2005.
- Auditoría completa: `_auditorias/2026-11/us-concrete/` (con las páginas 199 y 233 renderizadas).

## Correcciones del 29-nov (segunda tanda)

- Zunchos en espiral: recubrimiento 35/40 mm (Tabla 20.5.1.3.1 c); el diseño de columnas con zuncho lo verifica.
- 2005, leído en el texto oficial: losas con separación ≤ mín(2,5h; 25 db; 300) (7.6.5, 10.5.4), 2h en losas en dos direcciones (13.3.2), contracción ≤ mín(3h; 300) (7.12.2.2), cuantía 0,0018 hasta fy 420 y 0,0018·420/fy ≥ 0,0014 arriba (Tabla 7.12.2.1); separación libre con 1,33·dagg en capa, entre capas y en columnas (7.6.1–7.6.3).
- Quedan cerrados los nueve hallazgos inseguros de la auditoría (A23, C3, C15, H9, H4 en b10cf5c063; F5, B6, B7, F8 en 631f88306f).
- Sísmico de hormigón: 201-2025 §18.1 nombra la Parte II 2026 (no publicada); la Parte II 2005 vigente y la 2021 «APROBADO» se escribieron para 201-2005; se sigue con ACI 318-19 cap. 18 como sustituto rotulado (lineage.ts, METHOD.md).
