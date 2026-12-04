/**
 * The member checker's working under AISC 360-22 (`a360.*`). The checker is CIRSOC 301's with the
 * 2022 specification's expressions where they differ (`cirsoc301_check.rs` `Spec`), so most lines
 * are CIRSOC's with AISC's numbering (§E.3 → §E3, (E.3.4) → (E3-4), Table B.4.1a → B4.1a); the
 * lines whose expressions differ are written here, per language.
 */
type Lang = 'es' | 'en' | 'pt' | 'de' | 'fr' | 'it' | 'tr' | 'hu' | 'zh';

const COMMA: ReadonlySet<Lang> = new Set(['es', 'pt', 'it']);

/** Decimal commas in the numbers of a formula, for the languages that write them. */
const dec = (lang: Lang, text: string) => (COMMA.has(lang) ? text.replace(/(\d)\.(\d)/g, '$1,$2') : text);

/** CIRSOC 301's clause references in AISC 360's numbering. */
export function aiscNumbering(text: string): string {
  return text
    .replace(/\b([A-K])\.(\d+)\.(\d+)([a-z]?)\b/g, (_whole, l: string, sec: string, eq: string, sfx: string) => (l === 'B' ? `${l}${sec}.${eq}${sfx}` : `${l}${sec}-${eq}${sfx}`))
    .replace(/\b([A-K])\.(\d+)\b/g, '$1$2');
}

interface Words {
  tension: string; angleLeg: string; rolledWeb: string; slenderWeb: string; table: string; case: string; every: string;
  topLoad: string; webLoad: string; elastic: string; of: string; torsional: string; flexTorsional: string; equalLeg: string;
  cubicRoot: string; fnWith: string; mm: string; snug: string; channelF4: string; boxWalls: string; stem: string; roundTube: string;
}

