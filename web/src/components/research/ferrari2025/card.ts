import { publicI18n } from '../../../lib/i18n/store.svelte';

export const ferrariCard = {
  en: {
    title: 'Roorda frame: critical load and post-buckling slope',
    lead: 'The Roorda frame buckles asymmetrically. Its critical load and the linear coefficient α of λ/λ₁ meet the benchmark tolerances. The quadratic coefficient β exceeds its tolerance.',
  },
  es: {
    title: 'Pórtico de Roorda: carga crítica y pendiente poscrítica',
    lead: 'El pórtico de Roorda pandea de forma asimétrica. La carga crítica y el coeficiente lineal α de λ/λ₁ cumplen las tolerancias del benchmark. El coeficiente cuadrático β supera su tolerancia.',
  },
  pt: {
    title: 'Pórtico de Roorda: carga crítica e inclinação pós-crítica',
    lead: 'O pórtico de Roorda flamba de forma assimétrica. A carga crítica e o coeficiente linear α de λ/λ₁ atendem às tolerâncias do benchmark. O coeficiente quadrático β excede sua tolerância.',
  },
  de: {
    title: 'Roorda-Rahmen: kritische Last und Anfangssteigung im Nachbeulbereich',
    lead: 'Der Roorda-Rahmen knickt unsymmetrisch aus. Die kritische Last und der lineare Koeffizient α von λ/λ₁ liegen innerhalb der Benchmark-Toleranzen. Der quadratische Koeffizient β überschreitet seine Toleranz.',
  },
  fr: {
    title: 'Portique de Roorda : charge critique et pente post-critique',
    lead: 'Le portique de Roorda flambe de façon asymétrique. La charge critique et le coefficient linéaire α de λ/λ₁ respectent les tolérances du benchmark. Le coefficient quadratique β dépasse sa tolérance.',
  },
  tr: {
    title: 'Roorda çerçevesi: kritik yük ve burkulma sonrası eğim',
    lead: 'Roorda çerçevesi asimetrik burkulur. Kritik yük ve λ/λ₁ ifadesinin doğrusal katsayısı α karşılaştırma toleransları içindedir. İkinci dereceden katsayı β toleransını aşar.',
  },
  hu: {
    title: 'Roorda-keret: kritikus teher és posztkritikus meredekség',
    lead: 'A Roorda-keret aszimmetrikusan hajlik ki. A kritikus teher és a λ/λ₁ lineáris α együtthatója a vizsgálat tűrésein belül van. A másodfokú β együttható túllépi a tűrést.',
  },
  it: {
    title: "Telaio di Roorda: carico critico e pendenza postcritica",
    lead: "Il telaio di Roorda perde stabilità in modo asimmetrico. Il carico critico e il coefficiente lineare α di λ/λ₁ rispettano le tolleranze del benchmark. Il coefficiente quadratico β supera la propria tolleranza.",
  },
  zh: {
    title: 'Roorda 框架：临界荷载与后屈曲斜率',
    lead: 'Roorda 框架发生非对称屈曲。临界荷载和 λ/λ₁ 的一次系数 α 符合基准算例的容差，二次系数 β 超出容差。',
  },
  nl: {
    title: "Roorda-portaal: kritieke belasting en helling na knik",
    lead: "Het Roorda-portaal knikt asymmetrisch. De kritieke belasting en de lineaire coëfficiënt α van λ/λ₁ voldoen aan de benchmarktoleranties. De kwadratische coëfficiënt β overschrijdt zijn tolerantie.",
  },
  ru: {
    title: "Рама Рурды: критическая нагрузка и наклон закритической ветви",
    lead: "Рама Рурды теряет устойчивость несимметрично. Её критическая нагрузка и линейный коэффициент α для λ/λ₁ укладываются в допуски эталона. Квадратичный коэффициент β выходит за свой допуск.",
  },
  id: {
    title: "Portal Roorda: beban kritis dan kemiringan pasca-tekuk",
    lead: "Portal Roorda menekuk secara asimetris. Beban kritisnya dan koefisien linear α dari λ/λ₁ memenuhi toleransi benchmark. Koefisien kuadratik β melampaui toleransinya.",
  },
  ja: {
    title: "Roorda フレーム: 座屈荷重と座屈後の勾配",
    lead: "Roorda フレームは非対称に座屈します。座屈荷重と λ/λ₁ の一次係数 α はベンチマークの許容値を満たします。二次係数 β は許容値を超えています。",
  },
  vi: {
    title: "Khung Roorda: tải tới hạn và độ dốc sau mất ổn định",
    lead: "Khung Roorda mất ổn định không đối xứng. Tải tới hạn và hệ số tuyến tính α của λ/λ₁ đáp ứng dung sai của bài toán chuẩn. Hệ số bậc hai β vượt quá dung sai của nó.",
  },
  ko: {
    title: "Roorda 골조: 임계하중과 좌굴 후 기울기",
    lead: "Roorda 골조는 비대칭으로 좌굴합니다. 임계하중과 λ/λ₁의 선형 계수 α는 벤치마크 허용 오차를 충족합니다. 2차 계수 β는 허용 오차를 벗어납니다.",
  },
  pl: {
    title: "Rama Roorda: obciążenie krytyczne i nachylenie ścieżki pokrytycznej",
    lead: "Rama Roorda ulega wyboczeniu asymetrycznemu. Jej obciążenie krytyczne i liniowy współczynnik α dla λ/λ₁ mieszczą się w tolerancjach przykładu porównawczego. Współczynnik kwadratowy β przekracza swoją tolerancję.",
  },
};

export const ferrariLocale = (): keyof typeof ferrariCard => (publicI18n.locale in ferrariCard ? publicI18n.locale as keyof typeof ferrariCard : 'en');
export const ferrariCardCopy = () => ferrariCard[ferrariLocale()];
