const c302Ja: Record<string, string> = {
  'c301.t302.yield': "  Ag = {Ag} mm²; Pn = Fy·Ag = {Fy}·{Ag}/1000 = {Pn} kN; φPn = {phi}·Pn = {phiPn} kN  (3.1(a))",
  'c301.t302.rupture': "  Ae = {Ae} mm²; Pn = Fu·Ae = {Fu}·{Ae}/1000 = {Pn} kN; φPn = {phi}·Pn = {phiPn} kN  (3.1(b))",
  'c301.t302.pn': "  Pn = Fcr·Ag = {Fcr}·{Ag}/1000 = {Pn} kN; φPn = {phi}·Pn = {phiPn} kN  (4.2)",
  'c301.t302.phiMn': "  φMn = {phi}·{Mn} = {phiMn} kN·m  (5.1)",
  'c301.t302.roundCompact': "  D/t = {Dt} ≤ 0.114·E/Fy = {lim} → 細長でない, Q = 1 (表 2.2.1)",
  'c301.t302.roundQ': "  D/t = {Dt} > 0.114·E/Fy → Q = 0.038·E/(Fy·D/t) + 2/3 = {Q}  (4.2)",
  'c301.t302.wallBe': "  管壁 b/t = {bt} > λr = {lamR}: be = {be} mm (4.2.7, f = φc·Fcr, Q = 1)",
  'c301.t302.flange': "  フランジ: b = {b} mm, t = {t} mm, λ = {lam}; λp = {lamP}, λr = {lamR} → {cls}  (表 2.2.1)",
  'c301.t302.web': "  ウェブ: h = {h} mm, t = {t} mm, λ = {lam}; λp = {lamP}, λr = {lamR} → {cls}  (表 2.2.1)",
  'c301.t302.roundShear': "  D/t = {Dt}, L = {L} m: Fvcr = {F} MPa; Vn = 0.5·Fvcr·Ag = {Vn} kN; φVn = {phi}·Vn = {phiVn} kN  (5.2.2)",
  'c301.t302.wallShear': "  Aw = 2·H·t = {Aw} mm²; h/t = {ht}; 2.45·√(E/Fy) = {lim}; Fn/(0.6·Fy) = {Cv}  (5.2)",
  'c301.t302.wallLimit': "  h/t = {ht} > {lim}：CIRSOC 302（5.2）に耐力の規定がない",
  'c301.t302.torsion': "  ねじり: C = {C} cm³, Fcr = {Fcr} MPa; φTn = {phi}·Fcr·C = {phiTn} kN·m  (6.1)",
  'c301.t302.combined': "  Tu/φTn = {rt} > 0.2: ({ra} + {rx} + {ry}) + ({rv} + {rt})² = {value}  (7.2.1; Tu = {Tu} kN·m)",
  'steelSheet.c302.basis': "CIRSOC 302-2005、{clause}。CIRSOC 301-2018（A.1）は角形鋼管と継目のある円形鋼管をこの規準に委ねる。両者の式が同じ箇所では、計算に CIRSOC 301 の番号を示す。",
  'steelSheet.c302.interaction': "軸力・曲げ・せん断・ねじり",
  'steel.fabrication.seamless': "継目なし",
  'steel.fabrication.seamed': "継目あり",
  'steel.sheet.seamUndeclared': "鋼管の製作方法が未宣言: 継目なし η = {rolled}, 継目あり η = {welded}. 各行は「{shown}」とした結果。",
  'verdict.hold.steelSeam': "結果は鋼管の継目の有無による (継目なし η = {rolled}, 継目あり η = {welded}): 断面の製作方法を宣言してください",
};

export default c302Ja;
