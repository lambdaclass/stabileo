const c302En: Record<string, string> = {
  'c301.t302.yield': "  Ag = {Ag} mm²; Pn = Fy·Ag = {Fy}·{Ag}/1000 = {Pn} kN; φPn = {phi}·Pn = {phiPn} kN  (3.1(a))",
  'c301.t302.rupture': "  Ae = {Ae} mm²; Pn = Fu·Ae = {Fu}·{Ae}/1000 = {Pn} kN; φPn = {phi}·Pn = {phiPn} kN  (3.1(b))",
  'c301.t302.pn': "  Pn = Fcr·Ag = {Fcr}·{Ag}/1000 = {Pn} kN; φPn = {phi}·Pn = {phiPn} kN  (4.2)",
  'c301.t302.phiMn': "  φMn = {phi}·{Mn} = {phiMn} kN·m  (5.1)",
  'c301.t302.roundCompact': "  D/t = {Dt} ≤ 0.114·E/Fy = {lim} → not slender, Q = 1 (Table 2.2.1)",
  'c301.t302.roundQ': "  D/t = {Dt} > 0.114·E/Fy → Q = 0.038·E/(Fy·D/t) + 2/3 = {Q}  (4.2)",
  'c301.t302.wallBe': "  wall b/t = {bt} > λr = {lamR}: be = {be} mm (4.2.7, f = φc·Fcr, Q = 1)",
  'c301.t302.flange': "  Flange: b = {b} mm, t = {t} mm, λ = {lam}; λp = {lamP}, λr = {lamR} → {cls}  (Table 2.2.1)",
  'c301.t302.web': "  Web: h = {h} mm, t = {t} mm, λ = {lam}; λp = {lamP}, λr = {lamR} → {cls}  (Table 2.2.1)",
  'c301.t302.roundShear': "  D/t = {Dt}, L = {L} m: Fvcr = {F} MPa; Vn = 0.5·Fvcr·Ag = {Vn} kN; φVn = {phi}·Vn = {phiVn} kN  (5.2.2)",
  'c301.t302.wallShear': "  Aw = 2·H·t = {Aw} mm²; h/t = {ht}; 2.45·√(E/Fy) = {lim}; Fn/(0.6·Fy) = {Cv}  (5.2)",
  'c301.t302.wallLimit': "  h/t = {ht} > {lim}: CIRSOC 302 (5.2) gives no strength",
  'c301.t302.torsion': "  Torsion: C = {C} cm³, Fcr = {Fcr} MPa; φTn = {phi}·Fcr·C = {phiTn} kN·m  (6.1)",
  'c301.t302.combined': "  Tu/φTn = {rt} > 0.2: ({ra} + {rx} + {ry}) + ({rv} + {rt})² = {value}  (7.2.1; Tu = {Tu} kN·m)",
  'steelSheet.c302.basis': "CIRSOC 302-2005, {clause}. CIRSOC 301-2018 (A.1) leaves rectangular tubes and seamed round ones to it. Where both write the same expression, the working cites CIRSOC 301’s.",
  'steelSheet.c302.interaction': "Axial, flexure, shear and torsion",
  'steel.fabrication.seamless': "seamless",
  'steel.fabrication.seamed': "seamed",
  'steel.sheet.seamUndeclared': "Tube seam not declared: seamless η = {rolled}, seamed η = {welded}. The rows are the reading as {shown}.",
  'verdict.hold.steelSeam': "the result depends on whether the tube has a seam (seamless η = {rolled}, seamed η = {welded}): declare how the section is made",
};

export default c302En;
