// Nota técnica para ingenieros estructurales en ejercicio.
// Orden: qué cambia en la práctica y en las normas → figuras → detalle por trabajo → CIRSOC → límites.

#let ink = rgb("#1a1a1a")
#let mid = luma(115)
#let soft = luma(200)
#let accent = rgb("#8c2d19")

#set document(title: "Qué cambia en el cálculo sísmico y estructural", author: ("Federico Carrone", "Bautista Chesta", "Diego Kingston"))
#set page(
  paper: "a4",
  margin: (x: 22mm, top: 20mm, bottom: 20mm),
  header: context if counter(page).get().first() > 1 {
    set text(size: 7.5pt, fill: mid)
    grid(columns: (1fr, auto), [Carrone, Chesta y Kingston], [Qué cambia en el cálculo sísmico y estructural])
    v(-0.6em)
    line(length: 100%, stroke: 0.4pt + soft)
  },
  footer: context align(center, text(size: 8pt, fill: mid, counter(page).display())),
)
#set text(font: "Libertinus Serif", size: 10pt, fill: ink, lang: "es", hyphenate: true)
#set par(justify: true, leading: 0.62em, spacing: 1.05em)
#show math.equation: set text(font: "New Computer Modern Math", size: 9.5pt)
#set list(indent: 0.2em, body-indent: 0.6em, spacing: 0.75em)
#set enum(indent: 0.2em, body-indent: 0.6em, spacing: 0.75em)

#set heading(numbering: "1.")
#show heading.where(level: 1): it => block(above: 1.8em, below: 0.9em, sticky: true,
  text(size: 11.5pt, weight: "bold", it))
#show figure.caption: it => align(left, text(size: 8.5pt)[*#it.supplement #context it.counter.display(it.numbering).* #it.body])
#show figure: set block(above: 1.4em, below: 1.4em)
#set figure(gap: 0.8em)

// ---------------------------------------------------------------- gráficos (escala de grises, un acento)

#let hbars(items, maxv: 20) = grid(
  columns: (auto, 1fr), column-gutter: 8pt, row-gutter: 6pt, align: (right + horizon, left + horizon),
  ..items.map(((label, v, shown, hi)) => (
    text(size: 8.5pt, label),
    {
      box(width: calc.max(calc.log(v) / calc.log(maxv), 0.02) * 80%, height: 8pt,
        fill: if hi { accent } else { luma(150) })
      h(5pt)
      text(size: 8.5pt, shown)
    },
  )).flatten(),
)

#let vbars(items, maxv, h: 2.0cm) = {
  grid(columns: (1fr,) * items.len(), column-gutter: 10pt, align: center + bottom,
    ..items.map(((label, v, shown, hi)) => stack(dir: ttb, spacing: 4pt,
      text(size: 8.5pt, shown),
      rect(width: 45%, height: calc.max(v / maxv, 0.01) * h, fill: if hi { accent } else { luma(150) }),
    )))
  v(-0.55em)
  line(length: 100%, stroke: 0.5pt + ink)
  v(-0.5em)
  grid(columns: (1fr,) * items.len(), column-gutter: 10pt, align: center + top,
    ..items.map(((label, v, shown, hi)) => text(size: 7.8pt, label)))
}

// ---------------------------------------------------------------- título

#text(size: 8.5pt, fill: mid)[Nota técnica · Facultad de Ingeniería, UBA, y Stabileo · diciembre de 2026]
#v(0.6em)
#text(size: 19pt, weight: "bold")[Qué cambia en el cálculo sísmico y estructural]
#v(0.1em)
#text(size: 12pt, style: "italic")[Reglas de diseño que hoy se usan sin saber cuándo fallan, y qué hacer en su lugar]
#v(0.7em)
Federico Carrone#super[1,2], Bautista Chesta#super[1,2] y Diego Kingston#super[1,2] \
#text(size: 8.5pt, fill: mid)[#super[1]Facultad de Ingeniería, Universidad de Buenos Aires (FIUBA). #super[2]Stabileo. Contacto: mail\@fcarrone.com]
#v(0.4em)
#line(length: 100%, stroke: 0.6pt)
#v(0.3em)

