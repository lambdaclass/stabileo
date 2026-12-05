# Erratas e inconsistencias de las normas

Registro para reportar al cerrar la auditoría integral. Una entrada se reporta sólo cuando está **confirmada**.

**Criterio.**
- El texto oficial se lee renderizado, no sólo extraído: la extracción pierde φ, αc, λ y los subíndices.
- Además hacen falta al menos dos fuentes independientes, con el peso de `METHOD.md` (oficial 3, legal o copia fiel 2, manual o comentario 2, tercero 1).

**Estados.**
- *Confirmada:* el error se demuestra con el propio texto, y otra fuente oficial o la norma madre coincide.
- *Probable:* la evidencia es fuerte, pero falta una fuente o hay una en contra.
- *A revisar:* sólo indicios.

**Qué hace Stabileo mientras tanto:** aplica el texto oficial cuando es más exigente. Cuando el texto oficial es menos exigente, se discute caso por caso y queda anotado acá.

Revisión: 29-nov-2026.

## E-01 · CIRSOC 201-2025 §11.6.1 y §11.6.2: umbral de corte en el plano de tabiques

- **Impreso:** Vu ≤ 0,04·φ·αc·λ·√f'c·Acv, con αc = 0,25 a 0,17 en SI (§11.5.4.3). Leído en la página 233 renderizada del PDF oficial (`scratchpad/codes-audit/_png/crop233.png`).
- **Por qué es un error:**
  - ACI 318-19, en unidades inglesas, dice 0,5·φ·αc·λ·√f'c·Acv con αc = 3 a 2.
  - Convertido a SI, el coeficiente sigue siendo 0,5 (0,5 · 12 · 12,04 · 0,006895 = 0,498) con los αc de SI, o sea 0,085 a 0,125·φ√f'c·Acv.
  - El 0,04 sale de convertir dos veces, 0,5/12, y deja el umbral unas 12 veces más bajo.
  - ACI 318-14 pedía 0,5·φ·Vc = 0,066·φ√f'c·Acv. Un umbral 10 veces menor no tiene antecedente.
- **Fuentes:**

  | Fuente | Peso | Dice |
  |---|---|---|
  | CIRSOC 201-2025, p. 233 renderizada | 3 | 0,04·φ·αc·λ |
  | StructurePoint, *ACI 318-19 Code Revisions Impact* (2019) | 2 | 0,5·φ·αc·λ (US) |
  | Lista de control de muros de LADBS (Los Ángeles), según el extracto del buscador; el PDF devuelve 403 | 1 | 0,5·φ·αc·λ (US) |
  | Diapositivas ACI 318-19 de Motive (Corea), p. 22 | 1 | imprime 0,04·αc para la versión métrica, pero evalúa «= 0,068 ~ 0,10 Φ√f'c·h·Lw», que corresponde a 0,4·αc; la compara con 0,5·Φ·Vc = 0,068 de ACI 318-14 |

- **Origen probable:** la edición métrica ACI 318M-19. Dos terceros la citan con 0,04·φ·αc·λ (las diapositivas y un extracto del buscador; no se usa la copia no autorizada que lo trae). CIRSOC lo habría copiado de ahí. No se encontró fe de erratas de ACI para 318M-19 que lo corrija: la página de erratas de concrete.org no se pudo consultar.
- **Estado:** probable, y muy fuerte en lo aritmético. Para confirmarla falta una fuente oficial de ACI sobre la versión métrica: la fe de erratas de 318M-19 o la edición 318M-19(22).
- **Qué hace Stabileo:** aplica 0,04·φ·αc·λ, que pide Tabla 11.6.1 o §11.6.2 en más casos, siempre más armadura y nunca menos. La auditoría H9 corrigió además la omisión de αc y λ en `wall-design.ts`.
- **A quién reportar:** INTI-CIRSOC. Si se confirma el origen, también al Comité ACI 318 (fe de erratas de 318M-19).

## E-02 · CIRSOC 301-2018 F.5.3: pandeo lateral-torsional de vigas armadas de alma esbelta

- **Impreso:** Fcr = Cb·[Fyf − (Fyf − Fr)·(Lb − Lp)/(Lr − Lp)] ≤ Fyf, con Lr = π·rt·√(E/(Fyf − Fr)) (F.5.5b) y Fcr elástica = 1 970 000·Cb/(Lb/rt)² (F.5.4). Leído en la página 140 renderizada (`_png/c301p140.png`).
- **Por qué es un error:**
  - En Lb = Lr, F.5.3 da Fcr = Cb·Fr.
  - F.5.4 da Cb·π²E/(Lr/rt)² = Cb·(Fyf − Fr).
  - La curva salta, y no por poco: para F-36 soldado, 114 contra 241 MPa.
  - La forma continua es Fyf − Fr·(Lb − Lp)/(Lr − Lp).
- **Fuentes:**

  | Fuente | Peso | Dice |
  |---|---|---|
  | CIRSOC 301-2018, p. 140 renderizada | 3 | la forma impresa, discontinua con sus propias F.5.4 y F.5.5b |
  | AISC 360-16 (F5-3), copia fiel, p. 16.1-54 renderizada (`_png/a360-16p110.png`) | 2 | Fy − (0,3·Fy)·(…), continua con Lr = π·rt·√(E/0,7Fy) |
  | Ejemplos de aplicación INTI 2018, Ej. 14 V3 | 2 | **en contra:** usa la forma impresa (Fcr = 143,5 MPa) |

