import type { Block, Localized } from '../types';
import type { StandingPage } from './cirsoc';

type Body = StandingPage['i18n']['en'] & { sales: { terms: Block[]; privacy: Block[] } };

/** The refund policy, with what selling adds to the terms and to the privacy policy (`sales.ts`). */
export type RefundsPage = Omit<StandingPage, 'i18n'> & { i18n: Localized<Body> };

export const refundsPage: RefundsPage = {
  path: '/refunds',
  updated: '2026-12-28',
  i18n: {
    "es": {
      "title": "Política de reembolsos de Stabileo",
      "metaTitle": "Política de reembolsos de Stabileo: bajas y derechos",
      "description": "Cómo cancelar la renovación de Stabileo+, cómo pedir la devolución de un pago, qué derechos tenés según tu país y qué pasa con tus créditos.",
      "eyebrow": "Legal",
      "lead": "Cancelar la renovación evita cobros futuros. Un reembolso devuelve un pago ya hecho. A cada compra se le aplica la versión de esta política vigente el día en que la hiciste.",
      "blocks": [
        {
          "k": "h",
          "t": "Cancelar la renovación"
        },
        {
          "k": "p",
          "t": "Podés desactivarla cuando quieras desde \"Plan y créditos\" en la aplicación, en el portal de Paddle desde el enlace de tu comprobante o con el \"BOTÓN DE BAJA DE SERVICIO\" de este sitio. Conservás el plan hasta el final del período pagado y también tus créditos adicionales. Cancelar no pide por sí solo la devolución de pagos anteriores."
        },
        {
          "k": "h",
          "t": "Cómo pedir un reembolso"
        },
        {
          "k": "p",
          "t": "Paddle.com es el vendedor registrado (Merchant of Record) de nuestras ventas y procesa las devoluciones. Usá el enlace de tu comprobante o entrá a paddle.net. También podés escribirnos a contact@stabileo.com, aunque ya no tengas cuenta, y le pasamos el pedido a Paddle. Identificá la compra por su fecha o número de comprobante y nunca nos envíes los datos de tu tarjeta."
        },
        {
          "k": "h",
          "t": "Tus derechos legales"
        },
        {
          "k": "p",
          "t": "Conservás todos los derechos que te da la ley y nada de lo que dice acá los limita. Cuando podés arrepentirte sin causa, no tenés que explicar el motivo: usá el \"BOTÓN DE ARREPENTIMIENTO\" de este sitio o el de Paddle. Haber usado créditos no te quita por sí solo ese derecho. Si pediste que el servicio empezara enseguida, la ley de tu país determina si corresponde pagar algo por lo ya prestado. Estos son los plazos generales para consumidores, contados desde la compra:"
        },
        {
          "k": "ul",
          "items": [
            "Argentina: 10 días corridos (Ley 24.240, artículo 34, y Código Civil y Comercial, artículo 1110).",
            "Unión Europea, Espacio Económico Europeo, Reino Unido y Suiza: 14 días, para el primer pago de una suscripción y para las compras únicas.",
            "Turquía e Israel: 14 días. Brasil, Canadá, China y Corea del Sur: 7 días. Singapur: 5 días.",
            "Otros países: el plazo que fije su ley."
          ]
        },
        {
          "k": "h",
          "t": "Otras solicitudes"
        },
        {
          "k": "p",
          "t": "Fuera de esos casos, podés pedirle a Paddle una revisión discrecional dentro de los 14 días de una compra o renovación. Paddle puede considerar cuánto se usó y devolver todo el pago, una parte o nada. Stabileo no ofrece una garantía adicional de devolución incondicional."
        },
        {
          "k": "ext",
          "href": "https://www.paddle.com/legal/refund-policy",
          "label": "Política de reembolsos de Paddle",
          "t": "Las condiciones de Paddle, que es quien vende:"
        },
        {
          "k": "h",
          "t": "Fallas y cobros erróneos"
        },
        {
          "k": "p",
          "t": "Si el servicio no funciona como lo describimos, o un cobro está duplicado o no es tuyo, escribinos o escribile a Paddle. Los plazos de arriba no limitan estos reclamos. Suele ser más rápido que un desconocimiento ante tu banco, y conservás tu derecho a hacerlo."
        },
        {
          "k": "h",
          "t": "Si se aprueba el reembolso"
        },
        {
          "k": "p",
          "t": "Paddle devuelve el dinero por el medio de pago original cuando es posible, dentro de los 14 días de aprobar el pedido; para un desistimiento en la Unión Europea, dentro de los 14 días de recibirlo. Tu banco puede tardar más en mostrarlo. Retiramos los créditos de esa compra que no hayas usado, o la parte que corresponda si la devolución es parcial. Si se devuelve el pago completo del período en curso, el plan termina. Tus otras compras, tus proyectos y las funciones gratuitas se conservan."
        }
      ],
      "faqTitle": "Preguntas frecuentes",
      "faq": [],
      "sales": {
        "terms": [
          {
            "k": "h",
            "t": "Planes, pagos y créditos"
          },
          {
            "k": "ul",
            "items": [
              "Stabileo+ es la suscripción paga para usar Stabileo IA. Los modos Básico y PRO no la requieren. Los precios y lo que incluye están en stabileo.com/prices. Antes de pagar ves el total con los impuestos que correspondan.",
              "La compra la procesa nuestro revendedor en línea, Paddle.com, que es el vendedor registrado (Merchant of Record) de todos nuestros pedidos. Paddle cobra, emite el comprobante, atiende las consultas sobre los pagos y gestiona las devoluciones. Al comprar aceptás también sus términos para compradores.",
              "Stabileo+ se renueva y se cobra cada mes hasta que desactives la renovación desde \"Plan y créditos\". Si la desactivás, sigue activo hasta el final del período pagado.",
              "Si cambia el precio, te avisamos por correo al menos 30 días antes. El precio nuevo rige desde la renovación siguiente, y podés cancelar antes.",
              "Si un cobro no pasa, se puede reintentar. Si no se regulariza, la cuenta vuelve al plan gratuito y conserva sus proyectos.",
              "Los créditos sirven solo para usar Stabileo IA. No se canjean por dinero ni se transfieren a otra cuenta. Los del mes vencen al terminar el período y no se acumulan; los adicionales no vencen con el período y se conservan si cancelás.",
              "Al terminarse los créditos, Stabileo IA se detiene hasta la próxima renovación o recarga. No se cobra nada sin una compra tuya.",
              "Los reembolsos se rigen por la política de stabileo.com/refunds.",
              "Lo que estos términos dicen de Stabileo como software gratuito se refiere a las funciones gratuitas."
            ]
          }
        ],
        "privacy": [
          {
            "k": "h",
            "t": "Compras y pagos"
          },
          {
            "k": "ul",
            "items": [
              "Guardamos tu plan, tus compras, las fechas, los importes, los impuestos, el estado de cada pago, sus identificadores y los movimientos de créditos.",
              "Paddle.com, vendedor registrado de nuestras ventas, recibe tu correo y los datos de facturación y de pago que cargás al comprar, y los trata según su propia política de privacidad. Stabileo no recibe ni guarda el número de tu tarjeta.",
              "Conservamos los registros de compras durante el plazo que exigen las normas contables e impositivas, aunque elimines la cuenta."
            ]
          }
        ]
      }
    },
    "en": {
      "title": "Stabileo Refund Policy",
      "metaTitle": "Stabileo Refund Policy: cancellations and rights",
      "description": "How to cancel the renewal of Stabileo+, how to request the refund of a payment, what rights you have in your country and what happens to your credits.",
      "eyebrow": "Legal",
      "lead": "Canceling a renewal prevents future charges. A refund returns a payment already made. The version of this policy in force on the day of your purchase applies to that purchase.",
      "blocks": [
        {
          "k": "h",
          "t": "Canceling the renewal"
        },
        {
          "k": "p",
          "t": "You can turn it off at any time under \"Plan and credits\" in the application, in Paddle's portal from the link in your receipt, or with the \"Cancel the service\" button on this site. You keep the plan until the end of the paid period, and you keep your extra credits. Canceling does not by itself request the refund of earlier payments."
        },
        {
          "k": "h",
          "t": "How to request a refund"
        },
        {
          "k": "p",
          "t": "Paddle.com is the Merchant of Record for our sales and processes the refunds. Use the link in your receipt or go to paddle.net. You can also write to contact@stabileo.com, even if you no longer have an account, and we pass the request on to Paddle. Identify the purchase by its date or receipt number, and never send us your card details."
        },
        {
          "k": "h",
          "t": "Your legal rights"
        },
        {
          "k": "p",
          "t": "You keep every right the law gives you, and nothing here limits them. When you can withdraw without cause, you do not have to give a reason: use the \"Withdraw from contract here\" button on this site, or Paddle's. Having used credits does not by itself take that right away. If you asked for the service to start at once, the law of your country decides whether an amount is due for what was already provided. These are the general periods for consumers, counted from the purchase:"
        },
        {
          "k": "ul",
          "items": [
            "Argentina: 10 calendar days (Law 24,240, article 34, and Civil and Commercial Code, article 1110).",
            "European Union, European Economic Area, United Kingdom and Switzerland: 14 days, for the first payment of a subscription and for one-time purchases.",
            "Türkiye and Israel: 14 days. Brazil, Canada, China and South Korea: 7 days. Singapore: 5 days.",
            "Other countries: the period set by their law."
          ]
        },
        {
          "k": "h",
          "t": "Other requests"
        },
        {
          "k": "p",
          "t": "Outside those cases, you can ask Paddle for a discretionary review within 14 days of a purchase or renewal. Paddle can take into account how much was used, and can refund all of the payment, part of it or nothing. Stabileo does not offer an additional unconditional refund guarantee."
        },
        {
          "k": "ext",
          "href": "https://www.paddle.com/legal/refund-policy",
          "label": "Paddle's refund policy",
          "t": "The conditions of Paddle, which makes the sale:"
        },
        {
          "k": "h",
          "t": "Faults and wrong charges"
        },
        {
          "k": "p",
          "t": "If the service does not work as described, or a charge is duplicated or is not yours, write to us or to Paddle. The periods above do not limit these claims. It is usually faster than a dispute with your bank, and you keep your right to dispute the charge."
        },
        {
          "k": "h",
          "t": "If the refund is approved"
        },
        {
          "k": "p",
          "t": "Paddle returns the money to the original payment method where possible, within 14 days of approving the request; for a withdrawal in the European Union, within 14 days of receiving it. Your bank may take longer to show it. We remove the credits of that purchase that you have not used, or the corresponding part if the refund is partial. Refunding the whole payment of the current period ends the plan. Your other purchases, your projects and the free features are kept."
        }
      ],
      "faqTitle": "Frequently asked questions",
      "faq": [],
      "sales": {
        "terms": [
          {
            "k": "h",
            "t": "Plans, payments and credits"
          },
          {
            "k": "ul",
            "items": [
              "Stabileo+ is the paid subscription for Stabileo AI. The Basic and PRO modes do not require it. Prices and what it includes are at stabileo.com/prices. Before paying you see the total with applicable taxes.",
              "Our order process is conducted by our online reseller Paddle.com. Paddle.com is the Merchant of Record for all our orders. Paddle takes the payment, issues the receipt, handles payment inquiries and processes returns. By purchasing you also accept its buyer terms.",
              "Stabileo+ renews and is charged every month until you turn renewal off under \"Plan and credits\". If you do, it stays active until the end of the paid period.",
              "If the price changes, we email you at least 30 days in advance. The new price applies from the following renewal, and you can cancel before then.",
              "A failed charge may be retried. If it is not resolved, the account returns to the free plan and keeps its projects.",
              "Credits can only be used for Stabileo AI. They cannot be redeemed for money or transferred to another account. Monthly credits expire at the end of the period and do not roll over; extra credits do not expire with the period and are kept if you cancel.",
              "When credits run out, Stabileo AI stops until the next renewal or credit pack. Nothing is charged without a purchase of yours.",
              "Refunds are governed by the policy at stabileo.com/refunds.",
              "What these terms say about Stabileo as free software refers to the free features."
            ]
          }
        ],
        "privacy": [
          {
            "k": "h",
            "t": "Purchases and payments"
          },
          {
            "k": "ul",
            "items": [
              "We store your plan, purchases, dates, amounts, taxes, the status of each payment, its identifiers and your credit activity.",
              "Paddle.com, the Merchant of Record for our sales, receives your email address and the billing and payment details you enter when you buy, and processes them under its own privacy policy. Stabileo does not receive or store your card number.",
              "We keep purchase records for as long as accounting and tax rules require, even if you delete your account."
            ]
          }
        ]
      }
    },
    "pt": {
      "title": "Política de reembolso do Stabileo",
      "metaTitle": "Política de reembolso do Stabileo: cancelamento e direitos",
      "description": "Como cancelar a renovação do Stabileo+, como pedir a devolução de um pagamento, quais são seus direitos em cada país e o que acontece com os créditos.",
      "eyebrow": "Legal",
      "lead": "Cancelar a renovação evita cobranças futuras. Um reembolso devolve um pagamento já feito. A cada compra se aplica a versão desta política em vigor no dia em que você a fez.",
      "blocks": [
        {
          "k": "h",
          "t": "Cancelar a renovação"
        },
        {
          "k": "p",
          "t": "Você pode desativá-la quando quiser em \"Plano e créditos\" no aplicativo, no portal da Paddle pelo link do seu recibo ou com o botão \"Cancelar o serviço\" deste site. Você mantém o plano até o fim do período pago e também os créditos adicionais. Cancelar não pede, por si só, a devolução de pagamentos anteriores."
        },
        {
          "k": "h",
          "t": "Como pedir um reembolso"
        },
        {
          "k": "p",
          "t": "A Paddle.com é a vendedora registrada (Merchant of Record) das nossas vendas e processa as devoluções. Use o link do seu recibo ou acesse paddle.net. Você também pode escrever para contact@stabileo.com, mesmo que já não tenha uma conta, e encaminhamos o pedido à Paddle. Identifique a compra pela data ou pelo número do recibo e nunca nos envie os dados do seu cartão."
        },
        {
          "k": "h",
          "t": "Seus direitos legais"
        },
        {
          "k": "p",
          "t": "Você mantém todos os direitos que a lei garante, e nada do que está aqui os limita. Quando você pode desistir sem motivo, não precisa se justificar: use o botão \"Desistir do contrato aqui\" deste site ou o da Paddle. Ter usado créditos não tira, por si só, esse direito. Se você pediu que o serviço começasse imediatamente, a lei do seu país determina se algo é devido pelo que já foi prestado. Estes são os prazos gerais para consumidores, contados a partir da compra:"
        },
        {
          "k": "ul",
          "items": [
            "Argentina: 10 dias corridos (Lei 24.240, artigo 34, e Código Civil e Comercial, artigo 1110).",
            "União Europeia, Espaço Econômico Europeu, Reino Unido e Suíça: 14 dias, para o primeiro pagamento de uma assinatura e para compras únicas.",
            "Turquia e Israel: 14 dias. Brasil, Canadá, China e Coreia do Sul: 7 dias. Singapura: 5 dias.",
            "Outros países: o prazo fixado pela lei local."
          ]
        },
        {
          "k": "h",
          "t": "Outros pedidos"
        },
        {
          "k": "p",
          "t": "Fora desses casos, você pode pedir à Paddle uma análise discricionária em até 14 dias após uma compra ou renovação. A Paddle pode considerar quanto foi usado e devolver o pagamento inteiro, uma parte ou nada. O Stabileo não oferece uma garantia adicional de devolução incondicional."
        },
        {
          "k": "ext",
          "href": "https://www.paddle.com/legal/refund-policy",
          "label": "Política de reembolso da Paddle",
          "t": "As condições da Paddle, que é quem vende:"
        },
        {
          "k": "h",
          "t": "Falhas e cobranças erradas"
        },
        {
          "k": "p",
          "t": "Se o serviço não funciona como descrito, ou se uma cobrança está duplicada ou não é sua, escreva para nós ou para a Paddle. Os prazos acima não limitam essas reclamações. Costuma ser mais rápido do que uma contestação no banco, e você mantém o direito de contestar a cobrança."
        },
        {
          "k": "h",
          "t": "Se o reembolso for aprovado"
        },
        {
          "k": "p",
          "t": "A Paddle devolve o dinheiro pelo meio de pagamento original quando possível, em até 14 dias após aprovar o pedido; para uma desistência na União Europeia, em até 14 dias após recebê-la. Seu banco pode demorar mais para mostrar o valor. Retiramos os créditos dessa compra que você não usou, ou a parte correspondente se a devolução for parcial. A devolução do pagamento inteiro do período atual encerra o plano. Suas outras compras, seus projetos e as funções gratuitas são mantidos."
        }
      ],
      "faqTitle": "Perguntas frequentes",
      "faq": [],
      "sales": {
        "terms": [
          {
            "k": "h",
            "t": "Planos, pagamentos e créditos"
          },
          {
            "k": "ul",
            "items": [
              "O Stabileo+ é a assinatura paga para usar o Stabileo IA. Os modos Básico e PRO não a exigem. Os preços e o que ela inclui estão em stabileo.com/prices. Antes de pagar, você vê o total com os impostos aplicáveis.",
              "A compra é processada pela nossa revendedora on-line, a Paddle.com, que é a vendedora registrada (Merchant of Record) de todos os nossos pedidos. A Paddle cobra, emite o recibo, atende às consultas sobre pagamentos e processa as devoluções. Ao comprar, você também aceita os termos dela para compradores.",
              "O Stabileo+ é renovado e cobrado todo mês até você desativar a renovação em \"Plano e créditos\". Se desativar, ele continua ativo até o fim do período pago.",
              "Se o preço mudar, avisamos por e-mail com pelo menos 30 dias de antecedência. O novo preço vale a partir da renovação seguinte, e você pode cancelar antes.",
              "Uma cobrança recusada pode ser tentada de novo. Se não for regularizada, a conta volta ao plano gratuito e mantém seus projetos.",
              "Os créditos servem só para usar a Stabileo IA. Não podem ser trocados por dinheiro nem transferidos para outra conta. Os do mês expiram ao fim do período e não se acumulam; os adicionais não expiram com o período e são mantidos se você cancelar.",
              "Quando os créditos acabam, a Stabileo IA para até a próxima renovação ou recarga. Nada é cobrado sem uma compra sua.",
              "Os reembolsos seguem a política de stabileo.com/refunds.",
              "O que estes termos dizem sobre o Stabileo como software gratuito se refere às funções gratuitas."
            ]
          }
        ],
        "privacy": [
          {
            "k": "h",
            "t": "Compras e pagamentos"
          },
          {
            "k": "ul",
            "items": [
              "Guardamos seu plano, suas compras, as datas, os valores, os impostos, o estado de cada pagamento, seus identificadores e a movimentação de créditos.",
              "A Paddle.com, vendedora registrada das nossas vendas, recebe seu e-mail e os dados de cobrança e de pagamento que você informa ao comprar, e os trata segundo a própria política de privacidade. O Stabileo não recebe nem guarda o número do seu cartão.",
              "Mantemos os registros de compras pelo prazo exigido pelas normas contábeis e fiscais, mesmo que você exclua a conta."
            ]
          }
        ]
      }
    },
  },
};