#block(inset: (x: 1.2em))[
  #set text(size: 9.5pt)
  *Resumen.* Muchas reglas de diseño funcionan casi siempre: SRSS para la separación entre edificios, la distribución ELF de fuerzas, la linealización equivalente, el monitoreo por frecuencias, la plasticidad asociativa. En catorce trabajos encontramos los casos exactos en que dejan de ser seguras. Cada resultado se comprobó contra 149 registros sísmicos reales y OpenSeesPy, y las demostraciones están verificadas por computadora en Lean 4. Esta nota empieza por lo que cambia en la práctica y en las normas; la teoría queda para el final.
]

= Qué cambia en la práctica y en las normas

La @tab:cambios resume las recomendaciones. Cada fila indica la cláusula afectada, lo que se hace hoy, lo que recomendamos y el número que lo justifica, con el trabajo de origen entre corchetes.

#let th(body) = text(size: 8.5pt, weight: "bold", body)
#figure(
  {
    set text(size: 8.6pt)
    set par(justify: false, leading: 0.5em)
    table(
      columns: (21%, 25%, 36%, 18%),
      inset: (x: 5pt, y: 5.5pt),
      stroke: none,
      align: (left + top, left + top, left + top, left + top),
      table.hline(stroke: 0.9pt),
      th[Tema y norma], th[Hoy], th[Recomendación], th[Dato clave],
      table.hline(stroke: 0.5pt),
      [*Separación entre edificios* \ ASCE 7-22 §12.12.2; EC8 §4.4.2.7],
      [Separación por SRSS o 0,7·SRSS de los desplazamientos.],
      [En pares con períodos cercanos a 2:1, o con igual período pero distinta ductilidad (o un edificio autocentrante junto a uno elástico), usar $D_1 + D_2$ o un tiempo-historia de ambos edificios juntos. Ni 0,7·SRSS ni iDDC son cotas seguras.],
      [Hasta 1,87 veces 0,7·SRSS [17]; 76 % de sismos superan SRSS entre edificios de 4 y 8 pisos [19]],
      table.hline(stroke: 0.3pt + soft),
      [*Pórticos de acero* \ ASCE 7-22 §12.8.3 (ELF)],
      [Fuerzas repartidas en altura según ELF.],
      [Llevar resistencia al tercio superior con una fórmula de planilla (envolvente de Legendre).],
      [+24 % de intensidad de colapso con 1,3 % menos acero [04]],
      table.hline(stroke: 0.3pt + soft),
      [*Aislación con control activo* \ ASCE 7-22 cap. 17; EN 1998-1],
      [Se achica el foso confiando en los actuadores.],
      [Dimensionar el foso para un controlador que no anticipa el pulso y con las latencias reales de sensores y válvulas.],
      [76 % más de foso: 413 mm contra 234 mm [16]],
      table.hline(stroke: 0.3pt + soft),
      [*Monitoreo estructural* \ ISO 18649; FHWA; AASHTO MBE],
      [Seguimiento por frecuencias naturales.],
      [Dos acelerómetros sincronizados, en el primer piso elevado y en el techo, sin calibrar la excitación.],
      [Mismo espectro, 33 % menos capacidad [15]],
      table.hline(stroke: 0.3pt + soft),
      [*Vuelco de equipos y pilas* \ ASCE 7 cap. 13; FEMA E-74],
      [Un solo pulso contra el umbral estático.],
      [Si la restitución en el impacto supera 0,73, verificar varios impactos.],
      [Vuelca con el 29 % del umbral estático [06]],
      table.hline(stroke: 0.3pt + soft),
      [*Aisladores de péndulo de fricción* \ ASCE 7 cap. 17; EC8 §10],
      [Linealización equivalente (Den Hartog).],
      [Corregir el sesgo: la energía mínima real es el doble de la estimada.],
      [2 veces (1,90 a 1,97 en 6 casos) [07]],
      table.hline(stroke: 0.3pt + soft),
      [*Pandeo con apoyos intermitentes* \ DNV-RP-F110; AISC 360; EC3],
      [Longitud según el espaciamiento medio entre apoyos.],
      [Usar la longitud efectiva corregida; el vano crítico no siempre es el más largo visible.],
      [Sobreestima 14,8 veces en un ducto de 6,2 km [14]],
      table.hline(stroke: 0.3pt + soft),
      [*Mecanismo de colapso* \ Diseño por capacidad; pushover],
      [El análisis estático ubica el mecanismo en la base.],
      [Verificar con análisis dinámico: un piso inferior elástico puede llevar el colapso hacia arriba.],
      [Cambia el piso que colapsa [03]],
      table.hline(stroke: 0.3pt + soft),
      [*Mampostería y geotecnia*],
      [Regla de flujo asociativa.],
      [Usar cotas inferiores no asociativas certificadas, sin el recorte de Davis.],
      [+20 % a +60 % en mampostería; ~30 % en taludes [10, 11]],
      table.hline(stroke: 0.9pt),
    )
  },
  caption: [Recomendaciones para la práctica. Los números entre corchetes remiten a los trabajos de la sección 3.],
  kind: table,
) <tab:cambios>

