import type { StandingPage } from '../../pages';
import { COMPANY } from '../../pages/legal-company';

const body: StandingPage['i18n']['en'] = {
  "title": "L’Informativa sulla privacy di Stabileo",
  "description": "Quali dati tratta Stabileo, perché, per quanto tempo li conserva, e come esercitare i tuoi diritti di accesso, rettifica e cancellazione.",
  "eyebrow": "Note legali",
  "lead": "Questa informativa spiega quali dati personali Stabileo SAS tratta quando usi stabileo.com, per che cosa li usa e come puoi controllarli. Si applica dal 28 dicembre 2026.",
  "blocks": [
    {
      "k": "h",
      "t": "Titolare del trattamento"
    },
    {
      "k": "p",
      "t": COMPANY
    },
    {
      "k": "h",
      "t": "Quali dati trattiamo"
    },
    {
      "k": "ul",
      "items": [
        "Account: il nome, il cognome, la foto, l’e-mail e l’identificativo che Google ci trasmette quando accedi con il tuo account Google e, se li inserisci, azienda, ruolo, paese e lingua. Non conserviamo password.",
        "Sessioni: l’indirizzo IP e il browser di ogni accesso, per proteggere il tuo account, e quando hai usato Stabileo l’ultima volta. Dall’indirizzo IP ricaviamo sul nostro server il paese e la città approssimativi, senza inviarlo a nessuno, per sapere da dove si usa Stabileo.",
        "Consensi: che cosa hai accettato e quando, con l’indirizzo IP e il browser che hai usato.",
        "Progetti nel cloud: quelli che scegli di salvare dal tuo account. Se lo attivi quando crei l’account o dal tuo profilo, possiamo usarli per migliorare Stabileo; per ora non li esaminiamo a questo scopo, e puoi disattivarlo quando vuoi. Non affermiamo che siano anonimizzati: un progetto può contenere nomi di opere, clienti o persone.",
        "Commenti: ciò che ci scrivi dal tuo profilo e, se lo allegi, il modello aperto.",
        "Condivisione dei dati d’uso: quali strumenti usi, senza il contenuto dei tuoi modelli. Solo se lo scegli: non viene inviato nulla finché non accetti, e la casella alla registrazione parte non selezionata. Puoi cambiarlo quando vuoi in Impostazioni o nel tuo profilo. La stessa scelta associa al tuo account la prima analisi, il primo salvataggio, la prima esportazione, il primo tutorial completato e i giorni di attività, senza includere i dati dei modelli. Un consenso che le versioni precedenti della registrazione salvavano per impostazione predefinita non vale come risposta: te lo chiediamo di nuovo.",
        "Richieste: quando ci chiedi accesso, cancellazione, opposizione, la disdetta del servizio o il recesso, conserviamo il tipo di richiesta, la data, il canale, il codice che ti diamo, il tuo indirizzo di contatto e ciò che abbiamo fatto."
      ]
    },
    {
      "k": "h",
      "t": "Che cosa resta nel tuo browser"
    },
    {
      "k": "p",
      "t": "Le analisi avviate nel browser si eseguono sul tuo computer. Aprire e analizzare un modello e salvarlo automaticamente nel browser sono operazioni locali. Il modello viene trasmesso quando lo alleghi a un feedback o lo salvi nel cloud. Se richiedi un calcolo intensivo nel cloud, il browser invia al servizio i dati di input necessari all’analisi, come geometria, proprietà, vincoli e carichi. Una richiesta AI invia al fornitore del modello linguistico la parte del modello pertinente."
    },
    {
      "k": "h",
      "t": "Per che cosa lo usiamo"
    },
    {
      "k": "ul",
      "items": [
        "Darti accesso al tuo account e ai tuoi progetti.",
        "Proteggere il servizio e il tuo account.",
        "Capire quali funzioni vengono usate e quali falliscono, per migliorare Stabileo.",
        "Rispondere ai tuoi commenti."
      ]
    },
    {
      "k": "h",
      "t": "Assistente AI"
    },
    {
      "k": "p",
      "t": "Quando usi le funzioni AI, ciò che scrivi, i file che alleghi e i dati del modello necessari per rispondere vengono inviati a un fornitore esterno. Con Stabileo AI passano dai nostri server, che non conservano quel contenuto, a OpenRouter (Stati Uniti), che li inoltra all'azienda del modello linguistico, come Anthropic o OpenAI. OpenRouter classifica le richieste in forma anonimizzata per le proprie statistiche, e l’azienda del modello può conservarle o usarle secondo le proprie condizioni. Non aggiungiamo il tuo nome né la tua email. Di ogni richiesta conserviamo, finché esiste l'account, la data, il modello linguistico, il numero di token, il costo e l'identificativo assegnato da OpenRouter, oltre ai movimenti del tuo saldo. Se usi la tua chiave, il tuo browser invia tutto direttamente al fornitore che hai scelto, alle condizioni di quel fornitore. Non inserire dati personali non necessari."
    },
    {
      "k": "h",
      "t": "Misurazione pubblicitaria"
    },
    {
      "k": "p",
      "t": "Solo se accetti i cookie pubblicitari conserviamo con ogni nuovo account da dove è arrivata la visita (il canale, la campagna, l’annuncio e la pagina di ingresso) e carichiamo i pixel di Meta, TikTok e X e Google Tag Manager, che da quel momento ricevono ogni pagina che visiti e i passaggi verso un account: il clic di un nuovo visitatore su crea account, l’inizio e il passaggio dei termini, l’account creato, ogni accesso, il primo progetto salvato e l’attivazione dell’account (la prima analisi o il primo tutorial completato, entro la prima settimana). Di questi passaggi, il pixel di X riceve solo l’account creato, il primo progetto salvato e l’attivazione. Google Tag Manager invia questi eventi a Google Analytics e Google Ads. Con lo stesso permesso, quando l’account viene creato, salva il suo primo progetto o viene attivato lo comunichiamo anche a Meta, TikTok e X dal nostro server, e a Meta e TikTok quando torna nell’applicazione in un altro giorno della prima settimana, tramite le loro API di conversione, con l’e-mail e l’identificativo dell’account sottoposti a hash SHA-256, il tuo indirizzo IP, lo user agent del browser e gli identificativi dei loro cookie e dell’annuncio su cui hai cliccato (_fbp e _fbc per Meta, _ttp e ttclid per TikTok, twclid per X). Un hash non è una cifratura e non rende anonimo il dato: queste piattaforme lo confrontano con i propri utenti. Senza questo permesso, della tua registrazione conserviamo solo quale parte di Stabileo ti ha chiesto di creare l’account. Nessun pixel né Google Tag Manager viene caricato o riceve qualcosa su un indirizzo con un modello condiviso, un codice d’esame o un codice di accesso. Meta, TikTok, X e Google usano questi dati per misurare e migliorare le campagne secondo le proprie informative. Nessuno riceve il contenuto dei tuoi modelli."
    },
    {
      "k": "h",
      "t": "Con chi li condividiamo"
    },
    {
      "k": "p",
      "t": "Non vendiamo i dati. Sono ospitati su server contrattati da Stabileo SAS e li condividiamo solo con i fornitori necessari per far funzionare il servizio o quando lo richiede un’autorità competente. Per accedere usiamo l’accesso con Google, che tratta i tuoi dati secondo la propria informativa sulla privacy. Per misurare la pubblicità condividiamo con Meta, TikTok, X e Google gli eventi descritti in Misurazione della pubblicità."
    },
    {
      "k": "h",
      "t": "Per quanto tempo li conserviamo"
    },
    {
      "k": "ul",
      "items": [
        "L’account e i tuoi progetti, finché non li elimini o elimini l’account. Un progetto eliminato non conserva né nome né contenuto.",
        "I dati di utilizzo anonimi, fino a tredici mesi.",
        "Le registrazioni dei consensi, finché esiste l’account, come prova.",
        "L’origine e l’attività dell’account, finché esiste l’account.",
        "Le richieste, con il codice, le date, il tipo, l’esito, quando e come abbiamo risposto e i motivi codificati di ciò che non è stato cancellato, come prova di averle gestite. L’indirizzo di contatto, le note e ogni testo libero vengono cancellati 30 giorni dopo la chiusura della richiesta.",
        "Quando elimini il tuo account, il codice della richiesta e un hash dell’identificativo dell’account, conservati separatamente dal database, per poterlo cancellare di nuovo se un backup venisse mai ripristinato."
      ]
    },
    {
      "k": "h",
      "t": "I tuoi diritti"
    },
    {
      "k": "p",
      "t": "Puoi chiedere l’accesso ai tuoi dati e una copia, la rettifica, la cancellazione e l’opposizione a un uso, e revocare i tuoi consensi. Per eliminare il tuo account e i tuoi dati usa «Elimina il mio account e i miei dati» nel tuo profilo, che ti chiede di confermare con Google; per tutto il resto, o se non riesci ad accedere, scrivi a contact@stabileo.com. Per proteggere i tuoi dati possiamo chiederti di confermare la richiesta dall’indirizzo del tuo account; non chiediamo documenti d’identità salvo dubbi ragionevoli. Secondo la legge argentina 25.326 rispondiamo a una richiesta di accesso entro dieci giorni di calendario ed eseguiamo una rettifica o cancellazione dovuta entro cinque giorni lavorativi. L’accesso è gratuito a intervalli non inferiori a sei mesi, salvo che si dimostri un interesse legittimo (articolo 14, comma 3, della legge 25.326). Se qualcosa non può essere eliminato subito, perché appartiene anche a un’altra persona o perché la legge impone di conservarlo, ti diciamo cos’è, perché e fino a quando. Le consegne di altre persone ai tuoi esami non vengono mai cancellate con il tuo account: in quel caso l’account viene pseudonimizzato e gli esami sono conservati fino alla fine del loro periodo di conservazione. I dati d’uso anonimi non sono collegati al tuo account; quando lo elimini, questo browser dimentica il suo identificativo."
    },
    {
      "k": "p",
      "t": "L’Agenzia argentina per l’accesso alle informazioni pubbliche, in quanto autorità di controllo ai sensi della legge 25.326, ha il potere di trattare i reclami e le istanze presentati da chiunque sia leso nei propri diritti da una violazione delle norme vigenti sulla protezione dei dati personali."
    },
    {
      "k": "h",
      "t": "Disdetta del servizio e recesso"
    },
    {
      "k": "p",
      "t": "Nella prima schermata della pagina iniziale, in fondo a ogni pagina pubblica e nel menu contatti dell’editor ci sono i pulsanti «Disdici il servizio» e «Recedere dal contratto qui». Non serve accedere né creare un account: lasci la tua e-mail, ti diamo subito un codice e possiamo scriverti per confermare che sei tu. Disdire o recedere non elimina i tuoi dati; a questo serve la cancellazione. La conferma riporta quanto hai trasmesso, con data e ora, e te la inviamo anche a quell’indirizzo."
    },
    {
      "k": "h",
      "t": "Cookie"
    },
    {
      "k": "p",
      "t": "Usiamo l’archivio locale del browser per la tua sessione e le tue preferenze, compresa la scelta sui cookie pubblicitari. Se li accetti, non te lo chiediamo più; se li rifiuti, te lo richiediamo solo dopo 6 mesi. Se condividi i dati d’uso anonimi, conserviamo anche un identificativo di installazione casuale, rinnovato ogni 13 mesi. Solo se accetti i cookie pubblicitari vengono impostati questi: stb_visit, nostro, che conserva per 30 giorni da dove è arrivata la tua visita (i parametri del link e il sito di provenienza); _fbp e _fbc, del pixel di Meta, per 90 giorni; _ttp, ttclid e ttcsid, del pixel di TikTok, per 13 mesi; _twclid, _twpid e _twsid, del pixel di X, per 13 mesi; e _ga e _gcl_au, di Google, fino a 2 anni. Puoi cambiare la tua scelta in qualsiasi momento da «Cookie pubblicitari», in fondo alle pagine del sito o nelle impostazioni dell’editor. Se il tuo browser invia il segnale Global Privacy Control, lo consideriamo un rifiuto. Vale anche se in precedenza avevi accettato: finché il tuo browser invia il segnale, non viene caricato alcun pixel."
    },
    {
      "k": "h",
      "t": "Se ti trovi nello Spazio economico europeo, nel Regno Unito o in Svizzera"
    },
    {
      "k": "p",
      "t": "Oltre alla legge argentina 25.326, ti tutela il Regolamento generale sulla protezione dei dati (GDPR) o la norma equivalente del tuo Paese. Stabileo SAS è il titolare del trattamento. Queste sono le basi giuridiche di ciascun uso:"
    },
    {
      "k": "ul",
      "items": [
        "Il tuo account, i tuoi progetti nel cloud, i tuoi commenti e l’assistente di intelligenza artificiale: l’esecuzione del contratto che accetti con i termini (articolo 6, paragrafo 1, lettera b).",
        "La sicurezza delle sessioni e la prova dei tuoi consensi: il nostro legittimo interesse a proteggere il servizio e a poter dimostrare cosa hai accettato (articolo 6, paragrafo 1, lettera f).",
        "I dati d’uso e l’attività dell’account: il tuo consenso (articolo 6, paragrafo 1, lettera a)), che revochi in Impostazioni o nel tuo profilo.",
        "L’uso dei tuoi progetti per la ricerca: il tuo consenso (articolo 6, paragrafo 1, lettera a), che revochi dal tuo profilo.",
        "I cookie pubblicitari, i pixel di Meta, TikTok e X, Google Tag Manager e le API di conversione di Meta, TikTok e X: il tuo consenso (articolo 6, paragrafo 1, lettera a), che revochi da «Cookie pubblicitari»."
      ]
    },
    {
      "k": "p",
      "t": "I nostri server sono in Germania. La Commissione europea riconosce che l’Argentina offre una protezione adeguata, quindi il trasferimento a Stabileo SAS non richiede ulteriori garanzie. Meta e Google possono trattare dati negli Stati Uniti e aderiscono al Quadro UE-USA per la protezione dei dati personali. TikTok conserva dati negli Stati Uniti, in Malesia e a Singapore, e X negli Stati Uniti, in Irlanda e in altri paesi in cui opera; entrambi si basano su clausole contrattuali tipo. Per quanto raccoglie il pixel di Meta, Stabileo SAS e Meta Platforms Ireland sono contitolari del trattamento, secondo l’addendum sulla contitolarità di Meta. Per la raccolta di ciò che inviamo a TikTok e per la misurazione che ne deriva, Stabileo SAS, TikTok Technology Limited (Irlanda) e TikTok Information Technologies UK Limited sono contitolari del trattamento, secondo i Termini specifici per giurisdizione di TikTok; TikTok abbina per nostro conto l’e-mail sottoposta a hash ai propri utenti, e risponde alle richieste sui dati che conserva, come spiega la sua informativa sulla privacy (tiktok.com/legal/page/eea/privacy-policy). X Internet Unlimited Company (Irlanda) abbina per nostro conto gli identificativi che inviamo ai propri utenti, e riceve le conversioni stesse come titolare autonomo del trattamento, secondo la propria informativa sulla privacy (x.com/privacy); puoi rifiutare la sua pubblicità basata sugli interessi su help.x.com/en/safety-and-security/privacy-controls-for-tailored-ads."
    },
    {
      "k": "p",
      "t": "Puoi chiedere l’accesso ai tuoi dati, la rettifica, la cancellazione, la limitazione del trattamento o una copia in un formato strutturato, e opporti agli usi basati sul nostro legittimo interesse. La revoca di un consenso non pregiudica quanto fatto prima. Ti rispondiamo senza ingiustificato ritardo e al più tardi entro un mese dal ricevimento della richiesta; se è complessa o le richieste sono numerose, il termine può essere prorogato di altri due mesi, e te ne spieghiamo i motivi entro il primo mese. Se non diamo seguito a una richiesta, ti diciamo perché. Puoi proporre reclamo all’autorità di protezione dei dati del tuo paese e ricorrere all’autorità giudiziaria."
    }
  ],
  "faqTitle": "Domande frequenti",
  "faq": []
};

export default body;
