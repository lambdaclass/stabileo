const c302Ko: Record<string, string> = {
  'c301.t302.yield': "  Ag = {Ag} mm²; Pn = Fy·Ag = {Fy}·{Ag}/1000 = {Pn} kN; φPn = {phi}·Pn = {phiPn} kN  (3.1(a))",
  'c301.t302.rupture': "  Ae = {Ae} mm²; Pn = Fu·Ae = {Fu}·{Ae}/1000 = {Pn} kN; φPn = {phi}·Pn = {phiPn} kN  (3.1(b))",
  'c301.t302.pn': "  Pn = Fcr·Ag = {Fcr}·{Ag}/1000 = {Pn} kN; φPn = {phi}·Pn = {phiPn} kN  (4.2)",
  'c301.t302.phiMn': "  φMn = {phi}·{Mn} = {phiMn} kN·m  (5.1)",
  'c301.t302.roundCompact': "  D/t = {Dt} ≤ 0.114·E/Fy = {lim} → 세장하지 않음, Q = 1 (표 2.2.1)",
  'c301.t302.roundQ': "  D/t = {Dt} > 0.114·E/Fy → Q = 0.038·E/(Fy·D/t) + 2/3 = {Q}  (4.2)",
  'c301.t302.wallBe': "  관벽 b/t = {bt} > λr = {lamR}: be = {be} mm (4.2.7, f = φc·Fcr, Q = 1)",
  'c301.t302.flange': "  플랜지: b = {b} mm, t = {t} mm, λ = {lam}; λp = {lamP}, λr = {lamR} → {cls}  (표 2.2.1)",
  'c301.t302.web': "  복부: h = {h} mm, t = {t} mm, λ = {lam}; λp = {lamP}, λr = {lamR} → {cls}  (표 2.2.1)",
  'c301.t302.roundShear': "  D/t = {Dt}, L = {L} m: Fvcr = {F} MPa; Vn = 0.5·Fvcr·Ag = {Vn} kN; φVn = {phi}·Vn = {phiVn} kN  (5.2.2)",
  'c301.t302.wallShear': "  Aw = 2·H·t = {Aw} mm²; h/t = {ht}; 2.45·√(E/Fy) = {lim}; Fn/(0.6·Fy) = {Cv}  (5.2)",
  'c301.t302.wallLimit': "  h/t = {ht} > {lim}: CIRSOC 302 (5.2)에 강도 규정이 없음",
  'c301.t302.torsion': "  비틀림: C = {C} cm³, Fcr = {Fcr} MPa; φTn = {phi}·Fcr·C = {phiTn} kN·m  (6.1)",
  'c301.t302.combined': "  Tu/φTn = {rt} > 0.2: ({ra} + {rx} + {ry}) + ({rv} + {rt})² = {value}  (7.2.1; Tu = {Tu} kN·m)",
  'steelSheet.c302.basis': "CIRSOC 302-2005, {clause}. CIRSOC 301-2018(A.1)은 각형 강관과 이음매 있는 원형 강관을 이 기준에 맡긴다. 두 기준의 식이 같으면 계산에는 CIRSOC 301의 번호를 표시한다.",
  'steelSheet.c302.interaction': "축력·휨·전단·비틀림",
  'steel.fabrication.seamless': "이음매 없음",
  'steel.fabrication.seamed': "이음매 있음",
  'steel.sheet.seamUndeclared': "강관 제작 방식 미지정: 이음매 없음 η = {rolled}, 이음매 있음 η = {welded}. 각 행은 «{shown}»으로 본 결과.",
  'verdict.hold.steelSeam': "결과는 강관의 이음매 유무에 따라 달라짐 (이음매 없음 η = {rolled}, 이음매 있음 η = {welded}): 단면 제작 방식을 지정하세요",
};

export default c302Ko;