Un aviso aparte para quienes usan OpenSees: encadenar restricciones `equalDOF` introduce un error silencioso de −11,86 %. Stabileo, nuestro motor no lineal en Rust, reproduce los mismos análisis entre 5,6 y 13,2 veces más rápido que OpenSeesPy.

= Los números

#figure(
  image("figures/fig1-factores.svg", width: 100%),
  caption: [Cuánto se aparta la regla actual de la respuesta real, en el peor caso encontrado. Entre corchetes, el trabajo de origen.],
)

#figure(
  image("figures/fig2-detalle.svg", width: 100%),
  caption: [Cuatro resultados en detalle. Fuentes: (a) trabajo 04, (b) 17, (c) 16, (d) 15. En (b), el tramo claro es el rango 61–73 %. Con 1,3 % menos acero, la misma redistribución de (a) sube 24,4 % la intensidad de colapso.],
)

= Qué encontramos, trabajo por trabajo

#let paper(n, venue, title, body) = block(above: 1.1em, below: 1.1em)[
  *[#n] #title.*#if venue != none [ #text(fill: mid)[(#venue)]] #body
]

#paper("17", "SIAP; 50 teoremas en Lean", [Separación sísmica entre edificios])[
  Existe un umbral exacto de desintonía entre los dos edificios, $delta = |omega_2 - omega_1| \/ (2 zeta overline(omega))$, entre 1,20 y 1,24. Por debajo de él, ninguno de los 149 sismos reales supera SRSS. En pares 2:1, por ejemplo con períodos de 1,2 s y 0,6 s y 5 % de amortiguamiento, hay sismos compatibles con el espectro de norma que llegan al 97,6–97,7 % de $D_1 + D_2$; entre el 61 y el 73 % de los registros reales superan SRSS. La base teórica es una dualidad exacta bajo espectro común.
]

#paper("19", "EESD", [Separación sísmica con comportamiento inelástico])[
  Cuando los edificios fluyen, la zona segura de períodos iguales desaparece: basta una asimetría de fluencia. Un edificio autocentrante (postesado) no deja deriva residual, pero a ductilidad 6 su período efectivo más que se duplica y supera SRSS en el 63,1 % de los 149 sismos, más que un sistema elastoplástico (55,7 %). En modelos de OpenSeesPy de 4 contra 8 pisos, el 75,8 % de los sismos supera SRSS y todos superan 0,7·SRSS. También se demuestra que la regla iDDC de Kasai–Jagiasi–Jeng queda siempre por debajo de SRSS.
]

#paper("04", none, [Pórticos de acero: envolvente de Legendre y Stabileo])[
  En pórticos de 4 a 20 pisos, con 149 registros y validación contra OpenSeesPy 3.8.0, los modos altos amplifican el techo 4 y 8 veces. En 8 pisos, llevar resistencia hacia arriba usa 1,3 % menos acero y sube 24,4 % la intensidad de colapso. Con 4,8 % más de acero la sube 48,1 % y los colapsos del piso 8 pasan de 108 a 0 de 149. Supera a ELF y a Chao–Goel–Lee en 8 y 12 pisos. El modelo reemplaza la viga de corte uniforme ($omega_2 \/ omega_1 = 3$) por una rigidez parabólica ($omega_2 \/ omega_1 = sqrt(6) approx "2,45"$), más fiel a pórticos escalonados.
]

