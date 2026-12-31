import type { PostBody } from '../../types';
import { nextReleaseAdvisoryBlocks } from '../../next-release-advisories';

const body: PostBody = {
  "title": "Güvenlik uyarıları: hangi sonuçlar değişti ve ne yapılmalı",
  "excerpt": "Yanlış veya güvensiz tarafta sonuç verebilecek Stabileo kusurları: kimi etkiledikleri, bir modelin etkilenip etkilenmediğinin nasıl anlaşılacağı, bu arada ne yapılması gerektiği ve ne zaman düzeltildikleri.",
  "blocks": [
    {
      "k": "p",
      "t": "Stabileo'nun sonuçları gerçek yapıların tasarımında kullanılıyor. Yanlış, özellikle de güvensiz tarafta bir sonuç üretmiş olabilecek bir kusur bulduğumuzda bunu bir güvenlik uyarısı olarak yayımlıyoruz: neyin yanlış olduğu, hangi modelleri etkilediği, bunların nasıl tanınacağı, düzeltme yayına girene kadar ne yapılacağı ve hâlihazırda kullanılmış sonuçlarda neyin yeniden kontrol edileceği."
    },
    {
      "k": "p",
      "t": "Bu kusurların neredeyse tamamını kendi doğrulama programımız buldu: diğer yedi sonlu eleman programıyla karşılaştırma, yayımlanmış çözümlü örnekler, fiziksel değişmez testleri ve her elemanın türetilişinin incelenmesi. Bunları yayımlamak bu çalışmanın bir parçasıdır: bildirilmeyen bir kusur, daha önce teslim edilmiş hesaplarda kalmaya devam eder."
    },
    {
      "k": "note",
      "t": "12 Kasım 2026 itibarıyla durum: SA-2026-001 ile 004 arası 0.2.0 sürümünde, SA-2026-005 ile 020 arası 0.3.0 sürümünde, SA-2026-021 ile 024 arası 0.4.0 sürümünde ve SA-2026-025 ile 047 arası 0.5.0 sürümünde iki istisna dışında düzeltildi. SA-2026-040 için burulma kontrolü eksik olarak işaretlenir. SA-2026-044 için #758 kapanana kadar 2D plastik göçme hesabı reddedilmeye devam eder. SA-2026-048, 0.5.0 sürümünden sonra düzeltildi ve 8 Kasım 2026 tarihinden beri stabileo.com üzerinde yayında. SA-2026-049, SA-2026-050, SA-2026-051, SA-2026-052 ve SA-2026-053, 0.5.0 sürümünden sonra düzeltildi ve 9 Kasım 2026 tarihinden beri stabileo.com üzerinde yayında. Bunları yayımlamak, sonuçları nasıl doğruladığımızın bir parçasıdır; hâlâ açık oldukları anlamına gelmez. Bir uyarı, değişikliğin var olmasıyla değil, düzeltme stabileo.com'da yayına girdiğinde düzeltilmiş sayılır. Bir uyarı açık olduğu sürece önerilen geçici çözümü uygulayın ve imzalamadan önce etkilenen sonucu elle kontrol edin. SA-2026-054 — Taslak: düzeltme henüz birleştirilmedi veya yayınlanmadı. SA-2026-055 — Taslak: düzeltme henüz birleştirilmedi veya yayınlanmadı. SA-2026-056 — Taslak: çözülmedi; hiçbir düzeltme birleştirilmedi veya yayımlanmadı. SA-2026-057 — Taslak: düzeltme henüz birleştirilmedi veya yayınlanmadı. SA-2026-059 — PR #1921 ile düzeltildi, sürüm yayını bekleniyor. SA-2026-060 — Taslak: yerel düzeltme inceleme ve yayın bekliyor. SA-2026-062 — Taslak: yerel düzeltme inceleme ve yayın bekliyor."
    },
    {
      "k": "note",
      "t": "SA-2026-058 — PR #1922 ile düzeltildi, sürüm yayını bekleniyor."
    },
    {
      "k": "note",
      "t": "SA-2026-061 — PR #1952 içinde düzeltildi, yayın bekleniyor."
    },
    {
      "k": "note",
      "t": "SA-2026-063 — PR #2009 ile düzeltildi, sürüm yayını bekleniyor."
    },
    {"k": "note", "t": "SA-2026-064 — 0.6.1 sürümünde düzeltildi."},
    {"k": "ext", "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-064-steel-cb-combination.md", "label": "SA-2026-064", "t": "Etkilenen girdiler ve yapılacak işlemler."},
    {"k": "note", "t": "SA-2026-065 — 0.6.1 sürümünde düzeltildi."},
    {"k": "ext", "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-065-snow-roof-step.md", "label": "SA-2026-065", "t": "Etkilenen girdiler ve yapılacak işlemler."},
    {"k": "note", "t": "SA-2026-066 — 0.6.1 sürümünde düzeltildi."},
    {"k": "ext", "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-066-cirsoc201-transverse-cm.md", "label": "SA-2026-066", "t": "Etkilenen girdiler ve yapılacak işlemler."},
    {"k": "note", "t": "SA-2026-067 — 0.6.1 sürümünde düzeltildi."},
    {"k": "ext", "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-067-snow-roof-rotation.md", "label": "SA-2026-067", "t": "Etkilenen girdiler ve yapılacak işlemler."},
    {"k": "note", "t": "SA-2026-068 — 0.6.1 sürümünde düzeltildi."},
    {"k": "ext", "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-068-provided-torsion-stirrups.md", "label": "SA-2026-068", "t": "Etkilenen girdiler ve yapılacak işlemler."},
    {"k": "note", "t": "SA-2026-069 — 0.6.2 sürümünde düzeltildi."},
    {"k": "ext", "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-069-torsion-secondary-shear.md", "label": "SA-2026-069", "t": "Etkilenen girdiler ve yapılacak işlemler."},
    {"k": "note", "t": "SA-2026-070 — 0.6.2 sürümünde düzeltildi."},
    {"k": "ext", "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-070-interior-member-couples.md", "label": "SA-2026-070", "t": "Etkilenen girdiler ve yapılacak işlemler."},
    {"k": "note", "t": "SA-2026-071 — 0.6.2 sürümünde düzeltildi."},
    {"k": "ext", "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-071-incomplete-concurrent-demands.md", "label": "SA-2026-071", "t": "Etkilenen girdiler ve yapılacak işlemler."},
    {"k": "note", "t": "SA-2026-072 — 0.6.2 sürümünde düzeltildi."},
    {"k": "ext", "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-072-snow-ridge-subdivision.md", "label": "SA-2026-072", "t": "Etkilenen girdiler ve yapılacak işlemler."},
    {"k": "note", "t": "SA-2026-073 — 0.6.2 sürümünde düzeltildi."},
    {"k": "ext", "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-073-snow-crossing-moment.md", "label": "SA-2026-073", "t": "Etkilenen girdiler ve yapılacak işlemler."},
    {"k": "note", "t": "SA-2026-074 — 0.6.2 sürümünde düzeltildi."},
    {"k": "ext", "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-074-snow-panel-subdivision.md", "label": "SA-2026-074", "t": "Etkilenen girdiler ve yapılacak işlemler."},
    {"k": "note", "t": "SA-2026-075 — 0.6.2 sürümünde düzeltildi."},
    {"k": "ext", "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-075-cirsoc201-secondary-stirrup-legs.md", "label": "SA-2026-075", "t": "Etkilenen girdiler ve yapılacak işlemler."},
    {"k": "note", "t": "SA-2026-076 — 0.6.2 sürümünde düzeltildi."},
    {"k": "ext", "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-076-wind-enclosure.md", "label": "SA-2026-076", "t": "Etkilenen girdiler ve yapılacak işlemler."},
    {"k": "note", "t": "SA-2026-077 — 0.6.2 sürümünde düzeltildi."},
    {"k": "ext", "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-077-wind-wall-height-transfer.md", "label": "SA-2026-077", "t": "Etkilenen girdiler ve yapılacak işlemler."},
    {"k": "note", "t": "SA-2026-078 — 0.6.2 sürümünde düzeltildi."},
    {"k": "ext", "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-078-wind-roof-pressure-zones.md", "label": "SA-2026-078", "t": "Etkilenen girdiler ve yapılacak işlemler."},
    {"k": "note", "t": "SA-2026-079 — 0.6.2 sürümünde düzeltildi."},
    {"k": "ext", "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-079-gravity-shell-coverage.md", "label": "SA-2026-079", "t": "Etkilenen girdiler ve yapılacak işlemler."},
    {"k": "note", "t": "SA-2026-080 — 0.6.2 sürümünde düzeltildi."},
    {"k": "ext", "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-080-floor-zone-eccentricity.md", "label": "SA-2026-080", "t": "Etkilenen girdiler ve yapılacak işlemler."},
    {"k": "note", "t": "SA-2026-082 — 0.6.2 sürümünde düzeltildi."},
    {"k": "ext", "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-082-snow-companion-basis.md", "label": "SA-2026-082", "t": "Etkilenen girdiler ve yapılacak işlemler."},
    {"k": "note", "t": "SA-2026-083 — 0.6.2 sürümünde düzeltildi."},
    {"k": "ext", "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-083-concentrated-live-actions.md", "label": "SA-2026-083", "t": "Etkilenen girdiler ve yapılacak işlemler."},
    {"k": "note", "t": "SA-2026-084 — 0.6.2 sürümünde düzeltildi."},
    {"k": "ext", "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/results-changes/2026-11-fillet-weld-physical-runs.md", "label": "SA-2026-084", "t": "Etkilenen girdiler ve yapılacak işlemler."},
    {"k": "note", "t": "SA-2026-085 — 0.6.2 sürümünde düzeltildi."},
    {"k": "ext", "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/results-changes/2026-11-fillet-weld-physical-runs.md", "label": "SA-2026-085", "t": "Etkilenen girdiler ve yapılacak işlemler."},
    {"k": "note", "t": "SA-2026-086 — #2316 ile düzeltildi, sürüm bekleniyor."},
    {"k": "ext", "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-086-seismic-static-story-forces.md", "label": "SA-2026-086", "t": "Etkilenen girdiler ve yapılacak işlemler."},
    {"k": "note", "t": "SA-2026-087 — #2316 ile yük üretimi engellendi, sürüm bekleniyor."},
    {"k": "ext", "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-087-seismic-modal-load-generation.md", "label": "SA-2026-087", "t": "Etkilenen girdiler ve yapılacak işlemler."},
    {"k": "note", "t": "SA-2026-088 — 0.6.2 sürümünde düzeltildi."},
    {"k": "ext", "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/results-changes/2026-11-gravity-core.md#combined-member-diagram-extrema", "label": "SA-2026-088", "t": "Etkilenen girdiler ve yapılacak işlemler."},
    {"k": "note", "t": "SA-2026-089 — 0.6.2 sürümünde düzeltildi."},
    {"k": "ext", "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-089-roller-z-fixed.md", "label": "SA-2026-089", "t": "Etkilenen girdiler ve yapılacak işlemler."},
    {"k": "note", "t": "SA-2026-090 — 0.6.2 sürümünde düzeltildi."},
    {"k": "ext", "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/results-changes/2026-11-gravity-core.md#width-mode-level-mass-follows-loaded-carriers", "label": "SA-2026-090", "t": "Etkilenen girdiler ve yapılacak işlemler."},
    {"k": "note", "t": "SA-2026-091 — Etkilenen kontroller #2338 ile engellendi, sürüm bekleniyor."},
    {"k": "ext", "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-091-rc-torsion-shear-verification.md", "label": "SA-2026-091", "t": "Etkilenen girdiler ve yapılacak işlemler."},
    {"k": "note", "t": "SA-2026-092 — Birleşik durum #2372 ile engellendi, kesit çizgileri #2382 ile düzeltildi, sürüm bekleniyor."},
    {"k": "ext", "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-092-section-stress-shear.md", "label": "SA-2026-092", "t": "İnce cidarlı boru örneğinde lif, elemanın yerel eksenlerinde y = 0,0995 m ve z = 0 konumundadır. Önceki hesap, toplam kayma gerilmesini 4,5697 MPa, von Mises gerilmesini 7,9149 MPa olarak veriyordu ve burulma momentinin her iki işareti için de kontrol sağlanıyordu. Bağımsız hesap — Katkılar aynı yönde olduğunda kayma gerilmelerinin işaretli toplamı 6,4625 MPa olur. Buna karşılık gelen von Mises gerilmesi 11,1934 MPa olup 9 MPa akma sınırını aşar. Katkılar birbirini götürdüğünde von Mises gerilmesi yaklaşık sıfır olur ve kontrol sağlanır."},
    {"k": "note", "t": "SA-2026-093 — #2381 ile düzeltildi, sürüm bekleniyor."},
    {"k": "ext", "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-093-plane-moving-load-axial-force.md", "label": "SA-2026-093", "t": "Etkilenen girdiler ve yapılacak işlemler."},
    {"k": "note", "t": "SA-2026-094 — #2364 ile düzeltildi, sürüm bekleniyor."},
    {"k": "ext", "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-094-plane-free-body-end-moments.md", "label": "SA-2026-094", "t": "Etkilenen girdiler ve yapılacak işlemler."},
    {"k": "note", "t": "SA-2026-095 — #2364 ile düzeltildi, sürüm bekleniyor."},
    {"k": "ext", "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-095-plane-signed-scoped-self-weight.md", "label": "SA-2026-095", "t": "Etkilenen girdiler ve yapılacak işlemler."},
    {"k": "note", "t": "SA-2026-096 — 0.6.3 sürümünde düzeltildi."},
    {"k": "ext", "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-096-static-seismic-stories-and-rafters.md", "label": "SA-2026-096", "t": "Etkilenen girdiler ve gerekli işlemler."},
    {"k": "note", "t": "SA-2026-097 — 0.6.3 sürümünde düzeltildi."},
    {"k": "ext", "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-097-workbook-inputs-and-plane-springs.md", "label": "SA-2026-097", "t": "Etkilenen girdiler ve gerekli işlemler."},
    {"k": "note", "t": "SA-2026-098 — 0.6.3 sürümünde düzeltildi."},
    {"k": "ext", "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-098-rc-drawn-reinforcement-verification.md", "label": "SA-2026-098", "t": "Etkilenen girdiler ve gerekli işlemler."},
    {"k": "note", "t": "SA-2026-099 — 0.6.3 sürümünde engellendi."},
    {"k": "ext", "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-099-gravity-and-roof-step-loads.md", "label": "SA-2026-099", "t": "Etkilenen girdiler ve gerekli işlemler."},
    {"k": "note", "t": "SA-2026-100 — Sonraki sürüm (0.6.4)."},
    {"k": "ext", "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-100-result-display-signs.md", "label": "SA-2026-100", "t": "Etkilenen girdiler ve yapılması gerekenler."},
    {"k": "note", "t": "SA-2026-101 — Sonraki sürüm (0.6.4)."},
    {"k": "ext", "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-101-plate-analysis-conformity.md", "label": "SA-2026-101", "t": "Etkilenen girdiler ve yapılması gerekenler."},
    {"k": "note", "t": "SA-2026-102 — Sonraki sürüm (0.6.4)."},
    {"k": "ext", "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-102-diagram-extrema-and-span-demands.md", "label": "SA-2026-102", "t": "Etkilenen girdiler ve yapılması gerekenler."},
    {"k": "note", "t": "SA-2026-103 — Sonraki sürüm (0.6.4)."},
    {"k": "ext", "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-103-rc-torsion-evidence.md", "label": "SA-2026-103", "t": "Etkilenen girdiler ve yapılması gerekenler."},
    {"k": "note", "t": "SA-2026-104 — Sonraki sürüm (0.6.4)."},
    {"k": "ext", "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-104-member-load-reversal-and-planar-couples.md", "label": "SA-2026-104", "t": "Etkilenen girdiler ve yapılması gerekenler."},
    {"k": "note", "t": "SA-2026-105 — 0.6.3’ten sonraki ilk sürüm."},
    {"k": "ext", "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-105-restored-planar-moment-edits.md", "label": "SA-2026-105", "t": "Etkilenen girdiler ve yapılması gerekenler."},
    {"k": "note", "t": "SA-2026-106 — 0.6.3’ten sonraki ilk sürüm (koruma önlemi)."},
    {"k": "ext", "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-106-complementary-plate-remesh-arc.md", "label": "SA-2026-106", "t": "Etkilenen girdiler ve yapılması gerekenler."},
    {"k": "note", "t": "SA-2026-107 — 0.6.3’ten sonraki ilk sürüm (koruma önlemi)."},
    {"k": "ext", "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-107-plate-remesh-shell-edits.md", "label": "SA-2026-107", "t": "Etkilenen girdiler ve yapılması gerekenler."},
    ...nextReleaseAdvisoryBlocks('0.6.4’ten sonraki ilk sürüm.', 'Etkilenen girdiler ve yapılması gerekenler.'),
    {"k": "img", "base": "blog/recheck-stale", "w": 1600, "h": 1000, "alt": "Sonuçlar sürümlenmeden önce kaydedilmiş bir betonarme çerçeve ile Stabileo PRO. Alttaki bir şerit, projenin eski bir sürümle çözüldüğünü ve kayıtlı 19 değişikliğin onu ilgilendirdiğini, yani sonuçların eskidiğini söylüyor; yanında neyin değiştiğini görme ve yeniden çözme düğmeleri var.", "caption": "Bir düzeltme kayıtlı bir projeye böyle ulaşır: yeniden çözülene kadar sonuçları eskimiş olarak işaretli kalır ve onu ilgilendiren değişiklikler bir tık uzaktadır."},
    {
      "k": "h",
      "t": "Özet"
    },
    {
      "k": "table",
      "caption": "Yayımlanan uyarılar. Önem derecesi: kapasite veya istem, görünür hiçbir belirti olmadan güvensiz tarafta büyük ölçüde sapabiliyorsa kritik.",
      "head": [
        "Uyarı",
        "Konu",
        "Önem derecesi",
        "Durum"
      ],
      "rows": [
        [
          "SA-2026-001",
          "Üretilen kombinasyonlar ve yükler (CIRSOC 101, 102, 103) güvensiz taraftaydı",
          "Yüksek",
          "0.2.0'da düzeltildi"
        ],
        [
          "SA-2026-002",
          "Beton kontrolleri (CIRSOC 201, ACI 318) kapasiteyi olduğundan yüksek gösteriyordu",
          "Kritik",
          "0.2.0'da düzeltildi"
        ],
        [
          "SA-2026-003",
          "Çelik, soğuk şekillendirilmiş ve birleşim kontrolleri kapasiteyi olduğundan yüksek gösteriyordu",
          "Kritik",
          "0.2.0'da düzeltildi"
        ],
        [
          "SA-2026-004",
          "Modelin bir kısmını yok sayan analizler (dinamik, burkulma, plastik göçme)",
          "Kritik",
          "0.2.0'da düzeltildi"
        ],
        [
          "SA-2026-005",
          "2B eğik çubuklar: eksenel kuvvette çubuk doğrultusundaki yük bileşeni yoktu",
          "Yüksek",
          "2026-10-21'de düzeltildi"
        ],
        [
          "SA-2026-006",
          "3B olarak çözülen düzlem model: düğüm momentleri ve zorlanmış dönmeler ters yöndeydi",
          "Yüksek",
          "2026-10-21'de düzeltildi"
        ],
        [
          "SA-2026-007",
          "Burulmalı veya eğilmeli-burulmalı modlar olmadan 3B burkulma",
          "Yüksek",
          "2026-10-21'de düzeltildi"
        ],
        [
          "SA-2026-008",
          "Tepki spektrumu: CQC seçiliyken taban kesme kuvveti SRSS ile birleştiriliyordu; katılımda mesnetlere bağlı kütle yoktu",
          "Yüksek",
          "2026-10-21'de düzeltildi"
        ],
        [
          "SA-2026-009",
          "SHB8 katı kabuk, ince plak eğilmesinde %22 fazla rijitti (sehimler %18 düşük)",
          "Orta (hiperstatik yapılarda daha yüksek)",
          "2026-10-19'da düzeltildi"
        ],
        [
          "SA-2026-010",
          "Spektral sertifika sonlu olmayan sonuçları geçiriyordu",
          "Orta",
          "2026-10-19'da düzeltildi"
        ],
        [
          "SA-2026-011",
          "Yaydan ankastre veya sabit mafsallıya çevrilen 3B mesnet yay olarak çözülüyordu",
          "Yüksek",
          "2026-10-20'de düzeltildi"
        ],
        [
          "SA-2026-012",
          "Malzeme bakımından doğrusal olmayan analiz (yalnızca hesap motoru ve WASM): akmadan sonra elastik çubuk kuvvetleri",
          "Orta",
          "0.3.0'da düzeltildi"
        ],
        [
          "SA-2026-013",
          "Eğri kabuklar: eğilme momentleri sıfır olarak raporlanıyordu; gerilmeler serbest ısıl şekil değiştirmeyi içinde tutuyordu",
          "Yüksek",
          "0.3.0'da düzeltildi"
        ],
        [
          "SA-2026-014",
          "3B plastik göçme: çarpan eleman numaralandırmasına bağlıydı (göçme yükünün 2,4 katına kadar)",
          "Yüksek",
          "0.3.0'da düzeltildi"
        ],
        [
          "SA-2026-015",
          "Öz ağırlıklı kablolar hiperstatik yapılarda olması gerekenden az çekme kuvveti alıyordu",
          "Yüksek",
          "0.3.0'da düzeltildi"
        ],
        [
          "SA-2026-016",
          "Eğri çubuklar (hesap motorunun eğri kirişleri, uygulamanın yay aracı): neredeyse düşey parçalarda Iy ile Iz yer değiştirmişti",
          "Orta",
          "0.3.0'da düzeltildi"
        ],
        [
          "SA-2026-017",
          "Zemin-yapı etkileşimi: p-y, t-z ve q-z eğrileri kaynaklarından sapıyordu",
          "Yüksek",
          "0.3.0'da düzeltildi"
        ],
        [
          "SA-2026-018",
          "Eğri geometride MITC9 kabuklar (yalnızca hesap motoru ve WASM) rijit cisim hareketiyle şekil değiştiriyordu",
          "Orta",
          "0.3.0'da düzeltildi"
        ],
        [
          "SA-2026-019",
          "Çubuk sıcaklık yükleri (hesap motoru ve WASM; uygulama 2026-10-07'den beri telafi ediyordu): çeliğin α'sı ve dolu dikdörtgen kesitin yüksekliği",
          "Orta",
          "0.3.0'da düzeltildi"
        ],
        [
          "SA-2026-020",
          "3B malzeme bakımından doğrusal olmayan analiz (yalnızca hesap motoru ve WASM): akma yüzeyi 2B'dekinden daha az güvenliydi",
          "Orta",
          "0.3.0'da düzeltildi"
        ],
        [
          "SA-2026-021",
          "Serbest çatılar: mahya doğrultusunda rüzgar yoktu, mahyaya dik doğrultuda ise kuvvet §2.1.5 minimumunun altındaydı (20 m/s'de minimumun %17'si)",
          "Yüksek",
          "0.4.0'da düzeltildi"
        ],
        [
          "SA-2026-022",
          "Toprak basıncı H varken ölü yükün ona karşı koyduğu kombinasyon eksikti (bir örnekte %27 ile %45 arası düşük)",
          "Yüksek",
          "0.4.0'da düzeltildi"
        ],
        [
          "SA-2026-023",
          "BA kolonlar: kontrol momentin tek bir işaretini okuyordu; simetrik olmayan donatı düzenleri (6, 10, 14…) güçlü taraftan kontrolü sağlıyordu",
          "Kritik",
          "0.4.0'da düzeltildi"
        ],
        [
          "SA-2026-024",
          "Kombinasyonlar tanımlı olup çözülmemişken temeller, birleşim bölgeleri, döşemeler, perdeler ve çelik optimizasyonu katsayısız yüklere göre tasarlanıyordu (canlı hesaplama, başarısız bir kombinasyon çözümü veya boş bir etkin liste)",
          "Yüksek",
          "0.4.0'da düzeltildi"
        ],
        [
          "SA-2026-025",
          "AISC 360 G2 kesme (yalnızca hesap motoru ve WASM): gövde alanı olmadan oran 0 ile geçiyordu ve sertifikalanıyordu",
          "Orta",
          "0.5.0'da düzeltildi (#1234)"
        ],
        [
          "SA-2026-026",
          "EC3 6.2.6 kesme (yalnızca hesap motoru ve WASM): kesme alanı olmadan Av = 0,5·A alınıyordu, HEB 300'de Vpl,Rd %57 yüksek, ve sertifikalanıyordu",
          "Orta",
          "0.5.0'da düzeltildi (#1234)"
        ],
        [
          "SA-2026-027",
          "Kabuk zarfı: her bileşenin uç değeri yerine en büyük Von Mises gerilmesine sahip kombinasyonu alıyordu (bir örnekte mx %14 düşük)",
          "Yüksek",
          "0.5.0'da düzeltildi"
        ],
        [
          "SA-2026-028",
          "EN 1992-1-1 eğilme (PRO diğer yönetmelikler, sertifikalı): çekme donatısının aktığını varsayıyor ve üst donatıyı yinelemiyordu; MRd %22’ye kadar yüksek",
          "Yüksek",
          "0.5.0'da düzeltildi"
        ],
        [
          "SA-2026-029",
          "3B: uygulamadaki CIRSOC 201 kolonları Mz kesit yüksekliği üzerinden tasarlanıyordu (bir örnekte %36 eksik donatı); motorun sertifikalı 3B kontrolleri yanal kesme Vy'yi gövde kesmesi olarak okuyordu",
          "Kritik",
          "0.5.0'da düzeltildi"
        ],
        [
          "SA-2026-030",
          "CIRSOC 301 basınç: alanı levhalarından küçük olan bir kesit negatif bir Qa ve tam plastik eksenel yükün üzerinde bir dayanım veriyor ve geçiyordu",
          "Yüksek",
          "0.5.0'da düzeltildi"
        ],
        [
          "SA-2026-031",
          "Zaman tanım alanında analiz: kütlesiz bir serbestlik derecesine t = 0'da uygulanan yük ilk adımda kayboluyordu (karşıtlık 33 katına kadar bozuk, iki serbestlik dereceli bir zincir kapalı çözümünden %24 farklı)",
          "Orta",
          "0.5.0'da düzeltildi"
        ],
        [
          "SA-2026-032",
          "Modal analiz: bir mekanizmanın sıfır frekanslı modu atılıyor ve diğer modlar eksiksizmiş gibi döndürülüyordu",
          "Orta",
          "0.5.0'da düzeltildi"
        ],
        [
          "SA-2026-033",
          "Yük üreteci: bir kısmının üstünde tek bir alçak eleman olan bir döşeme bütün alan yükünü kaybediyordu (bir örnekte 6 × 6 m'lik bir döşemenin 36 m²'si); kafes kirişler çatı taşıyıcı sistemi sayılmıyordu",
          "Yüksek",
          "0.5.0'da düzeltildi"
        ],
        [
          "SA-2026-034",
          "Denge kontrolü, kontrolünün yükleri dışarıda bıraktığı durumlarda yükleri ve tepkileri uyuşuyor olarak bildiriyordu; benzer katlardaki düzenlemeler diğer türdeki çubuklara ulaşıyor ve kopyalar mafsallarını kaybediyordu",
          "Orta",
          "0.5.0'da düzeltildi"
        ],
        [
          "SA-2026-035",
          "3D'den 2D'ye geçiş: kesit, elemanları yanlış kesit ekseni etrafında eğiyordu (Y–Z düzlemindeki bir çerçeve 13,5 kat fazla rijit)",
          "Yüksek",
          "0.5.0'da düzeltildi"
        ],
        [
          "SA-2026-036",
          "Y–Z veya X–Y üzerinde 3D'den 2D'ye geçiş: kısıtlar çerçeve X–Z'deymiş gibi okunuyordu (yer değiştirme bağları kayboluyor ya da düzlem dışına uygulanıyordu)",
          "Yüksek",
          "0.5.0'da düzeltildi"
        ],
        [
          "SA-2026-037",
          "3B eşdönel analiz: dönme vektörleri çıkarılıyordu (Bathe–Bolourchi eğrisi %1,3 sapmalı, ağ sıklaştırmayla düzelmiyordu)",
          "Orta",
          "0.5.0'da düzeltildi"
        ],
        [
          "SA-2026-038",
          "3B burkulma: basıncın burkulma modunun enine eğiminin en büyük olduğu bölgede yoğunlaştığı çubukların katsayısı yüksek çıkıyordu (tek çubukta +%43) ve yalnızca uçları arasında basınç altındaki bir çubuk reddediliyordu",
          "Yüksek",
          "0.5.0'da düzeltildi"
        ],
        [
          "SA-2026-039",
          "Excel ve IFC içe aktarma: dikdörtgen ve boru kesitlerde Iy ile Iz yer değiştirmişti (20 × 40 bir konsol 4 kat fazla esnek, 40 × 20 bir konsol 4 kat fazla rijit)",
          "Yüksek",
          "0.5.0'da düzeltildi"
        ],
        [
          "SA-2026-040",
          "ACI 318 ve EN 1992 kontrolleri: betonarme çubuklar burulmaları kontrol edilmeden geçiyordu",
          "Yüksek",
          "0.5.0 sürümünde sınırlandırıldı"
        ],
        [
          "SA-2026-041",
          "Betonarme kolonlar: en büyük moment yalnızca en büyük basınçla kontrol ediliyordu",
          "Yüksek",
          "0.5.0'da düzeltildi"
        ],
        [
          "SA-2026-042",
          "Tek çubuklu 2B konsolda en büyük basınç uçta iken katsayı 43 % fazla, mesnette iken 37 % eksikti. Basınç, burkulma modunun enine eğimi |w′| en büyük olan bölgede yoğunlaştığında ortalama kuvvet yaklaşımı güvensiz olabilir.",
          "Yüksek",
          "0.5.0'da düzeltildi"
        ],
        [
          "SA-2026-043",
          "Harmonik analiz: bir mod diğerlerinden çok daha yumuşak olduğunda atlanan modların düzeltmesi basamaklarını kaybediyordu (bir örnekte 2,3 Hz'de 79 kat)",
          "Yüksek",
          "0.5.0'da düzeltildi"
        ],
        [
          "SA-2026-044",
          "2B plastik göçme: göçme katsayısı düğüm numaralandırması, çubuk yönü ve birimlerle değişiyordu (aynı yapıda 4,6 kata kadar)",
          "Yüksek",
          "0.5.0 sürümünde düzeltilmedi: 2B plastik göçme hesabı #758 kapanana kadar reddedilir. Limit analizi 0.5.0 sürümünde yer alır."
        ],
        [
          "SA-2026-045",
          "3B plastik göçme: kullanılabilir plastik momenti olmayan bir çubuk hiç akmayan bir çubuk gibi ele alınıyordu (bir örnekte 6 kat yüksek ve sertifikalı)",
          "Yüksek",
          "0.5.0'da düzeltildi"
        ],
        [
          "SA-2026-046",
          "Harmonik analiz: modal süperpozisyon ile doğrudan çözüm arasında yüke göre seçim yapıyordu; süperpozisyon ve karşılıklılık bozuluyordu (bir örnekte bir düğümde %107); 5 Kasım 2026'dan düzeltmeye kadar stabileo.com ve main dalının motor/WASM derlemeleri",
          "Yüksek",
          "0.5.0'da düzeltildi"
        ],
        [
          "SA-2026-047",
          "Kabuklar: mesnet yer değiştirmesi zorlayan bir yük durumu kabuk gerilmelerini kaybediyor, kombinasyonlar ve zarflar yalnızca diğer durumlarınkini topluyordu (güvensiz tarafta kalabiliyordu, uyarısız); 0.2.0 ile 0.4.0 arası",
          "Yüksek",
          "0.5.0'da düzeltildi"
        ],
        [
          "SA-2026-048",
          "CIRSOC 301 çelik: Cb, çubuktan kısa beyan edilen desteksiz boyun uçlarındaki işaret değişimini görmüyordu (çift eğrilikteki bir U profil 1 yerine Cb = 2,55 aldı, yanal burulmalı burkulma kapasitesi olduğundan yüksek çıktı); 0.2.0 ile 0.5.0 arası, masaüstü alfa sürümleri ve 8 Kasım 2026'ya kadar stabileo.com",
          "Yüksek",
          "0.5.0'dan sonra düzeltildi; 8 Kasım 2026'dan beri stabileo.com'da"
        ],
        [
          "SA-2026-049",
          "Aynı serbestlik derecesinde pozitif yay ve rijit kısıt bulunan mesnetler: 3D’de yay kısıtı kaldırıyor ve sınır koşulunu değiştiriyordu; 0.2.0 ile 0.5.0 arasındaki motor kodu",
          "Yüksek",
          "0.5.0'dan sonra düzeltildi; 9 Kasım 2026'dan beri stabileo.com'da"
        ],
        [
          "SA-2026-050",
          "Burkulma başarısız narinlik hesabını sıfıra dönüştürebiliyor ve yük durumu analizleri başarılı sonuç içinde sonlu olmayan değerler döndürebiliyordu",
          "Orta",
          "0.5.0'dan sonra düzeltildi; 9 Kasım 2026'dan beri stabileo.com'da"
        ],
        [
          "SA-2026-051",
          "3D hareketli yükler: zarflar, çubuk içindeki kesit tesiri tepe değerlerini atlıyor ve eğimli çubuklarda dingil ağırlığının eksenel bileşenini kaybediyordu; talep uyarı verilmeden düşük hesaplanabiliyordu; 0.2.0 ile 0.5.0 arası ve desktop-v0.1.0-alpha.1 ile alpha.3 arası",
          "Yüksek",
          "0.5.0'dan sonra düzeltildi; 9 Kasım 2026'dan beri stabileo.com'da"
        ],
        [
          "SA-2026-052",
          "Motorun 2D ve 3D hareketli yükleri: kalıcı kısmi eksenel yayılı yükler içeren eksenel kuvvet zarfları, örnekleme noktaları arasındaki yük bölgesi sınırlarında uç değerleri atlayabiliyordu; talep uyarı verilmeden düşük hesaplanabiliyordu; yayımlanmış sürümler için bir sınır ileri sürülmüyor",
          "Yüksek",
          "0.5.0'dan sonra düzeltildi; 9 Kasım 2026'dan beri stabileo.com'da"
        ],
        [
          "SA-2026-053",
          "2D ve 3D hareketli yükler: çubuk uçlarındaki tekil yükler, çubuk dışındaki kuvvetleri zarflara dahil ederek yapay eksenel kuvvet ve kesme kuvveti uç değerleri ekliyor ve talebi yüksek hesaplıyordu; yayımlanmış sürümler için bir sınır ileri sürülmüyor",
          "Düşük",
          "0.5.0'dan sonra düzeltildi; 9 Kasım 2026'dan beri stabileo.com'da"
        ],
        [
          "SA-2026-054",
          "Doğrusal analiz, çözümlenemeyen rijitlik veya PCG tarafından atlanan yük bileşenleri nedeniyle uyarı vermeden hatalı sonuçlar döndürebiliyordu",
          "Yüksek",
          "Taslak: düzeltme henüz birleştirilmedi veya yayınlanmadı"
        ],
        ["SA-2026-055", "2B ve 3B P-Delta, çerçeve çubuğu boyunca yayılı veya tekil yükler altında eksenel kuvvet değiştiğinde büyütmeyi düşük gösterebilir ve kararlı sonuç bildirebilirdi", "Yüksek", "Taslak: düzeltme henüz birleştirilmedi veya yayınlanmadı"],
        [
          "SA-2026-056",
          "Çerçeve, kabuk ve kısıt içeren 3B modeller: harmonik ve zorlanmış zaman geçmişi sonuçları eşdeğer tanımlamalarda değişiyor; saklanan modelin ötesindeki kapsam belirlenmedi",
          "Yüksek",
          "Taslak: çözülmedi; hiçbir düzeltme birleştirilmedi veya yayımlanmadı"
        ],
        [
          "SA-2026-057",
          "Plastik sertifika gösterimi sertifikalı aralığın dışındaki katsayıları içeride olarak gösterebiliyordu; kesin mekanizma çıkarımı PR #1888’in düzeltme öncesi derlemelerinde kaynak sınırı retlerini kaybediyordu",
          "Orta",
          "Taslak: düzeltme henüz birleştirilmedi veya yayınlanmadı"
        ],
        [
          "SA-2026-058",
          "3000’den fazla bağımsız serbestlik derecesine sahip büyük 2D/3D harmonik modeller, q ≤ 1/16 aralığı dışında atlanan modların hatalı yanıtlarını kesme uyarısının kapsamadığı frekanslarda koruyabiliyordu (hedef yanıtında ölçülen karmaşık bağıl hata: %8,079)",
          "Yüksek",
          "PR #1922 ile düzeltildi, sürüm yayını bekleniyor"
        ],
        [
          "SA-2026-059",
          "Gelişmiş web analizleri kablolara uyarı vermeden basınç direnci atayabiliyordu (P-Delta yeniden üretimi: −4,599884347090908 kN); kablolu modellerin gelişmiş analiz, doğrudan analiz ve öğretici sihirbaz sonuçlarını yeniden kontrol edin",
          "Yüksek",
          "PR #1921 ile düzeltildi, sürüm yayını bekleniyor"
        ],
        ["SA-2026-060", "Aşamalı analiz, birim değişiminden sonra veya mesnet yaylı mafsallı uçlarda gerçek dönmeleri uyarı vermeden sertleştirebiliyordu; serbestlik içeren aşamalı modelleri yeniden kontrol edin", "Yüksek", "Taslak: yerel düzeltme inceleme ve yayın bekliyor"],
        [
          "SA-2026-061",
          "Yay uzunluğu ve yer değiştirme kontrolü tepkileri atlıyor ve ölçeklenmemiş eleman yüklerini kullanıyordu; 2D/3D kısıt, Guyan, aşamalı ve zaman tanım alanı sonuçlarındaki eksiklikler de incelenmelidir. Etkilenen sonuçları yeniden hesaplayın veya bağımsız doğrulayın; 0.2.0–0.5.0 ve etkilenen sonraki main derlemeleri.",
          "Yüksek",
          "PR #1952 içinde düzeltildi, yayın bekleniyor"
        ],
        ["SA-2026-062", "Ham 3D plastik analiz, başlangıç elastik durumu çözülemediğinde uyarısız sıfır bildirebiliyordu; eski sertifikalı sürümler bu katsayıyı koruyordu. Main artık uyarıyla pozitif sertifikalı sınır döndürüyor; PR #1943 başlangıç reddini iletiyor", "Yüksek", "Taslak: yerel düzeltme inceleme ve yayın bekliyor"],
        ["SA-2026-063", "Kısıtlı aşamalı ve doğrusal olmayan analizler tanımlı ana düğüm hareketini kaybediyordu; kablo ve zaman tanım alanı analizleri artık desteklenmeyen mesnet hareketlerini reddediyor. Mevcut genel dinamik uyarıları bu eksikliği belirtmiyordu", "Yüksek", "PR #2009 ile düzeltildi, sürüm yayını bekleniyor"],
        ["SA-2026-064", "Çelik Cb katsayısı başka bir birleşimden veya yanal mesnet konumları bilinmeyen kısa bir aralıktan alınabiliyordu (#1316, #2088). CIRSOC 301 çelik kontrollerini yeniden çalıştırıp eğilme kapasitesini, etkileşim kullanım oranını ve belirleyici birleşimleri inceleyin. Yanal mesnetlerin konumu bilinmediğinde kontrol ortalanmış bir aralık varsayıyor ve gerçek mesnetsiz bölümü atlayabiliyordu. Mesnet konumları ve aynı birleşimde bu aralığa ait moment diyagramı bilinene kadar Cb = 1 kullanın.", "Yüksek", "0.6.1 sürümünde düzeltildi"],
        ["SA-2026-065", "Eğimli alıcı çatıda kot farkındaki kar birikimi atlanabiliyordu (#2082). CIRSOC 104 kar yüklerini yeniden üretip etkilenen analizleri ve tasarım kontrollerini yeniden hesaplayın.", "Yüksek", "0.6.1 sürümünde düzeltildi"],
        ["SA-2026-066", "Mesnetler arasında enine yük varken beton Cm katsayısına uç momentlerinden azaltma uygulanabiliyordu (#2089). Narin kolon ve perdeleri, büyütülmüş momentleri ve donatıyı yeniden kontrol edin.", "Yüksek", "0.6.1 sürümünde düzeltildi"],
        ["SA-2026-067", "Plandaki dönme üretilen kar yüklerini değiştirebiliyordu (#2093). Gerçek çatı geometrisiyle yükleri yeniden üretip analizleri ve kontrolleri tekrarlayın; eski modeli geri döndürmek sonuçları düzeltmez.", "Yüksek", "0.6.1 sürümünde düzeltildi"],
        ["SA-2026-068", "Burulma kontrolü yetersiz tasarlanmış etriyelerle başarılı olabiliyordu (#2141). Beton kontrollerini yeniden çalıştırıp gerçek enine kapasiteyi, etriye aralığını ve burulma başarısızlıklarını inceleyin. Kontrol edilmemiş boyuna donatı, başarılı bir donatı kafesi anlamına gelmez.", "Yüksek", "0.6.1 sürümünde düzeltildi"],
        ["SA-2026-069", "Burulma kesit sınırı eşzamanlı ikincil kesmeyi atlıyordu (#2142). Betonarme tasarımlarını yeniden çalıştırın, kesit hatalarını ve eksik etriyeleri inceleyin; etriye eklemek aşılmış kesit sınırını gidermez.", "Yüksek", "0.6.2 sürümünde düzeltildi"],
        ["SA-2026-070", "Eleman içi sehim ve dönme, eleman yüklerini atlıyordu (#2143). Tam ve kısmi trapez yükler dahil deforme şekilleri, eğitim okumalarını ve çelik/beton kullanılabilirlik kontrollerini inceleyin. Yeterli EI olmadan yüklü elemanın hesabı artık açıkça reddedilir.", "Yüksek", "0.6.2 sürümünde düzeltildi"],
        ["SA-2026-071", "Eleman kontrolü eksik eşzamanlı taleplerle başarılı olabiliyordu (#2096). Beton ve çelik tasarımlarını yeniden çalıştırın; birleşimleri, elemanları, istasyonları ve sertifikaları inceleyin.", "Yüksek", "0.6.2 sürümünde düzeltildi"],
        ["SA-2026-072", "Çatı kenarlarının eşit olmayan bölünmesi mahyayı kaydırıp üretilen kar yüklerini değiştirebiliyordu (#2144). Kar yüklerini yeniden üretip analizleri, birleşimleri ve kontrolleri tekrarlayın. Kayıtlı yükleri yalnızca yeniden çözmek yükleri düzeltmez.", "Yüksek", "0.6.2 sürümünde düzeltildi"],
        ["SA-2026-073", "Mahyayı geçen çubuklara düzgün basınç uygulanıyor ve fiziksel yük momenti kayboluyordu. Yükler artık fiziksel mahyada bölünür. Etkilenen tüm üretilmiş alan yüklerini yeniden üretip analizleri, birleşimleri ve kontrolleri tekrarlayın. Kayıtlı yükleri yalnızca yeniden çözmek yükleri düzeltmez. (#2176).", "Yüksek", "0.6.2 sürümünde düzeltildi"],
        ["SA-2026-074", "Eğimli bir merteğin bölünmesi, açık çatı panelini döşeme olarak sınıflandırıp saçak karını uyarı vermeden kaldırabiliyordu. Sınıflandırma artık fiziksel panel izdüşümlerini kullanır. Etkilenen tüm üretilmiş alan yüklerini yeniden üretip analizleri, birleşimleri ve kontrolleri tekrarlayın. Kayıtlı yükleri yalnızca yeniden çözmek yükleri düzeltmez. (#2172). Ayrı bir alt panelin üzerindeki bölünmemiş eğimli mertek de paneli çatı olarak sınıflandırabiliyor, çatı ve döşeme alan yüklerini değiştiriyor ve genişlik modunda uyarısız kar ekleyebiliyordu.", "Yüksek", "0.6.2 sürümünde düzeltildi"],
        ["SA-2026-075", "CIRSOC 201-2005 ve 2025 kapsamında ikincil kesme ve burulma denetimleri, birincil yöndeki etriye kollarını ve kesit genişliğini hesaba katabiliyordu. Kiriş ve kolonlar, ikincil yöndeki donatı yetersiz olsa bile uyarı verilmeden denetimi geçebiliyordu (#2171). Güncellemeden sonra betonarme tasarımını yeniden çalıştırın ve kayıtlı projenin yeniden denetim bildirimini inceleyin.", "Yüksek", "0.6.2 sürümünde düzeltildi"],
        ["SA-2026-076", "Tek bir açık duvar, binanın açık sınıflandırılmasına ve iç basıncın kaldırılmasına yol açabiliyordu (#2203). Her duvar ve çatının açıklıklarını inceleyin, yeniden sınıflandırın, W ve Wa yüklerini yeniden üretin ve analiz, birleşim ve kontrolleri tekrarlayın. Yalnızca kayıtlı yükleri yeniden çözmek bunları düzeltmez.", "Yüksek", "0.6.2 sürümünde düzeltildi"],
        ["SA-2026-077", "Duvar rüzgâr yüklerinde temel kuvvetleri eksikti ve yükler bölünmeye göre değişiyordu (#2204). Her duvar ve çatının açıklıklarını inceleyin, yeniden sınıflandırın, W ve Wa yüklerini yeniden üretin ve analiz, birleşim ve kontrolleri tekrarlayın. Yalnızca kayıtlı yükleri yeniden çözmek bunları düzeltmez.", "Yüksek", "0.6.2 sürümünde düzeltildi"],
        ["SA-2026-078", "Çatı basınç bölgeleri ve bunların birinci momentleri bölünmeye bağlıydı (#2205). Her duvar ve çatının açıklıklarını inceleyin, yeniden sınıflandırın, W ve Wa yüklerini yeniden üretin ve analiz, birleşim ve kontrolleri tekrarlayın. Yalnızca kayıtlı yükleri yeniden çözmek bunları düzeltmez.", "Yüksek", "0.6.2 sürümünde düzeltildi"],
        ["SA-2026-079", "Kısmi kabuk örtüsü, yerçekimi yükünün kaybolmasına veya yanlış konumlarda uygulanmasına yol açabiliyordu. Kabuk içeren panel modu yerçekimi yüklerini yeniden üretin, ardından analiz ve tasarımı tekrarlayın. (#2199, #2200)", "Yüksek", "0.6.2 sürümünde düzeltildi"],
        ["SA-2026-080", "Eksantrik eleman yükü gerektiren bölgeler reddedilir. Çözümden önce döşeme yükü tanımını gözden geçirin. Bir paneli tamamen kaplayan bölge, panelin olağan mesnet tepkilerini uygular. (#2201)", "Yüksek", "0.6.2 sürümünde düzeltildi"],
        ["SA-2026-082", "Eşlikçi birleşimler düz çatı eleman yükü yerine eğimle azaltılmış karı uyarısız kullanıyordu. Eski deprem tanımları fiziksel karı düz çatı karıyla da karıştırabilir. Kar yüklerini yeniden üretin. Birleşimlerden önce deprem ağırlığındaki kar payını düzeltip etkilenen deprem yük durumlarını yeniden üretin. Birleşimleri yeniden üretip analizleri ve kontrolleri tekrarlayın. (#2211).", "Yüksek", "0.6.2 sürümünde düzeltildi"],
        ["SA-2026-083", "SA-2026-083: CIRSOC 101 otomatik yük üretimi, en elverişsiz konumları değerlendirilmeyen tekil kullanım ve çatı etkilerini engeller (§4.4). Önceden üretilen düzgün yayılı yükler belirleyici etkileri atlamış olabilir. Analiz ve tasarımı yenilemeden önce etkilenen modelleri inceleyip tekil etkileri elle kontrol edin. (#2207).", "Yüksek", "0.6.2 sürümünde düzeltildi"],
        ["SA-2026-084", "Uçtan yüklenen bir köşe kaynağını bölmek, etkin uzunluk azaltmasını kaldırabiliyordu (#2243). Etkilenen kaynak grubu kontrollerini tekrarlayın.", "—", "0.6.2 sürümünde düzeltildi"],
        ["SA-2026-085", "Kısa bir köşe kaynağına gereğinden büyük etkin kenar boyu verilebiliyordu (#2244). Etkilenen kaynak grubu kontrollerini tekrarlayın.", "—", "0.6.2 sürümünde düzeltildi"],
        ["SA-2026-086", "Üretilen statik deprem yükleri hatalı kat kuvvetlerine ve eleman iç kuvvetlerine yol açabiliyordu. Etkilenen yükleri yeniden üretin ve analiz ile tasarım kontrollerini tekrarlayın. Yükleri #2316 düzeltmesini içeren sürümde yeniden üretin. Etkilenen sürümde eleman iç kuvvetlerini kullanmadan önce kat kuvvetlerini, uygulama kotlarını ve devrilme momentlerini bağımsız doğrulayın.", "Yüksek", "#2316 ile düzeltildi, sürüm bekleniyor"],
        ["SA-2026-087", "Modal deprem yükü üretimi hatalı eleman iç kuvvetleri verebiliyordu. Uygun olduğunda yükleri statik yöntemle yeniden üretin veya #2319’un çözülmesini bekleyin.", "Yüksek", "#2316 ile yük üretimi engellendi, sürüm bekleniyor"],
        ["SA-2026-088", "ABS ve SRSS eleman diyagramları yük sınırları arasındaki birleşik fonksiyonun uç değerlerini içerir. Birleşimleri, diyagramları ve bağlı kontrolleri yineleyin (#2273).", "—", "0.6.2 sürümünde düzeltildi"],
        ["SA-2026-089", "Açık kısıtları olmayan rollerZ veya custom3d türündeki bir 3B mesnet ya da bilinmeyen bir mesnet türü, uyarı verilmeden tam ankastre olarak analiz ediliyordu. Amaçlanan mesnet kısıtlarını gözden geçirip analizi, birleşimleri ve tasarımı yeniden çalıştırın. (#2276).", "Yüksek", "0.6.2 sürümünde düzeltildi"],
        ["SA-2026-090", "Genişlik modunda kat alanı ve deprem ağırlığı, düğüm sınırlarını kullandığı veya kapalı bölge gerektirdiği için üretilen eleman yüklerinden farklı olabiliyordu. Artık yüklenen elemanların yük alanlarını kullanır. Yerçekimi planlarını, deprem ağırlıklarını ve deprem yüklerini yeniden üretin; bağlı analizleri, birleşimleri ve kontrolleri tekrarlayın. Kayıtlı yükleri yeniden çözmek deprem etkilerini düzeltmez (#2269). (#2210)", "—", "0.6.2 sürümünde düzeltildi"],
        ["SA-2026-091", "Betonarme kesme, burulma ve deprem etriyesi kontrolleri donatı kanıtı olmadan geçebiliyordu. Sertifikalı tasarımları yeniden doğrulayın ve belirleyici kesitleri, donatı çizimlerini ve raporları inceleyin.", "Yüksek", "Etkilenen kontroller #2338 ile engellendi, sürüm bekleniyor"],
        ["SA-2026-092", "Ayrıntılı kesit gerilmesi hesabı toplam kayma ve von Mises gerilmelerini düşük gösterip uygunluk sonucu verebiliyordu. Etkilenen gerilmeleri yeniden hesaplayın ve diyagramları, kontrolleri ve raporları inceleyin.", "Yüksek", "Birleşik durum #2372 ile engellendi, kesit çizgileri #2382 ile düzeltildi, sürüm bekleniyor"],
        ["SA-2026-093", "Düzlem hareketli yükler, tekil dingil yüklerindeki eksenel kuvvet sıçramalarını yayabiliyordu. Etkilenen zarfları ve eksenel kuvvet tesir çizgilerini yeniden hesaplayıp ilgili raporları inceleyin.", "Yüksek", "#2381 ile düzeltildi, sürüm bekleniyor"],
        ["SA-2026-094", "2B serbest cisim inceleyicisi, global eksenlerdeki eleman uç momentlerini yanlış işaretle gösterebiliyordu. Analiz sonuçları etkilenmedi. Elemanları yeniden inceleyin, etkilenen raporları yeniden oluşturup gözden geçirin.", "Orta", "#2364 ile düzeltildi, sürüm bekleniyor"],
        ["SA-2026-095", "İşaretli veya belirli elemanlarla sınırlı öz ağırlık kuralları içeren kayıtlı 2B projeler, uyarı vermeden yanlış mesnet tepkileri döndürebiliyordu. Etkilenen bir proje açıldığında yeniden hesaplama bildirimi gösterilir. Sonuçları yeniden hesaplayın, etkilenen raporları yeniden oluşturup gözden geçirin.", "Yüksek", "#2364 ile düzeltildi, sürüm bekleniyor"],
        ["SA-2026-096", "Statik deprem yükü üretimi, çapraz veya ağ düğümlerini kat sayabiliyor ve çatı elemanlarının atalet yükünü uç düğümlere uygulayabiliyordu. Kat kotlarını ve çatı elemanlarının yüklerini kontrol edin. Analiz ve tasarım kontrollerini yinelemeden önce yük durumlarını yeniden üretin.", "Yüksek", "0.6.3 sürümünde düzeltildi"],
        ["SA-2026-097", "Çalışma kitabı içe aktarılırken model verileri atlanabiliyor, 2B dışa aktarımda dönme yayı öteleme yayı olarak etiketlenebiliyordu. İçe aktarılan modeli özgün çalışma kitabıyla karşılaştırın, dosyayı düzeltip yeniden içe aktarın. Mesnetleri ve yükleri doğrulayın, etkilenen analizleri ve dışa aktarımları yineleyin.", "Yüksek", "0.6.3 sürümünde düzeltildi"],
        ["SA-2026-098", "Betonarme kontrolleri aşırı etriye aralığını kabul edebiliyor veya kesitte bulunmayan donatıyı hesaba katabiliyordu. Kolon çizimlerinde yanlış donatı çapları gösterilebiliyordu. Belirtilen donatıyı eşzamanlı iç kuvvetlerle yeniden kontrol edin ve etkilenen çizimleri, donatı listelerini ve raporları inceleyin. Belirleyici birleşimi seçmeden önce geçerli her etkin birleşim için eşzamanlı kesit tesirlerini kontrol edin.", "Yüksek", "0.6.3 sürümünde düzeltildi"],
        ["SA-2026-099", "Yerçekimi yükü üretimi kabuk ve kiriş alanlarını iki kez yükleyebiliyor veya plan dönüşü ya da bölme sonrasında yük taşıyan elemanları değiştirebiliyordu. Çatı kot farkındaki kar birikiminin aktarımında kuvvet ve moment kaybı olabiliyordu. Yükleri yeniden üretin ve üretim engellenirse bağımsız olarak doğrulanmış yük durumlarını kullanın.", "Yüksek", "0.6.3 sürümünde engellendi"],
        ["SA-2026-100", "Mesnet momentleri, serbest cisim okumaları ve tekil yük listeleri yanlış işaret veya eksen gösterebiliyordu. Değerleri dengeye ve yük yönlerine göre doğrulayın. Etkilenen sonuçları tekrar inceleyin ve raporları yeniden oluşturun.", "Orta", "Sonraki sürüm (0.6.4)"],
        ["SA-2026-101", "PRO, eksik plaklarla, eksik girdilerden oluşturulan ağlarla veya bağlantısız perde-döşeme birleşimleriyle çözüm yapabiliyordu. Ağı amaçlanan geometriyle karşılaştırın, etkilenen plakları ve birleşimleri düzeltin, ardından analizi ve tasarım kontrollerini yineleyin.", "Yüksek", "Sonraki sürüm (0.6.4)"],
        ["SA-2026-102", "Diyagramlar tekil etkilerin yakınında yanlış en büyük değerler veya kesit tesirleri verebiliyordu. Ters yönlü parçalar betonarme tasarım yüzlerini değiştirebiliyordu. Belirleyici tesirleri, donatı yüzlerini ve çelik moment gradyanı girdilerini kontrol edip etkilenen analizleri ve kontrolleri yineleyin.", "Yüksek", "Sonraki sürüm (0.6.4)"],
        ["SA-2026-103", "Betonarme burulma ve kesme kontrolleri yetersiz enine donatıyı kabul edebiliyor veya doğrulanmamış çevre ya da çekme donatısını hesaba katabiliyordu. Gerçek donatı ve eşzamanlı kesit tesirleriyle kontrolleri yineleyin ve etkilenen raporları inceleyin. Belirleyici birleşimi seçmeden önce geçerli her etkin birleşim için eşzamanlı kesit tesirlerini kontrol edin.", "Yüksek", "Sonraki sürüm (0.6.4)"],
        ["SA-2026-104", "Elemanları ters çevirmek yayılı yüklerin yönünü değiştirebiliyor ve analiz eski düzlemsel tekil momentleri atlayabiliyordu. Kaydedilen yük yönlerini, uç değerlerini ve moment alanlarını kontrol edin. Yükleri düzeltip etkilenen analizleri ve tasarım kontrollerini yineleyin.", "Yüksek", "Sonraki sürüm (0.6.4)"],
        ["SA-2026-105", "Geri yüklenen düzlemsel bir tekil moment sıfırlandığında eski moment uygulanmaya devam edebiliyordu. Amaçlanan momentleri doğrulayıp yeniden girin, ardından etkilenen analizleri ve tasarım kontrollerini yineleyin.", "Yüksek", "0.6.3’ten sonraki ilk sürüm"],
        ["SA-2026-106", "Ağ yenileme, eğri plak kenarının tamamlayıcı yayını kullanabiliyordu. Ağı belirtilen yayla karşılaştırın, etkilenen ağları yeniden oluşturun ve analizi ve tasarım kontrollerini yineleyin.", "Yüksek", "0.6.3’ten sonraki ilk sürüm (koruma önlemi)"],
        ["SA-2026-107", "Ağ yenileme, kabuk ofseti ve eğrilik düzenlemelerini silebiliyordu. Analizi ve tasarım kontrollerini yinelemeden önce amaçlanan kabuk özelliklerini doğrulayıp geri yükleyin.", "Yüksek", "0.6.3’ten sonraki ilk sürüm (koruma önlemi)"],
        ["SA-2026-108", "XZ veya YZ düzlemine izdüşüm, düğüm kuvvetinin analiz düzlemine dik bileşenini uyarı vermeden atlayabiliyordu. Her yük durumundaki düğüm kuvvetlerini kontrol edin ve etkilenen analizleri ve tasarım kontrollerini uzamsal modelle yineleyin.", "Yüksek", "0.6.4’ten sonraki ilk sürüm"],
        ["SA-2026-109", "Düzlemsel DXF çizimlerindeki tanınmayan mesnet etiketleri uyarı verilmeden mafsallı mesnet olarak içe aktarılabiliyordu. İçe aktarılan mesnetleri özgün çizimle karşılaştırın, farklılıkları düzeltin ve etkilenen analizleri yineleyin.", "Yüksek", "0.6.4’ten sonraki ilk sürüm"],
        ["SA-2026-110", "Web analizi, sonlu olmayan rijitlikteki bir yayı veya bir birleşimdeki yük durumunu uyarı vermeden atlayabiliyordu. Yay rijitliklerini, yük durumu adlarını ve net katsayıları kontrol edip etkilenen analizleri ve birleşimleri yeniden hesaplayın.", "Yüksek", "0.6.4’ten sonraki ilk sürüm"],
        ["SA-2026-111", "Panel yöntemiyle otomatik yerçekimi yükü oluşturma, aynı döşeme yükünü iki kez hesaba katabiliyordu. Örtüşen kabukları ve bunlara bağlı kiriş gözlerini kontrol edin, etkilenen kayıtlı yerçekimi yükü planlarını yeniden oluşturun ve ilgili analizleri yineleyin.", "Yüksek", "0.6.4’ten sonraki ilk sürüm"],
        ["SA-2026-112", "Basic 3B analiz tüm kabuk elemanlarını uyarı vermeden atlayabiliyordu. Etkilenen yük durumlarını ve yük birleşimlerini eksiksiz kabuk ağıyla PRO 3B’de yeniden analiz edin ve bu sonuçlara dayanan tasarım kontrollerini tekrarlayın.", "Yüksek", "0.6.4’ten sonraki ilk sürüm"],
        ["SA-2026-113", "Yerel Rust API’si, çözücünün reddettiği bir yük durumu için sağlanan doğrusal analiz sonuçlarını sertifikalandırabiliyordu. Etkilenen analizleri ve sertifikasyon işlemlerini, bunlara bağlı birleşimler ve zarflar dahil, tekrarlayın.", "Orta", "0.6.4’ten sonraki ilk sürüm"],
        ["SA-2026-114", "Kayıtlı birleşim kuralları, katsayıları uyarı vermeden yanlış yük grubuna uygulayabiliyordu. Amaçlanan grupları geri yükleyin, etkilenen yük birleşimlerini ve bileşik yük durumlarını yeniden oluşturun, ardından ilgili analizleri ve zarfları yeniden hesaplayın.", "Yüksek", "0.6.4’ten sonraki ilk sürüm"],
        ["SA-2026-115", "Panel yöntemiyle yerçekimi yükü oluşturma, aynı döşeme bölgesini birden fazla taşıyıcı üzerinden yükleyebiliyordu. Etkilenen yük planlarını yeniden oluşturun, yük veya geometri çakışmalarını giderin ve ilgili analizleri tekrarlayın.", "Yüksek", "0.6.4’ten sonraki ilk sürüm"],
        ["SA-2026-116", "Doğrusal olmayan çözücüler hatalı bir yay uzunluğu yolu kabul edebiliyor veya eğik makaralı mesnetteki teğetsel kuvveti atlayabiliyordu. Kayma merkezi eksantrik eğri elemanlar dahil, etkilenen düzlemsel doğrusal olmayan ve uzamsal eş dönel analizleri tekrarlayın.", "Yüksek", "0.6.4’ten sonraki ilk sürüm"],
        ["SA-2026-117", "Negatif veya null olarak kaydedilmiş kabuk yoğunluğu, öz ağırlığın yönünü tersine çevirebiliyor veya öz ağırlığı atlayabiliyordu. Öngörülen yoğunlukları geri yükleyin ve etkilenen statik yük durumlarını, birleşimleri ve kontrolleri yeniden hesaplayın.", "Yüksek", "0.6.4’ten sonraki ilk sürüm"],
        ["SA-2026-118", "Geçersiz bir öz ağırlık grubu hedefi grubun ağırlığının atlanmasına yol açabiliyordu. Grup hedefini düzeltin, etkilenen yük durumlarını ve birleşimleri yeniden hesaplayın, ardından zarflarını yeniden oluşturun.", "Yüksek", "0.6.4’ten sonraki ilk sürüm"],
        ["SA-2026-119", "Girilmeyen malzeme yoğunluğu hatalı doğal frekanslara yol açabiliyordu. Yoğunluğu geri yükleyin, kütle kaynağını yeniden oluşturun ve etkilenen dinamik analizleri tekrarlayın.", "Yüksek", "0.6.4’ten sonraki ilk sürüm"],
        ["SA-2026-120", "Otomatik yük oluşturma, yerçekimi yüklerini iki kez uygulayabiliyor, otomatik yöntemin açıklık sınırını aşan panellere aktarabiliyor veya çatı ve döşeme bölgelerini yanlış sınıflandırabiliyordu. Etkilenen yerçekimi, kar ve rüzgâr yükü planlarını yeniden oluşturun, yükleri doğrulayın ve ilgili analizleri tekrarlayın.", "Yüksek", "0.6.4’ten sonraki ilk sürüm"],
        ["SA-2026-121", "Düzlemsel doğrusal olmayan analiz, eleman yükleri için hatalı sonuçlar verebiliyordu. Devam analizinin başlangıç durumunu belirleyenler dahil etkilenen analizleri tekrarlayın ve yer değiştirmeleri, mesnet tepkilerini ve eleman uç kuvvetlerini inceleyin.", "Orta", "0.6.4’ten sonraki ilk sürüm"],
        ["SA-2026-122", "Oluşturulan birleşimler zorunlu alternatifleri veya elle girilen çatı hareketli yüklerini atlayabiliyor, yanlış kar yükü esasını kullanabiliyor ya da artık geçerli olmayan rüzgâr durumlarını içerebiliyordu. Yükleri, kural katsayılarını ve her zarfa dahil edilen birleşimleri kontrol edin. Artık geçerli olmadığını doğruladığınız boş yük durumlarını, 0.6.4 sürümünde zaten boş olanlar dahil, modelden kaldırın. Birleşimleri yeniden oluşturun ve etkilenen analizleri tekrarlamadan önce bu yük durumu kimliklerinin birleşimlerde yer almadığını doğrulayın.", "Yüksek", "0.6.4’ten sonraki ilk sürüm"],
        ["SA-2026-123", "Otomatik yerçekimi yükü oluşturma, net yüksekliği yetersiz döşeme alanlarının altındaki yükleri koruyabiliyor veya örtünün belirsiz olduğu yerlerde yük atayabiliyordu. Etkilenen yerçekimi, çatı rüzgârı ve kar yüklerini yeniden oluşturun, atamaları doğrulayın ve ilgili analizleri tekrarlayın.", "Yüksek", "0.6.4’ten sonraki ilk sürüm"],
        ["SA-2026-124", "Seçili elemanlara uygulanan öz ağırlık, eksik hedefleri atlayabiliyor veya seçilen bir çubuğun ağırlığını tek bir parçaya uygulayabiliyordu. Seçimi düzeltin, uygulanan ağırlığı doğrulayın ve etkilenen analizlerle birlikte düzlemsel dinamik dersinde bölünmüş çubuklarla yapılan tepki hesaplarını tekrarlayın.", "Yüksek", "0.6.4’ten sonraki ilk sürüm"],
        ["SA-2026-125", "Yerel motorun ve WASM’ın kinematik raporları ortak bir rijit kısıtlamayı iki kez sayabiliyordu. Hiperstatiklik derecesini, sınıflandırmayı ve tanıyı yeniden kontrol edin ve etkilenen raporları güncelleyin.", "Orta", "0.6.4’ten sonraki ilk sürüm"],
        ["SA-2026-126", "Yinelenen terimler belirleyici yük düzenlerini atlayabiliyor veya kar yükü içermeyen bir seçenek oluşturabiliyordu. Kuralları gözden geçirin, etkilenen birleşimleri ve bileşik yük durumlarını yeniden oluşturun ve analizleri, zarfları ve tasarım kontrollerini tekrarlayın.", "Yüksek", "0.6.4’ten sonraki ilk sürüm"],
        ["SA-2026-127", "Ağ bağlantısının eksik olduğu birleşimlerde döşemeler duvarlara hiç yük aktarmayabiliyordu. Her iki yüzeyin ağını, amaçlanan birleşimin tamamı boyunca ortak kenarlar olacak şekilde yeniden oluşturun, yük aktarım yolunu doğrulayın ve etkilenen üç boyutlu analizleri, zarfları ve tasarım kontrollerini tekrarlayın.", "Yüksek", "0.6.4’ten sonraki ilk sürüm"],
        ["SA-2026-128", "Dönüştürme sırasında düzlem çubuklarda veya uzay kafes çubuklarında işaret değiştiren eksenel yayılı yükler atlanabiliyordu. Yayılı yükleri ve eşdeğer uç kuvvetlerini doğrulayın, ardından etkilenen analizleri, zarfları ve tasarım kontrollerini tekrarlayın.", "Orta", "0.6.4’ten sonraki ilk sürüm"],
        ["SA-2026-129", "Hareketli yük zarfları kesme veya eksenel kuvvetleri yanlış verebiliyor, kayıtlı araç konumu yük durumlarında ise uzay kafes çubuklarındaki eksenel kuvvet sıçramaları atlanabiliyordu. Aks ve kalıcı tekil yük tam olarak aynı konumdayken iki yük birlikte tek bir kesme kuvveti sıçraması oluşturur. Aks tekil yüke yaklaşırken veya onu geçerken iki yük arasındaki kesme kuvvetinin tek taraflı limitleri vardır. Aks tekil yükün hemen önündeyken ve hemen arkasındayken her iki limiti de kontrol edin. Etkilenen zarfları yeniden hesaplayın, kayıtlı yük durumlarını yeniden oluşturun ve bunlara bağlı analizleri ve tasarım kontrollerini tekrarlayın.", "Yüksek", "0.6.4’ten sonraki ilk sürüm"],
        ["SA-2026-130", "Düzlemsel elastik analiz, bir mekanizma için uyarı vermeden tüm yer değiştirmeleri sıfır olarak döndürebiliyordu. Eğilme mafsallarını ve kısıtları kontrol edin, istenmeyen mekanizmaları giderin ve etkilenen analizleri ve tasarım kontrollerini tekrarlayın.", "Yüksek", "0.6.4’ten sonraki ilk sürüm"],
        ["SA-2026-131", "Analiz, uyarı vermeden yapısal giriş alanlarını, kısıtları, birleşim yöntemlerini, yer hareketini veya yapım aşaması yüklerini atlayabiliyor ya da yanlış yorumlayabiliyordu. Girdileri düzeltin ve etkilenen analizleri, birleşimleri ve tasarım kontrollerini tekrarlayın.", "Yüksek", "0.6.4’ten sonraki ilk sürüm"],
        ["SA-2026-132", "Çizim düzlemi kaydedilmemiş Basic projeleri yeniden açıldığında yanlış düzlemde çözülebiliyordu. Amaçlanan düzlemi, yük yönlerini ve kısıtları doğrulayın, ardından etkilenen analizleri, birleşimleri ve tasarım kontrollerini tekrarlayın.", "Yüksek", "0.6.4’ten sonraki ilk sürüm"],
        ["SA-2026-133", "T ve L kesitler dahil, eksenel kuvvet altındaki kirişlerin donatısını yeniden kontrol edin. Sünekliğin yetersiz olduğu durumlar gözden kaçmış olabilir.", "Yüksek", "0.6.4’ten sonraki ilk sürüm"],
        ["SA-2026-134", "Plak ve kabukların üst ve alt yüz gerilmeleri sonuç tablosunda, çalışma kitabında ve renk haritasında karşı yüzde gösteriliyordu. Bunları yeniden okuyun.", "Yüksek", "0.6.4’ten sonraki ilk sürüm"],
        ["SA-2026-135", "Stabileo AI, sağdan sola çizilmiş 2B çubuklara eklediği yayılı yükleri ters çeviriyordu. Yeniden hesaplamak bunu düzeltmez: bu yüklerin işaretini kontrol edip düzeltin, ardından analizleri ve tasarım kontrollerini tekrarlayın.", "Kritik", "0.6.4’ten sonraki ilk sürüm"],
        ["SA-2026-136", "XZ veya YZ düzleminde çizilmiş Basic 2B projelerinde düğüm yüklerinin bir kısmı hesaba girmiyor veya başka bir yönde etkiyordu. Yeniden hesaplayın, reaksiyonları yüklerle karşılaştırın, ardından birleşimleri ve tasarım kontrollerini tekrarlayın.", "Kritik", "0.6.4’ten sonraki ilk sürüm"],
        ["SA-2026-137", "XZ veya YZ düzlemindeki Basic 2B projelerinde ve 2B’ye aktarılan 3B modellerde serbest düğümler tutulabiliyor, çubuklar kuvvetsiz kalabiliyordu. Yeniden hesaplayın; model 3B’den geldiyse onu yeniden 2B’ye aktarın. Ardından birleşimleri ve tasarım kontrollerini tekrarlayın.", "Kritik", "0.6.4’ten sonraki ilk sürüm"],
        ["SA-2026-138", "Dikdörtgen borular ve dikişli dairesel borular, CIRSOC 302 geçerliyken CIRSOC 301 ile kontrol ediliyordu: dayanımlar yaklaşık %6 yüksekti, kesme daha çok değişebilir. Çelik kontrolünü yeniden çalıştırın ve az payla sağlayan çubukları gözden geçirin.", "Yüksek", "0.6.4’ten sonraki ilk sürüm"],
        ["SA-2026-139", "PRO’da çelik doğrulamasında başka bir çiftin yerine benimsenen köşebent çifti, dolu bir dikdörtgenin alanı ve ataletleriyle hesaplanıyordu: yer değiştirmeler ve gerilmeler gerçekten küçük, hiperstatik yapılarda kuvvetler yanlış dağılmış oluyordu. Projeyi açın, yeniden hesaplayın ve komşu çubukları kontrol edin.", "Kritik", "0.6.4’ten sonraki ilk sürüm"],
        ["SA-2026-140", "Atalet çarpanı olan ya da başka bir malzemeye göre tanımlı kompozit kesitli çubuğun düğümleri arasındaki sehim tam ataletle okunuyor ve küçük çıkıyordu. Kuvvetler değişmez. Yeniden hesaplayın ve sehimleri kontrol edin.", "Yüksek", "0.6.4’ten sonraki ilk sürüm"],
        ["SA-2026-141", "Rijit uç kaydırmalı çubukların sehimi düğümden düğüme çiziliyordu: kaydırmalar çubuğu uzatıyorsa küçük, kısaltıyorsa büyük. Yeniden hesaplayın ve sehimleri kontrol edin.", "Yüksek", "0.6.4’ten sonraki ilk sürüm"],
        ["SA-2026-142", "Uçları serbest bırakılmış, bir mesnedi eksik ve bütün hâlinde dönebilen bir 3B yapı uyarı verilmeden hesaplanabiliyordu. Artık reddediliyor. Yeniden hesaplayın; reddedilirse eksik mesnedi ekleyin.", "Yüksek", "0.6.4’ten sonraki ilk sürüm"],
        ["SA-2026-143", "Çift AISC köşebentler, kesme alanları ve düzlem ya da kafes yapılar STAAD.Pro dosyalarından yanlış okunuyordu, çoğunlukla uyarısız. Dosyayı yeniden içe aktarın: yeniden hesaplamak projeyi düzeltmez.", "Yüksek", "0.6.4’ten sonraki ilk sürüm"],
        ["SA-2026-144", "PRO’da z = 0’da çizilen, ağı ve mesnedi olmayan bir döşeme, Basic 3B’ye geçip dönünce ayağa kalkabiliyor ve perde gibi hesaplanıyordu. 3B görünüm onu ayakta gösteriyorsa yeniden çizin.", "Yüksek", "0.6.4’ten sonraki ilk sürüm"],
        ["SA-2026-145", "2B'de renk haritası her çubuğu yalnızca iki ucunda okuyordu: yayılı yük altındaki basit kiriş momentsiz ve olduğundan küçük σ/fy ile görünüyordu. Hesap ve diyagramlar doğruydu. Haritayı yeniden açın ve ona dayanarak verdiğiniz kararları gözden geçirin.", "Yüksek", "0.6.4’ten sonraki ilk sürüm"],
        ["SA-2026-146", "Köşebentlerde, U ve T profillerde, profil çiftlerinde ve döndürülmüş kesitlerde gerilme tablosu, kesit paneli ve gerilme haritaları yanlış, neredeyse her zaman küçük bir değer gösterebiliyordu: 90° döndürülmüş bir profilde yedi kata kadar küçük. İç kuvvetler ve tahkikler doğruydu. Bu gerilmeleri yeniden okuyun ve onlara dayanarak verdiğiniz kararları gözden geçirin.", "Kritik", "0.6.4’ten sonraki ilk sürüm"],
        ["SA-2026-147", "Betonarme perdenin düzlem içi momenti, çizim yönüne ve ağa bağlı olarak küçük çıkıyordu: dört eleman uzunluğundaki bir perdede %6, ters yönde çizildiğinde %39'a kadar. Boşlukların üstündeki lentoların momentleri gerçeğin yaklaşık yarısıydı. Artık ikisi de, perde hangi yönde çizilirse çizilsin, uygulanan yüklerle dengededir. Perdelerinizi yeniden boyutlandırın: daha fazla donatı gerekebilir. Yüksekliğinde tek eleman olan bir lento daha sık bir ağ ister.", "Kritik", "0.6.4’ten sonraki ilk sürüm"],
        ["SA-2026-148", "Betonarme kolonları ve perdeleri yeniden tasarlayın. NBR 6118 ve IS 456'da iki eksende eğilen bir kolon, yalnızca basınç bölgesinin genişliği sabitken geçerli olan dikdörtgen gerilme bloğuyla kontrol ediliyordu. Köşede fazla kapasite veriyordu: NBR 6118'de C50'ye kadar en çok %12, C70'te en çok %29 fazla moment, en büyük eksenel kuvvete yakınken daha da fazla; IS 456'da en çok %3. Artık her yönetmeliğin gerilme eğrisi basınç bölgesi üzerinde integre ediliyor. Kirişler ve döşemeler değişmiyor.", "Kritik", "0.6.4’ten sonraki ilk sürüm"],
        ["SA-2026-149", "Dairesel, boru, L veya T kesitli her betonarme kolonu ve ters L, kutu, dairesel veya I kesitli her kirişi yeniden kontrol edin. Donatı tabloları bunları kesitlerini çevreleyen tam dikdörtgen olarak tasarlıyordu. Dairesel bir kolona gerçekte olandan %16-25 fazla eksenel ve %13-75 fazla moment kapasitesi veriliyordu; ters L kiriş kesmede tabla genişliğiyle kontrol ediliyordu. Dairesel kolonların altındaki temel ve döşemelerde kritik çevre fazla uzun alınıyordu. Tablolar artık dikdörtgen kolonları ve dikdörtgen, T ve ters L kirişleri, son ikisini gövdeleriyle tasarlıyor; diğer her eleman tasarlanmadı olarak listeleniyor.", "Kritik", "0.6.4’ten sonraki ilk sürüm"],
        ["SA-2026-150", "Döşeme kenarına hizalı bir kolonda biten kirişe, donatısını ankre etmek için sahip olduğu boyun iki katına kadarı sayılıyordu: 30 cm'lik kolon ve Ø20 donatıda ankraj %161 iken %73 çıkıyor ve sağlanıyor olarak bildiriliyordu. Kenardaki dikdörtgen kolonlar yerinde durmuyordu; kalıp, aplikasyon ve kolon planları da onları çeyrek tur dönmüş çiziyordu. Yeniden çözün ve boyutlandırın, kenarlardaki kiriş uçlarını ve temelleri gözden geçirin. Daha önce dışa aktarılan planlarla, her kolonun yönünü kontrol etmeden inşaat yapmayın.", "Kritik", "0.6.4’ten sonraki ilk sürüm"],
        ["SA-2026-151", "TS 500 tablolarını yeniden tasarlayın. Kurallarının bir bölümü ACI 318’den alınmıştı; artık TS 500:2000 metnini izliyorlar. Moment aktaran kenar ve köşe kolonlarında döşemenin zımbalama kuvveti %16 ila %35 düşük okunuyordu. Çerçeve kirişlerinin uçlarında etriye aralığı 8.1.6’nın izin verdiğinin iki katını aşabiliyordu. Çatlama burulma momentinin %48’i ile %100’ü arasındaki burulma donatısız kalabiliyordu. Döşemelerin en küçük kalınlığı denetlenmiyordu. Kolonlar, perdeler, tabla genişlikleri, kenetlenme, bindirme ve sehim de değişiyor; bazılarında donatı azalıyor.", "Kritik", "0.6.4’ten sonraki ilk sürüm"],
        ["SA-2026-152", "Kesiti döndürülmüş ya da PRO'da ters çevrilmiş (I ↔ J) betonarme kirişlerin üst ve alt donatısı yer değiştiriyor, yine de sağlıyor olarak bildiriliyordu. Çelik kirişlerde tutulmuş başlık yer değiştiriyordu. Yeniden boyutlandırın.", "Kritik", "0.6.4’ten sonraki ilk sürüm"],
        ["SA-2026-153", "PRO'da bir çubuğu ters çevirmek (I ↔ J) tutulmalarını diğer başlığa taşıyor, kesitini ters yöne döndürüyor ve çubuk boyunca dışmerkezlik varsa kısmi yüklerini kaydırıyordu. Ters çevirdiğiniz çubukları elle kontrol edin.", "Yüksek", "0.6.4’ten sonraki ilk sürüm"],
        ["SA-2026-154", "Donatı tablolarındaki kirişleri yeniden tasarlayın. Burulmanın etriye çevresinde istediği boyuna çubuklar açıklık tablosunda ve hesap raporunda yer alıyordu; görünüşlerde, kesitlerde, 3B modelde, kesim planında ve donatı açılım listesinde ise yoktu. Üst ve alt çubuklar da burulmanın payını taşımıyordu. Yüksek kirişlerin yan donatısı da aynı şekilde eksikti. Artık bütün çıktılarda var ve üst ile alt donatı eğilmeyi burulmayla birlikte karşılıyor. CIRSOC 201 ile hesaplanan yedi katlı örnek binada 126 açıklığın 82’sinde eksikti.", "Kritik", "0.6.4’ten sonraki ilk sürüm"],
        ["SA-2026-155", "ACI 318-19 tablolarını yeniden tasarlayın. Kancalı donatıların kenetlenme boyu, CIRSOC 201’in koruduğu 2014 baskısından geliyordu. 2019 baskısında bu boy çapın 1,5’inci kuvvetiyle, donatılar altı çaptan daha sık olduğunda da 1,6 kat artar. Sık yerleştirilmiş 20 mm ve daha kalın donatılarda verilen boy kısaydı: 89 cm gereken 32 mm’lik bir donatı için 64 cm. Örnek bir binada, kenar kolonlardaki 120 kiriş ucunun 30’u ACI’yi sağlamıyordu. CIRSOC 201-25’e göre 32 mm’lik donatılar artık onun 1,15’lik çap katsayısını alıyor.", "Kritik", "0.6.4’ten sonraki ilk sürüm"],
        ["SA-2026-156", "Donatı sayfalarında, bileşkesi temelin dışına çıkan bir rüzgâr veya deprem kombinasyonu moment ve kesme vermiyor, yeterli sayılıyordu: 600 kN ve 900 kN·m için 3,50 m gereken yerde 1,80 m öneriliyordu. Yeniden çözün ve temelleri gözden geçirin.", "Kritik", "0.6.4’ten sonraki ilk sürüm"],
        ["SA-2026-157", "CIRSOC 201 ve deprem tasarımı ile sayfalarda, bağ kirişlerinin çapraz donatıları her perdeye kenetlenme boylarının 1,25 katı giriyordu, INPRES-CIRSOC 103 Bölüm II 1,50 katını ister: Ø20 bir çubuk her uçta 18 cm kısaydı. Bu perdeleri yeniden tasarlayın ve çizimlerini yeniden çıkarın.", "Yüksek", "0.6.4’ten sonraki ilk sürüm"],
        ["SA-2026-158", "CIRSOC 201 ve ACI 318-19 ile, ekseni boyunca çekilen betonarme kirişlere sahip olduklarından fazla eğilme dayanımı veriliyordu, çünkü çekme kuvveti φ’ye bölünmüyordu: donatının taşıdığının %30’u kadar çekmede %1,7, %80’inde %7,5 fazla. Bu projeleri yeniden hesaplayın ve tasarlayın.", "Yüksek", "0.6.4’ten sonraki ilk sürüm"],
      ]
    },
    {
      "k": "table",
      "caption": "Her uyarıda belgelenen örnekler: doğru değer ve Stabileo'nun raporladığı değer.",
      "head": [
        "Uyarı",
        "Örnek",
        "Doğru",
        "Raporlanan",
        "Birim"
      ],
      "rows": [
        [
          "SA-2026-024",
          "6 × 4 m portal çerçeve, kirişte 20 kN/m ölü yük, 15 kN rüzgar, 1.2D + 1.6W, canlı hesaplama açıkken yapılan bir düzenlemeden sonra: rüzgar alan taraftaki temelin düşey tepkisi",
          "65,61",
          "56,01",
          "kN"
        ],
        [
          "SA-2026-023",
          "30×30 cm kolon, 6 Ø20 (üçü alt yüzde), Nu = 100 kN: üç çubuklu yüz basınçtayken φMn",
          "78,57",
          "101,57",
          "kN·m"
        ],
        [
          "SA-2026-013",
          "Dört eğri kabuktan oluşan konsol, 4 × 1 × 0,2 m, uçta 10 kN: ankastre uçtaki elemanda mx",
          "35,0",
          "0",
          "kN·m/m"
        ],
        [
          "SA-2026-014",
          "10 çubuklu uzay çerçeve (frame3d-2), yeniden numaralandırılmış: plastik göçme çarpanı",
          "176,47",
          "424,3",
          "—"
        ],
        [
          "SA-2026-015",
          "20 m gergili direk, 1 cm² çelik gergi halatı, tepede 5 kN: gergi halatındaki çekme kuvveti",
          "5,18",
          "4,34",
          "kN"
        ],
        [
          "SA-2026-011",
          "0, 4 ve 8 m'de mesnetli kiriş, 8 m'deki mesnet ankastre olarak çizilmiş: o mesnetteki sehim",
          "0",
          "-14,4",
          "mm"
        ],
        [
          "SA-2026-017",
          "Yumuşak kil c = 20 kPa, D = 1 m, z = 4 m: nihai zemin direnci p_u",
          "124",
          "84",
          "kN/m"
        ],
        [
          "SA-2026-008",
          "ω ve 1.1ω frekanslı iki mod: CQC değerine göre taban kesme kuvveti",
          "1,00",
          "0,81",
          "—"
        ],
        [
          "SA-2026-007",
          "200×10 mm haç kesitli kolon, 1,5 m: kritik yük",
          "2993",
          "5860",
          "kN"
        ],
        [
          "SA-2026-006",
          "Düğüm momentleri ve kuvvetleri olan portal çerçeve: yanal ötelenme",
          "0,92",
          "2,52",
          "mm"
        ],
        [
          "SA-2026-005",
          "Beşik çatı merteği: tabandaki eksenel kuvvet",
          "-56,67",
          "-41,67",
          "kN"
        ],
        [
          "SA-2026-019",
          "İki ucu ankastre IPE 300, 20 °C sıcaklık farkı: uç momenti",
          "14,04",
          "9,76",
          "kN·m"
        ],
        [
          "SA-2026-012",
          "Akmış 4 m'lik konsol, uç yükü 1.2·Mp/L: ankastre uçtaki moment",
          "1012,5",
          "101250",
          "kN·m"
        ],
        [
          "SA-2026-016",
          "Y–Z düzleminde 5 m'lik yarım daire kemer, 40 parça: tepe noktasındaki sehim",
          "-7,29",
          "-6,18",
          "mm"
        ],
        [
          "SA-2026-018",
          "MITC9 silindirik yama, 2×2 m, ok yüksekliği 0,2 m, çelik, 50 mm, 1 mrad rijit dönme: düğümlerdeki en büyük von Mises gerilmesi",
          "0",
          "101",
          "MPa"
        ],
        [
          "SA-2026-020",
          "3B konsol, 4 m, N = 0.5·Np, uç yükü: ilk akmadaki yük",
          "158,2",
          "182,7",
          "kN"
        ],
        [
          "SA-2026-009",
          "Eğilme etkisindeki ince plak, ν = 0,3: doğru değere göre rijitlik",
          "1,000",
          "1,225",
          "—"
        ]
      ]
    },
    {
      "k": "h",
      "t": "SA-2026-021: serbest çatılarda minimum rüzgar"
    },
    {
      "k": "p",
      "t": "Serbest bir çatı (açık bir sundurma, bir otopark örtüsü, bir saçak) yalnızca Şekil 2.4-4 ile 2.4-7 arasındaki, çatıya dik net basınçları alıyordu. CIRSOC 102-2025 §2.1.5, açık bir binadaki rüzgar kuvvetinin ayrıca, kendi başına yatay bir yük durumu olarak en az 0,75 kN/m² × Af olmasını ister. Bu minimum olmadan, rüzgar mahya doğrultusunda estiğinde yatay kuvvet sıfırdı, mahyaya dik estiğinde ise kuvvet düşük ve orta hızlarda minimumun altında kalıyordu. Artık her doğrultu için bu yük durumu var."
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-021-free-roof-wind-minimum.md",
      "label": "SA-2026-021 tam metni",
      "t": "Ölçümlerle birlikte uyarı:"
    },
    {
      "k": "h",
      "t": "SA-2026-022: ölü yükün karşı koyduğu toprak basıncı"
    },
    {
      "k": "p",
      "t": "H yükleri olduğunda CIRSOC 101-2025, etkimeyen yüklerin etkilerinin de incelenmesini ister. 0.9 D + 1.6 H ve 1.2 D + 1.6 H kombinasyonları hiç üretilmiyordu; bu yüzden ölü yükün toprak basıncına karşı koyduğu durumlarda (bir duvarın devrilmesi veya kayması) etki düşük çıkıyordu. Artık modelde rüzgar veya deprem olsun ya da olmasın bu kombinasyonlar üretiliyor."
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-022-earth-pressure-dead-load-resisting.md",
      "label": "SA-2026-022 tam metni",
      "t": "Örnekle birlikte uyarı:"
    },
    {
      "k": "h",
      "t": "SA-2026-023: simetrik olmayan donatı düzenli BA kolonlar"
    },
    {
      "k": "p",
      "t": "İstasyon momentleri kolon kontrolüne mutlak değer olarak ulaşıyordu, ancak eksenel kuvvet ve tek eksenli eğilme altındaki kapasite yalnızca bir işaret için, üst yüz basınçtayken hesaplanıyordu. 6, 10, 14, 18 veya 22 çubukta boyutlandırıcı fazla çubukları alt ve sağ yüzlere koyar; dolayısıyla bu güçlü işarettir: moment ters döndüğünde kapasite daha düşüktür ve bu hiç kontrol edilmiyordu. 100 kN basınç altındaki, 6 Ø20 donatılı 30×30 cm bir kolon bir yönde 101,57 kN·m, diğer yönde 78,57 taşır ve Mu = 100 kN·m için kontrolü sağlıyordu. Bu, tek eksenli eğilme altındaki CIRSOC 201 kolon kontrolünü etkiler (çubuğun mevcut donatısıyla yapılan kontrol, boyutlandırıcı ve hesap motorunun yeniden kontrolü); iki eksenli kontrol zaten en elverişsiz çeyreği alıyordu."
    },
    {
      "k": "ul",
      "items": [
        "Sizi etkileyip etkilemediğini nasıl anlarsınız: modelde, donatısı eğilme eksenine göre simetrik olmayan ve CIRSOC 201 ile kontrol edilen betonarme kolonlar vardır: boyutlandırıcının verdiği 6, 10, 14, 18 veya 22 çubuk ya da karşılıklı yüzlerde farklı sayıda çubukla elle girilmiş yüzler.",
        "Ne yapmalı: düzeltmeden önceki bir sürümde simetrik düzenler kullanın (4, 8, 12, 16, 20 veya 24 çubuk ya da eşit karşılıklı yüzler) veya kolonu çubukların ayna görüntüsüyle de kontrol edin: iki kapasiteden küçük olanı belirleyicidir.",
        "Durum: 0.4.0'da düzeltildi, 25 Ekim 2026'dan beri stabileo.com'da yayında. Hesap motoru her iki işareti de hesaplar ve zayıf olanı alır; simetrik düzenler tam olarak önceki sonuçları verir."
      ]
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-023-column-moment-sign.md",
      "label": "SA-2026-023 tam metni",
      "t": "Test örneğiyle birlikte uyarı:"
    },
    {
      "k": "h",
      "t": "SA-2026-024: katsayısız yüklere göre tasarlanan temeller, birleşim bölgeleri, döşemeler ve perdeler"
    },
    {
      "k": "p",
      "t": "Kombinasyonlar tanımlıyken ve hiçbiri çözülmemişken temeller ve birleşim bölgeleri ekrandaki sonucu okuyordu; bu sonuç da tüm yüklerin 1 katsayısıyla alındığı durumdur: katsayılı kombinasyonlar yerine servis yüklerine göre tasarlanıyorlardı. Bu, canlı hesaplama açıkken (bir düzenlemeden sonra, tekli görünüm ekrandayken yalnızca “Tüm yükler” yeniden çözülür) ya da kombinasyon çözümü başarısız olup yerine tekli çözüm geçtiğinde oluyordu. 1.2D + 1.6W altındaki bir portal çerçevede bir temelin tepkisi %15 düşük çıktı; ölü ve hareketli yükle %29 ile %38 arası. Aynısı döşemelerde ve perdelerde, çelik optimizasyonunda ve etkin kombinasyon listesi boş olduğunda da oluyordu. Artık her tasarım, kombinasyonlar çözülene kadar nedenini belirterek reddediliyor."
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-024-design-on-unfactored-results.md",
      "label": "SA-2026-024 tam metni",
      "t": "Örnekle birlikte uyarı:"
    },
    {
      "k": "h",
      "t": "SA-2026-014: 3B plastik göçme numaralandırmaya bağlıydı"
    },
    {
      "k": "p",
      "t": "İki eksenli eğilmede, geriye dönen bir mafsalı kapatan ve akma yüzeyinin dışına itilen kapalı bir mafsalı yeniden açan kontroller döngüye girebiliyordu. Çözücü, eleman sırası onu hangi durumda bıraktıysa oradan devam ediyor ve kapalı bir kesiti akma yüzeyinin ötesine itiyordu: aynı yapı, yeniden numaralandırıldığında, sertifikalı 176,47 değerine karşılık 75,9 ile 424,3 arasında göçme çarpanları raporluyordu. Analiz artık son tutarlı durumda duruyor ve bu çarpanı, her numaralandırma için aynı olacak şekilde, bir uyarıyla birlikte alt sınır olarak raporluyor. Pro sekmesindeki 3B itme analizini etkiler."
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-014-plastic-3d-element-order.md",
      "label": "SA-2026-014 tam metni",
      "t": "Test modeli ve sertifikalı değerle birlikte uyarı:"
    },
    {
      "k": "h",
      "t": "SA-2026-011: yaydan ankastreye çevrilen 3B mesnet"
    },
    {
      "k": "p",
      "t": "Yayları olan bir mesnetin tipini değiştirmek yay sabitlerini koruyordu. 3B modda bu sabitler tutulu serbestlikle birlikte çözücüye gönderiliyor ve çözücü o serbestlik derecesini elastik kabul ediyordu: ankastre çizilen mesnet yay olarak çözülüyordu. 3B modda çözülen modelleri, 3B olarak çözülen düzlem modeller dahil, etkiler; 2B mod etkilenmez."
    },
    {
      "k": "ul",
      "items": [
        "Etkilenip etkilenmediğinizi nasıl anlarsınız: bir mesnet önce yaydı (veya yay sabitleri vardı), sonra ankastre, sabit mafsallı veya kayıcı mesnede çevrildi ya da bir serbestlik derecesi tutulu olarak işaretlendi. Sonuçlarda bu mesnet sıfırdan farklı bir yer değiştirme veya dönme gösterir.",
        "Ne yapmalı: mesnetleri yaydan rijide çevrilmiş 3B modelleri stabileo.com'da yeniden çözün ve bu mesnetlerin yakınındaki sonuçları daha önce kullandıklarınızla karşılaştırın.",
        "Durum: 20 Ekim 2026'da stabileo.com'da düzeltildi. Daha önce kaydedilmiş projeler dahil, tutulu her serbestlik derecesi tutulu olarak çözülür."
      ]
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-011-springs-on-fixed-supports.md",
      "label": "SA-2026-011 tam metni",
      "t": "Yeniden üretme adımları ve test modeliyle birlikte uyarı:"
    },
    {
      "k": "h",
      "t": "SA-2026-013: eğri kabuk momentleri ve ısıl gerilmeler"
    },
    {
      "k": "p",
      "t": "Eğri kabuklar (eğri olarak işaretlenmiş dörtgenler) eğilme ne olursa olsun mx = my = mxy = 0 raporluyordu; sıcaklık yükü altında ise gerilmeleri serbest ısıl şekil değiştirmeyi içinde tutuyordu: serbestçe genleşebilen bir kabuk E·α·ΔT/(1−ν) raporluyor, tutulu bir kabuk ise hiçbir şey raporlamıyordu. Uygulama ayrıca eğri bir dörtgenin sıcaklığını düz bir dörtgeninki gibi gönderiyor, hesap motoru da bunu atıyordu: kabuk ısıtılmamış olarak analiz ediliyordu. Bu sonuçları kabuk kontur çizimleri (dışa aktarılan şekiller dahil), Pro sonuç tablosu ve PDF raporu ile bir panel eğri dörtgen olduğunda döşeme tasarımı okuyordu; sonuç çalışma kitabı ve CSV bu momentleri zaten boş bırakıyordu."
    },
    {
      "k": "ul",
      "items": [
        "Sizi etkileyip etkilemediğini nasıl anlarsınız: modelde eğri dörtgenler vardır ve bunların momentlerini kullandınız (konturlar, Pro tablosu veya raporu, döşeme tasarımı) ya da eğri bir dörtgende sıcaklık yükü vardır.",
        "Ne yapmalı: bu modelleri yeniden çalıştırın ve bunların momentlerini veya sıcaklık altındaki gerilmelerini okuyan her tasarımı ya da kontrolü tekrarlayın. O zamana kadar yüzeyi düz dörtgenlerle (MITC4) modelleyin.",
        "Durum: 0.3.0'da düzeltildi, 21 Ekim 2026'dan beri stabileo.com'da yayında."
      ]
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-013-curved-shell-moments-and-thermal.md",
      "label": "SA-2026-013 tam metni",
      "t": "Test konsolu ve sıcaklık örnekleriyle birlikte uyarı:"
    },
    {
      "k": "h",
      "t": "SA-2026-017: zemin-yapı etkileşiminde zemin eğrileri"
    },
    {
      "k": "p",
      "t": "Zemin eğrileri, atıfta bulundukları kaynaklara uymuyordu. Yumuşak kilde Matlock'un J terimi atlanıyordu (yüzeye yakın kısımda nihai direnç üçte bir ile yarı arasında düşük); kumda her zaman tekrarlı yükleme katsayısı A = 0,9 ve basamaklı bir k tablosu kullanılıyordu; katı kilde direnç y50'de yarıdan tama sıçrıyor, ötesinde %70'e düşüyordu. t-z ve q-z eğrilerinde (yalnızca hesap motoru ve WASM) kazık gövdesinin çevresi ve uç alanı eksikti. PRO → Gelişmiş → Zemin-yapı etkileşimi bölümünü ilgilendirir. Panel artık J'yi ve kumdaki yükleme tipini soruyor; hesap motoru da girdisi eksik bir eğriyi varsaymak yerine reddediyor. Ne yapmalı: bu modelleri yeniden çalıştırın ve kazık yer değiştirmelerini ve momentlerini yeniden kontrol edin. t-z ve q-z için eksenel oturmayı, çevre ve uç dirençlerini de doğrulayın."
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-017-soil-curves.md",
      "label": "SA-2026-017 tam metni",
      "t": "Her eğri için önceki ve sonraki değerlerle birlikte uyarı:"
    },
    {
      "k": "h",
      "t": "SA-2026-019: çubuklarda sıcaklık yükleri"
    },
    {
      "k": "p",
      "t": "Hesap motoru her çubuğun sıcaklık yükünü α = 12·10⁻⁶ /°C (çeliğinki) ile ve eşdeğer dolu dikdörtgen kesitin yüksekliğiyle, √(12·I/A), hesaplıyordu. Bir IPE'de sıcaklık farkı momenti %30 düşük, alüminyumda ise sıcaklıktan kaynaklanan eksenel kuvvet neredeyse yarı yarıya düşük çıkıyordu. Uygulama 7 Ekim 2026'dan beri her ikisini de telafi ediyordu; dolayısıyla bu kusur hesap motorunun veya WASM API'sinin doğrudan kullanımını ve uygulamada bu tarihten önce çözülmüş sıcaklık yüklü modelleri etkiler."
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-019-frame-thermal-alpha-depth.md",
      "label": "SA-2026-019 tam metni",
      "t": "Test örnekleriyle birlikte uyarı:"
    },
    {
      "k": "h",
      "t": "SA-2026-012: malzeme bakımından doğrusal olmayan analizde çubuk kuvvetleri"
    },
    {
      "k": "p",
      "t": "Bir çubuk aktıktan sonra çözücü yükleri azaltılmış rijitlikle dengeliyor, ancak elastik rijitlikle hesaplanmış kuvvetleri raporluyordu. Yer değiştirmeler ve mesnet tepkileri doğruydu; çubuk kuvvetleri ve kullanım oranı ise değildi: bir konsolda raporlanan moment gerçeğinin 100 katıydı. Bu çözücüye yalnızca hesap motorundan veya WASM API'sinden erişilebilir: uygulamadaki hiçbir ekran onu çağırmaz, dolayısıyla stabileo.com'da elde edilen sonuçlar etkilenmez."
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-012-material-nonlinear-member-forces.md",
      "label": "SA-2026-012 tam metni",
      "t": "Test konsoluyla birlikte uyarı:"
    },
    {
      "k": "h",
      "t": "SA-2026-016: bir kemerin neredeyse düşey parçalarında kesit eksenleri"
    },
    {
      "k": "p",
      "t": "Bir yayın doğru parçaları, düz bir çubuğun varsayılan yerel eksenlerini alıyordu; bu eksenler düşeyle arasında 2,56°'den az açı bulunan bir çubukta referans olarak global X'i kullanır. Y–Z düzlemindeki kemer örneğinde bu, üzengi noktalarındaki neredeyse düşey parçaların kesitini 90° döndürüyordu: orada Iy ile Iz yer değiştirmişti. Y–Z düzlemindeki 40 parçalı bir yarım dairede tepe noktasındaki sehim %15 düşük çıkıyordu. Bir parça neredeyse düşey olduğunda hesap motorunun eğri kirişlerini ve Çubuklar sekmesindeki (PRO) yay aracıyla çizilen yayları etkiler; planda eğri olanlar etkilenmez. Daha önce kaydedilmiş yaylar, proje açıldığında düzeltilmiş eksenleri alır."
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-016-curved-member-axes.md",
      "label": "SA-2026-016 tam metni",
      "t": "Test kemeriyle birlikte uyarı:"
    },
    {
      "k": "h",
      "t": "SA-2026-015: öz ağırlıklı kablolarda çekme kuvveti"
    },
    {
      "k": "p",
      "t": "Kablo analizi, kendi ağırlığı altında sarkan bir kablonun kord bağıntısının teğeti olan Ernst modülünü, düz korddan ölçülen bir sekantmış gibi kullanıyordu. Sarkma kord boyunu tüketir; bu yüzden bir kablo belirli bir uzama için EA·ε'dan daha az değil, daha fazla çekme kuvvetine ihtiyaç duyar. Kablo kuvvetinin yalnızca dengeyle belirlendiği durumlarda çekme kuvveti doğruydu; kablonun yükü başka çubuklarla paylaştığı durumlarda (gergili bir direk, bir çerçeveyi çaprazlayan bir kablo) kablo olması gerekenden az, yanındaki çubuklar ise fazla kuvvet alıyordu: test direğinde 5,18 kN yerine 4,34 kN; daha küçük yüklerde ise iterasyon yakınsamıyordu. Uygulamada, davranışı “kablo” olan ve malzemesinin yoğunluğu tanımlı çubuklara sahip 3B modelleri etkiler. Burada ε = (Lch − L₀)/L₀ uçlar arasındaki kiriş boyu Lch ile gerilmesiz boy L₀ üzerinden tanımlıdır. Malzeme birim uzaması kablo boyunca ölçülür."
    },
    {
      "k": "ul",
      "items": [
        "Nasıl anlarsınız: modelde “kablo” davranışlı çubuklar vardır, bunların malzemesinin yoğunluğu tanımlıdır. Kablo tek yük yolu olsa bile kablonun ve taşıdığı düğümlerin yer değiştirmelerini kontrol edin.",
        "Ne yapmalı: Belirleyici kablo ve ankraj kuvvetlerini kablonun öz ağırlığını hesaba katarak bağımsız olarak doğrulayın. Analizi düzeltilmiş bir sürümle yeniden çalıştırın.",
        "Durum: 0.3.0'da düzeltildi. Kablo analizi artık kord bağıntısının kendisini Newton iterasyonuyla çözüyor."
      ]
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-015-cable-tension-chord-law.md",
      "label": "SA-2026-015 tam metni",
      "t": "Test direği ve kapalı çözümüyle birlikte uyarı:"
    },
    {
      "k": "h",
      "t": "SA-2026-018: eğri geometride MITC9 kabuklar"
    },
    {
      "k": "p",
      "t": "MITC9 elemanı düzdür: dokuz düğümünü tek bir düzleme izdüşürür. Kenar ortası veya merkez düğümleri bu düzlemin dışında kaldığında (eğri her MITC9 ağında) izdüşümde MITC4'teki rijit bağlantı düzeltmesi yoktu; bu yüzden rijit bir dönme elemanda şekil değiştirme oluşturuyordu: eğri bir ağ, elemanlarının dönmelerine direnç gösteriyor ve bunlar için gerilmeler raporluyordu (1 mrad döndürülmüş bir test yamasında 101 MPa). Bu eleman yalnızca hesap motorundan veya WASM API'sinden kullanılır: uygulama dokuz düğümlü eleman oluşturmaz, dolayısıyla stabileo.com'da elde edilen sonuçlar etkilenmez."
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-018-mitc9-curved-rigid-motion.md",
      "label": "SA-2026-018 tam metni",
      "t": "Test yaması ve yarım küreyle birlikte uyarı:"
    },
    {
      "k": "h",
      "t": "SA-2026-020: 3B malzeme bakımından doğrusal olmayan analizde akma yüzeyi"
    },
    {
      "k": "p",
      "t": "2B'de bir çubuk, (N/Np)² + |M|/Mp 1'i aştığında akar. 3B'de çözücü, moment oranlarının karesini alan (N/Np)² + (My/Mpy)² + (Mz/Mpz)² ifadesini kullanıyordu; bu yüzden eksenel kuvvet veya iki eksenli eğilme varken 3B bir çubuk, aynı çubuğun 2B'deki haline göre daha geç akıyor ve raporlanan kullanım oranı düşük çıkıyordu: N = 0,5·Np için ilk akmadaki yük %15 yüksek çıkıyordu. 3B artık (N/Np)² + |My|/Mpy + |Mz|/Mpz ifadesini kullanıyor; bu ifade tek eksenli eğilmede 2B yüzeyine eşittir. Bu çözücüye yalnızca hesap motorundan veya WASM API'sinden erişilebilir: uygulamanın hiçbir ekranı onu çağırmaz, dolayısıyla stabileo.com'da elde edilen sonuçlar etkilenmez."
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-020-material-nonlinear-3d-yield-surface.md",
      "label": "SA-2026-020 tam metni",
      "t": "Test örnekleriyle birlikte uyarı:"
    },
    {
      "k": "h",
      "t": "SA-2026-008: spektral analizde taban kesme kuvveti ve modal katılım"
    },
    {
      "k": "p",
      "t": "CQC kuralı seçiliyken raporlanan taban kesme kuvveti hâlâ SRSS ile birleştiriliyordu. Bir doğrultudaki modal taban kesme kuvvetleri aynı işareti taşır; bu yüzden CQC, SRSS'ten daha büyük değer verir: birbirine yakın iki modda raporlanan değer %19 düşüktü. Katılım çarpanlarında ayrıca tutarlı kütle matrisinin mesnetlere bağladığı kütle atlanıyordu; bu da kolon başına az eleman bulunan modellerde tepkiyi olduğundan düşük tahmin ediyordu."
    },
    {
      "k": "ul",
      "items": [
        "Etkilenip etkilenmediğinizi nasıl anlarsınız: CQC ile spektral analiz yaptınız ve raporlanan taban kesme kuvvetini kullandınız (örneğin onu eşdeğer statik taban kesme kuvvetine ölçeklemek için) ya da kolonları bir veya iki elemandan oluşan modellerde tutarlı kütle kullandınız.",
        "Ne yapmalı: etkilenen modelleri stabileo.com'da yeniden çözün ve daha önce kullandığınız sonuçlarla karşılaştırın. Bu uyarının düzeltmeden önce önerdiği geçici çözüm artık geçerli değildir.",
        "Durum: 21 Ekim 2026'da stabileo.com'da düzeltildi."
      ]
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-008-spectral-combination.md",
      "label": "SA-2026-008 tam metni",
      "t": "İki kusuru ayrı ayrı ele alan uyarı:"
    },
    {
      "k": "h",
      "t": "SA-2026-007: 3B'de burulmalı ve eğilmeli-burulmalı burkulma"
    },
    {
      "k": "p",
      "t": "3B çubukların geometrik rijitliğinde yalnızca eğilme terimleri vardı: Wagner terimi ve kayma merkezi etkileşimi yoktu. Burulmalı ve eğilmeli-burulmalı burkulma hiç ortaya çıkmıyor, bunun yerine Euler yükü raporlanıyordu. Haç kesitli bir kolonda raporlanan yük, belirleyici yükün %96 üzerindeydi."
    },
    {
      "k": "ul",
      "items": [
        "Etkilenip etkilenmediğinizi nasıl anlarsınız: burulma rijitliği düşük açık ince cidarlı kesitlere sahip yapılar için 3B burkulma çarpanını veya 3B P-Delta'yı kullandınız: haç kesitler, tek veya çift korniyerler, T kesitler, U profiller. Eğilmeli burkulmanın belirleyici olduğu çift simetrik I kesitler etkilenmez. Bağımsız hesaplanan burulmalı burkulma dayanımı (CIRSOC 301 E.4) geçerlidir. Etkilenen 3D P-Delta analizlerini ve iç kuvvetlerini kullanan tüm kontrolleri tekrarlayın.",
        "Ne yapmalı: etkilenen modelleri stabileo.com'da yeniden çözün ve daha önce kullandığınız sonuçlarla karşılaştırın. Bu uyarının düzeltmeden önce önerdiği geçici çözüm artık geçerli değildir.",
        "Durum: 21 Ekim 2026'da stabileo.com'da düzeltildi."
      ]
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-007-torsional-buckling.md",
      "label": "SA-2026-007 tam metni",
      "t": "Haç kesitli kolonun çözümüyle birlikte uyarı:"
    },
    {
      "k": "h",
      "t": "SA-2026-006: düğüm momentleri olan ve 3B olarak çözülen düzlem model"
    },
    {
      "k": "p",
      "t": "3B çözücüyle çözülen bir düzlem model X–Z düzleminde yer alır; burada düzlemdeki dönme −Y ekseni etrafında bir dönmedir. Düğüm momentlerinin ve zorlanmış dönmelerin işaret değiştirmesi gerekiyordu ama değiştirmiyordu; bu yüzden ayna görüntüleri gibi etkiyorlardı. Kuvvetlerle birleştiğinde birbirini sönümlemek yerine toplanabilirler."
    },
    {
      "k": "ul",
      "items": [
        "Etkilenip etkilenmediğinizi nasıl anlarsınız: model düzlemseldir (tüm düğümler tek bir düzlemde), 3B modda çözülmüştür ve düğüm momentleri veya zorlanmış mesnet dönmeleri içerir. Dönme yayları etkilenmez.",
        "Ne yapmalı: etkilenen modelleri stabileo.com'da yeniden çözün ve daha önce kullandığınız sonuçlarla karşılaştırın. Bu uyarının düzeltmeden önce önerdiği geçici çözüm artık geçerli değildir.",
        "Durum: 21 Ekim 2026'da stabileo.com'da düzeltildi."
      ]
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-006-mirrored-moments-2d-in-3d.md",
      "label": "SA-2026-006 tam metni",
      "t": "Üç test örneğiyle birlikte uyarı:"
    },
    {
      "k": "h",
      "t": "SA-2026-005: 2B eğik çubuklarda eksenel kuvvet"
    },
    {
      "k": "p",
      "t": "2B yük oluşturucu, eğik bir çubuktaki yükün çubuk doğrultusundaki bileşenini çubuğun uç düğümlerine taşıyordu. Mesnet tepkileri ve yer değiştirmeler doğruydu, ancak çubuk bu yükü açıklığı boyunca görmüyordu; bu yüzden eksenel kuvveti, gerçek uç değerlerinin ortalamasında sabit kalıyordu: bir merteğin tabanında %26 düşük. Diyagram, inceleyici, rapor, Excel dışa aktarımı ve tasarım bu değeri kullanıyordu. Düzlem bir model 3B olarak çözüldüğünde bir çubuğa uygulanan kuvvet çifti de atılıyordu."
    },
    {
      "k": "ul",
      "items": [
        "Etkilenip etkilenmediğinizi nasıl anlarsınız: 25/09/2026'dan bu yana çözülmüş, çubuk doğrultusunda bileşeni olan yayılı, tekil veya öz ağırlık yükleri taşıyan eğik çubuklara (mertekler, merdivenler, çaprazlar, parçalar halinde çizilmiş kemerler) sahip bir 2B model; ya da bir çubukta kuvvet çifti bulunan ve 3B olarak çözülmüş bir düzlem model. Basınca göre tasarlanmış çubuklar en çok etkilenebilecek olanlardır.",
        "Ne yapmalı: etkilenen modelleri stabileo.com'da yeniden çözün ve daha önce kullandığınız sonuçlarla karşılaştırın. Bu uyarının düzeltmeden önce önerdiği geçici çözüm artık geçerli değildir.",
        "Durum: 21 Ekim 2026'da stabileo.com'da düzeltildi."
      ]
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-005-inclined-member-loads.md",
      "label": "SA-2026-005 tam metni",
      "t": "Mertek ve 3-4-5 çubuğuyla birlikte uyarı:"
    },
    {
      "k": "h",
      "t": "19 Ekim 2026'da düzeltilenler"
    },
    {
      "k": "ul",
      "items": [
        "SA-2026-009: SHB8 katı kabuk elemanı ince plak eğilmesinde %22 fazla rijitti (Poisson kalınlık kilitlenmesi); bu yüzden sehimleri yaklaşık %18 düşük tahmin ediyordu. Bu tarihten önce çözülmüş, katı kabuk plaklı modellerde sehim ve titreşim sonuçlarını yeniden kontrol edin; MITC4, MITC9, DKT ve eğri kabuk etkilenmemiştir.",
        "SA-2026-010: spektral analiz sertifikası sonlu olmayan sonuçları (NaN) geçirebiliyordu. Sayılar görünür biçimde geçersizdi; yanlış olan, doğrulama iddiasıydı. Teslim edilmiş bir sonuç sonlu olmayan değerler göstermediyse hiçbir şeyin yeniden kontrol edilmesi gerekmez."
      ]
    },
    {
      "k": "h",
      "t": "0.2.0 sürümünde düzeltilenler"
    },
    {
      "k": "p",
      "t": "18 Ekim 2026 tarihli 0.2.0 sürümü, geriye dönük dört uyarıyı düzeltti. Hepsi 17 Ekim 2026'dan önce çözülmüş projeleri etkiler ve her biri için öneri aynıdır: yükleri ve kombinasyonları yeniden üretin, çözün ve tasarım kontrollerini gözden geçirin; daha önceki bir sürümle hazırlanmış her teslim belgesini yeniden kontrol edin."
    },
    {
      "k": "ul",
      "items": [
        "SA-2026-001: üretilen CIRSOC 101, 102 ve 103 kombinasyonları ve yükleri güvensiz taraftaydı (bir örnekte bir kolonun eksenel kuvveti %29 düşüktü).",
        "SA-2026-002: CIRSOC 201 ve ACI 318 beton kontrolleri kapasiteyi olduğundan yüksek gösteriyordu (φMn %18'e kadar yüksek).",
        "SA-2026-003: çelik, soğuk şekillendirilmiş ve birleşim kontrolleri kapasiteyi olduğundan yüksek gösteriyordu (gövde kesme dayanımı %60'a kadar yüksek).",
        "SA-2026-004: modelin bir kısmını yok sayan analizler (yer hareketiyle zaman tanım alanında analiz deprem yükünün yarısına kadarını kaybediyordu; 3B plastik göçme 2,3 kata kadar güvensizdi)."
      ]
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/README.md",
      "label": "Tüm uyarılar",
      "t": "Her uyarı, düzeltmesi ve önem derecesiyle birlikte tam liste:"
    },
    {
      "k": "link",
      "slug": "how-stabileo-checks-its-results",
      "t": "Bu kusurları nasıl bulduğumuz ve hiçbir doğrulamanın neyi garanti edemeyeceği:"
    }
  ]
};

export default body;
