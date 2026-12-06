# Ficha: cargas CIRSOC (101, 102, 104) e INPRES-CIRSOC 103 Parte I

- **Vigencia:** CIRSOC 101 y 102 edición 2025 desde el 22-ene-2026 (Res. 11/2026); CIRSOC 104-2005 desde el 1-ene-2013 (Res. 247/2012, BO 04-07-2012); INPRES-CIRSOC 103-I 2018 por Res. 30/2019 (BO 28-06-2019; falta confirmar la fecha de entrada en vigor).
- **Ediciones 2005 de 101 y 102:** gratis en INTI (reglamento, comentarios y guía de uso del 102). El registro las daba como "texto no aportado".
- **Madres:** 101 → ASCE 7-10/7-16; 102 → ASCE 7-16/7-22; 104 → ASCE 7-98/02; 103-I → UBC-97 + ASCE 7 + ENV 1998.
- **Último control de vigencia:** 29-nov-2026.

## Fuentes

| Fuente | Tipo (peso) | Acceso |
|---|---|---|
| Textos INTI de 101-2025, 102-2025, 104-2005 (idénticos byte a byte al repo) | oficial (3) | gratis |
| Anexos de la Res. 11/2026 (espejo Infoleg del BO) | legal (2) | gratis |
| 103-I: el archivo que sirve INTI hoy es otro (ecuaciones de pp. 49–50 retipeadas), valores iguales; copia IISEE | oficial (3) + legal | gratis |
| Comentarios oficiales con ejemplos (104, 103-I) | comentario oficial (2) | gratis |
| Material público de ASCE 7 (ICC, FEMA) | comentario (2) | gratis |

## Veredicto

Todo oficial y gratis. Lo que no llega a `checked` (71 filas con peso 5) es por falta de una tercera fuente pública, no por dudas.

## Discrepancias y pendientes

- Corregido el 29-nov: viento sin V por defecto (era 45 m/s, el de Buenos Aires en 2005; 2025 da 55,1 en categoría II) y exposición C por defecto; franja de 0,40 kN/m² en cubierta del viento mínimo; tabiques por debajo de 0,75 se elevan al mínimo; reuniones públicas > 5 kN/m² pasan a §4.7.3; estado legal del 104.
- Corregido el 29-nov (segunda tanda): la Tabla 2.5 lee la regularidad en planta (torsión, esquinas entrantes 4b, ortogonalidad 3b) y en altura (rigidez, piso débil 5b, masas, geometría); sin dato en altura se supone regular y se avisa; masas calculadas que saltan 30 % entre niveles se avisan. Ao con torsión media en zonas 0–2 ya no se bloquea (la tabla lo admite).
- Pendientes:
  - combinaciones con hielo (§2.3.3) y eventos extraordinarios (§2.4.2): desde el 29-nov el plan avisa cuando el modelo tiene casos I o A y cita las cláusulas; generarlas requiere cargas de hielo (104) y Ak;
  - páginas 68, 73 y 75 del PDF de 101-2025 que la conversión perdió (mampostería, ladrillos, madera, morteros);
  - el comentario de `dead-loads.ts` que dice que el reglamento no trae mampostería es falso;
  - la Excepción 2 difiere entre 101 (pf) y 102 (pf o ps); el ejemplo 3 de la lluvia sobre nieve contradice el cap. 10.
- Inconsistencia interna de 101-2025 sobre tabiques (§3.1.4 con 4 kN/m², §4.3.2 con 0,75 y 3,85, comentario con 1 y 0,5): E-04 de `_auditorias/2026-11/ERRATAS.md`. Desde el 29-nov los tabiques conocidos cargados como permanentes cuentan para el mínimo de §4.3.2 (a2ae5d0b41); TBDY avisa cuando la fila del Tablo 4.3 sale del destino.
- Auditoría completa: `_auditorias/2026-11/cirsoc-loads/`.
