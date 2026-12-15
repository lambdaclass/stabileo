# Dossier de Erratas e Inconsistencias Reglamentarias Verificadas Formalmente (Z3 + Lean 4)

**Destinatarios:** Comisión Permanente de Reglamentos INTI-CIRSOC / Colegas de Ingeniería Estructural (FIUBA)  
**Estado:** Borrador técnico revisado (depurado tras auditoría adversarial contra textos oficiales; todos los falsos positivos y hallazgos menores de redondeo fueron eliminados)  
**Clasificación:**
- **Nivel 1 (Erratas reglamentarias / de coordinación accionables):** errores tipográficos, polos matemáticos, definiciones inconsistentes o referencias rotas que admiten corrección directa por la comisión.
- **Nivel 2 (Saltos / compromisos de fórmulas simplificadas):** discontinuidades reales o inversiones que afectan demandas de diseño y requieren confirmación de intención reglamentaria o enmienda técnica calibrada.

**Repositorio y verificación reproducible:** `nix develop --command python3 -I research/papers/codecheck/run.py` y `(cd lean && lake build CodeContradictions)` (`0 sorry`)

> **Criterio de rigor.** Toda inconsistencia aritmética listada aquí cuenta con un contraejemplo racional explícito y un teorema verificado mecánicamente en **Lean 4** (`CodeContradictions/Auto/*.lean`). En CIRSOC 301-2018 y CIRSOC 201-2025 las cláusulas se verificaron sobre páginas renderizadas del PDF oficial. En **INPRES-CIRSOC 103 Parte I (2018)** el texto proviene del PDF oficial publicado por INPRES/INTI (`pdftotext -layout`, SHA-256 `49fe6c5b…`); antes del envío formal a INTI-CIRSOC se recomienda adjuntar captura visual de las páginas 67, 77 y 84 del PDF oficial.

---

## 1. INPRES-CIRSOC 103 Parte I (Edición Julio 2018) — Construcciones Sismorresistentes

Módulo Lean 4: [`CodeContradictions/Auto/Cirsoc103I.lean`](../../../../lean/CodeContradictions/Auto/Cirsoc103I.lean) (`0 sorry`).

### 1.1 [Nivel 1 — Errata] Doble división por $R$ en desplazamientos últimos por integración en el tiempo (§7.3.4 Ec. `[7.7]`, p. 77) — **Error de cálculo de distorsión de hasta 7× (85,7%)**
- **Texto impreso:** §7.3.4 define explícitamente $d_e$ como el promedio de los desplazamientos elásticos de cada acelerograma **ya reducidos por $R$** (*«obtenidos por la aplicación de cada acelerograma reducidos por $R$»*, p. 77), y el texto corrido indica multiplicar $d_e$ por $C_d$ y dividir por $\gamma_r$ (en concordancia con §6.4 Ec. `[6.17]` y §7.2.7 Ec. `[7.3]`: $d_u = C_d d_e / \gamma_r$). Sin embargo, la fórmula impresa `[7.7]` escribe:
  $$d_u = \frac{C_d \, d_e}{R \cdot \gamma_r} \qquad [7.7]$$
- **Impacto:** Para un pórtico o tabique dúctil ($R = 7$, $C_d = 5{,}5$, $\gamma_r = 1{,}5$), aplicar literalmente `[7.7]` devuelve un séptimo del desplazamiento prescrito por el texto corrido (**85,7% de error del lado inseguro en distorsiones de piso**). *(Nota de alcance: la separación sísmica de §8.4.5.3 posee expresiones y mínimos propios, por lo que el factor $R$ no se traslada automáticamente sin cambios a la junta final.)*
- **Teorema Lean 4:** `CodeContradictions.Auto.Cirsoc103I.c7_3_4_double_R`.
- **Corrección propuesta:** Eliminar $R$ del denominador de `[7.7]` ($d_u = C_d d_e / \gamma_r$), o bien definir $d_e$ en §7.3.4 explícitamente sin reducir por $R$.

