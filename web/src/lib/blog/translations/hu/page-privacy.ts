import type { StandingPage } from '../../pages';
import { COMPANY } from '../../pages/legal-company';

const body: StandingPage['i18n']['en'] = {
  "title": "A Stabileo Adatvédelmi tájékoztatója",
  "description": "Milyen adatokat kezel a Stabileo, miért, meddig őrzi meg őket, és hogyan élhet hozzáférési, helyesbítési és törlési jogaival.",
  "eyebrow": "Jogi tudnivalók",
  "lead": "E tájékoztató ismerteti, milyen személyes adatokat kezel a Stabileo SAS a stabileo.com használatakor, mire használja őket, és hogyan rendelkezhet felettük. 2026. december 28-tól hatályos.",
  "blocks": [
    {
      "k": "h",
      "t": "Adatkezelő"
    },
    {
      "k": "p",
      "t": COMPANY
    },
    {
      "k": "h",
      "t": "Milyen adatokat kezelünk"
    },
    {
      "k": "ul",
      "items": [
        "Fiók: a Google által a Google-fiókkal történő bejelentkezéskor átadott vezeték- és utónév, fénykép, e-mail-cím és azonosító, valamint ha megadja, a vállalat, munkakör, ország és nyelv. Jelszavakat nem tárolunk.",
        "Munkamenetek: minden bejelentkezés IP-címe és böngészője, a fiók védelme érdekében, valamint az, hogy mikor használta utoljára a Stabileót. Az IP-címből saját szerverünkön határozzuk meg a hozzávetőleges országot és várost, anélkül hogy bárkinek elküldenénk, hogy tudjuk, honnan használják a Stabileót.",
        "Hozzájárulások: mit és mikor fogadott el, az ehhez használt IP-címmel és böngészővel.",
        "Felhőben tárolt projektek: amelyeket a fiókjából ment. Ha a fiók létrehozásakor vagy a profiljában bekapcsolja, felhasználhatjuk őket a Stabileo fejlesztésére; egyelőre ilyen célból nem nézzük át őket, és bármikor kikapcsolhatja. Nem állítjuk, hogy anonimizáltak: egy projekt tartalmazhat építmény-, ügyfél- vagy személyneveket.",
        "Visszajelzés: amit profiljából ír nekünk, és ha csatolja, a megnyitott modell.",
        "Használati adatok: milyen eszközöket használ, a modelljei tartalma nélkül. Csak ha Ön választja: amíg el nem fogadja, semmi sem kerül elküldésre, és a regisztrációkor a jelölőnégyzet üresen indul. Fiókkal ugyanez az engedély lehetővé teszi, hogy rögzítsük a fiókja tevékenységét (az első számítást, mentést és exportálást, az első befejezett oktatóanyagot, valamint a használat napjait). Bármikor módosíthatja a Beállításokban vagy a profiljában. A korábbi regisztrációs űrlapok által alapértelmezésként mentett hozzájárulás nem számít válasznak: újra megkérdezzük.",
        "Kérések: ha hozzáférést, törlést, tiltakozást, a szolgáltatás lemondását vagy elállást kér, megőrizzük a kérés típusát, dátumát, csatornáját, az általunk adott kódot, a kapcsolattartási címét és azt, amit tettünk."
      ]
    },
    {
      "k": "h",
      "t": "Mi marad a böngészőjében"
    },
    {
      "k": "p",
      "t": "A számítások a saját számítógépén futnak. Az automatikus mentés, a beállítások és a megnyitott projektek a böngészőben tárolódnak, és nem kerülnek a szervereinkre."
    },
    {
      "k": "h",
      "t": "Mire használjuk az adatokat"
    },
    {
      "k": "ul",
      "items": [
        "Hozzáférés biztosítására a fiókjához és projektjeihez.",
        "A szolgáltatás és fiókja védelmére.",
        "Annak megértésére, hogy mely funkciókat használják és melyek hibásodnak meg, a Stabileo fejlesztéséhez.",
        "Visszajelzéseinek megválaszolására."
      ]
    },
    {
      "k": "h",
      "t": "MI-asszisztens"
    },
    {
      "k": "p",
      "t": "Az MI-funkciók használatakor az Ön által írt szöveget, a csatolt fájlokat és a válaszhoz szükséges modelladatokat külső szolgáltatónak küldjük el. A Stabileo AI esetén ezek a szervereinken haladnak át, amelyek ezt a tartalmat nem tárolják, majd az OpenRouterhez (Egyesült Államok) kerülnek, amely továbbítja őket a nyelvi modell cégének, például az Anthropicnak vagy az OpenAI-nak. Az OpenRouter a kéréseket anonimizált formában osztályozza a statisztikáihoz, a modellt üzemeltető cég pedig a saját feltételei szerint megőrizheti vagy felhasználhatja őket. Az Ön nevét és e-mail-címét nem tesszük hozzá. Minden kérésről megőrizzük a fiók fennállásáig a dátumot, a nyelvi modellt, a tokenek számát, a költséget és az OpenRouter által adott azonosítót, valamint az egyenleg mozgásait. Ha saját kulcsot használ, a böngészője mindent közvetlenül az Ön által választott szolgáltatónak küld el, annak feltételei szerint. Ne adjon meg szükségtelen személyes adatokat."
    },
    {
      "k": "h",
      "t": "Hirdetési mérések"
    },
    {
      "k": "p",
      "t": "Csak ha elfogadja a hirdetési sütiket, akkor őrizzük meg minden új fióknál, honnan érkezett a látogatás (csatorna, kampány, hirdetés és belépő oldal), és töltjük be a Meta, a TikTok és az X pixelét, valamint a Google Tag Managert, amelyek ettől kezdve megkapnak minden meglátogatott oldalt és a fiókhoz vezető lépéseket: egy új látogató kattintását a fiók létrehozására, a kezdést és a feltételek lépését, a létrehozott fiókot, minden bejelentkezést, az első mentett projektet és a fiók aktiválását (az első számítást vagy az első befejezett oktatóanyagot az első héten belül). Ezekből az X pixele csak a létrehozott fiókot, az első mentett projektet és az aktiválást kapja meg. A Google Tag Manager ezeket az eseményeket a Google Analyticsnek és a Google Adsnek küldi. Ugyanezzel az engedéllyel, amikor a fiók létrejön, elmenti első projektjét vagy aktiválódik, ezt a szerverünkről is jelentjük a Metának, a TikToknak és az X-nek a konverziós API-jaikon keresztül, a Metának és a TikToknak pedig azt is, ha a fiók az első hetében egy másik napon visszatér az alkalmazásba, a fiók e-mail-címével és azonosítójával SHA-256 hash-ként, az IP-címével, a böngésző felhasználói ügynökével, valamint sütijeik és a kattintott hirdetés azonosítóival (_fbp és _fbc a Metának, _ttp és ttclid a TikToknak, twclid az X-nek). A hash nem titkosítás, és nem teszi névtelenné az adatot: ezek a platformok összevetik a saját felhasználóikkal. Ezen engedély nélkül a regisztrációjából csak azt őrizzük meg, a Stabileo melyik része kérte a fiók létrehozását. Megosztott modellt, vizsgakódot vagy bejelentkezési kódot tartalmazó címen egyetlen pixel és a Google Tag Manager sem töltődik be, és nem kap semmit. A Meta, a TikTok, az X és a Google ezeket az adatokat saját szabályzataik szerint a kampányok mérésére és javítására használják. Egyikük sem kapja meg a modelljei tartalmát."
    },
    {
      "k": "h",
      "t": "Kivel osztjuk meg az adatokat"
    },
    {
      "k": "p",
      "t": "Nem értékesítünk adatokat. A Stabileo SAS által szerződött szervereken tároljuk őket, és csak a szolgáltatás működéséhez szükséges szolgáltatókkal osztjuk meg, illetve ha illetékes hatóság követeli. A bejelentkezéshez a Google bejelentkezését használjuk, amely saját adatvédelmi szabályzata szerint kezeli az adatait. A hirdetések méréséhez a Hirdetési mérések alatt leírt eseményeket megosztjuk a Metával, a TikTokkal, az X-szel és a Google-lel."
    },
    {
      "k": "h",
      "t": "Meddig őrizzük meg az adatokat"
    },
    {
      "k": "ul",
      "items": [
        "A fiók és a projektjei, amíg nem törli őket vagy a fiókot. A törölt projekt sem nevet, sem tartalmat nem őriz.",
        "A névtelen használati adatokat legfeljebb tizenhárom hónapig.",
        "A hozzájárulási nyilvántartást bizonyítékként a fiók fennállásáig.",
        "A fiók forrását és aktivitását a fiók fennállásáig.",
        "A kérések a kódjukkal, dátumaikkal, típusukkal, eredményükkel, azzal, hogy mikor és hogyan válaszoltunk, valamint a nem törölt adatok rögzített indokaival, annak igazolására, hogy foglalkoztunk velük. A kapcsolattartási cím, a jegyzetek és minden szabad szöveg a kérés lezárása után 30 nappal törlődik.",
        "Ha törli a fiókját, a kérés kódját és a fiókazonosító hash-értékét az adatbázistól elkülönítve őrizzük meg, hogy újra törölhessük, ha egy biztonsági mentést valaha visszaállítunk."
      ]
    },
    {
      "k": "h",
      "t": "Az Ön jogai"
    },
    {
      "k": "p",
      "t": "Kérhet hozzáférést az adataihoz és másolatot, azok helyesbítését, törlését, tiltakozhat egy felhasználás ellen, és visszavonhatja a hozzájárulásait. A fiókja és adatai törléséhez használja a profiljában a „Fiókom és adataim törlése” lehetőséget, amely Google-megerősítést kér; minden máshoz, vagy ha nem tud belépni, írjon a contact@stabileo.com címre. Adatai védelmében kérhetjük, hogy a fiókja címéről erősítse meg a kérést; személyazonosító okmányt csak alapos kétség esetén kérünk. Az argentin 25.326. sz. törvény szerint a hozzáférési kérésre tíz naptári napon belül válaszolunk, a jogos helyesbítést vagy törlést pedig öt munkanapon belül elvégezzük. A hozzáférés legalább hat hónapos időközönként ingyenes, kivéve, ha jogos érdeket igazolnak (a 25.326. sz. törvény 14. cikkének 3. pontja). Ha valamit nem lehet azonnal törölni, mert másé is, vagy mert a törvény megőrzését írja elő, megmondjuk, mi az, miért és meddig. Mások beadásai az Ön vizsgáin soha nem törlődnek a fiókjával: ilyenkor a fiókot álnevesítjük, a vizsgákat pedig megőrzési idejük végéig megtartjuk. A névtelen használati adatok nincsenek a fiókjához kötve; amikor törli, ez a böngésző elfelejti az azonosítóját."
    },
    {
      "k": "p",
      "t": "Az argentin Közérdekű Információkhoz Való Hozzáférés Ügynöksége a 25.326. törvény szerinti felügyeleti hatóságként jogosult eljárni mindazok panaszai és bejelentései ügyében, akiknek jogait a hatályos személyesadat-védelmi szabályok megsértése érinti."
    },
    {
      "k": "h",
      "t": "A szolgáltatás lemondása és elállás"
    },
    {
      "k": "p",
      "t": "A kezdőlap első képernyőjén, minden nyilvános oldal láblécében és a szerkesztő kapcsolatfelvételi menüjében ott a „Szolgáltatás lemondása” és az „Elállás a szerződéstől itt” gomb. Nem kell bejelentkeznie vagy fiókot létrehoznia: megadja az e-mail-címét, azonnal kap egy kódot, és írhatunk Önnek, hogy megerősítsük, Ön az. A visszaigazolás tartalmazza a beküldött adatokat a dátummal és az időponttal, és erre a címre is elküldjük. A lemondás vagy az elállás nem törli az adatait; arra a törlés szolgál."
    },
    {
      "k": "h",
      "t": "Sütik"
    },
    {
      "k": "p",
      "t": "A böngésző helyi tárhelyét használjuk a munkamenethez és a beállításaihoz, a hirdetési sütikre vonatkozó választását is beleértve. Ha elfogadja őket, nem kérdezünk újra; ha elutasítja, csak 6 hónap múlva kérdezünk ismét. Ha megosztja az anonim használati adatokat, egy véletlenszerű telepítési azonosítót is tárolunk, amelyet 13 havonta megújítunk. Csak akkor kerülnek elhelyezésre az alábbiak, ha elfogadja a hirdetési sütiket: a saját stb_visit sütink, amely 30 napig őrzi, honnan érkezett a látogatása (a hivatkozás paraméterei és a hivatkozó webhely); a Meta-képpont _fbp és _fbc sütije 90 napig; a TikTok-képpont _ttp, ttclid és ttcsid sütije 13 hónapig; az X-képpont _twclid, _twpid és _twsid sütije 13 hónapig; valamint a Google _ga és _gcl_au sütije legfeljebb 2 évig. Döntését bármikor megváltoztathatja a „Hirdetési sütik” pontban, az oldalak alján vagy a szerkesztő beállításaiban. Ha a böngészője Global Privacy Control jelzést küld, azt elutasításnak tekintjük. Ez akkor is érvényes, ha korábban elfogadta: amíg a böngészője küldi a jelzést, egyetlen pixel sem töltődik be."
    },
    {
      "k": "h",
      "t": "Ha az Európai Gazdasági Térségben, az Egyesült Királyságban vagy Svájcban tartózkodik"
    },
    {
      "k": "p",
      "t": "Az argentin 25.326. sz. törvényen túl az általános adatvédelmi rendelet (GDPR) vagy országa megfelelő jogszabálya is védi. Az adatkezelő a Stabileo SAS. Az egyes adatkezelések jogalapja:"
    },
    {
      "k": "ul",
      "items": [
        "Fiókja, felhőprojektjei, visszajelzései és a mesterségesintelligencia-asszisztens: a feltételek elfogadásával megkötött szerződés teljesítése (6. cikk (1) bekezdés b) pont).",
        "A munkamenetek biztonsága és hozzájárulásai nyilvántartása: jogos érdekünk a szolgáltatás védelmében és abban, hogy igazolni tudjuk, mit fogadott el (6. cikk (1) bekezdés f) pont).",
        "A használati adatok és a fióktevékenység: hozzájárulása (6. cikk (1) bekezdés a) pont), amelyet a Beállításokban vagy a profiljában vonhat vissza.",
        "Projektjei kutatási célú felhasználása: hozzájárulása (6. cikk (1) bekezdés a) pont), amelyet a profiljában vonhat vissza.",
        "A hirdetési sütik, a Meta, a TikTok és az X képpontja, a Google Tag Manager, valamint a Meta, a TikTok és az X konverziós API-ja: hozzájárulása (6. cikk (1) bekezdés a) pont), amelyet a „Hirdetési sütik” pontban vonhat vissza."
      ]
    },
    {
      "k": "p",
      "t": "Szervereink Németországban vannak. Az Európai Bizottság elismeri, hogy Argentína megfelelő védelmet nyújt, így a Stabileo SAS részére történő továbbítás nem igényel további garanciát. A Meta és a Google az Egyesült Államokban is kezelhet adatokat, és rendelkeznek az EU–USA adatvédelmi keretrendszer szerinti tanúsítással. A TikTok az Egyesült Államokban, Malajziában és Szingapúrban tárol adatokat, az X pedig az Egyesült Államokban, Írországban és más országokban, ahol működik; mindkettő általános szerződési feltételekre támaszkodik. A Meta-képpont által gyűjtött adatok tekintetében a Stabileo SAS és a Meta Platforms Ireland a Meta közös adatkezelői kiegészítése szerint közös adatkezelők. Annak gyűjtése és az azzal végzett mérés tekintetében, amit a TikToknak küldünk, a Stabileo SAS, a TikTok Technology Limited (Írország) és a TikTok Information Technologies UK Limited a TikTok joghatóság-specifikus feltételei szerint közös adatkezelők; a TikTok nevünkben összeveti az e-mail-cím SHA-256 kivonatát a felhasználóival, és válaszol az általa tárolt adatokra vonatkozó kérelmekre, ahogyan azt adatvédelmi szabályzata ismerteti (tiktok.com/legal/page/eea/privacy-policy). Az X Internet Unlimited Company (Írország) nevünkben összeveti az általunk küldött azonosítókat a felhasználóival, magukat a konverziókat pedig önálló adatkezelőként kapja meg, saját adatvédelmi szabályzata szerint (x.com/privacy); az érdeklődésen alapuló hirdetéseiről a help.x.com/en/safety-and-security/privacy-controls-for-tailored-ads oldalon iratkozhat le."
    },
    {
      "k": "p",
      "t": "Kérhet hozzáférést az adataihoz, azok helyesbítését, törlését, kezelésük korlátozását vagy tagolt formátumú másolatot, és tiltakozhat a jogos érdekünkön alapuló felhasználások ellen. A hozzájárulás visszavonása nem érinti a korábban történteket. Indokolatlan késedelem nélkül, de legkésőbb a kérés beérkezésétől számított egy hónapon belül válaszolunk; ha a kérés összetett vagy sok van, ez a határidő további két hónappal meghosszabbítható, amit az első hónapon belül megindoklunk. Ha egy kérés alapján nem teszünk intézkedést, megmondjuk, miért. Panaszt tehet országa adatvédelmi hatóságánál, és bírósághoz fordulhat."
    }
  ],
  "faqTitle": "Gyakran ismételt kérdések",
  "faq": []
};

export default body;
