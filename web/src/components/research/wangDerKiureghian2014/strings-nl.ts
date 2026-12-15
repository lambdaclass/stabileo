import type { Strings } from './strings-en';
import { card } from './card';

export const nl: Strings = {
  ...card.nl,
  citation: '”, de methode van',
  referenceLabel: 'Ten opzichte van de productiesolvers en een onafhankelijke implementatie',
  noPublished: 'De voorbeelden van het artikel zijn twee bestaande bruggen waarvan het de modellen niet publiceert; de methode wordt hier toegepast op de ligger met twee overspanningen van Der Kiureghian en Neuenhofer (1992), en er wordt geen getal uit het artikel vergeleken.',
  ideaHeading: 'Wat het artikel laat zien',
  idea: 'Bij bewegende steunpunten wordt de constructie belast door traagheidskrachten −MR waarvan de vorm vooraf bekend is. Eigenvormen houden geen rekening met die vorm: sommige dragen niets van de belasting, en de statische bijdrage van de weggelaten eigenvormen gaat verloren. Belastingsafhankelijke Ritz-vectoren beginnen bij de statische respons op die belastingen, vgl. (9), en voegen blokken K⁻¹MY toe, vgl. (11), elk massa-orthonormaal gemaakt en orthogonaal op de vorige, en daarna stijfheidsorthogonaal via een klein eigenwaardeprobleem. Gebruikt in plaats van eigenvormen in de MSRS-regel bereiken ze een gegeven nauwkeurigheid met minder vectoren.',
  modelHeading: 'De ligger en de belasting',
  model: 'De ligger met twee overspanningen van de pagina over 1992 (20 elementen per overspanning van 50 m, geconcentreerde massa’s), dezelfde SEAOC-consistente belasting en geval 4 (golfdoorgang met 400 m/s en incoherentie met v_s/α = 600 m/s), met de kruisterm met het teken van de tabellen uit 1992. De statische productiesolver levert de flexibiliteitsmatrix (verticale eenheidslasten op de 38 vrije knopen), de responsen op die lasten en de invloedsvectoren; de modale productiesolver levert alle 38 eigenvormen. De referentie is MSRS met 16 eigenvormen.',
  resultHeading: 'Wat we vinden',
  result: 'Voor de dwarskracht naast het middensteunpunt van de slappe ligger overschatten drie Ritz-vectoren (één blok) de referentie met {l3}, terwijl drie eigenvormen haar met {m3} onderschatten; met zes vectoren is de fout {l6} tegenover {m6} met zes eigenvormen. De doorbuigingen, die door het pseudostatische deel worden bepaald, kloppen met drie van beide.',
  tryHeading: 'Probeer het',
  try: 'Verander het aantal vectoren en vergelijk beide bases; bekijk de vorm van de eerste Ritz-vectoren, de statische responsen op de steunpuntbewegingen.',
  tryNine: 'Negen vectoren',
  tryStiff: 'Stijve ligger',
  checksHeading: 'Controles',
  checks: 'De flexibiliteitsmatrix van de productiesolver is symmetrisch tot op 10⁻¹⁰ en de eerste vier van de 38 eigenvormen komen overeen met het geval uit 1992 ({n} controles, grootste verschil {max}). De Ritz-vectoren zijn massa-orthonormaal tot op 10⁻⁹, hun frequenties begrenzen de modale frequenties van boven, en de Ritz-frequenties en MSRS-pieken komen tot op 10⁻⁷ overeen met een onafhankelijke implementatie in Python met alleen de standaardbibliotheek.',
  scopeHeading: 'Reikwijdte',
  limitations: [
    'De bruggen van het artikel (Auburn Ravine en Penstock) worden niet gereproduceerd; hun modellen staan niet in het artikel.',
    'Alle belastingen starten het eerste blok; de reductie van lineair afhankelijke startvectoren uit het artikel, vgl. (12), wordt niet toegepast (slechts drie steunpunten).',
    'Referentie: 16 eigenvormen, niet alle 38.',
  ],
  run: 'Live herberekenen', stop: 'Stoppen', restart: 'Opnieuw starten', running: 'Berekenen…',
  replay: 'Vooraf berekende weergave (dezelfde solver)', live: 'Live resultaat (WASM van de productieversie)', error: 'Live berekening mislukt',
  beam: 'Ligger', flexible: 'Slap (T = 1 s)', stiff: 'Stijf (T = 1/4 s)', count: 'Vectoren', basis: 'Getoonde basis', ldr: 'Ritz-vectoren', modes: 'Eigenvormen', vector: 'Getoonde vector', response: 'Respons',
  responses: ['z₁ midden overspanning 1', 'z₂ midden overspanning 2', 'z₃ moment in het midden', 'z₄ dwarskracht, links', 'z₅ dwarskracht, rechts'],
  viewer: 'Basisvector op de ligger van het productiemodel', viewNote: 'De gekozen Ritz-vector of eigenvorm, genormeerd en groeiend met de schuifregelaar.',
  step: 'Amplitude',
  countAxis: 'Aantal vectoren', errorAxis: 'Fout ten opzichte van 16 eigenvormen · %', reference: '16 eigenvormen', frequencies: 'ω van de basis · rad/s',
};
