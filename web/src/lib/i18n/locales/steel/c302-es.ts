const c302Es: Record<string, string> = {
  'c301.t302.yield': "  Ag = {Ag} mm²; Pn = Fy·Ag = {Fy}·{Ag}/1000 = {Pn} kN; φPn = {phi}·Pn = {phiPn} kN  (3.1(a))",
  'c301.t302.rupture': "  Ae = {Ae} mm²; Pn = Fu·Ae = {Fu}·{Ae}/1000 = {Pn} kN; φPn = {phi}·Pn = {phiPn} kN  (3.1(b))",
  'c301.t302.pn': "  Pn = Fcr·Ag = {Fcr}·{Ag}/1000 = {Pn} kN; φPn = {phi}·Pn = {phiPn} kN  (4.2)",
  'c301.t302.phiMn': "  φMn = {phi}·{Mn} = {phiMn} kN·m  (5.1)",
  'c301.t302.roundCompact': "  D/t = {Dt} ≤ 0,114·E/Fy = {lim} → no esbelta, Q = 1 (Tabla 2.2.1)",
  'c301.t302.roundQ': "  D/t = {Dt} > 0,114·E/Fy → Q = 0,038·E/(Fy·D/t) + 2/3 = {Q}  (4.2)",
  'c301.t302.wallBe': "  pared b/t = {bt} > λr = {lamR}: be = {be} mm (4.2.7, f = φc·Fcr, Q = 1)",
  'c301.t302.flange': "  Ala: b = {b} mm, t = {t} mm, λ = {lam}; λp = {lamP}, λr = {lamR} → {cls}  (Tabla 2.2.1)",
  'c301.t302.web': "  Alma: h = {h} mm, t = {t} mm, λ = {lam}; λp = {lamP}, λr = {lamR} → {cls}  (Tabla 2.2.1)",
  'c301.t302.roundShear': "  D/t = {Dt}, L = {L} m: Fvcr = {F} MPa; Vn = 0,5·Fvcr·Ag = {Vn} kN; φVn = {phi}·Vn = {phiVn} kN  (5.2.2)",
  'c301.t302.wallShear': "  Aw = 2·H·t = {Aw} mm²; h/t = {ht}; 2,45·√(E/Fy) = {lim}; Fn/(0,6·Fy) = {Cv}  (5.2)",
  'c301.t302.wallLimit': "  h/t = {ht} > {lim}: CIRSOC 302 (5.2) no da resistencia",
  'c301.t302.torsion': "  Torsión: C = {C} cm³, Fcr = {Fcr} MPa; φTn = {phi}·Fcr·C = {phiTn} kN·m  (6.1)",
  'c301.t302.combined': "  Tu/φTn = {rt} > 0,2: ({ra} + {rx} + {ry}) + ({rv} + {rt})² = {value}  (7.2.1; Tu = {Tu} kN·m)",
  'steelSheet.c302.basis': "CIRSOC 302-2005, {clause}. CIRSOC 301-2018 (A.1) le deja los tubos rectangulares y los circulares con costura. Donde los dos escriben la misma expresión, el cálculo cita la de CIRSOC 301.",
  'steelSheet.c302.interaction': "Axil, flexión, corte y torsión",
  'steel.fabrication.seamless': "sin costura",
  'steel.fabrication.seamed': "con costura",
  'steel.sheet.seamUndeclared': "Fabricación del tubo no declarada: sin costura η = {rolled}, con costura η = {welded}. Las filas son la lectura como {shown}.",
  'verdict.hold.steelSeam': "el resultado depende de si el tubo tiene costura (sin costura η = {rolled}, con costura η = {welded}): declará la fabricación de la sección",
};

export default c302Es;
