const c302Fr: Record<string, string> = {
  'c301.t302.yield': "  Ag = {Ag} mm²; Pn = Fy·Ag = {Fy}·{Ag}/1000 = {Pn} kN; φPn = {phi}·Pn = {phiPn} kN  (3.1(a))",
  'c301.t302.rupture': "  Ae = {Ae} mm²; Pn = Fu·Ae = {Fu}·{Ae}/1000 = {Pn} kN; φPn = {phi}·Pn = {phiPn} kN  (3.1(b))",
  'c301.t302.pn': "  Pn = Fcr·Ag = {Fcr}·{Ag}/1000 = {Pn} kN; φPn = {phi}·Pn = {phiPn} kN  (4.2)",
  'c301.t302.phiMn': "  φMn = {phi}·{Mn} = {phiMn} kN·m  (5.1)",
  'c301.t302.roundCompact': "  D/t = {Dt} ≤ 0,114·E/Fy = {lim} → non élancée, Q = 1 (tableau 2.2.1)",
  'c301.t302.roundQ': "  D/t = {Dt} > 0,114·E/Fy → Q = 0,038·E/(Fy·D/t) + 2/3 = {Q}  (4.2)",
  'c301.t302.wallBe': "  paroi b/t = {bt} > λr = {lamR}: be = {be} mm (4.2.7, f = φc·Fcr, Q = 1)",
  'c301.t302.flange': "  Semelle: b = {b} mm, t = {t} mm, λ = {lam}; λp = {lamP}, λr = {lamR} → {cls}  (tableau 2.2.1)",
  'c301.t302.web': "  Âme: h = {h} mm, t = {t} mm, λ = {lam}; λp = {lamP}, λr = {lamR} → {cls}  (tableau 2.2.1)",
  'c301.t302.roundShear': "  D/t = {Dt}, L = {L} m: Fvcr = {F} MPa; Vn = 0,5·Fvcr·Ag = {Vn} kN; φVn = {phi}·Vn = {phiVn} kN  (5.2.2)",
  'c301.t302.wallShear': "  Aw = 2·H·t = {Aw} mm²; h/t = {ht}; 2,45·√(E/Fy) = {lim}; Fn/(0,6·Fy) = {Cv}  (5.2)",
  'c301.t302.wallLimit': "  h/t = {ht} > {lim} : CIRSOC 302 (5.2) ne donne pas de résistance",
  'c301.t302.torsion': "  Torsion: C = {C} cm³, Fcr = {Fcr} MPa; φTn = {phi}·Fcr·C = {phiTn} kN·m  (6.1)",
  'c301.t302.combined': "  Tu/φTn = {rt} > 0,2: ({ra} + {rx} + {ry}) + ({rv} + {rt})² = {value}  (7.2.1; Tu = {Tu} kN·m)",
  'steelSheet.c302.basis': "CIRSOC 302-2005, {clause}. CIRSOC 301-2018 (A.1) lui laisse les tubes rectangulaires et les tubes ronds soudés. Là où les deux écrivent la même expression, le calcul cite celle de CIRSOC 301.",
  'steelSheet.c302.interaction': "Effort normal, flexion, cisaillement et torsion",
  'steel.fabrication.seamless': "sans soudure",
  'steel.fabrication.seamed': "soudé (avec soudure)",
  'steel.sheet.seamUndeclared': "Fabrication du tube non déclarée: sans soudure η = {rolled}, soudé (avec soudure) η = {welded}. Les lignes sont la lecture : {shown}.",
  'verdict.hold.steelSeam': "le résultat dépend de la présence d’une soudure dans le tube (sans soudure η = {rolled}, soudé (avec soudure) η = {welded}): déclarez la fabrication de la section",
};

export default c302Fr;
