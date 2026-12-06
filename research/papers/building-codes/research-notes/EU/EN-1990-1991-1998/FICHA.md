# Ficha: Eurocódigos de acciones, EN 1990 / EN 1991 / EN 1998 (valores recomendados)

- **Ediciones que usa Stabileo:** EN 1990:2002+A1:2005; EN 1991-1-1:2002; EN 1991-1-3:2003 (+AC:2009, +A1:2015); EN 1991-1-4:2005+A1:2010; EN 1998-1:2004 (+A1:2013).
- **Segunda generación publicada:** EN 1990:2023; EN 1991-1-1, 1-3, 1-4:2025; EN 1998-1-1:2024. La primera se retira el 30-mar-2028.
- **Cambios conocidos de la segunda generación:**
  - oficinas Qk 4,5 → 3,0 kN/m²;
  - tabiques 0,5 → 0,4 kN/m²;
  - factores de cambio climático en nieve y viento;
  - sismo definido por Sα y Sβ.
- **Mecanismo:** cada país fija los NDP en su anexo nacional. Un perfil = EN + valores recomendados, o EN + un anexo.
- **Fuera de la UE:** Singapur y Malasia adoptan EN con anexo propio. El espectro de la TBDY 2018 sigue ASCE/NEHRP, no EC8.
- **Último control de vigencia:** 29-nov-2026.

## Fuentes

| Fuente | Tipo (peso) | Acceso | URL |
|---|---|---|---|
| Copias Public.Resource.Org de EN 1990, 1991-1-1, 1-3, 1-4 | legal (2) | gratis | law.resource.org/pub/eu/eurocode.html; phd.eng.br/wp-content/uploads/2015/12/en.1991.1.1.2002.pdf …; structuraldynamics.ulb.be/DOS/en.1991.1.4.2005.pdf |
| EN 1990, EN 1998-1 con encabezado CEN | copia fiel (2) | gratis | phatcore.github.io/…/EN1990_E_2002.pdf; structuraldynamics.ulb.be/DOS/Eurocode8.pdf |
| Anexo danés DS/EN 1991-1-1 DK NA:2013 y 1-3 DK NA:2015 | oficial (3) | gratis | ds.dk/media/mv5dsp34/…; bygningsreglementet.dk/media/zs3lu0qv/… |
| Anexos alemanes DIN EN 1991-1-3/NA y 1-4/NA (Nds. MBl. 37 b/2012) | oficial (3) | gratis | niedersachsen.de/download/80801/… |
| JRC, talleres 2G 2025 (EN 1990, EN 1991), ejemplo EC8 (Fajfar 2011) | comentario oficial / ejemplo (2) | gratis | eurocodes.jrc.ec.europa.eu |
| SCI P361; Concrete Centre, lecture 1; BIP 2199 (muestra) | manual (2) | gratis | steelconstruction.info/images/0/0a/SCI_P361.pdf; concretecentre.com … |
| Tekla NDP, FIN EC, Robot, SkyCiv, eurocodeapplied | tercero (1) | gratis | ver `_auditorias/2026-11/eu-loads/SOURCES.md` |

## Veredicto

Pago por país, pero verificable con copias legales públicas de la primera generación y anexos oficiales gratuitos. El EUR 25204 (ejemplos EC8 del JRC) no se pudo bajar.

## Discrepancias y pendientes

- **Corregido el 29-nov:** D1 = 4,0 kN/m² (no 5,0); citas 6.2.1(3)P y 6.3.1.2(3) (no 6.2.1(4)); combinaciones de tres componentes en 4.3.3.5.2(4), ecs. 4.20–4.22; ediciones con su enmienda.
- **Pendientes:**
  - E1 sin αA (conservador, el mensaje dice algo falso);
  - componente vertical sin la masa ψE·Q;
  - falta el chequeo de cscd por 6.2(1);
  - falta el aviso de alcance a 1500 m;
  - ψ nórdico;
  - perfil hijo 2G antes de 2028.
- Auditoría completa: `_auditorias/2026-11/eu-loads/`.