- **Estado:** probable alto. La discontinuidad es una prueba interna del propio texto; en contra está el ejemplo oficial, que aplica la forma impresa.
- **Qué hace Stabileo:** aplica la forma impresa, que es conservadora (hasta −53 % de Fcr cerca de Lr).
- **A quién reportar:** INTI-CIRSOC, junto con el ejemplo 14.

## E-03 · CIRSOC 301-2018: dos definiciones de FL para alas laminadas

- **Impreso:**
  - Tabla B.4.1b, observación (b): «FL = 0,7 Fy para secciones laminadas» (forma de AISC 360-05 en adelante).
  - F.2 y F.3: «FL el menor valor de (Fyf − Fr) ó Fyw», con Fr = 69 MPa para laminadas (forma de LRFD 1999).
- **Por qué es un error:**
  - Para Fy = 355 MPa, la primera da FL = 248,5 MPa y la segunda 286.
  - λrf y Mr salen de definiciones distintas, así que la interpolación de F.3.1 no es continua en λrf.
  - En F-24 la diferencia es de 0,5 %; en F-36 llega a +14 %, del lado inseguro, en la franja bf/2tf de 21,9 a 23,5, donde no cae ningún perfil laminado común.
- **Fuentes:**

  | Fuente | Peso | Dice |
  |---|---|---|
  | CIRSOC 301-2018, Tabla B.4.1b y F.2 | 3 | las dos definiciones |
  | AISC 360-16 | 2 | 0,7·Fy en todo el texto |

- **Estado:** confirmada como inconsistencia interna. Falta saber cuál quiso poner el comité.
- **Qué hace Stabileo:** usa las dos, como el texto. Queda pendiente en el código usar una sola; Fyf − Fr hace la curva continua.
- **A quién reportar:** INTI-CIRSOC.

## E-04 · CIRSOC 101-2025: tres reglas distintas para tabiques

- **Impreso:**

  | Lugar | Regla |
  |---|---|
  | §3.1.4, reglamento | prever el peso de los tabiques «a menos que la sobrecarga especificada sea mayor de 4 kN/m²», el texto de 2005 |
  | §4.3.2, reglamento | carga ≥ 0,75 kN/m², no requerida si la sobrecarga es mayor que 3,85 kN/m², la forma de ASCE 7 |
  | Comentario de §3.1, p. 50 | ≥ 1 kN/m² si la sobrecarga es menor que 2,5; 0,5 entre 2,5 y 4; nada por encima de 4 |

  Leído en la página 66 renderizada (`_png/c101p66.png`) y en el texto de §4.3.2.
- **Por qué es un error:**
  - Entre 3,85 y 4 kN/m², §3.1.4 pide prever tabiques y §4.3.2 no.
  - El comentario recomienda 1 kN/m² donde el reglamento obliga a 0,75.
  - El comentario no es obligatorio, pero contradice al reglamento sin decirlo.
- **Fuentes:**

  | Fuente | Peso | Dice |
  |---|---|---|
  | CIRSOC 101-2025, renderizado | 3 | las tres reglas |
  | CIRSOC 101-2005 §3.1.5 | 3 | la regla de 4 kN/m², sin mínimo |
  | ASCE 7-22 §4.3.2 | 2 | 15 psf y 80 psf, o sea 0,72 y 3,83 kN/m² |

- **Estado:** confirmada como inconsistencia interna.
- **Qué hace Stabileo:**
  - La sobrecarga de repartición sigue §4.3.2.
  - La verificación de la carga permanente sigue §3.1.4, con 4 kN/m².
  - Entre 3,85 y 4 avisa que faltan tabiques en la carga permanente, que es la lectura más exigente.
  - Desde el 29-nov los tabiques conocidos cargados como permanentes cuentan para el mínimo de 0,75 (commit a2ae5d0b41).
- **A quién reportar:** INTI-CIRSOC.

## E-05 · CIRSOC 201-2025: el PDF que sirve INTI cambió (resuelta, no es errata)

- **Hecho:**
  - El archivo que sirve INTI pesa 31 243 386 bytes, SHA-256 `cecd21d7…`.
  - La copia local, que es la que se convirtió en el repo, pesa 13 885 242 bytes, `ee91d038…`.
- **Comparación del 29-nov:** palabra por palabra, los 656 folios coinciden (265 196 contra 265 153 palabras, razón 0,99991). Las dos diferencias:
  - un espacio en C 27.5.1.2;
  - la «Hoja Adicional de Firmas» GEDO (EX-2025-132834432-APN-DGDA#MEC), que trae la copia local y no la de INTI.
- **Estado:** resuelta. No es una reedición; E-01 sigue igual en el archivo actual de INTI.

## Notas de verificación

- E-01: no se usó ninguna copia no autorizada de ACI 318M-19; sólo los extractos de terceros que la citan.
- Las páginas renderizadas y las descargas están en el scratchpad de la sesión (`codes-audit/_png`, `codes-audit/dl/us-err`). Si se pierden, se regeneran desde los PDF de `stabileo-sociedad/5. Ingenieria - Normativa y Apuntes/CIRSOC/` y las URL de las auditorías.
