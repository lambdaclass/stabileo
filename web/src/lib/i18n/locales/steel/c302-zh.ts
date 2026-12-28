const c302Zh: Record<string, string> = {
  'c301.t302.yield': "  Ag = {Ag} mm²; Pn = Fy·Ag = {Fy}·{Ag}/1000 = {Pn} kN; φPn = {phi}·Pn = {phiPn} kN  (3.1(a))",
  'c301.t302.rupture': "  Ae = {Ae} mm²; Pn = Fu·Ae = {Fu}·{Ae}/1000 = {Pn} kN; φPn = {phi}·Pn = {phiPn} kN  (3.1(b))",
  'c301.t302.pn': "  Pn = Fcr·Ag = {Fcr}·{Ag}/1000 = {Pn} kN; φPn = {phi}·Pn = {phiPn} kN  (4.2)",
  'c301.t302.phiMn': "  φMn = {phi}·{Mn} = {phiMn} kN·m  (5.1)",
  'c301.t302.roundCompact': "  D/t = {Dt} ≤ 0.114·E/Fy = {lim} → 非细柔, Q = 1 (表 2.2.1)",
  'c301.t302.roundQ': "  D/t = {Dt} > 0.114·E/Fy → Q = 0.038·E/(Fy·D/t) + 2/3 = {Q}  (4.2)",
  'c301.t302.wallBe': "  管壁 b/t = {bt} > λr = {lamR}: be = {be} mm (4.2.7, f = φc·Fcr, Q = 1)",
  'c301.t302.flange': "  翼缘: b = {b} mm, t = {t} mm, λ = {lam}; λp = {lamP}, λr = {lamR} → {cls}  (表 2.2.1)",
  'c301.t302.web': "  腹板: h = {h} mm, t = {t} mm, λ = {lam}; λp = {lamP}, λr = {lamR} → {cls}  (表 2.2.1)",
  'c301.t302.roundShear': "  D/t = {Dt}, L = {L} m: Fvcr = {F} MPa; Vn = 0.5·Fvcr·Ag = {Vn} kN; φVn = {phi}·Vn = {phiVn} kN  (5.2.2)",
  'c301.t302.wallShear': "  Aw = 2·H·t = {Aw} mm²; h/t = {ht}; 2.45·√(E/Fy) = {lim}; Fn/(0.6·Fy) = {Cv}  (5.2)",
  'c301.t302.wallLimit': "  h/t = {ht} > {lim}：CIRSOC 302（5.2）未给出承载力",
  'c301.t302.torsion': "  扭转: C = {C} cm³, Fcr = {Fcr} MPa; φTn = {phi}·Fcr·C = {phiTn} kN·m  (6.1)",
  'c301.t302.combined': "  Tu/φTn = {rt} > 0.2: ({ra} + {rx} + {ry}) + ({rv} + {rt})² = {value}  (7.2.1; Tu = {Tu} kN·m)",
  'steelSheet.c302.basis': "CIRSOC 302-2005，{clause}。CIRSOC 301-2018（A.1）将矩形管和有缝圆管交由该规范。两者公式相同时，计算过程引用 CIRSOC 301 的编号。",
  'steelSheet.c302.interaction': "轴力、弯曲、剪切与扭转",
  'steel.fabrication.seamless': "无缝",
  'steel.fabrication.seamed': "有缝",
  'steel.sheet.seamUndeclared': "钢管制造方式未声明: 无缝 η = {rolled}, 有缝 η = {welded}. 各行为按“{shown}”的结果。",
  'verdict.hold.steelSeam': "结果取决于钢管是否有缝 (无缝 η = {rolled}, 有缝 η = {welded}): 请声明截面制造方式",
};

export default c302Zh;