### 1.2 [Nivel 2 — Revisión prioritaria de comité] Inversión de corte basal mínimo entre Zona 2 y Zonas 3/4 (§6.2.2 Ecs. `[6.5]`–`[6.6]`, p. 67)
- **Texto impreso:**
  - Zonas sísmicas 3 y 4: $C \ge 0{,}8 \, a_s \, N_v / R$ (`[6.5]` — **omite $\gamma_r$ y divide por $R$**).
  - Zonas sísmicas 0, 1 y 2: $C \ge 0{,}11 \, C_a \, \gamma_r$ (`[6.6]` — **incluye $\gamma_r$ y no divide por $R$**).
- **Origen probable (UBC-97 §1630.2.1):** En UBC-97, la cota $0{,}11 C_a I$ rige en **todas** las zonas y $0{,}8 Z N_v I / R$ es una cota **adicional** en Zona 4 que además incluye el factor de importancia $I$ ($\gamma_r$). Al transponerlo, se omitió $\gamma_r$ en `[6.5]` y se hicieron excluyentes `[6.5]` y `[6.6]`.
- **Contraejemplo concreto (Áreas esenciales de hospitales, Grupo Ao, $\gamma_r = 1{,}5$, sistema dúctil $R = 7$, Tabla 3.1 con $N_v = 1{,}2$):**
  - **Sitio Tipo 3 (SE):** Zona 2 exige $C_{\min} = 0{,}11 \times 0{,}30 \times 1{,}5 = \mathbf{0{,}0495}$. Zona 3 exige $C_{\min} = 0{,}8 \times 0{,}25 \times 1{,}2 / 7 = \mathbf{0{,}0343}$ (**−30,7% menor que Zona 2**). Zona 4 exige $0{,}8 \times 0{,}35 \times 1{,}2 / 7 = \mathbf{0{,}0480}$ (**−3,0% menor que Zona 2**).
  - **Sitio Tipo 2 (SD):** Zona 2 exige $\mathbf{0{,}0363}$ frente a Zona 3 $\mathbf{0{,}0343}$ (**−5,55%**).
  - **Alcance dinámico:** El ejemplo a $T = 5{,}0\,\mathrm{s}$ excede el rango directo del método estático (§2.7.3), pero impacta al análisis dinámico modal y en el tiempo cuando el piso mínimo gobierna el corte estático de referencia $V_{oe}$ usado en el escalado $0{,}85\,V_{oe}$ (§7.2.5 Ec. `[7.2]` y §7.3.2 Ec. `[7.6]`).
- **Teoremas Lean 4:** `c6_2_2_Cmin_Z3_vs_Z2_SE_positive`, `c6_2_2_Cmin_Z4_vs_Z2_SE_positive`, `c6_2_2_Cmin_Z3_vs_Z2_SD_positive`, `c6_2_2_Cfull_Z3_vs_Z2_SE_5s_positive`, `c6_2_2_Cfull_Z4_vs_Z2_SE_5s_positive`.
- **Acción recomendada:** Dado que incorporar $\gamma_r$ en `[6.5]` y aplicar `[6.6]` en todas las zonas eleva las fuerzas de diseño, se requiere confirmación de la comisión sobre la intención reglamentaria o una enmienda técnica formal (`6.2.2-Cmin-Z3-vs-Z2-SE-fixed` verificado consistente).

### 1.3 [Nivel 2 + detalle editorial Nivel 1] Intervalo $P$-$\Delta$ vacío y salto en $CE = 0{,}10$ (§8.4.4.1 Ecs. `[8.3]`, `[8.5]`, §8.4.4.2 Ec. `[8.6]`, p. 84)
- **Intervalo simplificado vacío (Nivel 2):** Con el valor conservador admitido $\beta = 1{,}0$ y sistemas con $C_d > 5$ (pórticos dúctiles $C_d = 5{,}5$; tabiques acoplados $C_d = R = 7$ en Tabla 5.1), resulta $CE_{\text{MÁX}} = 0{,}5/(\beta C_d) \in [0{,}0714,\,0{,}0909] < 0{,}10$. El intervalo del multiplicador simplificado $0{,}10 < CE \le CE_{\text{MÁX}}$ queda **vacío** (el requisito de rediseño por encima de $CE_{\text{MÁX}}$ rige de manera independiente; no implica permiso para conservar un diseño inestable, pero sí conviene aclarar la redacción).
- **Salto en $CE = 0{,}10$ (Nivel 2):** Cuando $\beta C_d < 5$, $\Psi$ pasa discontinuamente de $1{,}00$ a $1{,}111$ (**+11,1% / brecha 10,0%**).
- **Inconsistencia menor en igualdad (Nivel 1 editorial):** `[8.3]` exige considerar $P$-$\Delta$ para $CE \ge 0{,}10$, mientras el rango de `[8.6]` comienza estrictamente en $CE > 0{,}10$.
- **Teoremas Lean 4:** `c8_4_4_PDelta_order_0_10ltCEM_X` y `c8_4_4_PDelta_continuity_0_10`.

