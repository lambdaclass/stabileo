const c302Pl: Record<string, string> = {
  'c301.t302.yield': "  Ag = {Ag} mm²; Pn = Fy·Ag = {Fy}·{Ag}/1000 = {Pn} kN; φPn = {phi}·Pn = {phiPn} kN  (3.1(a))",
  'c301.t302.rupture': "  Ae = {Ae} mm²; Pn = Fu·Ae = {Fu}·{Ae}/1000 = {Pn} kN; φPn = {phi}·Pn = {phiPn} kN  (3.1(b))",
  'c301.t302.pn': "  Pn = Fcr·Ag = {Fcr}·{Ag}/1000 = {Pn} kN; φPn = {phi}·Pn = {phiPn} kN  (4.2)",
  'c301.t302.phiMn': "  φMn = {phi}·{Mn} = {phiMn} kN·m  (5.1)",
  'c301.t302.roundCompact': "  D/t = {Dt} ≤ 0,114·E/Fy = {lim} → niesmukła, Q = 1 (tablica 2.2.1)",
  'c301.t302.roundQ': "  D/t = {Dt} > 0,114·E/Fy → Q = 0,038·E/(Fy·D/t) + 2/3 = {Q}  (4.2)",
  'c301.t302.wallBe': "  ścianka b/t = {bt} > λr = {lamR}: be = {be} mm (4.2.7, f = φc·Fcr, Q = 1)",
  'c301.t302.flange': "  Pas: b = {b} mm, t = {t} mm, λ = {lam}; λp = {lamP}, λr = {lamR} → {cls}  (tablica 2.2.1)",
  'c301.t302.web': "  Środnik: h = {h} mm, t = {t} mm, λ = {lam}; λp = {lamP}, λr = {lamR} → {cls}  (tablica 2.2.1)",
  'c301.t302.roundShear': "  D/t = {Dt}, L = {L} m: Fvcr = {F} MPa; Vn = 0,5·Fvcr·Ag = {Vn} kN; φVn = {phi}·Vn = {phiVn} kN  (5.2.2)",
  'c301.t302.wallShear': "  Aw = 2·H·t = {Aw} mm²; h/t = {ht}; 2,45·√(E/Fy) = {lim}; Fn/(0,6·Fy) = {Cv}  (5.2)",
  'c301.t302.wallLimit': "  h/t = {ht} > {lim}: CIRSOC 302 (5.2) nie podaje nośności",
  'c301.t302.torsion': "  Skręcanie: C = {C} cm³, Fcr = {Fcr} MPa; φTn = {phi}·Fcr·C = {phiTn} kN·m  (6.1)",
  'c301.t302.combined': "  Tu/φTn = {rt} > 0,2: ({ra} + {rx} + {ry}) + ({rv} + {rt})² = {value}  (7.2.1; Tu = {Tu} kN·m)",
  'steelSheet.c302.basis': "CIRSOC 302-2005, {clause}. CIRSOC 301-2018 (A.1) pozostawia jej rury prostokątne i okrągłe ze szwem. Gdzie obie podają to samo wyrażenie, obliczenie przywołuje CIRSOC 301.",
  'steelSheet.c302.interaction': "Siła osiowa, zginanie, ścinanie i skręcanie",
  'steel.fabrication.seamless': "bez szwu",
  'steel.fabrication.seamed': "ze szwem",
  'steel.sheet.seamUndeclared': "Nie zadeklarowano wykonania rury: bez szwu η = {rolled}, ze szwem η = {welded}. Wiersze pokazują odczyt: {shown}.",
  'verdict.hold.steelSeam': "wynik zależy od tego, czy rura ma szew (bez szwu η = {rolled}, ze szwem η = {welded}): zadeklaruj sposób wykonania przekroju",
};

export default c302Pl;