#paper("15", "38 teoremas en Lean", [El espectro no certifica la capacidad])[
  Dos pórticos de 4 pisos con las mismas columnas en distinto orden tienen el mismo espectro (diferencia menor a $2 times 10^(-15)$ Hz) y la misma flecha de techo, pero uno tiene 33,3 % menos carga de colapso. Dos acelerómetros sincronizados, en el primer piso elevado y en el techo, alcanzan para certificarla; sensores contiguos por debajo de media altura no alcanzan. El resultado une la teoría espectral inversa con el análisis límite plástico.
]

#paper("16", none, [Aislación activa: el precio de no ver venir el pulso])[
  Con aceleración del suelo acotada a 0,50 m/s², el mejor controlador que no anticipa el pulso necesita 413 mm de foso, contra 234 mm si lo anticipara: 76,4 % más. Cualquier retardo de sensores o válvulas deja además un foso mínimo que ninguna fuerza de actuador elimina.
]

#paper("01", "JMPS", [Reloj de colapso con efecto P–Δ])[
  Si el endurecimiento es menor que el índice de estabilidad ($alpha < theta$), la primera fluencia fija la escala de tiempo del colapso. La reserva post-fluencia del pushover no agrega margen frente a sismos largos de baja intensidad: lo que controla el riesgo es prevenir o retrasar la primera fluencia.
]

#paper("03", none, [El pushover puede predecir el piso equivocado])[
  Con sismos de energía acotada (intensidad de Arias), un piso inferior elástico actúa como volante de inercia y bombea energía hacia arriba, aunque la base sea estáticamente más débil. Esto rompe la invariancia de Drucker–Prager–Greenberg (1952) respecto de la rigidez elástica.
]

#paper("14", none, [Pandeo con apoyos intermitentes])[
  Con $N$ apoyos al azar, la carga crítica cae como $1 \/ (log N)^2$. En un ducto submarino de 6,2 km ($N = 500$), el espaciamiento medio sobreestima la carga mediana 14,8 veces (59,2 si está empotrado). El vano que pandea no siempre es el más largo: depende de la rigidez rotacional de los vecinos.
]

#paper("06, 07", "EESD", [Vuelco de bloques y péndulos de fricción])[
  Con restitución $r > sqrt(3) - 1 approx "0,732"$, varios impactos vuelcan bloques esbeltos con una aceleración pico menor al umbral estático: 29 % en una pila de puente. En aisladores de péndulo de fricción, la energía mínima exacta es el doble de la de Den Hartog ($16 mu \/ pi$ contra $8 mu \/ pi$).
]

#paper("08", "CMAME", [Error garantizado en elementos finitos 3D])[
  Para mallas tetraédricas no estructuradas con elementos cuadráticos, damos un intervalo garantizado del error de energía, calculado en aritmética racional exacta y verificado en Lean. Sirve para auditar anclajes, nodos metálicos y bloques de hormigón sin depender de refinar la malla a ojo.
]

#paper("10, 11, 12", none, [Mampostería, geotecnia y reticulados])[
  Cotas inferiores certificadas para plasticidad con fricción no asociativa en mampostería seca y en suelos y rocas con dilatancia. Peso mínimo de reticulados con pandeo de Euler, certificado globalmente, en casos donde los optimizadores locales quedan atrapados.
]

= Reglamentos argentinos: contradicciones en CIRSOC

Una herramienta automática recorre las fórmulas de los reglamentos buscando saltos, resistencias negativas y valores que se contradicen, y demuestra cada caso en Lean. Los resultados siguientes son preliminares: falta una revisión humana sobre el PDF oficial antes de informarlos a INTI.

+ *CIRSOC 301, ec. (F.7.16).* El denominador figura como $(lambda_"rw" - lambda_w)$ en lugar de $(lambda_"rw" - lambda_"pw")$. En almas de secciones cajón cerca del límite no compacto, el momento nominal resulta negativo.
+ *CIRSOC 301, tabla B.4.1b, caso 21.* Da $lambda_"rw" = "5,70" sqrt(E \/ F_L)$, mientras que el ejemplo 16 de INTI usa $"5,70" sqrt(E \/ F_y)$. Difieren en 28 %, y $F_L$ no está definido para secciones cajón.
+ *CIRSOC 301, sección G.2.1.* Separar apenas más los rigidizadores puede bajar la resistencia al corte del alma hasta 73 %. La regla proviene de AISC 360-05.
+ *CIRSOC 201, §11.6.1.* El umbral de corte en muros a partir del cual se exige armadura mínima es 12 veces el de ACI 318-19.

