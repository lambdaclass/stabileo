import type { PostBody } from '../../types';

const body: PostBody = {
  "title": "Open source dat samenwerkt met de programma’s die u al gebruikt",
  "excerpt": "Stabileo opent nu modellen uit SAP2000, ETABS, STAAD.Pro, Revit, Tekla en IDEA StatiCa en stuurt ze terug, per bestand of live. Waarom een openbronprogramma met commerciële software moet praten, en wat dat voor een bureau verandert.",
  "blocks": [
    {
      "k": "p",
      "t": "Een constructiebureau werkt zelden met één programma. Het gebouw wordt in het ene gemodelleerd, de verbindingen in een ander ontworpen, de tekeningen komen uit een derde, en de toetser rekent het vaak na met een vierde. Een nieuw gereedschap dat niet met de andere praat, voegt nog een kopie van het model toe die met de hand bijgehouden moet worden, en via die kopie sluipen de fouten erin."
    },
    {
      "k": "p",
      "t": "Daarom wisselt Stabileo, dat gratis en open source is, nu modellen uit met de programma’s die bureaus dagelijks gebruiken: STAAD.Pro, SAP2000, ETABS, Revit, Tekla Structures en IDEA StatiCa, en SAF en IFC voor de rest. Een model komt binnen, wordt in Stabileo doorgerekend en getoetst, en gaat terug met zijn doorsneden en staafeindkrachten."
    },
    {
      "k": "img",
      "base": "blog/interop-links",
      "w": 1600,
      "h": 1000,
      "alt": "Stabileo PRO, paneel Project, met een doorgerekende stalen hal in de 3D-weergave. De kaart Koppelingen, toont STAAD.Pro, SAP2000, ETABS, SAF, IFC 4, Revit, Tekla Structures en IDEA StatiCa, met knoppen om een model uit een ander programma te openen, een model voor een ander programma te exporteren, live te koppelen en een second opinion te vragen.",
      "caption": "De kaart Koppelingen in PRO › Project: per bestand, live of als second opinion op de resultaten."
    },
    {
      "k": "h",
      "t": "Open en verbonden"
    },
    {
      "k": "p",
      "t": "Omdat Stabileo open source is, kan iedereen lezen wat de solver berekent en hoe: het staat allemaal in de code en in de tests. Het koppelen aan gesloten programma’s maakt dat nuttig in het dagelijkse werk. Een bureau hoeft niet zijn hele werkwijze naar een nieuw programma te verhuizen om een tweede berekening te krijgen die het regel voor regel kan lezen."
    },
    {
      "k": "h",
      "t": "Een second opinion op hetzelfde model"
    },
    {
      "k": "p",
      "t": "Het meest directe gebruik is de second opinion. Een model uit SAP2000 of ETABS wordt in Stabileo opnieuw doorgerekend, en de oplegreacties, verplaatsingen, krachten, perioden en verdiepingsverplaatsingen worden regel voor regel vergeleken met de eigen resultaten van dat programma. Elke consistente openbare SAP2000-export die we probeerden, komt binnen 0,3 % overeen. Waar de twee verschillen, leidt de regel naar de knoop of de staaf."
    },
    {
      "k": "table",
      "caption": "Getoetst aan echte gegevens",
      "head": [
        "Wat",
        "Waarde"
      ],
      "rows": [
        [
          "Door Bentley gepubliceerde STAAD.Pro-voorbeelden, getoetst",
          "7"
        ],
        [
          "Grootste verschil in oplegreacties in die voorbeelden (%)",
          "1"
        ],
        [
          "Grootste verschil bij consistente openbare SAP2000-exports (%)",
          "0,3"
        ],
        [
          "Second opinion telt als overeenstemmend tot (%)",
          "2"
        ],
        [
          "Second opinion telt als dichtbij tot (%)",
          "5"
        ]
      ]
    },
    {
      "k": "h",
      "t": "Per bestand of live"
    },
    {
      "k": "p",
      "t": "Elke uitwisseling loopt via één model in SI-eenheden, en wat niet mee kan, wordt opgesomd voordat er iets wordt vervangen. Met Stabileo Connect, een klein Windows-programma dat naast uw programma’s draait, is de koppeling live: een update brengt alleen de wijzigingen die u aanvaardt, in één ongedaan-maakstap."
    },
    {
      "k": "p",
      "t": "De integraties zijn in bèta en gratis terwijl we elke koppeling met de echte programma’s toetsen."
    },
    {
      "k": "link",
      "slug": "/integrations",
      "t": "Alle programma’s, hoe elke koppeling werkt en wat er gepland is:"
    },
    {
      "k": "link",
      "slug": "how-stabileo-checks-its-results",
      "t": "Hoe we de resultaten van de solver controleren:"
    }
  ]
};

export default body;