const WORDS: Record<Lang, Words> = {
  en: { tension: 'Tension', angleLeg: 'Angle leg', rolledWeb: 'Rolled web', slenderWeb: 'Slender web', table: 'Table', case: 'case', every: 'Every element within λr·√(Fy/Fn)', topLoad: 'Load on the top flange: Cb divided by 1.4 (Commentary F1, Cb·1.4^(2y/h), y = −h/2)', webLoad: 'Load at the shear center or on the web', elastic: 'elastic lateral-torsional buckling', of: 'of', torsional: 'torsional buckling', flexTorsional: 'flexural-torsional', equalLeg: 'equal-leg angle', cubicRoot: 'least root of E4-4', fnWith: 'Fn with the Fe of E4', mm: 'mm', snug: 'AISC 360-22 E6.2 asks for welded or pretensioned bolted intermediate connectors; snug-tight ones are outside Section E6', channelF4: 'AISC 360-22 F4 covers I-shaped members; a channel with a noncompact web is outside Chapter F', boxWalls: 'Two walls along the depth', stem: 'Tee stem', roundTube: 'Round tube' },
  es: { tension: 'Tracción', angleLeg: 'Ala del ángulo', rolledWeb: 'Alma laminada', slenderWeb: 'Alma esbelta', table: 'Tabla', case: 'caso', every: 'Todo elemento dentro de λr·√(Fy/Fn)', topLoad: 'Carga sobre el ala superior: Cb dividido 1.4 (Comentario F1, Cb·1.4^(2y/h), y = −h/2)', webLoad: 'Carga en el centro de corte o sobre el alma', elastic: 'pandeo lateral-torsional elástico', of: 'de', torsional: 'pandeo torsional', flexTorsional: 'flexo-torsional', equalLeg: 'ángulo de alas iguales', cubicRoot: 'menor raíz de E4-4', fnWith: 'Fn con el Fe de E4', mm: 'mm', snug: 'AISC 360-22 E6.2 pide conectores intermedios soldados o abulonados pretensados; los ajustados sin pretensar quedan fuera de la Sección E6', channelF4: 'AISC 360-22 F4 abarca miembros doble T; un canal con alma no compacta queda fuera del Capítulo F', boxWalls: 'Dos paredes en la altura', stem: 'Alma de la Te', roundTube: 'Tubo circular' },
  pt: { tension: 'Tração', angleLeg: 'Aba da cantoneira', rolledWeb: 'Alma laminada', slenderWeb: 'Alma esbelta', table: 'Tabela', case: 'caso', every: 'Todo elemento dentro de λr·√(Fy/Fn)', topLoad: 'Carga na mesa superior: Cb dividido por 1.4 (Comentário F1, Cb·1.4^(2y/h), y = −h/2)', webLoad: 'Carga no centro de cisalhamento ou na alma', elastic: 'flambagem lateral com torção elástica', of: 'de', torsional: 'flambagem por torção', flexTorsional: 'flexo-torção', equalLeg: 'cantoneira de abas iguais', cubicRoot: 'menor raiz de E4-4', fnWith: 'Fn com o Fe de E4', mm: 'mm', snug: 'A AISC 360-22 E6.2 pede conectores intermediários soldados ou parafusados protendidos; os apenas apertados ficam fora da Seção E6', channelF4: 'A AISC 360-22 F4 abrange perfis I; um perfil U com alma não compacta fica fora do Capítulo F', boxWalls: 'Duas paredes na altura', stem: 'Alma do T', roundTube: 'Tubo circular' },
  de: { tension: 'Zug', angleLeg: 'Winkelschenkel', rolledWeb: 'Gewalzter Steg', slenderWeb: 'Schlanker Steg', table: 'Tabelle', case: 'Fall', every: 'Jedes Element innerhalb λr·√(Fy/Fn)', topLoad: 'Last am Obergurt: Cb geteilt durch 1.4 (Commentary F1, Cb·1.4^(2y/h), y = −h/2)', webLoad: 'Last im Schubmittelpunkt oder am Steg', elastic: 'elastisches Biegedrillknicken', of: 'von', torsional: 'Drillknicken', flexTorsional: 'Biegedrillknicken', equalLeg: 'gleichschenkliger Winkel', cubicRoot: 'kleinste Wurzel von E4-4', fnWith: 'Fn mit dem Fe aus E4', mm: 'mm', snug: 'AISC 360-22 E6.2 verlangt geschweißte oder vorgespannt geschraubte Zwischenverbinder; nur handfest angezogene liegen außerhalb von Abschnitt E6', channelF4: 'AISC 360-22 F4 gilt für I-Querschnitte; ein U-Profil mit nicht kompaktem Steg liegt außerhalb von Kapitel F', boxWalls: 'Zwei Wände über die Höhe', stem: 'T-Steg', roundTube: 'Rundrohr' },
  fr: { tension: 'Traction', angleLeg: 'Aile de la cornière', rolledWeb: 'Âme laminée', slenderWeb: 'Âme élancée', table: 'Tableau', case: 'cas', every: 'Chaque élément dans λr·√(Fy/Fn)', topLoad: 'Charge sur la semelle supérieure : Cb divisé par 1.4 (Commentary F1, Cb·1.4^(2y/h), y = −h/2)', webLoad: 'Charge au centre de cisaillement ou sur l’âme', elastic: 'déversement élastique', of: 'sur', torsional: 'flambement par torsion', flexTorsional: 'flexion-torsion', equalLeg: 'cornière à ailes égales', cubicRoot: 'plus petite racine de E4-4', fnWith: 'Fn avec le Fe de E4', mm: 'mm', snug: 'L’AISC 360-22 E6.2 demande des connecteurs intermédiaires soudés ou boulonnés précontraints ; les boulons simplement serrés sortent de la section E6', channelF4: 'L’AISC 360-22 F4 vise les profilés en I ; un U à âme non compacte sort du chapitre F', boxWalls: 'Deux parois sur la hauteur', stem: 'Âme du T', roundTube: 'Tube rond' },
  it: { tension: 'Trazione', angleLeg: 'Ala dell’angolare', rolledWeb: 'Anima laminata', slenderWeb: 'Anima snella', table: 'Tabella', case: 'caso', every: 'Ogni elemento entro λr·√(Fy/Fn)', topLoad: 'Carico sull’ala superiore: Cb diviso per 1.4 (Commentary F1, Cb·1.4^(2y/h), y = −h/2)', webLoad: 'Carico al centro di taglio o sull’anima', elastic: 'instabilità flesso-torsionale elastica', of: 'su', torsional: 'instabilità torsionale', flexTorsional: 'flesso-torsionale', equalLeg: 'angolare a lati uguali', cubicRoot: 'radice minore di E4-4', fnWith: 'Fn con il Fe di E4', mm: 'mm', snug: 'L’AISC 360-22 E6.2 chiede connettori intermedi saldati o bullonati precaricati; quelli solo serrati sono fuori dalla Sezione E6', channelF4: 'L’AISC 360-22 F4 riguarda le sezioni a I; un profilo a C con anima non compatta è fuori dal Capitolo F', boxWalls: 'Due pareti lungo l’altezza', stem: 'Anima del T', roundTube: 'Tubo tondo' },
  tr: { tension: 'Çekme', angleLeg: 'Korniyer kolu', rolledWeb: 'Haddelenmiş gövde', slenderWeb: 'Narin gövde', table: 'Tablo', case: 'durum', every: 'Her eleman λr·√(Fy/Fn) sınırı içinde', topLoad: 'Yük üst başlıkta: Cb 1.4’e bölünür (Commentary F1, Cb·1.4^(2y/h), y = −h/2)', webLoad: 'Yük kayma merkezinde veya gövdede', elastic: 'elastik yanal burulmalı burkulma', of: '/', torsional: 'burulmalı burkulma', flexTorsional: 'eğilmeli-burulmalı', equalLeg: 'eşit kollu korniyer', cubicRoot: 'E4-4’ün en küçük kökü', fnWith: 'E4’ün Fe değeriyle Fn', mm: 'mm', snug: 'AISC 360-22 E6.2 kaynaklı veya öngermeli bulonlu ara bağlayıcılar ister; yalnızca sıkılmış olanlar Bölüm E6’nın dışındadır', channelF4: 'AISC 360-22 F4 I kesitleri kapsar; kompakt olmayan gövdeli bir U profil Bölüm F’nin dışındadır', boxWalls: 'Yükseklik boyunca iki duvar', stem: 'T gövdesi', roundTube: 'Dairesel boru' },
  hu: { tension: 'Húzás', angleLeg: 'Szögacél szára', rolledWeb: 'Hengerelt gerinc', slenderWeb: 'Karcsú gerinc', table: 'Táblázat', case: 'eset', every: 'Minden elem λr·√(Fy/Fn) alatt', topLoad: 'Teher a felső övön: Cb osztva 1.4-del (Commentary F1, Cb·1.4^(2y/h), y = −h/2)', webLoad: 'Teher a nyírási középpontban vagy a gerincen', elastic: 'rugalmas kifordulás', of: '/', torsional: 'csavarási kihajlás', flexTorsional: 'hajlítási-csavarási', equalLeg: 'egyenlő szárú szögacél', cubicRoot: 'E4-4 legkisebb gyöke', fnWith: 'Fn az E4 szerinti Fe-vel', mm: 'mm', snug: 'Az AISC 360-22 E6.2 hegesztett vagy előfeszített csavaros közbenső kötőelemeket kér; a csak meghúzottak kívül esnek az E6 szakaszon', channelF4: 'Az AISC 360-22 F4 az I szelvényekre vonatkozik; a nem kompakt gerincű U szelvény kívül esik az F fejezeten', boxWalls: 'Két fal a magasság mentén', stem: 'T gerince', roundTube: 'Kör keresztmetszetű cső' },
  zh: { tension: '受拉', angleLeg: '角钢肢', rolledWeb: '轧制腹板', slenderWeb: '细长腹板', table: '表', case: '情况', every: '所有板件均在 λr·√(Fy/Fn) 以内', topLoad: '荷载作用于上翼缘：Cb 除以 1.4（Commentary F1，Cb·1.4^(2y/h)，y = −h/2）', webLoad: '荷载作用于剪心或腹板', elastic: '弹性侧向扭转屈曲', of: '/', torsional: '扭转屈曲', flexTorsional: '弯扭', equalLeg: '等边角钢', cubicRoot: 'E4-4 的最小根', fnWith: '按 E4 的 Fe 计算 Fn', mm: 'mm', snug: 'AISC 360-22 E6.2 要求中间连接件为焊接或预拉螺栓；仅拧紧的螺栓不在 E6 节范围内', channelF4: 'AISC 360-22 F4 适用于工字形构件；腹板非紧凑的槽钢不在 F 章范围内', boxWalls: '沿截面高度的两道壁', stem: 'T 形腹板', roundTube: '圆管' },
};

