type Titles = Record<'truss-2d' | 'continuous-beam' | 'three-support-beam' | 'arch' | 'rc-beam' | 'rc-column', [title: string, subtitle: string, use: string]>;

const titles: Record<string, Titles> = {
  en: {
    'truss-2d': ['Truss calculator', 'Drag the joints and see at once whether your truss holds, how much it sags, how much steel it takes and how close it is to the best one.', 'member forces, sag and efficiency of a 2D truss'],
    'continuous-beam': ['Continuous beam', 'Drag the supports and the loads: reactions, moments, shear and deflection follow, with the steel profile that holds.', 'calculator for 2 to 6 supports, with overhangs'],
    'three-support-beam': ['Beam on three supports', 'Move the middle support and find where the beam works least: the largest moment for every position, as you drag.', 'where to put the middle support'],
    arch: ['Arch calculator', 'Drag the crown and see the path of the force, the horizontal thrust and the bending, in a steel tube or a strip of masonry.', 'thrust line, horizontal thrust, bending and buckling'],
    'rc-beam': ['Reinforced concrete beam', 'Give the span and the loads, drag the section and see the bars and stirrups it needs, how hard they work and which depth costs least.', 'bars and stirrups by ACI, Eurocode, CIRSOC, NBR, IS and TS'],
    'rc-column': ['Reinforced concrete column', 'Drag the force on the interaction diagram and the sides of the section: the bars, the ties and the reserve follow as you move.', 'interaction diagram, bars and ties by seven codes'],
  },
  es: {
    'truss-2d': ['Calculadora de reticulados', 'Arrastrá los nudos y mirá en el momento si tu reticulado o cercha aguanta, cuánto baja, cuánto acero lleva y qué tan cerca está del mejor.', 'esfuerzos, descenso y eficiencia de una cercha 2D'],
    'continuous-beam': ['Viga continua', 'Arrastrá los apoyos y las cargas: las reacciones, los momentos, el corte y la deformada acompañan, con el perfil de acero que alcanza.', 'calculadora de 2 a 6 apoyos, con voladizos'],
    'three-support-beam': ['Viga con tres apoyos', 'Mové el apoyo del medio y encontrá dónde trabaja menos la viga: el momento máximo para cada posición, mientras arrastrás.', 'dónde poner el apoyo central'],
    arch: ['Calculadora de arcos', 'Arrastrá la clave y mirá el recorrido de la fuerza, el empuje horizontal y la flexión, en un tubo de acero o en una franja de mampostería.', 'línea de presiones, empuje horizontal, flexión y pandeo'],
    'rc-beam': ['Viga de hormigón armado', 'Poné la luz y las cargas, arrastrá la sección y mirá qué barras y estribos necesita, cuánto trabajan y qué altura cuesta menos.', 'armadura y estribos según CIRSOC, ACI, Eurocódigo, NBR, IS y TS'],
    'rc-column': ['Columna de hormigón armado', 'Arrastrá la fuerza sobre el diagrama de interacción y los lados de la sección: las barras, los estribos y la reserva acompañan.', 'diagrama de interacción, barras y estribos con siete reglamentos'],
  },
  pt: {
    'truss-2d': ['Calculadora de treliças', 'Arraste os nós e veja na hora se a sua treliça aguenta, quanto ela desce, quanto aço leva e quão perto está da melhor.', 'esforços, flecha e eficiência de uma treliça 2D'],
    'continuous-beam': ['Viga contínua', 'Arraste os apoios e as cargas: reações, momentos, cortante e flecha acompanham, com o perfil de aço que resiste.', 'calculadora de 2 a 6 apoios, com balanços'],
    'three-support-beam': ['Viga com três apoios', 'Mova o apoio do meio e descubra onde a viga trabalha menos: o momento máximo para cada posição, enquanto você arrasta.', 'onde colocar o apoio central'],
    arch: ['Calculadora de arcos', 'Arraste o fecho e veja o caminho da força, o empuxo horizontal e a flexão, em um tubo de aço ou em uma faixa de alvenaria.', 'linha de pressões, empuxo horizontal, flexão e flambagem'],
  },
  de: {
    'truss-2d': ['Fachwerk-Rechner', 'Ziehen Sie die Knoten und sehen Sie sofort, ob Ihr Fachwerk trägt, wie weit es sich durchbiegt, wie viel Stahl es braucht und wie nah es am besten ist.', 'Stabkräfte, Durchbiegung und Effizienz eines 2D-Fachwerks'],
    'continuous-beam': ['Durchlaufträger', 'Ziehen Sie Auflager und Lasten: Auflagerkräfte, Momente, Querkraft und Durchbiegung folgen, samt dem Stahlprofil, das ausreicht.', 'Rechner für 2 bis 6 Auflager mit Kragarmen'],
    'three-support-beam': ['Träger auf drei Stützen', 'Verschieben Sie das mittlere Auflager und finden Sie die Stelle, an der der Träger am wenigsten beansprucht wird: das größte Moment für jede Lage, während Sie ziehen.', 'wohin mit dem mittleren Auflager'],
    arch: ['Bogen-Rechner', 'Ziehen Sie den Scheitel und sehen Sie den Weg der Kraft, den Horizontalschub und die Biegung, als Stahlrohr oder als Mauerwerksstreifen.', 'Stützlinie, Horizontalschub, Biegung und Knicken'],
  },
  fr: {
    'truss-2d': ['Calculateur de treillis', 'Déplacez les nœuds et voyez aussitôt si votre treillis tient, de combien il fléchit, combien d’acier il demande et s’il est proche du meilleur.', 'efforts, flèche et efficacité d’un treillis 2D'],
    'continuous-beam': ['Poutre continue', 'Déplacez les appuis et les charges : réactions, moments, effort tranchant et déformée suivent, avec le profilé d’acier qui convient.', 'calcul de 2 à 6 appuis, avec porte-à-faux'],
    'three-support-beam': ['Poutre sur trois appuis', 'Déplacez l’appui central et trouvez où la poutre travaille le moins : le moment maximal pour chaque position, pendant que vous glissez.', 'où placer l’appui central'],
    arch: ['Calculateur d’arcs', 'Déplacez la clé et voyez le chemin de la force, la poussée horizontale et la flexion, dans un tube d’acier ou une bande de maçonnerie.', 'ligne de pression, poussée horizontale, flexion et flambement'],
  },
  tr: {
    'truss-2d': ['Kafes sistem hesaplayıcı', 'Düğümleri sürükleyin; kafesinizin yükü taşıyıp taşımadığını, ne kadar sehim yaptığını, ne kadar çelik gerektirdiğini ve en iyisine ne kadar yakın olduğunu anında görün.', '2B kafesin çubuk kuvvetleri, sehimi ve verimi'],
    'continuous-beam': ['Sürekli kiriş', 'Mesnetleri ve yükleri sürükleyin: tepkiler, momentler, kesme ve sehim, yeterli çelik profille birlikte anında değişir.', '2–6 mesnet ve konsollar için hesaplayıcı'],
    'three-support-beam': ['Üç mesnetli kiriş', 'Ortadaki mesnedi kaydırın ve kirişin en az zorlandığı yeri bulun: sürüklerken her konum için en büyük moment.', 'orta mesnet nereye konmalı'],
    arch: ['Kemer hesaplayıcı', 'Tepe noktasını sürükleyin; çelik boruda veya yığma şeridinde kuvvetin yolunu, yatay itkiyi ve eğilmeyi görün.', 'basınç çizgisi, yatay itki, eğilme ve burkulma'],
  },
  hu: {
    'truss-2d': ['Rácsostartó-kalkulátor', 'Húzza a csomópontokat, és azonnal látja, elbírja-e a tartó a terhet, mennyit hajlik le, mennyi acél kell hozzá, és milyen közel van a legjobbhoz.', 'síkbeli rácsos tartó rúderői, lehajlása és hatékonysága'],
    'continuous-beam': ['Többtámaszú gerenda', 'Húzza a támaszokat és a terheket: a támaszerők, nyomatékok, a nyíróerő és a lehajlás követik, a megfelelő acélszelvénnyel együtt.', 'kalkulátor 2–6 támaszhoz, konzolokkal'],
    'three-support-beam': ['Háromtámaszú gerenda', 'Mozgassa a középső támaszt, és keresse meg, hol a legkisebb az igénybevétel: a legnagyobb nyomaték minden helyzetben, húzás közben.', 'hová kerüljön a középső támasz'],
    arch: ['Ívkalkulátor', 'Húzza az ív tetőpontját, és nézze meg az erő útját, a vízszintes oldalnyomást és a hajlítást acélcsőben vagy falazott sávban.', 'támaszvonal, oldalnyomás, hajlítás és kihajlás'],
  },
  zh: {
    'truss-2d': ['桁架计算器', '拖动节点，立即看到桁架能否承重、下挠多少、用多少钢，以及离最优方案还有多远。', '二维桁架的杆件内力、挠度与效率'],
    'continuous-beam': ['连续梁', '拖动支座和荷载：支座反力、弯矩、剪力和挠度随之变化，并给出够用的型钢。', '2 至 6 个支座的计算器，可带悬臂'],
    'three-support-beam': ['三支座梁', '移动中间支座，找到梁受力最小的位置：拖动时显示每个位置的最大弯矩。', '中间支座放在哪里'],
    arch: ['拱计算器', '拖动拱顶，查看钢管或砌体条带中力的路径、水平推力和弯曲。', '压力线、水平推力、弯曲与屈曲'],
  },
  nl: {
    'truss-2d': ['Vakwerkcalculator', 'Versleep de knopen en zie meteen of uw vakwerk het houdt, hoeveel het doorbuigt, hoeveel staal het vraagt en hoe dicht het bij het beste zit.', 'staafkrachten, doorbuiging en efficiëntie van een 2D-vakwerk'],
    'continuous-beam': ['Doorlopende ligger', 'Versleep de opleggingen en de belastingen: reacties, momenten, dwarskracht en doorbuiging volgen, met het stalen profiel dat voldoet.', 'rekentool voor 2 tot 6 opleggingen, met overstekken'],
    'three-support-beam': ['Ligger op drie steunpunten', 'Verschuif het middelste steunpunt en vind waar de ligger het minst wordt belast: het grootste moment voor elke plaats, terwijl u sleept.', 'waar het middelste steunpunt moet komen'],
    arch: ['Boogcalculator', 'Versleep de top en zie de weg van de kracht, de spatkracht en de buiging, in een stalen buis of een strook metselwerk.', 'druklijn, spatkracht, buiging en knik'],
  },
  it: {
    'truss-2d': ['Calcolatore di travature reticolari', 'Trascina i nodi e vedi subito se la tua reticolare regge, quanto si abbassa, quanto acciaio richiede e quanto è vicina alla migliore.', 'sforzi, abbassamento ed efficienza di una reticolare 2D'],
    'continuous-beam': ['Trave continua', 'Trascina gli appoggi e i carichi: reazioni, momenti, taglio e deformata seguono, con il profilo in acciaio che regge.', 'calcolatore da 2 a 6 appoggi, con sbalzi'],
    'three-support-beam': ['Trave su tre appoggi', 'Sposta l’appoggio centrale e trova dove la trave lavora meno: il momento massimo per ogni posizione, mentre trascini.', 'dove mettere l’appoggio centrale'],
    arch: ['Calcolatore di archi', 'Trascina la chiave e guarda il percorso della forza, la spinta orizzontale e la flessione, in un tubo d’acciaio o in una striscia di muratura.', 'linea delle pressioni, spinta orizzontale, flessione e instabilità'],
  },
  id: {
    'truss-2d': ['Kalkulator rangka batang', 'Geser titik simpul dan langsung lihat apakah rangka Anda kuat, seberapa besar lendutannya, berapa banyak bajanya, dan seberapa dekat dengan yang terbaik.', 'gaya batang, lendutan, dan efisiensi rangka batang 2D'],
    'continuous-beam': ['Balok menerus', 'Geser tumpuan dan beban: reaksi, momen, gaya geser, dan lendutan ikut berubah, beserta profil baja yang cukup kuat.', 'kalkulator untuk 2 hingga 6 tumpuan, dengan kantilever'],
    'three-support-beam': ['Balok dengan tiga tumpuan', 'Geser tumpuan tengah dan temukan tempat balok bekerja paling ringan: momen terbesar untuk setiap posisi, sambil digeser.', 'di mana menaruh tumpuan tengah'],
    arch: ['Kalkulator pelengkung', 'Geser puncaknya dan lihat jalur gaya, gaya dorong horizontal, dan lenturnya, pada pipa baja atau jalur pasangan bata.', 'garis tekan, gaya dorong horizontal, lentur, dan tekuk'],
  },
  ja: {
    'truss-2d': ['トラス計算ツール', '節点をドラッグすると、トラスが荷重に耐えるか、どれだけたわむか、鋼材がどれだけ必要か、最良の案にどれだけ近いかがすぐに分かります。', '2D トラスの部材力・たわみ・効率'],
    'continuous-beam': ['連続梁', '支点と荷重をドラッグすると、反力、曲げモーメント、せん断力、たわみが追従し、耐えられる形鋼も示します。', '支点 2〜6 個、張り出し付きの計算ツール'],
    'three-support-beam': ['3 点支持の梁', '中央の支点を動かして、梁の負担が最も小さくなる位置を見つけます。ドラッグしながら、各位置の最大曲げモーメントが見えます。', '中央の支点をどこに置くか'],
    arch: ['アーチ計算ツール', '頂部をドラッグして、鋼管または組積造の帯における力の流れ、水平推力、曲げを確かめます。', '圧力線・水平推力・曲げ・座屈'],
  },
  vi: {
    'truss-2d': ['Máy tính giàn', 'Kéo các nút và thấy ngay giàn của bạn có chịu được không, võng bao nhiêu, tốn bao nhiêu thép và gần phương án tốt nhất đến đâu.', 'nội lực thanh, độ võng và hiệu quả của giàn 2D'],
    'continuous-beam': ['Dầm liên tục', 'Kéo các gối tựa và tải trọng: phản lực, mô men, lực cắt và độ võng thay đổi theo, kèm thép hình đủ khả năng chịu lực.', 'máy tính cho 2 đến 6 gối tựa, có đầu thừa'],
    'three-support-beam': ['Dầm trên ba gối tựa', 'Di chuyển gối tựa giữa để tìm vị trí dầm chịu lực ít nhất: mô men lớn nhất ở mỗi vị trí, ngay khi bạn kéo.', 'nên đặt gối tựa giữa ở đâu'],
    arch: ['Máy tính vòm', 'Kéo đỉnh vòm để xem đường đi của lực, lực xô ngang và uốn, trong ống thép hoặc một dải khối xây.', 'đường áp lực, lực xô ngang, uốn và mất ổn định'],
  },
  ko: {
    'truss-2d': ['트러스 계산기', '절점을 끌면 트러스가 하중을 견디는지, 얼마나 처지는지, 강재가 얼마나 드는지, 가장 좋은 안에 얼마나 가까운지 바로 볼 수 있습니다.', '2D 트러스의 부재력, 처짐, 효율'],
    'continuous-beam': ['연속보', '지점과 하중을 끌면 반력, 모멘트, 전단력, 처짐이 따라 바뀌고 견딜 수 있는 형강도 알려 줍니다.', '지점 2~6개, 내민보 포함 계산기'],
    'three-support-beam': ['세 지점으로 받친 보', '가운데 지점을 옮겨 보가 가장 적게 힘을 받는 위치를 찾아 보세요. 끄는 동안 위치마다 최대 모멘트가 보입니다.', '가운데 지점을 어디에 둘까'],
    arch: ['아치 계산기', '아치 꼭대기를 끌어 강관이나 조적 띠에서 힘이 지나는 길, 수평 추력, 휨을 확인하세요.', '압력선, 수평 추력, 휨, 좌굴'],
  },
  pl: {
    'truss-2d': ['Kalkulator kratownic', 'Przeciągnij węzły i od razu zobacz, czy kratownica wytrzyma, o ile się ugnie, ile potrzebuje stali i jak blisko jej do najlepszej.', 'siły w prętach, ugięcie i efektywność kratownicy 2D'],
    'continuous-beam': ['Belka ciągła', 'Przeciągnij podpory i obciążenia: reakcje, momenty, siła poprzeczna i ugięcie zmieniają się od razu, razem z wystarczającym profilem stalowym.', 'kalkulator dla 2–6 podpór, ze wspornikami'],
    'three-support-beam': ['Belka na trzech podporach', 'Przesuń środkową podporę i znajdź miejsce, w którym belka pracuje najmniej: największy moment dla każdego położenia, w trakcie przeciągania.', 'gdzie ustawić środkową podporę'],
    arch: ['Kalkulator łuków', 'Przeciągnij wierzchołek i zobacz drogę siły, rozpór i zginanie w rurze stalowej albo w pasie muru.', 'linia ciśnień, rozpór, zginanie i wyboczenie'],
  },
  ru: {
    'truss-2d': ['Калькулятор ферм', 'Перетащите узлы и сразу увидите, выдержит ли ферма нагрузку, насколько прогнётся, сколько стали потребует и насколько близка к лучшей.', 'усилия в стержнях, прогиб и эффективность 2D-фермы'],
    'continuous-beam': ['Неразрезная балка', 'Перетаскивайте опоры и нагрузки: реакции, моменты, поперечная сила и прогиб меняются сразу, вместе с подходящим стальным профилем.', 'калькулятор на 2–6 опор, с консолями'],
    'three-support-beam': ['Балка на трёх опорах', 'Двигайте среднюю опору и найдите место, где балка работает меньше всего: наибольший момент для каждого положения прямо во время перетаскивания.', 'где поставить среднюю опору'],
    arch: ['Калькулятор арок', 'Перетащите замок арки и посмотрите путь силы, распор и изгиб в стальной трубе или в полосе кладки.', 'линия давления, распор, изгиб и устойчивость'],
  },
};

export const STUDIO_IDS = Object.keys(titles.en) as (keyof Titles)[];

/** Title, subtitle and search phrase of each studio, for its page and for the gallery. */
export const studioTitles: Record<string, Record<string, string>> = Object.fromEntries(Object.entries(titles).map(([locale, all]) => [locale,
  Object.fromEntries(Object.entries(all).flatMap(([id, [title, subtitle, use]]) => [[`tools.${id}`, title], [`tools.${id}.subtitle`, subtitle], [`tools.${id}.case`, use]]))]));
