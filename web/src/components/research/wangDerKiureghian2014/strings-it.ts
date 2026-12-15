import type { Strings } from './strings-en';
import { card } from './card';

export const it: Strings = {
  ...card.it,
  citation: '”, il metodo di',
  referenceLabel: 'Rispetto ai solutori di produzione e a un’implementazione indipendente',
  noPublished: 'Gli esempi dell’articolo sono due ponti reali di cui non pubblica i modelli; qui il metodo è applicato alla trave a due campate di Der Kiureghian e Neuenhofer (1992), e non si confronta alcun numero dell’articolo.',
  ideaHeading: 'Cosa mostra l’articolo',
  idea: 'Sotto i moti degli appoggi, la struttura è spinta da carichi d’inerzia −MR la cui forma è nota in anticipo. I modi ignorano quella forma: alcuni non ne portano alcuna parte, e il contributo statico dei modi esclusi va perso. I vettori di Ritz dipendenti dal carico partono dalla risposta statica a quei carichi, Eq. (9), e aggiungono blocchi K⁻¹MY, Eq. (11), ciascuno reso ortonormale rispetto alla massa e ortogonale ai precedenti, poi ortogonale rispetto alla rigidezza attraverso un piccolo problema agli autovalori. Usati al posto dei modi nella regola MSRS, raggiungono una data precisione con meno vettori.',
  modelHeading: 'La trave e l’eccitazione',
  model: 'La trave a due campate della pagina del 1992 (20 elementi per campata da 50 m, masse concentrate), la stessa eccitazione coerente con lo spettro SEAOC e il Caso 4 (passaggio delle onde a 400 m/s e incoerenza con v_s/α = 600 m/s), con il termine incrociato con il segno delle tabelle del 1992. Il solutore statico di produzione fornisce la matrice di flessibilità (carichi verticali unitari nei 38 nodi liberi), le risposte a quei carichi e i vettori di influenza; il solutore modale di produzione fornisce tutti i 38 modi. Il riferimento è MSRS con 16 modi.',
  resultHeading: 'Cosa otteniamo',
  result: 'Per il taglio accanto all’appoggio centrale della trave flessibile, tre vettori di Ritz (un blocco) superano il riferimento del {l3}, tre modi restano sotto del {m3}; con sei vettori l’errore è {l6}, contro {m6} con sei modi. Le frecce, dominate dalla parte pseudo-statica, sono corrette con tre vettori o tre modi.',
  tryHeading: 'Provalo',
  try: 'Cambia il numero di vettori e confronta le due basi; osserva la forma dei primi vettori di Ritz, le risposte statiche ai moti degli appoggi.',
  tryNine: 'Nove vettori',
  tryStiff: 'Trave rigida',
  checksHeading: 'Verifiche',
  checks: 'La matrice di flessibilità di produzione è simmetrica a 10⁻¹⁰ e i primi quattro dei 38 modi di produzione concordano con il caso del 1992 ({n} verifiche, differenza massima {max}). I vettori di Ritz sono ortonormali rispetto alla massa a 10⁻⁹, le loro frequenze limitano dall’alto quelle modali, e le frequenze di Ritz e i picchi MSRS concordano con un’implementazione Python indipendente con la sola libreria standard fino a 10⁻⁷.',
  scopeHeading: 'Ambito',
  limitations: [
    'I ponti dell’articolo (Auburn Ravine e Penstock) non vengono riprodotti; i loro modelli non sono nell’articolo.',
    'Tutti i carichi avviano il primo blocco; la riduzione dei vettori iniziali linearmente dipendenti proposta dall’articolo, Eq. (12), non è applicata (ci sono solo tre appoggi).',
    'Riferimento: 16 modi, non tutti i 38.',
  ],
  run: 'Ricalcola dal vivo', stop: 'Ferma', restart: 'Riavvia', running: 'Calcolo in corso…',
  replay: 'Riproduzione precalcolata (stesso solutore)', live: 'Risultato dal vivo (WASM di produzione)', error: 'Il calcolo dal vivo non è riuscito',
  beam: 'Trave', flexible: 'Flessibile (T = 1 s)', stiff: 'Rigida (T = 1/4 s)', count: 'Vettori', basis: 'Base mostrata', ldr: 'Vettori di Ritz', modes: 'Modi', vector: 'Vettore mostrato', response: 'Risposta',
  responses: ['z₁ mezzeria 1', 'z₂ mezzeria 2', 'z₃ momento centrale', 'z₄ taglio, sinistra', 'z₅ taglio, destra'],
  viewer: 'Vettore della base sulla trave di produzione', viewNote: 'Il vettore di Ritz o il modo scelto, normalizzato e crescente con il cursore.',
  step: 'Ampiezza',
  countAxis: 'Numero di vettori', errorAxis: 'Errore rispetto a 16 modi · %', reference: '16 modi', frequencies: 'ω della base · rad/s',
};