/** Lines the CIRSOC path writes too, for the shapes it now reads (both namespaces). */
function shared(lang: Lang): Record<string, string> {
  const w = WORDS[lang];
  return Object.fromEntries(Object.entries({
    'g.vnPhi': '  Vn = 0.6·Fy·Aw·Cv = 0.6·{Fy}·{Aw}·{Cv}·10⁻³ = {Vn} kN; φv·Vn = {phi}·Vn = {phiVn} kN',
    'g.box': `  ${w.boxWalls}: h = {h} ${w.mm}, t = {t} ${w.mm}, Aw = 2·h·t = {Aw} mm², h/t = {htw}`,
    'g.tee': `  ${w.stem}: d = {d} ${w.mm}, tw = {tw} ${w.mm}, Aw = {Aw} mm², h/tw = {htw}  (kv = 1.2)`,
    'g.chs': `  ${w.roundTube}: D = {D} ${w.mm}, t = {t} ${w.mm}, Lv = {Lv} ${w.mm}; Fcr = max({F1}, {F2}) ≤ 0.6·Fy → {Fcr} MPa; Vn = Fcr·Ag/2 = {Vn} kN; φv·Vn = 0.90·Vn = {phiVn} kN`,
  }).map(([k, v]) => [k, dec(lang, v)]));
}

