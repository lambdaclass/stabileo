# Ficha: EN 1992-1-1 (Eurocódigo 2, hormigón) con valores recomendados y anexo del Reino Unido

- **Edición que implementa Stabileo:** EN 1992-1-1:2004 + AC:2008 + AC:2010. Falta A1:2014 (kmax de punzonado con armadura, anexo C).
- **Segunda generación:** EN 1992-1-1:2023 (une edificios, puentes y depósitos). Aplicación nacional 2027–2028; la primera generación se retira el 30-mar-2028.
- **Anexo UK:** transcripto del texto 2005 enmendado en 2009 (la copia legal). Vigente: NA+A2:2014 (pago, BSI). BSI anuncia anexo UK a la edición 2023 para 2026.
- **Estado en Stabileo:** perfiles y planillas existen; el rol de hormigón todavía no lo ofrece.
- **Madre de / cercanas:** anexos nacionales de la UE, UK, Singapur (SS EN, sigue al UK), Malasia; cercanas sin adoptarla: TS 500 (TR), NBR 6118 (BR), NTC 2018 (IT).
- **Último control de vigencia:** 29-nov-2026.

## Fuentes

| Fuente | Tipo (peso) | Acceso | URL |
|---|---|---|---|
| EN 1992-1-1:2004 + corrigendas | legal (2) | gratis | law.resource.org/pub/eu/eurocode.html |
| DIN EN 1992-1-1:2011-01 + anexo alemán, Nds. MBl. 37 g/2012 | oficial (3) | gratis | niedersachsen.de/download/80807/Nds._MBl._Nr._37_2012_vom_30.10.2012_Anlagenband_37g.pdf |
| Anexo danés DK NA:2024 | oficial (3) | gratis | bygningsreglementet.dk / ds.dk |
| Anexo UK 2005 + A1:2009 | legal (2) | gratis | law.resource.org/pub/uk/index.html |
| JRC, ejemplos resueltos EUR 26566 (2014) y material de 2.ª generación (2025) | comentario oficial (2) | gratis | eurocodes.jrc.ec.europa.eu |
| NA+A2:2014 y EN 1992-1-1:2023 | oficial (3) | pagos | BSI / CEN |

## Veredicto

La primera generación se verifica completa sin comprar nada (texto EN legal + texto alemán oficial). Para el Reino Unido falta el anexo 2014 (pago) para confirmar las filas que cambió.

## Discrepancias y pendientes

- Corregido el 29-nov en `feat/code-sources-audit`: corte de barras con lbd sobre la envolvente desplazada (usaba la regla ACI); anclaje en apoyo simple VEd·cotθ/2; UK: corte limitado a C50/60, cotθ = 1,25 con tracción externa, l/d ≤ 40·K; pivote de deformaciones (1 − εc3/εcu3)·h; estribos ≤ 15φ que sujetan barras comprimidas; comentarios y edición del anexo UK.
- Pendientes: kmax de A1:2014; curvatura por retracción en la flecha calculada; c = 8 con momento constante; d con barras laterales; u1* en bordes y esquinas; ψ2 por categoría en fluencia; funciones Rust de fluencia/retracción (exportadas por WASM, sin uso, no coinciden con el anexo B); tabiques con ρv > 2 % (falta diseñar los estribos de 9.6.4(1)); Dinamarca sólo admite el método de rigidez nominal.
- Valores de los anexos de FR, IT, ES, NL y PL están de memoria en la auditoría, sin verificar.
- Auditoría completa: `_auditorias/2026-11/eu-concrete/`.