= Límites y próximos pasos

No todos los trabajos usan el mismo tipo de modelo. La @tab:modelos lo detalla: la mayoría demuestra sus resultados sobre osciladores de un grado de libertad o cadenas de corte (1D), varios validan sobre modelos planos, y solo el trabajo 08 es tridimensional de punta a punta. Ninguno modela todavía un edificio 3D completo con pórtico gravitatorio, interacción P–M o torsión inelástica.

#figure(
  {
    set text(size: 8.6pt)
    set par(justify: false, leading: 0.5em)
    table(
      columns: (12%, 44%, 44%),
      inset: (x: 5pt, y: 4.5pt),
      stroke: none,
      align: left + top,
      table.hline(stroke: 0.9pt),
      th[Trabajo], th[Modelo de los teoremas], th[Validación numérica],
      table.hline(stroke: 0.5pt),
      [01], [Oscilador elastoplástico de 1 GDL con P–Δ; extensión a cadena de corte (1D)], [1 GDL y cadena de 2 pisos (1D)],
      [03], [Cadenas de corte; teoremas generales para continuos 2D y 3D], [Pórticos de corte, pórtico Timoshenko y muro en tensión plana (1D y 2D)],
      [04], [Continuo de corte con rigidez parabólica (1D)], [Pórticos planos de acero de 4 a 20 pisos, OpenSeesPy (2D)],
      [06], [Bloque rígido de Housner, rotación en un plano (2D)], [Mismo modelo, no lineal; vuelco 3D excluido (2D)],
      [07, 16, 17], [Osciladores de 1 GDL: aislador de fricción, aislador con control, dos edificios (1D)], [Mismos modelos con 149 registros (1D)],
      [19], [Dos osciladores inelásticos de 1 GDL (1D)], [149 registros; cadenas de 4 y 8 pisos en OpenSeesPy (1D)],
      [08], [Elasticidad con tetraedros cuadráticos (3D)], [Esquina de Fichera, hasta 50.400 subtetraedros (3D)],
      [10], [Bloques rígidos planos; las pruebas en Lean cubren también 3D], [19 ejemplos, todos planos (2D)],
      [11, 12], [Cuñas Mohr–Coulomb planas; reticulados planos con pandeo (2D)], [16 y 11 ejemplos (2D)],
      [14], [Viga de Euler–Bernoulli sobre apoyos Winkler (1D)], [Viga con 1000 vanos (1D)],
      [15], [Cadena de corte de N pisos (1D)], [Cadena de 4 pisos (1D)],
      [18], [Piso rígido con 3 GDL en planta, fluencia biaxial (2D en planta)], [52 pares de registros de dos componentes],
      table.hline(stroke: 0.9pt),
    )
  },
  caption: [Modelo mecánico de cada trabajo, según los propios artículos. GDL: grados de libertad.],
  kind: table,
) <tab:modelos>

Los trabajos 17, 19, 15, 01, 16, 04, 03, 14, 08, 06 y 07 están listos para enviar a revista; diez paquetes de envío (arXiv y Zenodo, versión 8.0.0) ya están verificados.

El paso siguiente es la torsión en planta. En el trabajo 18, con 52 pares de registros ortogonales, la cota elástica cae por debajo de un tercio con excentricidades de 0,30, y las medianas bajan 53,0 % en el caso elástico y 40,2 % en el no lineal. Hoy esas cotas son conservadoras (entre 8 y 50 veces) y no incluyen la excentricidad de resistencia. *Es nuestro puente con tu trabajo en torsión inelástica*, y nos gustaría acordar con vos el primer caso de referencia.

Otras líneas en curso: conmutación rígido-plástica en continuos (02), energía sísmica mínima en general (05), cotas de fragilidad (09) y cables de tensegrity (13). Todo el código, las demostraciones y los 149 registros se reconstruyen con un único entorno Nix.