/** Chapter F lines for tubes, boxes and solid bars (F.7, F.8, F.11), in both namespaces. */
const CHAPTER_F: Record<Lang, Record<string, string>> = {
  en: {
    'f.boxModuli': '  Z = {Z} mm³, S = {S} mm³ → Mp = {Mp} kN·m  ({eq})',
    'f.boxFlange': '  Flange: b = {b} mm, t = {t} mm, b/t = {lam}; λp = {lamP}, λr = {lamR} → {cls} (Table B.4.1b, case {case})',
    'f.boxWeb': '  Web: h = {h} mm, t = {t} mm, h/t = {lam}; λp = {lamP}, λr = {lamR} → {cls} (Table B.4.1b, case {case})',
    'f.boxFlbNoncompact': '  Noncompact flange: Mn = Mp − (Mp − Fy·S)·(λ − λp)/(λr − λp) = {Mn} kN·m  ({eq})',
    'f.boxFlbSlender': '  Slender flange: be = {be} mm of {b} mm; effective section Se = {Se} mm³ → Mn = Fy·Se = {Mn} kN·m  ({eq})',
    'f.boxWlb': '  Noncompact web: Mn = Mp − (Mp − Fy·S)·(λ − λp)/(λr − λp) = {Mn} kN·m  ({eq})',
    'f.boxLtb': '  Lateral-torsional buckling: ry = {ry} mm, J = {J} mm⁴, Lp = {Lp} mm, Lr = {Lr} mm, Lb = {Lb} mm → Mn = {Mn} kN·m  ({eq})',
    'f.chsModuli': '  Z = {Z} mm³, S = {S} mm³, Mp = Fy·Z = {Mp} kN·m',
    'f.chsCompact': '  D/t = {Dt} ≤ λp = 0.07·E/Fy = {lamP} (compact): Mn = Mp = {Mn} kN·m',
    'f.chsNoncompact': '  λp < D/t = {Dt} ≤ λr = 0.31·E/Fy = {lamR}: Mn = (0.021·E/(D/t) + Fy)·S = {Mn} kN·m',
    'f.chsSlender': '  D/t = {Dt} > λr = 0.31·E/Fy = {lamR}: Mn = 0.33·E/(D/t)·S = {Mn} kN·m',
    'f.solidModuli': '  d = {d} mm, t = {t} mm, Z = {Z} mm³, S = {S} mm³ → Mp = min(Fy·Z, 1.5·Fy·S) = {Mp} kN·m',
    'f.solidYield': '  Lb·d/t² = {LbDt} ≤ 0.08·E/Fy = {lim1} (or weak axis): Mn = Mp = {Mn} kN·m',
    'f.solidInelastic': '  0.08·E/Fy < Lb·d/t² = {LbDt} ≤ 1.9·E/Fy = {lim2}: Mn = Cb·(1.52 − 0.274·(Lb·d/t²)·Fy/E)·My = {Mn} kN·m',
    'f.solidElastic': '  Lb·d/t² = {LbDt} > 1.9·E/Fy = {lim2}: Fcr = 1.9·E·Cb/(Lb·d/t²); Mn = Fcr·S = {Mn} kN·m',
    'refuse.boxGeometry': 'The section\'s plates are not described (h, b, t)',
    'refuse.boxSlenderWeb': 'Slender web: h/t = {lam} > λr = {lamR}, outside §F.7',
    'word.yielding': 'yielding',
    'word.wlb': 'web local buckling',
  },
  es: {
    'f.boxModuli': '  Z = {Z} mm³, S = {S} mm³ → Mp = {Mp} kN·m  ({eq})',
    'f.boxFlange': '  Ala: b = {b} mm, t = {t} mm, b/t = {lam}; λp = {lamP}, λr = {lamR} → {cls} (Tabla B.4,1b, caso {case})',
    'f.boxWeb': '  Alma: h = {h} mm, t = {t} mm, h/t = {lam}; λp = {lamP}, λr = {lamR} → {cls} (Tabla B.4,1b, caso {case})',
    'f.boxFlbNoncompact': '  Ala no compacta: Mn = Mp − (Mp − Fy·S)·(λ − λp)/(λr − λp) = {Mn} kN·m  ({eq})',
    'f.boxFlbSlender': '  Ala esbelta: be = {be} mm de {b} mm; sección efectiva Se = {Se} mm³ → Mn = Fy·Se = {Mn} kN·m  ({eq})',
    'f.boxWlb': '  Alma no compacta: Mn = Mp − (Mp − Fy·S)·(λ − λp)/(λr − λp) = {Mn} kN·m  ({eq})',
    'f.boxLtb': '  Pandeo lateral-torsional: ry = {ry} mm, J = {J} mm⁴, Lp = {Lp} mm, Lr = {Lr} mm, Lb = {Lb} mm → Mn = {Mn} kN·m  ({eq})',
    'f.chsModuli': '  Z = {Z} mm³, S = {S} mm³, Mp = Fy·Z = {Mp} kN·m',
    'f.chsCompact': '  D/t = {Dt} ≤ λp = 0,07·E/Fy = {lamP} (compacta): Mn = Mp = {Mn} kN·m',
    'f.chsNoncompact': '  λp < D/t = {Dt} ≤ λr = 0,31·E/Fy = {lamR}: Mn = (0,021·E/(D/t) + Fy)·S = {Mn} kN·m',
    'f.chsSlender': '  D/t = {Dt} > λr = 0,31·E/Fy = {lamR}: Mn = 0,33·E/(D/t)·S = {Mn} kN·m',
    'f.solidModuli': '  d = {d} mm, t = {t} mm, Z = {Z} mm³, S = {S} mm³ → Mp = min(Fy·Z, 1,5·Fy·S) = {Mp} kN·m',
    'f.solidYield': '  Lb·d/t² = {LbDt} ≤ 0,08·E/Fy = {lim1} (o eje débil): Mn = Mp = {Mn} kN·m',
    'f.solidInelastic': '  0,08·E/Fy < Lb·d/t² = {LbDt} ≤ 1,9·E/Fy = {lim2}: Mn = Cb·(1,52 − 0,274·(Lb·d/t²)·Fy/E)·My = {Mn} kN·m',
    'f.solidElastic': '  Lb·d/t² = {LbDt} > 1,9·E/Fy = {lim2}: Fcr = 1,9·E·Cb/(Lb·d/t²); Mn = Fcr·S = {Mn} kN·m',
    'refuse.boxGeometry': 'Las chapas de la sección no están descriptas (h, b, t)',
    'refuse.boxSlenderWeb': 'Alma esbelta: h/t = {lam} > λr = {lamR}, fuera de §F.7',
    'word.yielding': 'plastificación',
    'word.wlb': 'pandeo local del alma',
  },
  pt: {
    'f.boxModuli': '  Z = {Z} mm³, S = {S} mm³ → Mp = {Mp} kN·m  ({eq})',
    'f.boxFlange': '  Mesa: b = {b} mm, t = {t} mm, b/t = {lam}; λp = {lamP}, λr = {lamR} → {cls} (Tabela B.4,1b, caso {case})',
    'f.boxWeb': '  Alma: h = {h} mm, t = {t} mm, h/t = {lam}; λp = {lamP}, λr = {lamR} → {cls} (Tabela B.4,1b, caso {case})',
    'f.boxFlbNoncompact': '  Mesa não compacta: Mn = Mp − (Mp − Fy·S)·(λ − λp)/(λr − λp) = {Mn} kN·m  ({eq})',
    'f.boxFlbSlender': '  Mesa esbelta: be = {be} mm de {b} mm; seção efetiva Se = {Se} mm³ → Mn = Fy·Se = {Mn} kN·m  ({eq})',
    'f.boxWlb': '  Alma não compacta: Mn = Mp − (Mp − Fy·S)·(λ − λp)/(λr − λp) = {Mn} kN·m  ({eq})',
    'f.boxLtb': '  Flambagem lateral com torção: ry = {ry} mm, J = {J} mm⁴, Lp = {Lp} mm, Lr = {Lr} mm, Lb = {Lb} mm → Mn = {Mn} kN·m  ({eq})',
    'f.chsModuli': '  Z = {Z} mm³, S = {S} mm³, Mp = Fy·Z = {Mp} kN·m',
    'f.chsCompact': '  D/t = {Dt} ≤ λp = 0,07·E/Fy = {lamP} (compacta): Mn = Mp = {Mn} kN·m',
    'f.chsNoncompact': '  λp < D/t = {Dt} ≤ λr = 0,31·E/Fy = {lamR}: Mn = (0,021·E/(D/t) + Fy)·S = {Mn} kN·m',
    'f.chsSlender': '  D/t = {Dt} > λr = 0,31·E/Fy = {lamR}: Mn = 0,33·E/(D/t)·S = {Mn} kN·m',
    'f.solidModuli': '  d = {d} mm, t = {t} mm, Z = {Z} mm³, S = {S} mm³ → Mp = min(Fy·Z, 1,5·Fy·S) = {Mp} kN·m',
    'f.solidYield': '  Lb·d/t² = {LbDt} ≤ 0,08·E/Fy = {lim1} (ou eixo fraco): Mn = Mp = {Mn} kN·m',
    'f.solidInelastic': '  0,08·E/Fy < Lb·d/t² = {LbDt} ≤ 1,9·E/Fy = {lim2}: Mn = Cb·(1,52 − 0,274·(Lb·d/t²)·Fy/E)·My = {Mn} kN·m',
    'f.solidElastic': '  Lb·d/t² = {LbDt} > 1,9·E/Fy = {lim2}: Fcr = 1,9·E·Cb/(Lb·d/t²); Mn = Fcr·S = {Mn} kN·m',
    'refuse.boxGeometry': 'As chapas da seção não estão descritas (h, b, t)',
    'refuse.boxSlenderWeb': 'Alma esbelta: h/t = {lam} > λr = {lamR}, fora de §F.7',
    'word.yielding': 'plastificação',
    'word.wlb': 'flambagem local da alma',
  },
  de: {
    'f.boxModuli': '  Z = {Z} mm³, S = {S} mm³ → Mp = {Mp} kN·m  ({eq})',
    'f.boxFlange': '  Gurt: b = {b} mm, t = {t} mm, b/t = {lam}; λp = {lamP}, λr = {lamR} → {cls} (Tabelle B.4.1b, Fall {case})',
    'f.boxWeb': '  Steg: h = {h} mm, t = {t} mm, h/t = {lam}; λp = {lamP}, λr = {lamR} → {cls} (Tabelle B.4.1b, Fall {case})',
    'f.boxFlbNoncompact': '  Nicht kompakter Gurt: Mn = Mp − (Mp − Fy·S)·(λ − λp)/(λr − λp) = {Mn} kN·m  ({eq})',
    'f.boxFlbSlender': '  Schlanker Gurt: be = {be} mm von {b} mm; wirksamer Querschnitt Se = {Se} mm³ → Mn = Fy·Se = {Mn} kN·m  ({eq})',
    'f.boxWlb': '  Nicht kompakter Steg: Mn = Mp − (Mp − Fy·S)·(λ − λp)/(λr − λp) = {Mn} kN·m  ({eq})',
    'f.boxLtb': '  Biegedrillknicken: ry = {ry} mm, J = {J} mm⁴, Lp = {Lp} mm, Lr = {Lr} mm, Lb = {Lb} mm → Mn = {Mn} kN·m  ({eq})',
    'f.chsModuli': '  Z = {Z} mm³, S = {S} mm³, Mp = Fy·Z = {Mp} kN·m',
    'f.chsCompact': '  D/t = {Dt} ≤ λp = 0.07·E/Fy = {lamP} (kompakt): Mn = Mp = {Mn} kN·m',
    'f.chsNoncompact': '  λp < D/t = {Dt} ≤ λr = 0.31·E/Fy = {lamR}: Mn = (0.021·E/(D/t) + Fy)·S = {Mn} kN·m',
    'f.chsSlender': '  D/t = {Dt} > λr = 0.31·E/Fy = {lamR}: Mn = 0.33·E/(D/t)·S = {Mn} kN·m',
    'f.solidModuli': '  d = {d} mm, t = {t} mm, Z = {Z} mm³, S = {S} mm³ → Mp = min(Fy·Z, 1.5·Fy·S) = {Mp} kN·m',
    'f.solidYield': '  Lb·d/t² = {LbDt} ≤ 0.08·E/Fy = {lim1} (oder schwache Achse): Mn = Mp = {Mn} kN·m',
    'f.solidInelastic': '  0.08·E/Fy < Lb·d/t² = {LbDt} ≤ 1.9·E/Fy = {lim2}: Mn = Cb·(1.52 − 0.274·(Lb·d/t²)·Fy/E)·My = {Mn} kN·m',
    'f.solidElastic': '  Lb·d/t² = {LbDt} > 1.9·E/Fy = {lim2}: Fcr = 1.9·E·Cb/(Lb·d/t²); Mn = Fcr·S = {Mn} kN·m',
    'refuse.boxGeometry': 'Die Bleche des Querschnitts sind nicht beschrieben (h, b, t)',
    'refuse.boxSlenderWeb': 'Schlanker Steg: h/t = {lam} > λr = {lamR}, außerhalb von §F.7',
    'word.yielding': 'Fließen',
    'word.wlb': 'lokales Stegbeulen',
  },
  fr: {
    'f.boxModuli': '  Z = {Z} mm³, S = {S} mm³ → Mp = {Mp} kN·m  ({eq})',
    'f.boxFlange': '  Semelle: b = {b} mm, t = {t} mm, b/t = {lam}; λp = {lamP}, λr = {lamR} → {cls} (Tableau B.4.1b, cas {case})',
    'f.boxWeb': '  Âme: h = {h} mm, t = {t} mm, h/t = {lam}; λp = {lamP}, λr = {lamR} → {cls} (Tableau B.4.1b, cas {case})',
    'f.boxFlbNoncompact': '  Semelle non compacte: Mn = Mp − (Mp − Fy·S)·(λ − λp)/(λr − λp) = {Mn} kN·m  ({eq})',
    'f.boxFlbSlender': '  Semelle élancée: be = {be} mm sur {b} mm; section efficace Se = {Se} mm³ → Mn = Fy·Se = {Mn} kN·m  ({eq})',
    'f.boxWlb': '  Âme non compacte: Mn = Mp − (Mp − Fy·S)·(λ − λp)/(λr − λp) = {Mn} kN·m  ({eq})',
    'f.boxLtb': '  Déversement: ry = {ry} mm, J = {J} mm⁴, Lp = {Lp} mm, Lr = {Lr} mm, Lb = {Lb} mm → Mn = {Mn} kN·m  ({eq})',
    'f.chsModuli': '  Z = {Z} mm³, S = {S} mm³, Mp = Fy·Z = {Mp} kN·m',
    'f.chsCompact': '  D/t = {Dt} ≤ λp = 0.07·E/Fy = {lamP} (compacte): Mn = Mp = {Mn} kN·m',
    'f.chsNoncompact': '  λp < D/t = {Dt} ≤ λr = 0.31·E/Fy = {lamR}: Mn = (0.021·E/(D/t) + Fy)·S = {Mn} kN·m',
    'f.chsSlender': '  D/t = {Dt} > λr = 0.31·E/Fy = {lamR}: Mn = 0.33·E/(D/t)·S = {Mn} kN·m',
    'f.solidModuli': '  d = {d} mm, t = {t} mm, Z = {Z} mm³, S = {S} mm³ → Mp = min(Fy·Z, 1.5·Fy·S) = {Mp} kN·m',
    'f.solidYield': '  Lb·d/t² = {LbDt} ≤ 0.08·E/Fy = {lim1} (ou axe faible): Mn = Mp = {Mn} kN·m',
    'f.solidInelastic': '  0.08·E/Fy < Lb·d/t² = {LbDt} ≤ 1.9·E/Fy = {lim2}: Mn = Cb·(1.52 − 0.274·(Lb·d/t²)·Fy/E)·My = {Mn} kN·m',
    'f.solidElastic': '  Lb·d/t² = {LbDt} > 1.9·E/Fy = {lim2}: Fcr = 1.9·E·Cb/(Lb·d/t²); Mn = Fcr·S = {Mn} kN·m',
    'refuse.boxGeometry': 'Les tôles de la section ne sont pas décrites (h, b, t)',
    'refuse.boxSlenderWeb': 'Âme élancée : h/t = {lam} > λr = {lamR}, hors de §F.7',
    'word.yielding': 'plastification',
    'word.wlb': 'voilement local de l’âme',
  },
  it: {
    'f.boxModuli': '  Z = {Z} mm³, S = {S} mm³ → Mp = {Mp} kN·m  ({eq})',
    'f.boxFlange': '  Ala: b = {b} mm, t = {t} mm, b/t = {lam}; λp = {lamP}, λr = {lamR} → {cls} (Tabella B.4,1b, caso {case})',
    'f.boxWeb': '  Anima: h = {h} mm, t = {t} mm, h/t = {lam}; λp = {lamP}, λr = {lamR} → {cls} (Tabella B.4,1b, caso {case})',
    'f.boxFlbNoncompact': '  Ala non compatta: Mn = Mp − (Mp − Fy·S)·(λ − λp)/(λr − λp) = {Mn} kN·m  ({eq})',
    'f.boxFlbSlender': '  Ala snella: be = {be} mm su {b} mm; sezione efficace Se = {Se} mm³ → Mn = Fy·Se = {Mn} kN·m  ({eq})',
    'f.boxWlb': '  Anima non compatta: Mn = Mp − (Mp − Fy·S)·(λ − λp)/(λr − λp) = {Mn} kN·m  ({eq})',
    'f.boxLtb': '  Instabilità flesso-torsionale: ry = {ry} mm, J = {J} mm⁴, Lp = {Lp} mm, Lr = {Lr} mm, Lb = {Lb} mm → Mn = {Mn} kN·m  ({eq})',
    'f.chsModuli': '  Z = {Z} mm³, S = {S} mm³, Mp = Fy·Z = {Mp} kN·m',
    'f.chsCompact': '  D/t = {Dt} ≤ λp = 0,07·E/Fy = {lamP} (compatta): Mn = Mp = {Mn} kN·m',
    'f.chsNoncompact': '  λp < D/t = {Dt} ≤ λr = 0,31·E/Fy = {lamR}: Mn = (0,021·E/(D/t) + Fy)·S = {Mn} kN·m',
    'f.chsSlender': '  D/t = {Dt} > λr = 0,31·E/Fy = {lamR}: Mn = 0,33·E/(D/t)·S = {Mn} kN·m',
    'f.solidModuli': '  d = {d} mm, t = {t} mm, Z = {Z} mm³, S = {S} mm³ → Mp = min(Fy·Z, 1,5·Fy·S) = {Mp} kN·m',
    'f.solidYield': '  Lb·d/t² = {LbDt} ≤ 0,08·E/Fy = {lim1} (o asse debole): Mn = Mp = {Mn} kN·m',
    'f.solidInelastic': '  0,08·E/Fy < Lb·d/t² = {LbDt} ≤ 1,9·E/Fy = {lim2}: Mn = Cb·(1,52 − 0,274·(Lb·d/t²)·Fy/E)·My = {Mn} kN·m',
    'f.solidElastic': '  Lb·d/t² = {LbDt} > 1,9·E/Fy = {lim2}: Fcr = 1,9·E·Cb/(Lb·d/t²); Mn = Fcr·S = {Mn} kN·m',
    'refuse.boxGeometry': 'Le lamiere della sezione non sono descritte (h, b, t)',
    'refuse.boxSlenderWeb': 'Anima snella: h/t = {lam} > λr = {lamR}, fuori da §F.7',
    'word.yielding': 'plasticizzazione',
    'word.wlb': 'instabilità locale dell’anima',
  },
  tr: {
    'f.boxModuli': '  Z = {Z} mm³, S = {S} mm³ → Mp = {Mp} kN·m  ({eq})',
    'f.boxFlange': '  Başlık: b = {b} mm, t = {t} mm, b/t = {lam}; λp = {lamP}, λr = {lamR} → {cls} (Tablo B.4.1b, durum {case})',
    'f.boxWeb': '  Gövde: h = {h} mm, t = {t} mm, h/t = {lam}; λp = {lamP}, λr = {lamR} → {cls} (Tablo B.4.1b, durum {case})',
    'f.boxFlbNoncompact': '  Kompakt olmayan başlık: Mn = Mp − (Mp − Fy·S)·(λ − λp)/(λr − λp) = {Mn} kN·m  ({eq})',
    'f.boxFlbSlender': '  Narin başlık: be = {be} mm / {b} mm; etkili kesit Se = {Se} mm³ → Mn = Fy·Se = {Mn} kN·m  ({eq})',
    'f.boxWlb': '  Kompakt olmayan gövde: Mn = Mp − (Mp − Fy·S)·(λ − λp)/(λr − λp) = {Mn} kN·m  ({eq})',
    'f.boxLtb': '  Yanal burulmalı burkulma: ry = {ry} mm, J = {J} mm⁴, Lp = {Lp} mm, Lr = {Lr} mm, Lb = {Lb} mm → Mn = {Mn} kN·m  ({eq})',
    'f.chsModuli': '  Z = {Z} mm³, S = {S} mm³, Mp = Fy·Z = {Mp} kN·m',
    'f.chsCompact': '  D/t = {Dt} ≤ λp = 0.07·E/Fy = {lamP} (kompakt): Mn = Mp = {Mn} kN·m',
    'f.chsNoncompact': '  λp < D/t = {Dt} ≤ λr = 0.31·E/Fy = {lamR}: Mn = (0.021·E/(D/t) + Fy)·S = {Mn} kN·m',
    'f.chsSlender': '  D/t = {Dt} > λr = 0.31·E/Fy = {lamR}: Mn = 0.33·E/(D/t)·S = {Mn} kN·m',
    'f.solidModuli': '  d = {d} mm, t = {t} mm, Z = {Z} mm³, S = {S} mm³ → Mp = min(Fy·Z, 1.5·Fy·S) = {Mp} kN·m',
    'f.solidYield': '  Lb·d/t² = {LbDt} ≤ 0.08·E/Fy = {lim1} (veya zayıf eksen): Mn = Mp = {Mn} kN·m',
    'f.solidInelastic': '  0.08·E/Fy < Lb·d/t² = {LbDt} ≤ 1.9·E/Fy = {lim2}: Mn = Cb·(1.52 − 0.274·(Lb·d/t²)·Fy/E)·My = {Mn} kN·m',
    'f.solidElastic': '  Lb·d/t² = {LbDt} > 1.9·E/Fy = {lim2}: Fcr = 1.9·E·Cb/(Lb·d/t²); Mn = Fcr·S = {Mn} kN·m',
    'refuse.boxGeometry': 'Kesitin levhaları tanımlı değil (h, b, t)',
    'refuse.boxSlenderWeb': 'Narin gövde: h/t = {lam} > λr = {lamR}, §F.7 dışında',
    'word.yielding': 'akma',
    'word.wlb': 'gövde yerel burkulması',
  },
  hu: {
    'f.boxModuli': '  Z = {Z} mm³, S = {S} mm³ → Mp = {Mp} kN·m  ({eq})',
    'f.boxFlange': '  Öv: b = {b} mm, t = {t} mm, b/t = {lam}; λp = {lamP}, λr = {lamR} → {cls} (Táblázat B.4.1b, eset {case})',
    'f.boxWeb': '  Gerinc: h = {h} mm, t = {t} mm, h/t = {lam}; λp = {lamP}, λr = {lamR} → {cls} (Táblázat B.4.1b, eset {case})',
    'f.boxFlbNoncompact': '  Nem kompakt öv: Mn = Mp − (Mp − Fy·S)·(λ − λp)/(λr − λp) = {Mn} kN·m  ({eq})',
    'f.boxFlbSlender': '  Karcsú öv: be = {be} mm / {b} mm; hatékony keresztmetszet Se = {Se} mm³ → Mn = Fy·Se = {Mn} kN·m  ({eq})',
    'f.boxWlb': '  Nem kompakt gerinc: Mn = Mp − (Mp − Fy·S)·(λ − λp)/(λr − λp) = {Mn} kN·m  ({eq})',
    'f.boxLtb': '  Kifordulás: ry = {ry} mm, J = {J} mm⁴, Lp = {Lp} mm, Lr = {Lr} mm, Lb = {Lb} mm → Mn = {Mn} kN·m  ({eq})',
    'f.chsModuli': '  Z = {Z} mm³, S = {S} mm³, Mp = Fy·Z = {Mp} kN·m',
    'f.chsCompact': '  D/t = {Dt} ≤ λp = 0.07·E/Fy = {lamP} (kompakt): Mn = Mp = {Mn} kN·m',
    'f.chsNoncompact': '  λp < D/t = {Dt} ≤ λr = 0.31·E/Fy = {lamR}: Mn = (0.021·E/(D/t) + Fy)·S = {Mn} kN·m',
    'f.chsSlender': '  D/t = {Dt} > λr = 0.31·E/Fy = {lamR}: Mn = 0.33·E/(D/t)·S = {Mn} kN·m',
    'f.solidModuli': '  d = {d} mm, t = {t} mm, Z = {Z} mm³, S = {S} mm³ → Mp = min(Fy·Z, 1.5·Fy·S) = {Mp} kN·m',
    'f.solidYield': '  Lb·d/t² = {LbDt} ≤ 0.08·E/Fy = {lim1} (vagy gyenge tengely): Mn = Mp = {Mn} kN·m',
    'f.solidInelastic': '  0.08·E/Fy < Lb·d/t² = {LbDt} ≤ 1.9·E/Fy = {lim2}: Mn = Cb·(1.52 − 0.274·(Lb·d/t²)·Fy/E)·My = {Mn} kN·m',
    'f.solidElastic': '  Lb·d/t² = {LbDt} > 1.9·E/Fy = {lim2}: Fcr = 1.9·E·Cb/(Lb·d/t²); Mn = Fcr·S = {Mn} kN·m',
    'refuse.boxGeometry': 'A keresztmetszet lemezei nincsenek megadva (h, b, t)',
    'refuse.boxSlenderWeb': 'Karcsú gerinc: h/t = {lam} > λr = {lamR}, kívül esik a §F.7-en',
    'word.yielding': 'folyás',
    'word.wlb': 'a gerinc helyi horpadása',
  },
  zh: {
    'f.boxModuli': '  Z = {Z} mm³, S = {S} mm³ → Mp = {Mp} kN·m  ({eq})',
    'f.boxFlange': '  翼缘: b = {b} mm, t = {t} mm, b/t = {lam}; λp = {lamP}, λr = {lamR} → {cls} (表 B.4.1b, 情况 {case})',
    'f.boxWeb': '  腹板: h = {h} mm, t = {t} mm, h/t = {lam}; λp = {lamP}, λr = {lamR} → {cls} (表 B.4.1b, 情况 {case})',
    'f.boxFlbNoncompact': '  非紧凑翼缘: Mn = Mp − (Mp − Fy·S)·(λ − λp)/(λr − λp) = {Mn} kN·m  ({eq})',
    'f.boxFlbSlender': '  细长翼缘: be = {be} mm / {b} mm; 有效截面 Se = {Se} mm³ → Mn = Fy·Se = {Mn} kN·m  ({eq})',
    'f.boxWlb': '  非紧凑腹板: Mn = Mp − (Mp − Fy·S)·(λ − λp)/(λr − λp) = {Mn} kN·m  ({eq})',
    'f.boxLtb': '  侧向扭转屈曲: ry = {ry} mm, J = {J} mm⁴, Lp = {Lp} mm, Lr = {Lr} mm, Lb = {Lb} mm → Mn = {Mn} kN·m  ({eq})',
    'f.chsModuli': '  Z = {Z} mm³, S = {S} mm³, Mp = Fy·Z = {Mp} kN·m',
    'f.chsCompact': '  D/t = {Dt} ≤ λp = 0.07·E/Fy = {lamP} (紧凑): Mn = Mp = {Mn} kN·m',
    'f.chsNoncompact': '  λp < D/t = {Dt} ≤ λr = 0.31·E/Fy = {lamR}: Mn = (0.021·E/(D/t) + Fy)·S = {Mn} kN·m',
    'f.chsSlender': '  D/t = {Dt} > λr = 0.31·E/Fy = {lamR}: Mn = 0.33·E/(D/t)·S = {Mn} kN·m',
    'f.solidModuli': '  d = {d} mm, t = {t} mm, Z = {Z} mm³, S = {S} mm³ → Mp = min(Fy·Z, 1.5·Fy·S) = {Mp} kN·m',
    'f.solidYield': '  Lb·d/t² = {LbDt} ≤ 0.08·E/Fy = {lim1} (或弱轴): Mn = Mp = {Mn} kN·m',
    'f.solidInelastic': '  0.08·E/Fy < Lb·d/t² = {LbDt} ≤ 1.9·E/Fy = {lim2}: Mn = Cb·(1.52 − 0.274·(Lb·d/t²)·Fy/E)·My = {Mn} kN·m',
    'f.solidElastic': '  Lb·d/t² = {LbDt} > 1.9·E/Fy = {lim2}: Fcr = 1.9·E·Cb/(Lb·d/t²); Mn = Fcr·S = {Mn} kN·m',
    'refuse.boxGeometry': '未描述截面板件（h、b、t）',
    'refuse.boxSlenderWeb': '细长腹板：h/t = {lam} > λr = {lamR}，不在 §F.7 范围内',
    'word.yielding': '屈服',
    'word.wlb': '腹板局部屈曲',
  },
};

