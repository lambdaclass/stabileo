const c302De: Record<string, string> = {
  'c301.t302.yield': "  Ag = {Ag} mm²; Pn = Fy·Ag = {Fy}·{Ag}/1000 = {Pn} kN; φPn = {phi}·Pn = {phiPn} kN  (3.1(a))",
  'c301.t302.rupture': "  Ae = {Ae} mm²; Pn = Fu·Ae = {Fu}·{Ae}/1000 = {Pn} kN; φPn = {phi}·Pn = {phiPn} kN  (3.1(b))",
  'c301.t302.pn': "  Pn = Fcr·Ag = {Fcr}·{Ag}/1000 = {Pn} kN; φPn = {phi}·Pn = {phiPn} kN  (4.2)",
  'c301.t302.phiMn': "  φMn = {phi}·{Mn} = {phiMn} kN·m  (5.1)",
  'c301.t302.roundCompact': "  D/t = {Dt} ≤ 0,114·E/Fy = {lim} → nicht schlank, Q = 1 (Tabelle 2.2.1)",
  'c301.t302.roundQ': "  D/t = {Dt} > 0,114·E/Fy → Q = 0,038·E/(Fy·D/t) + 2/3 = {Q}  (4.2)",
  'c301.t302.wallBe': "  Wand b/t = {bt} > λr = {lamR}: be = {be} mm (4.2.7, f = φc·Fcr, Q = 1)",
  'c301.t302.flange': "  Flansch: b = {b} mm, t = {t} mm, λ = {lam}; λp = {lamP}, λr = {lamR} → {cls}  (Tabelle 2.2.1)",
  'c301.t302.web': "  Steg: h = {h} mm, t = {t} mm, λ = {lam}; λp = {lamP}, λr = {lamR} → {cls}  (Tabelle 2.2.1)",
  'c301.t302.roundShear': "  D/t = {Dt}, L = {L} m: Fvcr = {F} MPa; Vn = 0,5·Fvcr·Ag = {Vn} kN; φVn = {phi}·Vn = {phiVn} kN  (5.2.2)",
  'c301.t302.wallShear': "  Aw = 2·H·t = {Aw} mm²; h/t = {ht}; 2,45·√(E/Fy) = {lim}; Fn/(0,6·Fy) = {Cv}  (5.2)",
  'c301.t302.wallLimit': "  h/t = {ht} > {lim}: CIRSOC 302 (5.2) gibt keine Tragfähigkeit an",
  'c301.t302.torsion': "  Torsion: C = {C} cm³, Fcr = {Fcr} MPa; φTn = {phi}·Fcr·C = {phiTn} kN·m  (6.1)",
  'c301.t302.combined': "  Tu/φTn = {rt} > 0,2: ({ra} + {rx} + {ry}) + ({rv} + {rt})² = {value}  (7.2.1; Tu = {Tu} kN·m)",
  'steelSheet.c302.basis': "CIRSOC 302-2005, {clause}. CIRSOC 301-2018 (A.1) überlässt ihr die rechteckigen und die geschweißten runden Hohlprofile. Wo beide denselben Ausdruck haben, nennt die Rechnung den der CIRSOC 301.",
  'steelSheet.c302.interaction': "Normalkraft, Biegung, Schub und Torsion",
  'steel.fabrication.seamless': "nahtlos",
  'steel.fabrication.seamed': "geschweißt (mit Naht)",
  'steel.sheet.seamUndeclared': "Herstellung des Hohlprofils nicht angegeben: nahtlos η = {rolled}, geschweißt (mit Naht) η = {welded}. Die Zeilen zeigen die Lesart „{shown}“.",
  'verdict.hold.steelSeam': "das Ergebnis hängt davon ab, ob das Hohlprofil eine Naht hat (nahtlos η = {rolled}, geschweißt (mit Naht) η = {welded}): Herstellung des Querschnitts angeben",
};

export default c302De;
