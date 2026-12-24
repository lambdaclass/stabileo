import type { Block, Localized } from '../types';
import type { StandingPage } from './cirsoc';

type Body = StandingPage['i18n']['en'] & { sales: { terms: Block[]; privacy: Block[] } };

/** The refund policy, with what selling adds to the terms and to the privacy policy (`sales.ts`). */
export type RefundsPage = Omit<StandingPage, 'i18n'> & { i18n: Localized<Body> };

export const refundsPage: RefundsPage = {
  path: '/refunds',
  updated: '2026-12-24',
  i18n: {
    "es": {
      "title": "Política de reembolsos de Stabileo",
      "metaTitle": "Política de reembolsos de Stabileo: 14 días para pedirlo",
      "description": "Cómo pedir el reembolso de una suscripción o de una recarga de créditos de Stabileo, en qué plazo y qué pasa con tu plan.",
      "eyebrow": "Legal",
      "lead": "Podés pedir el reembolso total dentro de los 14 días de cada compra o renovación. No hace falta explicar el motivo.",
      "blocks": [
        {
          "k": "h",
          "t": "Plazo"
        },
        {
          "k": "p",
          "t": "Tenés 14 días desde la compra de una suscripción o de una recarga de créditos. En las suscripciones, cada renovación tiene sus propios 14 días, para el pago de esa renovación. El reembolso es por el total, aunque hayas usado parte de los créditos."
        },
        {
          "k": "h",
          "t": "Cómo pedirlo"
        },
        {
          "k": "p",
          "t": "Escribí a contact@stabileo.com desde el correo de tu cuenta, o pedíselo a Paddle desde el enlace de tu comprobante. Paddle.com es el vendedor registrado de nuestras ventas y devuelve el dinero por el mismo medio de pago. El tiempo de acreditación depende de tu banco o tarjeta."
        },
        {
          "k": "h",
          "t": "Qué pasa con el plan y los créditos"
        },
        {
          "k": "p",
          "t": "Al devolver el pago del período en curso, el plan termina. Se retiran los créditos de esa compra que no hayas usado. Tus proyectos se conservan y podés seguir usando las funciones gratuitas."
        },
        {
          "k": "h",
          "t": "Cancelar la renovación"
        },
        {
          "k": "p",
          "t": "Podés desactivarla cuando quieras desde \"Plan y créditos\". El plan sigue activo hasta el final del período pagado, y los créditos adicionales se conservan."
        },
        {
          "k": "h",
          "t": "Tus derechos"
        },
        {
          "k": "p",
          "t": "Esta política se suma a los derechos que te da la ley de tu país, incluido el de arrepentimiento, y no los limita."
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
              "Los precios y lo que incluye el plan PRO están en stabileo.com/prices. Los impuestos que correspondan se muestran antes de pagar.",
              "La compra la procesa nuestro revendedor en línea, Paddle.com, que es el vendedor registrado (Merchant of Record) de todos nuestros pedidos. Paddle cobra, emite el comprobante, atiende las consultas sobre los pagos y gestiona las devoluciones. Al comprar aceptás también sus términos para compradores.",
              "El plan PRO se renueva y se cobra cada mes hasta que desactives la renovación desde \"Plan y créditos\". Si la desactivás, sigue activo hasta el final del período pagado.",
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
      "metaTitle": "Stabileo Refund Policy: 14 days for a full refund",
      "description": "How to request a refund of a Stabileo subscription or credit pack, the time limit, and what happens to your plan.",
      "eyebrow": "Legal",
      "lead": "You can request a full refund within 14 days of each purchase or renewal. You do not need to give a reason.",
      "blocks": [
        {
          "k": "h",
          "t": "Time limit"
        },
        {
          "k": "p",
          "t": "You have 14 days from the purchase of a subscription or a credit pack. For subscriptions, each renewal has its own 14 days, for the payment of that renewal. The refund is for the full amount, even if you used some of the credits."
        },
        {
          "k": "h",
          "t": "How to request it"
        },
        {
          "k": "p",
          "t": "Write to contact@stabileo.com from your account's email address, or ask Paddle through the link in your receipt. Paddle.com is the Merchant of Record for our sales and returns the money to the original payment method. How long it takes to arrive depends on your bank or card."
        },
        {
          "k": "h",
          "t": "Your plan and credits"
        },
        {
          "k": "p",
          "t": "When the payment for the current period is refunded, the plan ends. Unused credits from that purchase are removed. Your projects are kept and you can keep using the free features."
        },
        {
          "k": "h",
          "t": "Canceling renewal"
        },
        {
          "k": "p",
          "t": "You can turn renewal off at any time under \"Plan and credits\". The plan stays active until the end of the paid period, and extra credits are kept."
        },
        {
          "k": "h",
          "t": "Your rights"
        },
        {
          "k": "p",
          "t": "This policy adds to the rights you have under the law of your country, including any right of withdrawal, and does not limit them."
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
              "Prices and what the PRO plan includes are at stabileo.com/prices. Applicable taxes are shown before you pay.",
              "Our order process is conducted by our online reseller Paddle.com. Paddle.com is the Merchant of Record for all our orders. Paddle takes the payment, issues the receipt, handles payment inquiries and processes returns. By purchasing you also accept its buyer terms.",
              "The PRO plan renews and is charged every month until you turn renewal off under \"Plan and credits\". If you do, it stays active until the end of the paid period.",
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
      "metaTitle": "Política de reembolso do Stabileo: 14 dias para pedir",
      "description": "Como pedir o reembolso de uma assinatura ou de uma recarga de créditos do Stabileo, em que prazo e o que acontece com o seu plano.",
      "eyebrow": "Legal",
      "lead": "Você pode pedir o reembolso total em até 14 dias após cada compra ou renovação. Não é preciso explicar o motivo.",
      "blocks": [
        {
          "k": "h",
          "t": "Prazo"
        },
        {
          "k": "p",
          "t": "Você tem 14 dias a partir da compra de uma assinatura ou de uma recarga de créditos. Nas assinaturas, cada renovação tem seus próprios 14 dias, para o pagamento dessa renovação. O reembolso é do valor total, mesmo que você tenha usado parte dos créditos."
        },
        {
          "k": "h",
          "t": "Como pedir"
        },
        {
          "k": "p",
          "t": "Escreva para contact@stabileo.com pelo e-mail da sua conta ou peça à Paddle pelo link do seu recibo. A Paddle.com é a vendedora registrada das nossas vendas e devolve o dinheiro pelo mesmo meio de pagamento. O tempo até o valor aparecer depende do seu banco ou cartão."
        },
        {
          "k": "h",
          "t": "O que acontece com o plano e os créditos"
        },
        {
          "k": "p",
          "t": "Quando o pagamento do período atual é devolvido, o plano termina. Os créditos dessa compra que você não usou são retirados. Seus projetos são mantidos e você pode continuar usando as funções gratuitas."
        },
        {
          "k": "h",
          "t": "Cancelar a renovação"
        },
        {
          "k": "p",
          "t": "Você pode desativá-la quando quiser em \"Plano e créditos\". O plano continua ativo até o fim do período pago, e os créditos adicionais são mantidos."
        },
        {
          "k": "h",
          "t": "Seus direitos"
        },
        {
          "k": "p",
          "t": "Esta política se soma aos direitos que a lei do seu país garante, incluído o de arrependimento, e não os limita."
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
              "Os preços e o que o plano PRO inclui estão em stabileo.com/prices. Os impostos aplicáveis são mostrados antes do pagamento.",
              "A compra é processada pela nossa revendedora on-line, a Paddle.com, que é a vendedora registrada (Merchant of Record) de todos os nossos pedidos. A Paddle cobra, emite o recibo, atende às consultas sobre pagamentos e processa as devoluções. Ao comprar, você também aceita os termos dela para compradores.",
              "O plano PRO é renovado e cobrado todo mês até você desativar a renovação em \"Plano e créditos\". Se desativar, ele continua ativo até o fim do período pago.",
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
    }
  },
};