/** AISC 360-22's own lines: the expressions it writes differently from CIRSOC 301-2018. */
function own(lang: Lang): Record<string, string> {
  const w = WORDS[lang];
  return Object.fromEntries(Object.entries({
    'd.uShearLag': '  U = 1 − x̄/L = 1 − {xBar}/{L} = {U}  (Table D3.1, 2)',
    'd.anHoles': '  An = Ag − n·dh·t + Σs²t/4g = {Ag} − {count}·{dh}·{t} + {stagger} = {An} mm²  (dh + 2 mm, B4.3b)',
    'e.fcrInelastic': '  √(Fy/Fe) = {lam} ≤ 1.5 (Lc/r ≤ 4.71·√(E/Fy)) → Fn = 0.658^(Fy/Fe)·Fy = {Fcr} MPa  (E3-2)',
    'e.fcrElastic': '  √(Fy/Fe) = {lam} > 1.5 (Lc/r > 4.71·√(E/Fy)) → Fn = 0.877·Fe = {Fcr} MPa  (E3-3)',
    'e.pnAe': '  Pn = Fn·Ae = {Fcr}·{Ae}·10⁻³ = {Pn} kN; φc·Pn = 0.90·Pn = {phiPn} kN  (E7-1)',
    'e.e7Element': `  {kind} (${w.table} B4.1a, ${w.case} {case}): b/t = {bt} > λr·√(Fy/Fn) = {lim} → Fel = (c2·λr/λ)²·Fy = {Fel} MPa; be = b·(1 − c1·√(Fel/Fn))·√(Fel/Fn) = {be} ${w.mm} ${w.of} {b} ${w.mm}; c1 = {c1}, c2 = {c2}  (E7-3, E7-5)`,
    'e.e7Full': `  ${w.every}: Ae = Ag  (E7-2)`,
    'e.chsAe': '  D/t = {Dt} > 0.11·E/Fy → Ae = [0.038·E/(Fy·D/t) + 2/3]·Ag = {factor}·Ag  (E7-7)',
    'e.chsCompact': `  D/t = {Dt} ≤ 0.11·E/Fy = {lim} → Ae = Ag  (${w.table} B4.1a, ${w.case} 9; E7-6)`,
    'e.e4Torsional': `  §E4 ${w.torsional}: Fe = [π²·E·Cw/Lcz² + G·J]/(Ix + Iy) = {Fe} MPa  (E4-2)`,
    'e.e4Geometry': '  §E4: xo = {e0} mm, ro² = {ro2} × 100 mm², H = {H}  (E4-8, E4-9)',
    'e.e4Ftb': `  §E4 ${w.flexTorsional}: Fey = {Fes}, Fez = {Fez} → Fe = {Fe} MPa  (E4-3, E4-7)`,
    'e.e4Fcr': `  ${w.fnWith} = {Fcr} MPa  (E3-2, E3-3)`,
    'e.e4AngleSym': `  §E4 ${w.equalLeg}: Fex = {Fex}, Fez = {Fez}, H = {H} → Fe = {Fe} MPa  (E4-3, Cw = 0)`,
    'e.e4AngleAsym': `  §E4 ${w.cubicRoot}: Fex = {Fex}, Fey = {Fey}, Fez = {Fez} → Fe = {Fe} MPa`,
    'f.aiscLoadTop': `  ${w.topLoad}: Cb = {Cb}`,
    'f.aiscLoadWeb': `  ${w.webLoad}: Cb = {Cb}`,
    'f.aiscLp': '  ry = {ry} mm → Lp = 1.76·ry·√(E/Fy) = {Lp} mm  (F2-5)',
    'f.aiscLr': '  rts = {rts} mm, c = {c}, ho = {ho} mm → Lr = 1.95·rts·E/(0.7·Fy)·√(J·c/(Sx·ho) + √((J·c/(Sx·ho))² + 6.76·(0.7·Fy/E)²)) = {Lr} mm; 0.7·Fy·Sx = {Mr} kN·m  (F2-6, F2-7)',
    'f.aiscLtbElastic': `  Lb > Lr → ${w.elastic}: Fcr = Cb·π²·E/(Lb/rts)²·√(1 + 0.078·J·c/(Sx·ho)·(Lb/rts)²); Mn = min(Fcr·Sx, Mp) = {Mn} kN·m  (F2-3, F2-4)`,
    'f.mpPlastic': '  Mp = Fy·Zx = {Mp} kN·m  (F2-1)',
    'g.cv1': '  h/tw = {htw} ≤ 1.10·√(kv·E/Fy) = {lim} → Cv2 = 1.0  (G2-9)',
    'g.cvInelastic': '  Cv2 = 1.10·√(kv·E/Fy)/(h/tw) = {Cv}  (G2-10)',
    'g.cvElastic': `  ${w.slenderWeb}: Cv2 = 1.51·kv·E/((h/tw)²·Fy) = {Cv}  (G2-11)`,
    'g.angle': `  ${w.angleLeg} (G3): b = {b} mm, t = {t} mm, Aw = {Aw} mm², b/t = {bt}, ≤ {lim} → Cv2 = {Cv}  (kv = 1.2)`,
    'g.aiscRolled': `  ${w.rolledWeb}: h/tw = {htw} ≤ 2.24·√(E/Fy) = {lim} → φv = 1.00, Cv1 = 1.0  (G2.1(a), G2-2)`,
    'g.aiscCv1': '  h/tw = {htw}; 1.10·√(kv·E/Fy) = {lim} (kv = 5.34) → Cv1 = {Cv1}, φv = 0.90  (G2-3, G2-4)',
  }).map(([k, v]) => [k, dec(lang, v)]).concat([
    ['refuse.e6SnugAisc', w.snug],
    ['refuse.f4ChannelAisc', w.channelF4],
  ]));
}

