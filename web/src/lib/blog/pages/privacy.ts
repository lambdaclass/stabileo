import type { StandingPage } from './cirsoc';
import { COMPANY } from './legal-company';

export const privacyPage: StandingPage = {
  "path": "/privacy",
  "updated": "2026-12-28",
  "i18n": {
    "es": {
      "title": "Política de privacidad de Stabileo",
      "description": "Qué datos trata Stabileo, para qué, cuánto tiempo los guarda y cómo ejercer tus derechos de acceso, rectificación y supresión.",
      "eyebrow": "Legal",
      "lead": "Esta política explica qué datos personales trata Stabileo SAS cuando usás stabileo.com, para qué los usa y cómo podés controlarlos. Rige desde el 28 de diciembre de 2026.",
      "blocks": [
        {
          "k": "h",
          "t": "Responsable"
        },
        {
          "k": "p",
          "t": COMPANY
        },
        {
          "k": "h",
          "t": "Qué datos tratamos"
        },
        {
          "k": "ul",
          "items": [
            "Cuenta: el nombre, el apellido, la foto, el email y el identificador que nos pasa Google cuando entrás con tu cuenta de Google y, si los cargás, empresa, cargo, país e idioma. No guardamos contraseñas.",
            "Sesiones: la dirección IP y el navegador de cada inicio de sesión, para proteger tu cuenta, y cuándo usaste Stabileo por última vez. De la IP sacamos en nuestro servidor el país y la ciudad aproximados, sin enviarla a nadie, para saber desde dónde se usa.",
            "Consentimientos: qué aceptaste y cuándo, con la IP y el navegador desde los que lo hiciste.",
            "Proyectos en la nube: los que elegís guardar desde tu cuenta. Si lo activás al crear la cuenta o desde tu perfil, podemos usarlos para mejorar Stabileo; por ahora no los revisamos con ese fin, y lo podés apagar cuando quieras. No decimos que estén anonimizados: un proyecto puede contener nombres de obras, clientes o personas.",
            "Comentarios: lo que nos escribís desde tu perfil y, si lo adjuntás, el modelo abierto.",
            "Datos de uso: qué herramientas usás, sin el contenido de tus modelos. Solo si lo elegís: no se envía nada hasta que aceptes, y la casilla al crear la cuenta empieza desmarcada. Con cuenta, ese mismo permiso nos deja registrar la actividad de tu cuenta (tu primer cálculo, guardado y exportación, el primer tutorial que terminás y los días en que la usás). Lo cambiás cuando quieras en Configuración o en tu perfil. Una aceptación que versiones anteriores del alta guardaban por defecto no cuenta como respuesta: te volvemos a preguntar.",
            "Solicitudes: cuando nos pedís acceso, supresión, oposición, la baja del servicio o el arrepentimiento, guardamos el tipo de pedido, la fecha, el canal, el código que te damos, tu dirección de contacto y lo que hicimos."
          ]
        },
        {
          "k": "h",
          "t": "Lo que queda en tu navegador"
        },
        {
          "k": "p",
          "t": "El cálculo corre en tu computadora. El guardado automático, las preferencias y los proyectos abiertos se guardan en tu navegador y no se envían a nuestros servidores."
        },
        {
          "k": "h",
          "t": "Para qué los usamos"
        },
        {
          "k": "ul",
          "items": [
            "Darte acceso a tu cuenta y a tus proyectos.",
            "Proteger el servicio y tu cuenta.",
            "Entender qué funciones se usan y cuáles fallan, para mejorar Stabileo.",
            "Responder tus comentarios."
          ]
        },
        {
          "k": "h",
          "t": "Asistente de inteligencia artificial"
        },
        {
          "k": "p",
          "t": "Cuando usás las funciones de inteligencia artificial, lo que escribís, los archivos que adjuntás y los datos del modelo que hacen falta para responder se envían a un proveedor externo. Con Stabileo IA pasan por nuestros servidores, que no guardan ese contenido, hacia OpenRouter (Estados Unidos), que los deriva a la empresa del modelo de lenguaje, como Anthropic u OpenAI. OpenRouter clasifica las consultas en forma anonimizada para sus estadísticas, y la empresa del modelo puede conservarlas o usarlas según sus propias condiciones. No agregamos tu nombre ni tu email. De cada consulta guardamos, mientras exista la cuenta, la fecha, el modelo de lenguaje, la cantidad de tokens, el costo y el identificador que le da OpenRouter, además de los movimientos de tu saldo. Si usás tu propia clave, tu navegador envía todo directamente al proveedor que elegiste, según las condiciones de ese proveedor. No incluyas datos personales que no hagan falta."
        },
        {
          "k": "h",
          "t": "Medición de la publicidad"
        },
        {
          "k": "p",
          "t": "Solo si aceptás las cookies de publicidad guardamos con cada cuenta nueva de dónde vino la visita (el canal, la campaña, el anuncio y la página de entrada) y cargamos los píxeles de Meta, TikTok y X y Google Tag Manager, que desde ese momento reciben cada página que visitás y los pasos hacia una cuenta: el clic de alguien nuevo en crear cuenta, el inicio y el paso de los términos, la cuenta creada, cada ingreso, el primer proyecto guardado y la activación de la cuenta (su primer cálculo o el primer tutorial que termina, dentro de su primera semana). De esos pasos, el píxel de X recibe solo la cuenta creada, el primer proyecto guardado y la activación. Google Tag Manager envía esos eventos a Google Analytics y Google Ads. Con ese mismo permiso, cuando se crea la cuenta, guarda su primer proyecto o se activa se lo informamos también a Meta, TikTok y X desde nuestro servidor, y a Meta y TikTok también cuando vuelve a usar la aplicación otro día de su primera semana, por sus API de conversiones, con el email y el identificador de la cuenta pasados por un hash SHA-256, tu dirección IP, el agente de usuario del navegador y los identificadores de sus cookies y del anuncio en el que hiciste clic (_fbp y _fbc para Meta, _ttp y ttclid para TikTok, twclid para X). Un hash no es cifrado ni vuelve anónimo el dato: esas plataformas lo cruzan con sus propios usuarios. Sin ese permiso, de tu alta solo guardamos qué parte de Stabileo te pidió crear la cuenta. Ningún píxel ni Google Tag Manager se carga ni recibe nada en una dirección con un modelo compartido, un código de examen o un código de inicio de sesión. Meta, TikTok, X y Google usan estos datos para medir y mejorar las campañas según sus propias políticas. Ninguno recibe el contenido de tus modelos."
        },
        {
          "k": "h",
          "t": "Con quién los compartimos"
        },
        {
          "k": "p",
          "t": "No vendemos datos. Se alojan en servidores contratados por Stabileo SAS, y solo los compartimos con proveedores necesarios para prestar el servicio o cuando una autoridad competente lo exige. Para entrar usamos el inicio de sesión de Google, que trata tus datos según su propia política de privacidad. Para medir la publicidad, compartimos con Meta, TikTok, X y Google los eventos descriptos en Medición de la publicidad."
        },
        {
          "k": "h",
          "t": "Cuánto tiempo los guardamos"
        },
        {
          "k": "ul",
          "items": [
            "La cuenta y tus proyectos, hasta que los borres o elimines la cuenta. Un proyecto borrado no conserva nombre ni contenido.",
            "Los datos de uso anónimo, hasta trece meses.",
            "Los registros de consentimiento, mientras exista la cuenta, como constancia.",
            "El origen de la cuenta y su actividad, mientras exista la cuenta.",
            "Las solicitudes, con su código, fechas, tipo, resultado, cuándo y cómo te respondimos y los motivos tipificados de lo que no se borró, como constancia de que las atendimos. La dirección de contacto, las notas y todo texto libre se borran 30 días después de cerrar la solicitud.",
            "Cuando eliminás tu cuenta, el código de la solicitud y un hash del identificador de la cuenta, guardados aparte de la base de datos, para volver a borrarla si alguna vez se restaura una copia de seguridad."
          ]
        },
        {
          "k": "h",
          "t": "Tus derechos"
        },
        {
          "k": "p",
          "t": "Podés pedir acceso a tus datos y una copia, su rectificación, su supresión y la oposición a un uso, y retirar tus consentimientos. Para eliminar tu cuenta y tus datos usá «Eliminar mi cuenta y mis datos» en tu perfil, que te pide confirmar con Google; para todo lo demás, o si no podés entrar, escribinos a contact@stabileo.com. Para proteger tus datos podemos pedirte que confirmes el pedido desde la dirección de tu cuenta; no pedimos documentos de identidad salvo que haya una duda razonable. Según la Ley 25.326, respondemos un pedido de acceso dentro de los diez días corridos y hacemos una rectificación o supresión que corresponda dentro de los cinco días hábiles. El acceso es gratuito a intervalos no inferiores a seis meses, salvo que se acredite un interés legítimo (artículo 14, inciso 3, de la Ley 25.326). Si algo no se puede borrar enseguida, porque también es de otra persona o porque la ley obliga a conservarlo, te decimos qué es, por qué y hasta cuándo. Las entregas de otras personas en tus exámenes nunca se borran con tu cuenta: en ese caso la cuenta queda seudonimizada y los exámenes se conservan hasta su plazo. Los datos de uso anónimo no están vinculados a tu cuenta; al eliminarla, este navegador olvida su identificador."
        },
        {
          "k": "p",
          "t": "La Agencia de Acceso a la Información Pública, en su carácter de órgano de control de la Ley 25.326, tiene la atribución de atender las denuncias y reclamos que interpongan quienes resulten afectados en sus derechos por incumplimiento de las normas vigentes en materia de protección de datos personales."
        },
        {
          "k": "h",
          "t": "Baja del servicio y arrepentimiento"
        },
        {
          "k": "p",
          "t": "En la primera pantalla de la página principal, al pie de cada página pública y en el menú de contacto del editor están el «BOTÓN DE BAJA DE SERVICIO» y el «BOTÓN DE ARREPENTIMIENTO». No hace falta iniciar sesión ni crear una cuenta: dejás tu email, te damos un código al instante y podemos escribirte para confirmar que sos vos. Pedir la baja o arrepentirte no borra tus datos; para eso está la supresión. El comprobante incluye lo que enviaste, con la fecha y la hora, y también te lo mandamos a esa dirección."
        },
        {
          "k": "h",
          "t": "Cookies"
        },
        {
          "k": "p",
          "t": "Usamos el almacenamiento local del navegador para tu sesión y tus preferencias, incluida tu decisión sobre las cookies de publicidad. Si las aceptás, no te volvemos a preguntar; si las rechazás, te preguntamos de nuevo recién a los 6 meses. Si compartís uso anónimo, guardamos también un identificador de instalación al azar, que renovamos cada 13 meses. Solo si aceptás las cookies de publicidad se guardan estas: stb_visit, nuestra, que guarda durante 30 días de dónde vino tu visita (los parámetros del enlace y el sitio de origen); _fbp y _fbc, del píxel de Meta, durante 90 días; _ttp, ttclid y ttcsid, del píxel de TikTok, durante 13 meses; _twclid, _twpid y _twsid, del píxel de X, durante 13 meses, y _ga y _gcl_au, de Google, hasta 2 años. Podés cambiar tu decisión en cualquier momento desde Cookies de publicidad, al pie de las páginas del sitio o en la configuración del editor. Si tu navegador envía la señal Global Privacy Control, la tomamos como un rechazo. Esto vale también si antes habías aceptado: mientras tu navegador envíe la señal, no se carga ningún píxel."
        },
        {
          "k": "h",
          "t": "Si estás en el Espacio Económico Europeo, el Reino Unido o Suiza"
        },
        {
          "k": "p",
          "t": "Además de la Ley 25.326, te protege el Reglamento General de Protección de Datos (RGPD) o la norma equivalente de tu país. Stabileo SAS es la responsable del tratamiento. Estas son las bases legales de cada uso:"
        },
        {
          "k": "ul",
          "items": [
            "Tu cuenta, tus proyectos en la nube, tus comentarios y el asistente de inteligencia artificial: la ejecución del contrato que aceptás con los términos (artículo 6.1.b).",
            "La seguridad de las sesiones y la constancia de tus consentimientos: nuestro interés legítimo en proteger el servicio y en poder demostrar qué aceptaste (artículo 6.1.f).",
            "Los datos de uso y la actividad de la cuenta: tu consentimiento (artículo 6.1.a), que retirás en Configuración o en tu perfil.",
            "El uso de tus proyectos para investigación: tu consentimiento (artículo 6.1.a), que retirás desde tu perfil.",
            "Las cookies de publicidad, los píxeles de Meta, TikTok y X, Google Tag Manager y las API de conversiones de Meta, TikTok y X: tu consentimiento (artículo 6.1.a), que retirás desde Cookies de publicidad."
          ]
        },
        {
          "k": "p",
          "t": "Nuestros servidores están en Alemania. La Comisión Europea reconoce que Argentina ofrece una protección adecuada, así que la transferencia a Stabileo SAS no necesita garantías adicionales. Meta y Google pueden tratar datos en Estados Unidos y están adheridos al Marco de Privacidad de Datos UE-EE. UU. TikTok guarda datos en Estados Unidos, Malasia y Singapur, y X en Estados Unidos, Irlanda y otros países donde opera; ambos se apoyan en cláusulas contractuales tipo. Para lo que recoge el píxel de Meta, Stabileo SAS y Meta Platforms Ireland son corresponsables, según el anexo de corresponsabilidad de Meta. Para recoger lo que le enviamos a TikTok y medir con eso, Stabileo SAS, TikTok Technology Limited (Irlanda) y TikTok Information Technologies UK Limited son corresponsables, según los Términos Específicos por Jurisdicción de TikTok; TikTok cruza el email cifrado con sus usuarios por cuenta nuestra, y responde los pedidos sobre los datos que guarda, como explica su política de privacidad (tiktok.com/legal/page/eea/privacy-policy). X Internet Unlimited Company (Irlanda) cruza con sus usuarios, por cuenta nuestra, los identificadores que le enviamos, y recibe las conversiones como responsable independiente, según su propia política de privacidad (x.com/privacy); podés rechazar su publicidad basada en intereses en help.x.com/en/safety-and-security/privacy-controls-for-tailored-ads."
        },
        {
          "k": "p",
          "t": "Podés pedir acceso a tus datos, su rectificación, su supresión, la limitación de su tratamiento o una copia en un formato estructurado, y oponerte a los usos basados en nuestro interés legítimo. Retirar un consentimiento no afecta lo hecho antes. Te respondemos sin demora y, a más tardar, dentro de un mes desde que recibimos el pedido; si es complejo o son muchos, ese plazo se puede extender dos meses más, y te lo explicamos dentro del primer mes. Si no damos curso a un pedido, te decimos por qué. Podés reclamar ante la autoridad de protección de datos de tu país y ante la justicia."
        }
      ],
      "faqTitle": "Preguntas frecuentes",
      "faq": []
    },
    "en": {
      "title": "The Stabileo Privacy Policy",
      "description": "What data Stabileo processes, why, how long it keeps it, and how to exercise your rights of access, rectification and deletion.",
      "eyebrow": "Legal",
      "lead": "This policy explains what personal data Stabileo SAS processes when you use stabileo.com, what it uses it for and how you can control it. It applies from December 28, 2026.",
      "blocks": [
        {
          "k": "h",
          "t": "Data controller"
        },
        {
          "k": "p",
          "t": COMPANY
        },
        {
          "k": "h",
          "t": "What data we process"
        },
        {
          "k": "ul",
          "items": [
            "Account: the given and family name, photo, email and identifier Google passes us when you sign in with your Google account and, if you enter them, company, job title, country and language. We do not store passwords.",
            "Sessions: the IP address and browser of each sign-in, to protect your account, and when you last used Stabileo. From the IP address we work out the approximate country and city on our own server, without sending it to anyone, to know where Stabileo is used from.",
            "Consents: what you accepted and when, with the IP address and browser you used.",
            "Cloud projects: the ones you choose to save from your account. If you turn it on when you create the account or from your profile, we may use them to improve Stabileo; for now we do not review them for that purpose, and you can turn it off at any time. We do not claim they are anonymized: a project can contain names of works, clients or people.",
            "Feedback: what you write to us from your profile and, if you attach it, the open model.",
            "Usage data: which tools you use, without the content of your models. Only if you choose it: nothing is sent until you agree, and the box at sign-up starts unticked. With an account, the same permission lets us record your account’s activity (your first analysis, save and export, and the days you use it). You can change it at any time in Settings or in your profile. A yes that earlier sign-up forms stored by default does not count as an answer: we ask you again.",
            "Requests: when you ask for access, erasure, objection, cancelling the service or withdrawal, we keep the kind of request, the date, the channel, the code we give you, your contact address and what we did."
          ]
        },
        {
          "k": "h",
          "t": "What stays in your browser"
        },
        {
          "k": "p",
          "t": "Calculations run on your computer. Autosave, preferences and open projects are stored in your browser and are not sent to our servers."
        },
        {
          "k": "h",
          "t": "What we use it for"
        },
        {
          "k": "ul",
          "items": [
            "Giving you access to your account and your projects.",
            "Protecting the service and your account.",
            "Understanding which features are used and which fail, to improve Stabileo.",
            "Answering your feedback."
          ]
        },
        {
          "k": "h",
          "t": "AI assistant"
        },
        {
          "k": "p",
          "t": "When you use the AI features, what you write, the files you attach and the model data needed to answer are sent to an outside provider. With Stabileo AI they pass through our servers, which do not store that content, to OpenRouter (United States), which forwards them to the language model company, such as Anthropic or OpenAI. OpenRouter classifies requests in anonymized form for its statistics, and the model company may keep or use them under its own terms. We do not add your name or email. For each request we keep, while the account exists, the date, the language model, the number of tokens, the cost and the identifier OpenRouter gives it, along with the movements of your balance. If you use your own key, your browser sends everything directly to the provider you chose, under that provider's terms. Do not include personal data that is not needed."
        },
        {
          "k": "h",
          "t": "Advertising measurement"
        },
        {
          "k": "p",
          "t": "Only if you accept advertising cookies do we keep, with each new account, where the visit came from (the channel, the campaign, the ad and the landing page) and load the Meta, TikTok and X pixels and Google Tag Manager, which from then on receive each page you visit and the steps toward an account: a newcomer’s click on create account, the start and the terms step, the account created, each sign-in, the first project saved and the account’s activation (its first analysis or first finished tutorial, within its first week). Of those steps, the X pixel receives only the account created, the first project saved and the activation. Google Tag Manager sends those events to Google Analytics and Google Ads. With that same permission, when the account is created, saves its first project or is activated we also report it to Meta, TikTok and X from our server, and to Meta and TikTok when it comes back to the application on another day of its first week, through their conversions APIs, with the account’s email and identifier passed through a SHA-256 hash, your IP address, the browser’s user agent and the identifiers of their cookies and of the ad you clicked (_fbp and _fbc for Meta, _ttp and ttclid for TikTok, twclid for X). A hash is not encryption and does not make the data anonymous: those platforms match it with their own users. Without that permission, we keep only which part of Stabileo asked you to create the account. No pixel and no Google Tag Manager loads or receives anything on an address with a shared model, an exam code or a sign-in code. Meta, TikTok, X and Google use this data to measure and improve campaigns under their own policies. None of them receives the content of your models."
        },
        {
          "k": "h",
          "t": "Who we share it with"
        },
        {
          "k": "p",
          "t": "We do not sell data. It is hosted on servers contracted by Stabileo SAS, and we only share it with providers needed to run the service or when a competent authority requires it. To sign in we use Google sign-in, which processes your data under its own privacy policy. To measure advertising, we share the events described under Advertising measurement with Meta, TikTok, X and Google."
        },
        {
          "k": "h",
          "t": "How long we keep it"
        },
        {
          "k": "ul",
          "items": [
            "Your account and projects, until you delete them or delete the account. A deleted project keeps no name or content.",
            "Anonymous usage data, for up to thirteen months.",
            "Consent records, for as long as the account exists, as proof.",
            "The account's source and activity, for as long as the account exists.",
            "Requests, with their code, dates, kind, outcome, when and how we answered, and the typed reasons for anything not deleted, as a record that we handled them. The contact address, the notes and any free text are deleted 30 days after the request is closed.",
            "When you delete your account, the request’s code and a hash of the account’s identifier, kept apart from the database, so we can delete it again if a backup is ever restored."
          ]
        },
        {
          "k": "h",
          "t": "Your rights"
        },
        {
          "k": "p",
          "t": "You can ask for access to your data and a copy, its rectification, its erasure and objection to a use, and withdraw your consents. To delete your account and your data, use “Delete my account and my data” in your profile, which asks you to confirm with Google; for anything else, or if you cannot sign in, write to contact@stabileo.com. To protect your data we may ask you to confirm the request from your account’s address; we do not ask for identity documents unless there is reasonable doubt. Under Argentina’s Law 25,326, we answer an access request within ten calendar days and carry out a due rectification or erasure within five business days. Access is free at intervals of no less than six months, unless a legitimate interest is shown (article 14, paragraph 3, of Law 25,326). If something cannot be deleted at once, because it also belongs to someone else or because the law requires us to keep it, we tell you what it is, why and until when. Other people’s submissions on your exams are never deleted with your account: the account is pseudonymized instead and the exams are kept until their retention ends. Anonymous usage data is not linked to your account; when you delete it, this browser forgets its identifier."
        },
        {
          "k": "p",
          "t": "Argentina's Agency for Access to Public Information, as the supervisory authority under Law 25,326, has the power to handle complaints and claims filed by anyone whose rights are affected by a breach of the personal data protection rules in force."
        },
        {
          "k": "h",
          "t": "Cancelling the service and withdrawal"
        },
        {
          "k": "p",
          "t": "On the home page’s first screen, at the foot of every public page and in the editor’s contact menu are the “Cancel the service” and “Withdraw from contract here” buttons. You do not need to sign in or create an account: you leave your email, we give you a code at once, and we may write to you to confirm it is you. Cancelling or withdrawing does not delete your data; erasure does that. The receipt includes what you sent, with the date and time, and we also send it to that address."
        },
        {
          "k": "h",
          "t": "Cookies"
        },
        {
          "k": "p",
          "t": "We use the browser's local storage for your session and your preferences, including your choice about advertising cookies. If you accept them, we do not ask again; if you decline, we ask again only after 6 months. If you share anonymous usage, we also keep a random installation identifier, renewed every 13 months. Only if you accept advertising cookies are these set: stb_visit, our own, which keeps for 30 days where your visit came from (the link's parameters and the referring site); _fbp and _fbc, from the Meta pixel, for 90 days; _ttp, ttclid and ttcsid, from the TikTok pixel, for 13 months; _twclid, _twpid and _twsid, from the X pixel, for 13 months; and _ga and _gcl_au, from Google, for up to 2 years. You can change your choice at any time from Advertising cookies, at the foot of the site's pages or in the editor's settings. If your browser sends the Global Privacy Control signal, we take it as a refusal. This holds even if you had accepted before: while your browser sends the signal, no pixel loads."
        },
        {
          "k": "h",
          "t": "If you are in the European Economic Area, the United Kingdom or Switzerland"
        },
        {
          "k": "p",
          "t": "Besides Argentina's Law 25,326, you are protected by the General Data Protection Regulation (GDPR) or your country's equivalent. Stabileo SAS is the controller. These are the legal bases for each use:"
        },
        {
          "k": "ul",
          "items": [
            "Your account, your cloud projects, your feedback and the artificial intelligence assistant: performance of the contract you accept with the terms (Article 6(1)(b)).",
            "Session security and the record of your consents: our legitimate interest in protecting the service and being able to show what you accepted (Article 6(1)(f)).",
            "Usage data and account activity: your consent (article 6(1)(a)), which you withdraw in Settings or in your profile.",
            "Use of your projects for research: your consent (Article 6(1)(a)), which you withdraw from your profile.",
            "Advertising cookies, the Meta, TikTok and X pixels, Google Tag Manager and the conversion APIs of Meta, TikTok and X: your consent (Article 6(1)(a)), which you withdraw from Advertising cookies."
          ]
        },
        {
          "k": "p",
          "t": "Our servers are in Germany. The European Commission recognises that Argentina provides adequate protection, so the transfer to Stabileo SAS needs no further safeguards. Meta and Google may process data in the United States and are certified under the EU-U.S. Data Privacy Framework. TikTok stores data in the United States, Malaysia and Singapore, and X in the United States, Ireland and other countries where it operates; both rely on standard contractual clauses. For what the Meta pixel collects, Stabileo SAS and Meta Platforms Ireland are joint controllers under Meta's Controller Addendum. For collecting what we send TikTok and measuring with it, Stabileo SAS, TikTok Technology Limited (Ireland) and TikTok Information Technologies UK Limited are joint controllers under TikTok's Jurisdiction Specific Terms; TikTok matches the hashed email to its users on our behalf, and answers requests about the data it holds, as its privacy policy explains (tiktok.com/legal/page/eea/privacy-policy). X Internet Unlimited Company (Ireland) matches the identifiers we send to its users on our behalf, and receives the conversions themselves as an independent controller, under its own privacy policy (x.com/privacy); you can opt out of its interest-based ads at help.x.com/en/safety-and-security/privacy-controls-for-tailored-ads."
        },
        {
          "k": "p",
          "t": "You can ask for access to your data, its rectification, its erasure, the restriction of its processing or a copy in a structured format, and object to the uses based on our legitimate interest. Withdrawing a consent does not affect what was done before. We answer without undue delay and at the latest within one month of receiving the request; if it is complex or there are many, that period can be extended by two more months, and we explain why within the first month. If we do not act on a request, we tell you why. You can complain to the data protection authority of your country and go to court."
        }
      ],
      "faqTitle": "Frequently asked questions",
      "faq": []
    },
    "pt": {
      "title": "Política de privacidade do Stabileo",
      "description": "Quais dados o Stabileo trata, para quê, por quanto tempo os guarda e como exercer seus direitos de acesso, retificação e exclusão.",
      "eyebrow": "Legal",
      "lead": "Esta política explica quais dados pessoais a Stabileo SAS trata quando você usa stabileo.com, para que os usa e como você pode controlá-los. Vale a partir de 28 de dezembro de 2026.",
      "blocks": [
        {
          "k": "h",
          "t": "Responsável"
        },
        {
          "k": "p",
          "t": COMPANY
        },
        {
          "k": "h",
          "t": "Quais dados tratamos"
        },
        {
          "k": "ul",
          "items": [
            "Conta: o nome, o sobrenome, a foto, o e-mail e o identificador que o Google nos repassa quando você entra com sua conta do Google e, se você informar, empresa, cargo, país e idioma. Não guardamos senhas.",
            "Sessões: o endereço IP e o navegador de cada login, para proteger sua conta, e quando você usou o Stabileo pela última vez. A partir do IP calculamos no nosso servidor o país e a cidade aproximados, sem enviá-lo a ninguém, para saber de onde o Stabileo é usado.",
            "Consentimentos: o que você aceitou e quando, com o IP e o navegador usados.",
            "Projetos na nuvem: os que você escolhe salvar pela sua conta. Se você ativar ao criar a conta ou no seu perfil, podemos usá-los para melhorar o Stabileo; por enquanto não os revisamos com esse fim, e você pode desligar quando quiser. Não afirmamos que estejam anonimizados: um projeto pode conter nomes de obras, clientes ou pessoas.",
            "Comentários: o que você nos escreve pelo seu perfil e, se anexar, o modelo aberto.",
            "Dados de uso: quais ferramentas você usa, sem o conteúdo dos seus modelos. Só se você escolher: nada é enviado até você aceitar, e a caixa ao criar a conta começa desmarcada. Com conta, essa mesma permissão nos deixa registrar a atividade da sua conta (seu primeiro cálculo, salvamento e exportação, e os dias em que você a usa). Você muda quando quiser em Configurações ou no seu perfil. Uma aceitação que versões anteriores do cadastro guardavam por padrão não conta como resposta: perguntamos de novo.",
            "Solicitações: quando você nos pede acesso, exclusão, oposição, o cancelamento do serviço ou o arrependimento, guardamos o tipo de pedido, a data, o canal, o código que damos, seu endereço de contato e o que fizemos."
          ]
        },
        {
          "k": "h",
          "t": "O que fica no seu navegador"
        },
        {
          "k": "p",
          "t": "O cálculo roda no seu computador. O salvamento automático, as preferências e os projetos abertos ficam no seu navegador e não são enviados aos nossos servidores."
        },
        {
          "k": "h",
          "t": "Para que os usamos"
        },
        {
          "k": "ul",
          "items": [
            "Dar acesso à sua conta e aos seus projetos.",
            "Proteger o serviço e a sua conta.",
            "Entender quais funções são usadas e quais falham, para melhorar o Stabileo.",
            "Responder aos seus comentários."
          ]
        },
        {
          "k": "h",
          "t": "Assistente de inteligência artificial"
        },
        {
          "k": "p",
          "t": "Quando você usa as funções de inteligência artificial, o que você escreve, os arquivos que anexa e os dados do modelo necessários para responder são enviados a um provedor externo. Com a Stabileo IA, eles passam pelos nossos servidores, que não guardam esse conteúdo, até a OpenRouter (Estados Unidos), que os encaminha à empresa do modelo de linguagem, como Anthropic ou OpenAI. A OpenRouter classifica as consultas de forma anonimizada para suas estatísticas, e a empresa do modelo pode conservá-las ou usá-las segundo suas próprias condições. Não acrescentamos seu nome nem seu e-mail. De cada consulta guardamos, enquanto a conta existir, a data, o modelo de linguagem, a quantidade de tokens, o custo e o identificador atribuído pela OpenRouter, além da movimentação do seu saldo. Se você usa sua própria chave, seu navegador envia tudo diretamente ao provedor que você escolheu, segundo as condições desse provedor. Não inclua dados pessoais desnecessários."
        },
        {
          "k": "h",
          "t": "Medição da publicidade"
        },
        {
          "k": "p",
          "t": "Só se você aceitar os cookies de publicidade guardamos com cada conta nova de onde veio a visita (o canal, a campanha, o anúncio e a página de entrada) e carregamos os pixels da Meta, do TikTok e do X e o Google Tag Manager, que a partir desse momento recebem cada página que você visita e os passos até uma conta: o clique de alguém novo em criar conta, o início e o passo dos termos, a conta criada, cada entrada, o primeiro projeto salvo e a ativação da conta (o primeiro cálculo ou o primeiro tutorial concluído, dentro da primeira semana). Desses passos, o pixel do X recebe só a conta criada, o primeiro projeto salvo e a ativação. O Google Tag Manager envia esses eventos ao Google Analytics e ao Google Ads. Com essa mesma permissão, quando a conta é criada, salva seu primeiro projeto ou é ativada também informamos isso à Meta, ao TikTok e ao X pelo nosso servidor, e à Meta e ao TikTok quando ela volta ao aplicativo em outro dia da primeira semana, por suas APIs de conversões, com o e-mail e o identificador da conta passados por um hash SHA-256, seu endereço IP, o agente de usuário do navegador e os identificadores dos cookies deles e do anúncio em que você clicou (_fbp e _fbc para a Meta, _ttp e ttclid para o TikTok, twclid para o X). Um hash não é criptografia nem torna o dado anônimo: essas plataformas o cruzam com os próprios usuários. Sem essa permissão, do seu cadastro guardamos só qual parte do Stabileo pediu que você criasse a conta. Nenhum pixel nem o Google Tag Manager é carregado ou recebe algo num endereço com um modelo compartilhado, um código de prova ou um código de login. A Meta, o TikTok, o X e o Google usam esses dados para medir e melhorar as campanhas segundo as próprias políticas. Nenhum recebe o conteúdo dos seus modelos."
        },
        {
          "k": "h",
          "t": "Com quem os compartilhamos"
        },
        {
          "k": "p",
          "t": "Não vendemos dados. Eles ficam em servidores contratados pela Stabileo SAS, e só os compartilhamos com provedores necessários para prestar o serviço ou quando uma autoridade competente exige. Para entrar usamos o login do Google, que trata seus dados conforme a própria política de privacidade. Para medir a publicidade, compartilhamos com a Meta, o TikTok, o X e o Google os eventos descritos em Medição da publicidade."
        },
        {
          "k": "h",
          "t": "Por quanto tempo os guardamos"
        },
        {
          "k": "ul",
          "items": [
            "A conta e seus projetos, até você excluí-los ou excluir a conta. Um projeto excluído não guarda nome nem conteúdo.",
            "Os dados de uso anônimo, por até treze meses.",
            "Os registros de consentimento, enquanto a conta existir, como comprovante.",
            "A origem da conta e a sua atividade, enquanto a conta existir.",
            "As solicitações, com o código, as datas, o tipo, o resultado, quando e como respondemos e os motivos tipificados do que não foi apagado, como prova de que as atendemos. O endereço de contato, as notas e todo texto livre são apagados 30 dias depois de encerrar a solicitação.",
            "Quando você exclui sua conta, o código da solicitação e um hash do identificador da conta, guardados fora do banco de dados, para apagá-la de novo se algum dia uma cópia de segurança for restaurada."
          ]
        },
        {
          "k": "h",
          "t": "Seus direitos"
        },
        {
          "k": "p",
          "t": "Você pode pedir acesso aos seus dados e uma cópia, a retificação, a exclusão e a oposição a um uso, e retirar seus consentimentos. Para excluir sua conta e seus dados, use “Excluir minha conta e meus dados” no seu perfil, que pede confirmação com o Google; para todo o resto, ou se não conseguir entrar, escreva para contact@stabileo.com. Para proteger seus dados podemos pedir que você confirme o pedido a partir do endereço da sua conta; não pedimos documentos de identidade salvo dúvida razoável. Pela Lei 25.326 da Argentina, respondemos a um pedido de acesso em até dez dias corridos e fazemos uma retificação ou exclusão cabível em até cinco dias úteis. O acesso é gratuito em intervalos não inferiores a seis meses, salvo comprovação de interesse legítimo (artigo 14, inciso 3, da Lei 25.326). Se algo não puder ser apagado na hora, por também ser de outra pessoa ou porque a lei obriga a guardá-lo, dizemos o que é, por quê e até quando. As entregas de outras pessoas nas suas provas nunca são apagadas com a sua conta: nesse caso a conta é pseudonimizada e as provas são mantidas até o fim do prazo. Os dados de uso anônimo não estão vinculados à sua conta; ao excluí-la, este navegador esquece o identificador."
        },
        {
          "k": "p",
          "t": "A Agência de Acesso à Informação Pública da Argentina, como órgão de controle da Lei 25.326, tem a atribuição de atender às denúncias e reclamações de quem for afetado em seus direitos pelo descumprimento das normas vigentes de proteção de dados pessoais."
        },
        {
          "k": "h",
          "t": "Cancelamento do serviço e arrependimento"
        },
        {
          "k": "p",
          "t": "Na primeira tela da página inicial, no rodapé de cada página pública e no menu de contato do editor estão os botões “Cancelar o serviço” e “Desistir do contrato aqui”. Não é preciso entrar nem criar uma conta: você deixa seu e-mail, damos um código na hora e podemos escrever para confirmar que é você. Cancelar ou desistir não exclui seus dados; para isso existe a exclusão. O comprovante inclui o que você enviou, com a data e a hora, e também o enviamos para esse endereço."
        },
        {
          "k": "h",
          "t": "Cookies"
        },
        {
          "k": "p",
          "t": "Usamos o armazenamento local do navegador para a sua sessão e as suas preferências, incluindo a sua decisão sobre os cookies de publicidade. Se você os aceitar, não perguntamos de novo; se recusar, só voltamos a perguntar depois de 6 meses. Se você compartilha uso anônimo, guardamos também um identificador de instalação aleatório, renovado a cada 13 meses. Só se você aceitar os cookies de publicidade são gravados estes: stb_visit, nosso, que guarda por 30 dias de onde veio a sua visita (os parâmetros do link e o site de origem); _fbp e _fbc, do pixel da Meta, por 90 dias; _ttp, ttclid e ttcsid, do pixel do TikTok, por 13 meses; _twclid, _twpid e _twsid, do pixel do X, por 13 meses; e _ga e _gcl_au, do Google, por até 2 anos. Você pode mudar a sua decisão a qualquer momento em Cookies de publicidade, no rodapé das páginas do site ou nas configurações do editor. Se o seu navegador envia o sinal Global Privacy Control, nós o tomamos como uma recusa. Isso vale também se você tinha aceitado antes: enquanto o seu navegador enviar o sinal, nenhum pixel é carregado."
        },
        {
          "k": "h",
          "t": "Se você está no Espaço Econômico Europeu, no Reino Unido ou na Suíça"
        },
        {
          "k": "p",
          "t": "Além da Lei 25.326 da Argentina, você está protegido pelo Regulamento Geral sobre a Proteção de Dados (RGPD) ou pela norma equivalente do seu país. A Stabileo SAS é a responsável pelo tratamento. Estas são as bases legais de cada uso:"
        },
        {
          "k": "ul",
          "items": [
            "A sua conta, os seus projetos na nuvem, os seus comentários e o assistente de inteligência artificial: a execução do contrato que você aceita com os termos (artigo 6.º, n.º 1, alínea b).",
            "A segurança das sessões e o registro dos seus consentimentos: o nosso interesse legítimo em proteger o serviço e poder demonstrar o que você aceitou (artigo 6.º, n.º 1, alínea f).",
            "Os dados de uso e a atividade da conta: o seu consentimento (artigo 6.º, n.º 1, alínea a)), que você retira em Configurações ou no seu perfil.",
            "O uso dos seus projetos para pesquisa: o seu consentimento (artigo 6.º, n.º 1, alínea a), que você retira no seu perfil.",
            "Os cookies de publicidade, os pixels da Meta, do TikTok e do X, o Google Tag Manager e as APIs de conversões da Meta, do TikTok e do X: o seu consentimento (artigo 6.º, n.º 1, alínea a), que você retira em Cookies de publicidade."
          ]
        },
        {
          "k": "p",
          "t": "Os nossos servidores ficam na Alemanha. A Comissão Europeia reconhece que a Argentina oferece proteção adequada, então a transferência para a Stabileo SAS não precisa de garantias adicionais. A Meta e o Google podem tratar dados nos Estados Unidos e aderem ao Quadro de Privacidade de Dados UE-EUA. O TikTok guarda dados nos Estados Unidos, na Malásia e em Singapura, e o X nos Estados Unidos, na Irlanda e em outros países onde opera; ambos se apoiam em cláusulas contratuais-tipo. Para o que o pixel da Meta coleta, a Stabileo SAS e a Meta Platforms Ireland são corresponsáveis, conforme o adendo de corresponsabilidade da Meta. Para coletar o que enviamos ao TikTok e medir com isso, a Stabileo SAS, a TikTok Technology Limited (Irlanda) e a TikTok Information Technologies UK Limited são corresponsáveis, conforme os Termos Específicos por Jurisdição do TikTok; o TikTok cruza o e-mail criptografado com os seus usuários em nosso nome e responde aos pedidos sobre os dados que guarda, como explica a sua política de privacidade (tiktok.com/legal/page/eea/privacy-policy). A X Internet Unlimited Company (Irlanda) cruza com os seus usuários, em nosso nome, os identificadores que enviamos, e recebe as conversões como controladora independente, conforme a sua própria política de privacidade (x.com/privacy); você pode recusar a publicidade baseada em interesses do X em help.x.com/en/safety-and-security/privacy-controls-for-tailored-ads."
        },
        {
          "k": "p",
          "t": "Você pode pedir acesso aos seus dados, a retificação, a exclusão, a limitação do tratamento ou uma cópia em formato estruturado, e se opor aos usos baseados no nosso interesse legítimo. Retirar um consentimento não afeta o que foi feito antes. Respondemos sem demora e, no máximo, dentro de um mês a partir do recebimento do pedido; se for complexo ou forem muitos, esse prazo pode ser prorrogado por mais dois meses, e explicamos o motivo dentro do primeiro mês. Se não dermos seguimento a um pedido, dizemos por quê. Você pode reclamar à autoridade de proteção de dados do seu país e recorrer à justiça."
        }
      ],
      "faqTitle": "Perguntas frequentes",
      "faq": []
    }
  }
};
