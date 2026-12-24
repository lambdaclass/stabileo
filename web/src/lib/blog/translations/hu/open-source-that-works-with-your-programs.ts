import type { PostBody } from '../../types';

const body: PostBody = {
  "title": "Nyílt forráskód, amely együttműködik a már használt programjaival",
  "excerpt": "A Stabileo már megnyitja a SAP2000, ETABS, STAAD.Pro, Revit, Tekla és IDEA StatiCa modelljeit, és vissza is küldi őket, fájllal vagy élőben. Miért kell egy nyílt forráskódú programnak szóba állnia a kereskedelmi szoftverekkel, és mit változtat ez egy irodában.",
  "blocks": [
    {
      "k": "p",
      "t": "Egy statikus iroda ritkán dolgozik egyetlen programmal. Az épületet az egyikben modellezik, a kapcsolatokat egy másikban méretezik, a tervek egy harmadikból jönnek, és az ellenőr gyakran egy negyedikkel számol utána. Egy új eszköz, amely nem tud a többivel beszélni, a modell újabb, kézzel karbantartandó másolatát hozza létre, és a hibák ezen a másolaton át csúsznak be."
    },
    {
      "k": "p",
      "t": "Ezért a Stabileo, amely ingyenes és nyílt forráskódú, már modelleket cserél azokkal a programokkal, amelyeket az irodák nap mint nap használnak: STAAD.Pro, SAP2000, ETABS, Revit, Tekla Structures és IDEA StatiCa, a többihez pedig SAF és IFC. A modell beérkezik, a Stabileóban kiszámítják és ellenőrzik, majd a keresztmetszeteivel és rúdvégi erőivel együtt visszamegy."
    },
    {
      "k": "img",
      "base": "blog/interop-links",
      "w": 1600,
      "h": 1000,
      "alt": "Stabileo PRO, Projekt panel, a 3D nézetben kiszámított acélcsarnokkal. A Kapcsolatok kártya felsorolja a STAAD.Pro, SAP2000, ETABS, SAF, IFC 4, Revit, Tekla Structures és IDEA StatiCa programokat, gombokkal egy másik program modelljének megnyitásához, modell exportálásához egy másik programba, élő kapcsolódáshoz és második vélemény kéréséhez.",
      "caption": "A Kapcsolatok kártya a PRO › Projekt alatt: fájllal, élőben vagy második véleményként az eredményekről."
    },
    {
      "k": "h",
      "t": "Nyitott és összekapcsolt"
    },
    {
      "k": "p",
      "t": "Mivel a Stabileo nyílt forráskódú, bárki elolvashatja, mit és hogyan számít a megoldója: minden benne van a kódban és a tesztekben. A zárt programokkal való összekapcsolás teszi ezt hasznossá a napi munkában. Egy irodának nem kell a teljes gyakorlatát új programra költöztetnie ahhoz, hogy legyen egy második, soronként olvasható számítása."
    },
    {
      "k": "h",
      "t": "Második vélemény ugyanarról a modellről"
    },
    {
      "k": "p",
      "t": "A legközvetlenebb haszon a második vélemény. Egy SAP2000-ből vagy ETABS-ből érkező modellt a Stabileo újra kiszámít, és a reakcióit, elmozdulásait, igénybevételeit, periódusidőit és szintelmozdulásait soronként összeveti a program saját eredményeivel. Minden konzisztens, nyilvános SAP2000-export, amelyet kipróbáltunk, 0,3 %-on belül egyezik. Ahol a kettő eltér, a sor a csomóponthoz vagy a rúdhoz vezet."
    },
    {
      "k": "table",
      "caption": "Valós adatokkal ellenőrizve",
      "head": [
        "Mi",
        "Érték"
      ],
      "rows": [
        [
          "A Bentley által közzétett STAAD.Pro-példák, ellenőrizve",
          "7"
        ],
        [
          "A reakciók legnagyobb eltérése ezekben a példákban (%)",
          "1"
        ],
        [
          "Legnagyobb eltérés a konzisztens, nyilvános SAP2000-exportoknál (%)",
          "0,3"
        ],
        [
          "A második vélemény egyezőnek számít eddig (%)",
          "2"
        ],
        [
          "A második vélemény közelinek számít eddig (%)",
          "5"
        ]
      ]
    },
    {
      "k": "h",
      "t": "Fájllal vagy élőben"
    },
    {
      "k": "p",
      "t": "Minden csere egyetlen, SI-egységekben megadott modellen megy át, és ami nem tud átjutni, azt listázza, mielőtt bármit lecserélne. A Stabileo Connecttel, egy kis Windows-programmal, amely a programjai mellett fut, a kapcsolat élő: egy frissítés csak az elfogadott változásokat hozza, egyetlen visszavonási lépésben."
    },
    {
      "k": "p",
      "t": "Az integrációk béta állapotban vannak, és ingyenesek, amíg mindegyiket ellenőrizzük a valódi programokkal."
    },
    {
      "k": "link",
      "slug": "/integrations",
      "t": "Az összes program, az egyes kapcsolatok működése és a tervek:"
    },
    {
      "k": "link",
      "slug": "how-stabileo-checks-its-results",
      "t": "Hogyan ellenőrizzük a megoldó eredményeit:"
    }
  ]
};

export default body;