### 1.4 [Nivel 2] Salto en distribución vertical de fuerzas (§6.2.4.1 Ecs. `[6.11]`–`[6.13]`, p. 69) y [Nivel 1 editorial] erratas de tablas
- **Salto en $T = 2T_2$ (Nivel 2):** Usando el período no acotado (y sujeto al umbral dinámico de $3T_2$), al cruzar $T = 2T_2$ la fuerza en el último nivel $F_n$ pasa de $\alpha_n V_o$ a $(0{,}9\alpha_n + 0{,}1)V_o$, transfiriendo el 10% del corte basal al techo con conservación del corte total. Para $\alpha_n = 0{,}08$, la fracción de techo sube de $0{,}08$ a $0{,}172$ (**+115% relativo al valor inicial**; `53,5%` usando el valor mayor como denominador), y cada piso intermedio cae un **10,0%** (`c6_2_4_1_Fn_continuity_2_T2`, `c6_2_4_1_Fk_continuity_2_T2`).
- **Solapamiento en Tablas 2.3 y 2.4 (Nivel 1 editorial, pp. 37–38):** Las filas 1b (`≤ 1,4` y `≤ 1,7`) y 1c (`≥ 1,4` y `≥ 1,7`) se solapan exactamente en el umbral de clasificación que puede disparar rediseño (§8.3.1.1).
- **Títulos de Tablas 10.1 y 10.2 (Nivel 1 editorial, pp. 93–94):** Rotulan erróneamente *«Factor de riesgo»* a la columna de $a_p$ (*Factor de amplificación dinámica*, §10.2.2).

---

## 2. CIRSOC 301-2018 — Estructuras de Acero (Páginas renderizadas verificadas)

Módulo Lean 4: [`CodeContradictions/Auto/Cirsoc301.lean`](../../../../lean/CodeContradictions/Auto/Cirsoc301.lean) (`0 sorry`). *(Hallazgos menores de redondeo < 1% depurados.)*

