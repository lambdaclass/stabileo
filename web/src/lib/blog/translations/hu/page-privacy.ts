import type { StandingPage } from '../../pages';
import { COMPANY } from '../../pages/legal-company';

const body: StandingPage['i18n']['en'] = {
  title: 'A Stabileo Adatvédelmi tájékoztatója',
  description: 'Milyen adatokat kezel a Stabileo, miért, meddig őrzi meg őket, és hogyan élhet hozzáférési, helyesbítési és törlési jogaival.',
  eyebrow: 'Jogi tudnivalók',
  lead: 'E tájékoztató ismerteti, milyen személyes adatokat kezel a Stabileo SAS a stabileo.com használatakor, mire használja őket, és hogyan rendelkezhet felettük. 2026. december 23-tól hatályos.',
  blocks: [
    { k: 'h', t: 'Adatkezelő' },
    { k: 'p', t: COMPANY },
    { k: 'h', t: 'Milyen adatokat kezelünk' },
    {
      k: 'ul',
      items: [
        'Fiók: a Google által a Google-fiókkal történő bejelentkezéskor átadott vezeték- és utónév, fénykép, e-mail-cím és azonosító, valamint ha megadja, a vállalat, munkakör, ország és nyelv. Jelszavakat nem tárolunk.',
        'Munkamenetek: minden bejelentkezés IP-címe és böngészője, a fiók védelme érdekében, valamint az, hogy mikor használta utoljára a Stabileót. Az IP-címből saját szerverünkön határozzuk meg a hozzávetőleges országot és várost, anélkül hogy bárkinek elküldenénk, hogy tudjuk, honnan használják a Stabileót.',
        'Hozzájárulások: mit és mikor fogadott el, az ehhez használt IP-címmel és böngészővel.',
        "Felhőprojektek: amelyeket fiókjából menteni kíván. Csak akkor használjuk őket anonimizálva a Stabileo fejlesztésére, ha ezt a fiók létrehozásakor vagy a profiljában bekapcsolja, és bármikor kikapcsolhatja.",
        'Visszajelzés: amit profiljából ír nekünk, és ha csatolja, a megnyitott modell.',
        'Névtelen használat: fiókkal a létrehozásától be van kapcsolva; fiók nélkül csak akkor, ha a megosztást választja. A Beállításokban vagy profiljában bármikor módosíthatja. A használt eszközök, a modellek adatai nélkül, a fiókhoz nem kapcsolva.',
      ],
    },
    { k: 'h', t: 'Mi marad a böngészőjében' },
    { k: 'p', t: 'A számítások a saját számítógépén futnak. Az automatikus mentés, a beállítások és a megnyitott projektek a böngészőben tárolódnak, és nem kerülnek a szervereinkre.' },
    { k: 'h', t: 'Mire használjuk az adatokat' },
    {
      k: 'ul',
      items: [
        'Hozzáférés biztosítására a fiókjához és projektjeihez.',
        'A szolgáltatás és fiókja védelmére.',
        'Annak megértésére, hogy mely funkciókat használják és melyek hibásodnak meg, a Stabileo fejlesztéséhez.',
        'Visszajelzéseinek megválaszolására.',
      ],
    },
    { k: 'h', t: 'MI-asszisztens' },
    { k: 'p', t: 'Az MI-funkciók használatakor a modell kéréshez kapcsolódó részét elküldjük a nyelvi modell szolgáltatójának a válasz előállításához.' },
    { k: 'h', t: 'Hirdetési mérések' },
    { k: 'p', t: 'Annak megismeréséhez, mely hirdetésekből lesznek fiókok, minden új fióknál megőrizzük, honnan érkezett a látogatás (csatorna, kampány, hirdetés és érkezési oldal), és mi kérte a fiókot. Ha megosztja a használati adatokat, rögzítjük az első számítást, első mentést, első exportálást, az első befejezett oktatóanyagot és az alkalmazás használatának napjait is. A Meta, a TikTok és az X pixelét, valamint a Google Tag Managert csak a hirdetési sütik elfogadásakor töltjük be; ettől kezdve megkapják a meglátogatott oldalakat (a megosztott modellt hordozó címrész nélkül) és a fiókhoz vezető lépéseket: az új látogató kattintását a fiók létrehozására, az indítást és a feltételek lépését, a fiók létrejöttét, minden bejelentkezést, az első mentett projektet és a fiók aktiválását (az első számítást vagy az első befejezett oktatóanyagot az első héten belül). E lépések közül az X pixele csak a fiók létrejöttét, az első mentett projektet és az aktiválást kapja meg. A Google Tag Manager ezeket az eseményeket a Google Analytics és a Google Ads részére továbbítja. Ugyanezzel az engedéllyel a fiók létrehozásakor, az első projekt mentésekor vagy a fiók aktiválásakor szerverünkről a Meta, a TikTok és az X konverziós API-jain keresztül is jelentjük az eseményt, a Meta és a TikTok felé pedig azt is, ha a fiók az első hetében egy másik napon visszatér az alkalmazásba, az e-mail-cím és fiókazonosító SHA-256 kivonatával, az IP-címmel, a böngésző user agent adatával, valamint sütijeik és a megkattintott hirdetés azonosítóival (_fbp és _fbc a Meta, _ttp és ttclid a TikTok, twclid az X esetében). A Meta, a TikTok, az X és a Google saját szabályzataik szerint használják ezeket az adatokat a kampányok mérésére és fejlesztésére. A modellek tartalmát egyikük sem kapja meg.' },
    { k: 'h', t: 'Kivel osztjuk meg az adatokat' },
    { k: 'p', t: 'Nem értékesítünk adatokat. A Stabileo SAS által szerződött szervereken tároljuk őket, és csak a szolgáltatás működéséhez szükséges szolgáltatókkal osztjuk meg, illetve ha illetékes hatóság követeli. A bejelentkezéshez a Google bejelentkezését használjuk, amely saját adatvédelmi szabályzata szerint kezeli az adatait. A hirdetések méréséhez a Hirdetési mérések alatt leírt eseményeket megosztjuk a Metával, a TikTokkal, az X-szel és a Google-lel.' },
    { k: 'h', t: 'Meddig őrizzük meg az adatokat' },
    {
      k: 'ul',
      items: [
        'A fiókot és projekteket a törlésükig vagy a fiók bezárásáig.',
        'A névtelen használati adatokat legfeljebb tizenhárom hónapig.',
        'A hozzájárulási nyilvántartást bizonyítékként a fiók fennállásáig.',
        'A fiók forrását és aktivitását a fiók fennállásáig.',
      ],
    },
    { k: 'h', t: 'Az Ön jogai' },
    { k: 'p', t: 'Kérheti az adataihoz való hozzáférést, helyesbítésüket és törlésüket, valamint visszavonhatja hozzájárulásait profiljából vagy a stabileo.com oldalon közzétett csatornákon írva. A hozzáférés legalább hathavi időközönként ingyenes, kivéve igazolt jogos érdek esetén (az argentin 25.326. törvény 14. cikkének 3. bekezdése).' },
    { k: 'p', t: 'Az argentin Közérdekű Információkhoz Való Hozzáférés Ügynöksége a 25.326. törvény szerinti felügyeleti hatóságként jogosult eljárni mindazok panaszai és bejelentései ügyében, akiknek jogait a hatályos személyesadat-védelmi szabályok megsértése érinti.' },
    { k: 'h', t: 'Sütik' },
    { k: 'p', t: "A böngésző helyi tárhelyét használjuk a munkamenethez és a beállításaihoz, a hirdetési sütikre vonatkozó választását is beleértve. Ha elfogadja őket, nem kérdezünk újra; ha elutasítja, csak 6 hónap múlva kérdezünk ismét. Ha megosztja az anonim használati adatokat, egy véletlenszerű telepítési azonosítót is tárolunk, amelyet 13 havonta megújítunk. Csak akkor kerülnek elhelyezésre az alábbiak, ha elfogadja a hirdetési sütiket: a saját stb_visit sütink, amely 30 napig őrzi, honnan érkezett a látogatása (a hivatkozás paraméterei és a hivatkozó webhely); a Meta-képpont _fbp és _fbc sütije 90 napig; a TikTok-képpont _ttp, ttclid és ttcsid sütije 13 hónapig; az X-képpont _twclid, _twpid és _twsid sütije 13 hónapig; valamint a Google _ga és _gcl_au sütije legfeljebb 2 évig. Döntését bármikor megváltoztathatja a „Hirdetési sütik” pontban, az oldalak alján vagy a szerkesztő beállításaiban. Ha a böngészője Global Privacy Control jelzést küld, azt elutasításnak tekintjük." },
    { k: 'h', t: "Ha az Európai Gazdasági Térségben, az Egyesült Királyságban vagy Svájcban tartózkodik" },
    { k: 'p', t: "Az argentin 25.326. sz. törvényen túl az általános adatvédelmi rendelet (GDPR) vagy országa megfelelő jogszabálya is védi. Az adatkezelő a Stabileo SAS. Az egyes adatkezelések jogalapja:" },
    { k: 'ul', items: ["Fiókja, felhőprojektjei, visszajelzései és a mesterségesintelligencia-asszisztens: a feltételek elfogadásával megkötött szerződés teljesítése (6. cikk (1) bekezdés b) pont).", "A munkamenetek biztonsága és hozzájárulásai nyilvántartása: jogos érdekünk a szolgáltatás védelmében és abban, hogy igazolni tudjuk, mit fogadott el (6. cikk (1) bekezdés f) pont).", "Az anonim használat és a fiók tevékenysége: jogos érdekünk annak megértésében, hogyan használják a Stabileót, hogy fejleszthessük (6. cikk (1) bekezdés f) pont). Tiltakozhat ellene, ha kikapcsolja a Beállításokban vagy a profiljában.", "Projektjei kutatási célú felhasználása: hozzájárulása (6. cikk (1) bekezdés a) pont), amelyet a profiljában vonhat vissza.", "A hirdetési sütik, a Meta, a TikTok és az X képpontja, a Google Tag Manager, valamint a Meta, a TikTok és az X konverziós API-ja: hozzájárulása (6. cikk (1) bekezdés a) pont), amelyet a „Hirdetési sütik” pontban vonhat vissza."] },
    { k: 'p', t: "Szervereink Németországban vannak. Az Európai Bizottság elismeri, hogy Argentína megfelelő védelmet nyújt, így a Stabileo SAS részére történő továbbítás nem igényel további garanciát. A Meta és a Google az Egyesült Államokban is kezelhet adatokat, és rendelkeznek az EU–USA adatvédelmi keretrendszer szerinti tanúsítással. A TikTok az Egyesült Államokban, Malajziában és Szingapúrban tárol adatokat, az X pedig az Egyesült Államokban, Írországban és más országokban, ahol működik; mindkettő általános szerződési feltételekre támaszkodik. A Meta-képpont által gyűjtött adatok tekintetében a Stabileo SAS és a Meta Platforms Ireland a Meta közös adatkezelői kiegészítése szerint közös adatkezelők. Annak gyűjtése és az azzal végzett mérés tekintetében, amit a TikToknak küldünk, a Stabileo SAS, a TikTok Technology Limited (Írország) és a TikTok Information Technologies UK Limited a TikTok joghatóság-specifikus feltételei szerint közös adatkezelők; a TikTok nevünkben összeveti az e-mail-cím SHA-256 kivonatát a felhasználóival, és válaszol az általa tárolt adatokra vonatkozó kérelmekre, ahogyan azt adatvédelmi szabályzata ismerteti (tiktok.com/legal/page/eea/privacy-policy). Az X Internet Unlimited Company (Írország) nevünkben összeveti az általunk küldött azonosítókat a felhasználóival, magukat a konverziókat pedig önálló adatkezelőként kapja meg, saját adatvédelmi szabályzata szerint (x.com/privacy); az érdeklődésen alapuló hirdetéseiről a help.x.com/en/safety-and-security/privacy-controls-for-tailored-ads oldalon iratkozhat le." },
    { k: 'p', t: "Kérheti adatai megismerését, helyesbítését, törlését, kezelésük korlátozását vagy strukturált formátumú másolatukat, és tiltakozhat a jogos érdekünkön alapuló adatkezelések ellen. A hozzájárulás visszavonása nem érinti a korábban végzett adatkezelést. Egy hónapon belül válaszolunk. Panaszt tehet országa adatvédelmi hatóságánál is." },
  ],
  faqTitle: 'Gyakran ismételt kérdések',
  faq: [],
};

export default body;
