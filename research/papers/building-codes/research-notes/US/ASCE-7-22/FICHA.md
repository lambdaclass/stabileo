# Ficha: ASCE/SEI 7-22 (EE.UU., cargas)

- **Edición vigente:** ASCE/SEI 7-22 (dic-2021) + Suplemento 1 (mar-2023, normas referenciadas) + Suplemento 2 (may-2023, cap. 5 inundación reescrito).
- **Instrumento:** la IBC 2024 / IRC 2024 la referencia; cada estado la adopta. IBC 2018 y 2021 → ASCE 7-16.
- **Próxima:** ASCE 7-28, en desarrollo.
- **Madre de:** CIRSOC 101/102/104 (AR), SNI 1726/1727 (ID, desde 7-16), NSCP (PH), BCP 2021 (PK, vía IBC 2021), SBC 301 (SA, 7-10), NSR-10 Título B viento (CO, 7-05), NCh 432:2025 (CL, 7-22). El sismo viene de NEHRP (FEMA P-2082).
- **Último control de vigencia:** 29-nov-2026.

## Fuentes

| Fuente | Tipo (peso) | Acceso | URL |
|---|---|---|---|
| ASCE/SEI 7-22 | oficial (3) | paga, sin leer | https://www.asce.org/publications-and-news/codes-and-standards/asce-sei-7-22 |
| ASCE Hazard Tool | oficial (3) | gratis | https://asce7hazardtool.online |
| ICC, Demystifying Loads 2024 IBC/ASCE 7-22, partes 1 y 2 | comentario oficial (2) | gratis | iccsafe.org/wp-content/uploads/DemystifyingLoads_24IBC_ASCE7-22_EC-85122-Part1.pdf (y Part2) |
| FEMA P-2082-1 (NEHRP 2020) | comentario oficial federal (2) | gratis (vía archive.org; fema.gov da 403) | fema.gov/sites/default/files/2020-10/fema_2020-nehrp-provisions_part-1-and-part-2.pdf |
| Código de Seattle 2021, cap. 16 | legal (2) | gratis | seattle.gov/documents/Departments/SDCI/Codes/SeattleBuildingCode/2021SBCChapter16.pdf |
| Código de NYC 2022, cap. 16 | legal (2) | gratis | nyc.gov/assets/buildings/codes-pdf/cons_codes_2022/2022BC_Chapter16_StructuralDesignWBwm.pdf |
| SNI 1726:2019 (transcribe 7-16 cap. 11–12) | legal derivada (2) | gratis | tekonsipil.sv.ugm.ac.id/…/SNI-1726-2019-….pdf |
| Copias de terceros (StructSuite, harth.build, CBS2, Eng-Tips, Scribd SBC/NSCP) | tercero (1) | gratis | ver `_auditorias/2026-11/us-loads/COVERAGE-RELATIONS-SOURCES.md` |
| dokumen.pub (copia de 7-22) | tercero | caído el 29-nov | del relevamiento del 28-nov |

## Veredicto

Paga. Verificable en gran parte sin comprarla. Para pasar a `checked` los 48 valores que hoy pesan menos de 6 alcanza con leer una vez el texto de 7-22, o la tabla 1607.1 y §1605 de la IBC 2024, o SNI 1727:2020 / SBC 301 para los capítulos 2–4 y 26–27.

## Discrepancias y pendientes

- Hallazgos corregidos el 29-nov en `feat/code-sources-audit`: mínimo de viento sobre la cubierta, nieve en W según 7-22, Ct por defecto 1,2, ρ = 1,3 en SDC D–F, dos citas.
- Pendientes:
  - el tope de §4.7.6 para losas en una dirección;
  - los rangos de Ct de la figura 7.4-1 (una sola fuente);
  - la nieve de servicio 0,7 S;
  - las reuniones de más de 100 psf;
  - las citas de ecuaciones del cap. 12.8 (probablemente corridas en uno).
- Los módulos ASCE reusan código de CIRSOC (KLL, Cp de viento, curvas Cs): un cambio en CIRSOC cambia ASCE sin aviso.
- Auditoría completa: `_auditorias/2026-11/us-loads/`.