| Nivel | Cláusula (PDF) | Defecto demostrado | Magnitud / Testigo | Teorema Lean 4 | Estado en AISC 360-22 |
|---|---|---|---|---|---|
| **Nivel 1** *(más grave)* | **F.7.4 (F.7.16), p. 147** | Denominador impreso $\lambda_{rw} - \lambda$ en lugar de $\lambda_{rw} - \lambda_{pw}$: presenta un **polo** en el extremo $\lambda_{rw}$ y produce **$M_n < 0$** (la cota superior $M_p$ no lo corrige). | $M_n = \mathbf{-1{,}26 \times 10^6\,\mathrm{kNm}}$ en $\lambda_w = 168$ (usando $\lambda_{rw}$ de Tabla B.4.1b Caso 21 con $F_L = F_y - 114$). | `F_7_4_positive`, `F_7_16_printed_vs_fixed` | **Corregido** |
| **Nivel 1** | **F.5.2 (F.5.3–F.5.5), p. 140** | La interpolación impresa usa $(F_{yf}-F_r)$ como pendiente y llega al extremo incorrecto en $L_r$ respecto de la rama elástica F.5.4, haciendo crecer $F_{cr}$ al aumentar $L_b$. | **81,9%** de salto en $L_r$ ($80{,}7 \to 444{,}9\,\mathrm{MPa}$ en $C_b = 1{,}17, F_{yf} = 450, F_r = 69$). *(El **Ejemplo 15** oficial de INTI emplea la F.5.3 impresa.)* | `F_5_2_continuity_Lr`, `F_5_2_monotone` | **Corregido** (Z3 `unsat` `<1e-9`) |
| **Nivel 1** *(coordinación)* | **F.4.6a/b, p. 135** | $F_L = \min(F_{yf}-F_r, F_{yw})$ para $S_{xt}/S_{xc} \ge 0{,}7$ no coincide con $F_{yf} S_{xt}/S_{xc}$ en $0{,}7$. | **26,4%** de caída ($164{,}5 \to 121\,\mathrm{MPa}$ en F-24 soldado). | `F_4_6_continuity_0_7`, `F_4_6_monotone` | **Corregido** (Z3 `unsat` `<1e-9`) |
| **Nivel 1** *(coordinación + editorial)* | **Tabla B.4.1b nota (b) vs F.2/F.3, pp. 76, 132–133** | Dos definiciones no coordinadas de $F_L$ para laminados ($0{,}7 F_y$ vs $F_{yf} - 69\,\mathrm{MPa}$) donde se empalman B.4.1b y F.3; además F.3.2 rotula $M_r$ en MPa cuando su fórmula da kNm. | **17,3%** de brecha en $F_L$ (**17,2%** en $M_n$ en F.3). | `FL_two_definitions`, `F_3_rolled_continuity_lamrf` | Unificado en $0{,}7 F_y$ |
| **Nivel 1** *(coordinación)* | **Tabla B.4.1b Caso 21 vs Ej. 16 INTI, p. 77** | La tabla usa $5{,}70\sqrt{E/F_L}$ ($\approx 231{,}7$ en F-24 soldado), mientras el Ejemplo 16 oficial (y la tabla del apéndice) usa $2550/\sqrt{F_y} \approx 166{,}3$. | $166{,}3$ está **28,2% por debajo** de $231{,}7$. *(El alma del Ej. 16 es compacta bajo ambas convenciones, por lo que no cambia su resistencia final, pero evidencia inconsistencia documental.)* | `B_4_1b_21_lamrw` | Unificado en $F_y$ |
| **Nivel 1** *(editorial)* | **G.2.2, p. 165** | Cita «Sección G.2.1 (b)», que no existe (CIRSOC eliminó el inciso (a) de AISC 360-05 y dejó el puntero roto). | Referencia rota a $k_v = 5$ en vigas armadas rigidizadas. | Nota de lectura | N/A |
| **Nivel 2** | **G.2.1 (G.2.6), p. 165** | Regla heredada de AISC 360-05 para **almas rigidizadas**: $k_v = 5$ si $a/h > [260/(h/t_w)]^2$. | **72,7%** de caída en $C_v$ ($0{,}211 \to 0{,}0576$ en $h/t_w = 332{,}1$, viga rigidizada; verificar también campo de tracciones aplicable). | `G_2_1_kv_continuity_min_3_260_h_tw` | Eliminado el umbral $[260/(h/t_w)]^2$ |

---

## 3. CIRSOC 201-2025 — Estructuras de Hormigón (Página 233 renderizada verificada)

Módulo Lean 4: [`CodeContradictions/Auto/Cirsoc201Aci318.lean`](../../../../lean/CodeContradictions/Auto/Cirsoc201Aci318.lean) (`0 sorry`).

- **[Nivel 1 — Errata] §11.6.1, §11.6.2 y epígrafe de tabla (umbral de corte en el plano de tabiques para armadura mínima, p. 233):**
  - **Impreso:** $V_u \le 0{,}04\,\phi\,\alpha_c\,\lambda\sqrt{f'_c}\,A_{cv}$ con $\alpha_c \in [0{,}17,\,0{,}25]$ ya expresado en SI (§11.5.4.3).
  - **Discrepancia con norma madre (ACI 318-19 / 318-25 §11.6.1):** En unidades US es $0{,}5\,\phi\,\alpha_c\,\lambda\sqrt{f'_c}\,A_{cv}$ con $\alpha_c \in [2,\,3]$. El factor $0{,}5$ es adimensional y **se mantiene intacto en SI** porque $\alpha_c$ ya absorbe el factor de conversión $1/12$. El coeficiente impreso $0{,}04 \approx 0{,}5/12$ aplica la conversión **dos veces**, reduciendo el umbral **12,5 veces** (**−92%**; dispara prematuramente los mínimos superiores de detallado de tabiques ordinarios). ACI 318-25 conservó el multiplicador $0{,}5$.
  - **Teoremas Lean 4:** `c11_6_1_squat_hw_lw_le_1_5` y `c11_6_1_slender_hw_lw_2`.