/**
 * A steel dictionary with the lines the member checker added and its AISC 360-22 working: every
 * `c301.*` line renumbered under `a360.*`, then AISC's own.
 */
export function withA360(dict: Record<string, string>, lang: Lang): Record<string, string> {
  const c301 = { ...dict, ...Object.fromEntries(Object.entries({ ...shared(lang), ...CHAPTER_F[lang] }).map(([k, v]) => [`c301.${k}`, v])) };
  const a360: Record<string, string> = {};
  for (const [k, v] of Object.entries(c301)) if (k.startsWith('c301.')) a360[`a360.${k.slice(5)}`] = aiscNumbering(v);
  for (const [k, v] of Object.entries(own(lang))) a360[`a360.${k}`] = v;
  return { ...c301, ...a360 };
}

/**
 * A locale's same-as-English list with the checker's lines that read the same in it as in English:
 * the AISC twin of every CIRSOC line already listed (unless AISC writes its own), and the
 * formula-only lines that come out identical.
 */
export function withA360Same(list: readonly string[], lang: Lang): string[] {
  const en = { ...shared('en'), ...CHAPTER_F.en, ...own('en') };
  const mine = { ...shared(lang), ...CHAPTER_F[lang], ...own(lang) };
  const sharedKeys = new Set([...Object.keys(shared('en')), ...Object.keys(CHAPTER_F.en)]);
  const ownKeys = new Set(Object.keys(own('en')));
  const out = new Set(list);
  for (const k of list) if (k.startsWith('c301.') && !ownKeys.has(k.slice(5))) out.add(`a360.${k.slice(5)}`);
  for (const [k, v] of Object.entries(mine)) {
    if (v !== en[k]) continue;
    out.add(`a360.${k}`);
    if (sharedKeys.has(k)) out.add(`c301.${k}`);
  }
  return [...out];
}
