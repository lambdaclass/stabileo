import type { StabileoPaper } from './types';

export const fragilityEnvelopes: StabileoPaper = {
  paperId: 'carrone-2026-fragility-envelopes',
  folder: 'tier-b/09-stochastic-fragility-risk',
  lean: 'StochasticFragility',
  figure: { base: 'stabileo-papers/p09-chernoff', w: 1600, h: 645 },
  copy: {
    en: {
      headline: 'A provable ceiling on collapse risk above the energy barrier',
      summary: 'Below a proved energy barrier, a modeled structure cannot collapse. Above it, this paper bounds the collapse probability without asymptotics, and shows how smooth lognormal fragility curves misplace risk on both sides of the barrier.',
      idea: [
        'Some structural models come with a proved energy barrier: shaking with less energy than the barrier cannot drive them to collapse. Risk-targeted design rules such as ASCE 7 and FEMA P695 ask a different question, how likely collapse is once the shaking is stronger. The usual answer fits a smooth lognormal fragility curve to incremental dynamic analysis.',
        'This paper builds the probability side on top of the barrier. It models the shaking as a finite set of independent Gaussian vibration modes and proves an upper bound on the chance that its energy exceeds the barrier, valid at any intensity, not only in a limit. The bound depends on two numbers: how far the barrier sits above the mean energy, and how many modes effectively share that energy, the effective spectral bandwidth.',
        'Narrowband shaking, with its energy packed into a few modes, is the dangerous case: at the same mean energy, the bound grows as the bandwidth shrinks. Smooth lognormal curves get both sides wrong. They put risk below the barrier, where the model proves there is none, and they can underpredict narrowband resonant collapse above it.',
      ],
      findings: [
        { value: '3.05%–15.26%', text: 'Share of the modeled annual risk that smooth lognormal fits place below the barrier, where the model proves the collapse probability is zero.' },
        { value: '80.13% vs 36.57%', text: 'On an 8-story RC shear wall under strong resonant shaking, with a mean Arias intensity 40 times the barrier, idealized RK4 simulations collapse 80.13% of the time, while the integrated broadband lognormal curve predicts 36.57%: a 2.19× underprediction.' },
        { value: 'Bandwidth', text: 'For finite-mode Gaussian shaking with mean energy below the barrier, the collapse probability is at most exp(−N_eff·Ψ(r)/2), where r is the safety ratio and N_eff the effective bandwidth: narrowing the bandwidth at equal mean energy raises the bound.' },
        { value: '0 of 57,000', text: 'Idealized nonlinear RK4 runs below the barrier that collapsed. A 50,000-sample spectral Monte Carlo sweep found 0 violations of the envelope in 52 checks.' },
      ],
      figureAlt: 'Two plots. Left: collapse probability against the safety ratio, with certified upper-bound curves for four kinds of shaking, from a single-mode pulse to broadband subduction records, and Monte Carlo points that all fall below their curves. Right: collapse probability against Arias intensity for a base-isolated hospital, where the FEMA P695 lognormal curve puts risk below the proved barrier, although the model proves zero risk there.',
      figureCaption: 'The certified envelopes bound every Monte Carlo estimate and rise as the bandwidth narrows (left). A smooth lognormal fragility curve puts collapse risk below the barrier, where the model proves there is none (right).',
      machine: [
        'The Lean 4 library StochasticFragility holds 39 proved declarations (35 theorems and 4 lemmas), with 0 sorry.',
        'Starting from Mathlib’s Gaussian measures, it proves the bandwidth envelope, a first-principles version of the Laurent–Massart (2000) tail bound, and that every smooth lognormal curve puts positive risk below the barrier.',
      ],
      numerical: [
        '149 recorded ground motions from 21 earthquakes: near-fault records are 2.49× narrower in a time–bandwidth proxy than subduction records (1.93× when grouped by earthquake).',
        'A 50,000-sample spectral Monte Carlo sweep and 57,000 idealized nonlinear RK4 runs, with 0 of 57,000 collapses below the barrier.',
      ],
      limits: 'The library covers shaking made of finitely many Gaussian modes; the infinite-dimensional, continuous-time Itô–Freidlin–Wentzell extension is still open. The bound counts total energy, so it can be very conservative for real structures, and the RK4 runs test idealized oscillators, not real buildings. Lifetime risk assumes stationary Poisson arrivals, with aftershocks handled by a separate model.',
    },
    es: {
      headline: 'Un techo demostrable para el riesgo de colapso por encima de la barrera de energía',
      summary: 'Por debajo de una barrera de energía demostrada, una estructura modelada no puede colapsar. Por encima, este artículo acota la probabilidad de colapso sin recurrir a asintóticas, y muestra cómo las curvas de fragilidad lognormales suaves ubican mal el riesgo a ambos lados de la barrera.',
      idea: [
        'Algunos modelos estructurales vienen con una barrera de energía demostrada: una sacudida con menos energía que la barrera no puede llevarlos al colapso. Las reglas de diseño por riesgo, como ASCE 7 y FEMA P695, hacen otra pregunta: qué tan probable es el colapso cuando la sacudida es más fuerte. La respuesta habitual ajusta una curva de fragilidad lognormal suave a un análisis dinámico incremental.',
        'Este artículo construye el lado probabilístico sobre la barrera. Modela la sacudida como un conjunto finito de modos de vibración gaussianos independientes y demuestra una cota superior para la probabilidad de que su energía supere la barrera, válida a cualquier intensidad y no solo en un límite. La cota depende de dos números: cuánto queda la barrera por encima de la energía media y entre cuántos modos se reparte en la práctica esa energía, el ancho de banda espectral efectivo.',
        'La sacudida de banda angosta, con la energía concentrada en pocos modos, es el caso peligroso: con la misma energía media, la cota crece a medida que el ancho de banda se achica. Las curvas lognormales suaves se equivocan de los dos lados. Ponen riesgo por debajo de la barrera, donde el modelo demuestra que no lo hay, y pueden subestimar el colapso resonante de banda angosta por encima.',
      ],
      findings: [
        { value: '3,05%–15,26%', text: 'Parte del riesgo anual modelado que los ajustes lognormales suaves ubican por debajo de la barrera, donde el modelo demuestra que la probabilidad de colapso es cero.' },
        { value: '80,13% frente a 36,57%', text: 'En un tabique de hormigón armado de 8 pisos bajo una sacudida resonante fuerte, con una intensidad de Arias media 40 veces la barrera, las simulaciones RK4 idealizadas colapsan el 80,13% de las veces, mientras la curva lognormal de banda ancha integrada predice el 36,57%: una subestimación de 2,19×.' },
        { value: 'Ancho de banda', text: 'Para una sacudida gaussiana de modos finitos con energía media por debajo de la barrera, la probabilidad de colapso es a lo sumo exp(−N_eff·Ψ(r)/2), donde r es el cociente de seguridad y N_eff el ancho de banda efectivo: angostar la banda con la misma energía media eleva la cota.' },
        { value: '0 de 57.000', text: 'Corridas RK4 no lineales idealizadas por debajo de la barrera que colapsaron. Un barrido Monte Carlo espectral de 50.000 muestras no encontró violaciones de la envolvente (0 en 52 controles).' },
      ],
      figureAlt: 'Dos gráficos. Izquierda: probabilidad de colapso contra el cociente de seguridad, con curvas de cota superior certificadas para cuatro tipos de sacudida, desde un pulso de un solo modo hasta registros de subducción de banda ancha, y puntos Monte Carlo que quedan todos por debajo de sus curvas. Derecha: probabilidad de colapso contra intensidad de Arias para un hospital con aislación sísmica, donde la curva lognormal de FEMA P695 pone riesgo por debajo de la barrera demostrada, aunque el modelo demuestra riesgo cero ahí.',
      figureCaption: 'Las envolventes certificadas acotan todas las estimaciones Monte Carlo y suben a medida que la banda se angosta (izquierda). Una curva de fragilidad lognormal suave pone riesgo de colapso por debajo de la barrera, donde el modelo demuestra que no lo hay (derecha).',
      machine: [
        'La biblioteca de Lean 4 StochasticFragility reúne 39 declaraciones demostradas (35 teoremas y 4 lemas), con 0 sorry.',
        'A partir de las medidas gaussianas de Mathlib, demuestra la envolvente de ancho de banda, una versión desde primeros principios de la cota de cola de Laurent–Massart (2000), y que toda curva lognormal suave pone riesgo positivo por debajo de la barrera.',
      ],
      numerical: [
        '149 registros sísmicos de 21 terremotos: los registros de campo cercano son 2,49× más angostos que los de subducción en un indicador de tiempo y ancho de banda (1,93× agrupando por terremoto).',
        'Un barrido Monte Carlo espectral de 50.000 muestras y 57.000 corridas RK4 no lineales idealizadas, con 0 de 57.000 colapsos por debajo de la barrera.',
      ],
      limits: 'La biblioteca cubre sacudidas formadas por una cantidad finita de modos gaussianos; la extensión de Itô–Freidlin–Wentzell en dimensión infinita y tiempo continuo sigue abierta. La cota cuenta la energía total, así que puede ser muy conservadora para estructuras reales, y las corridas RK4 prueban osciladores idealizados, no edificios reales. El riesgo a lo largo de la vida útil supone llegadas de Poisson estacionarias, y las réplicas se tratan con un modelo aparte.',
    },
    pt: {
      headline: 'Um teto demonstrável para o risco de colapso acima da barreira de energia',
      summary: 'Abaixo de uma barreira de energia demonstrada, uma estrutura modelada não pode colapsar. Acima dela, este artigo limita a probabilidade de colapso sem recorrer a assintóticas, e mostra como as curvas de fragilidade lognormais suaves posicionam mal o risco dos dois lados da barreira.',
      idea: [
        'Alguns modelos estruturais vêm com uma barreira de energia demonstrada: uma vibração com menos energia que a barreira não consegue levá-los ao colapso. As regras de projeto baseadas em risco, como ASCE 7 e FEMA P695, fazem outra pergunta: qual a probabilidade de colapso quando a vibração é mais forte. A resposta usual ajusta uma curva de fragilidade lognormal suave a uma análise dinâmica incremental.',
        'Este artigo constrói o lado probabilístico sobre a barreira. Modela a vibração como um conjunto finito de modos de vibração gaussianos independentes e prova um limite superior para a probabilidade de sua energia passar da barreira, válido em qualquer intensidade e não só num limite. O limite depende de dois números: quanto a barreira fica acima da energia média e entre quantos modos essa energia se reparte na prática, a largura de banda espectral efetiva.',
        'A vibração de banda estreita, com a energia concentrada em poucos modos, é o caso perigoso: com a mesma energia média, o limite cresce à medida que a banda se estreita. As curvas lognormais suaves erram dos dois lados. Colocam risco abaixo da barreira, onde o modelo prova que não há nenhum, e podem subestimar o colapso ressonante de banda estreita acima dela.',
      ],
      findings: [
        { value: '3,05%–15,26%', text: 'Parcela do risco anual modelado que os ajustes lognormais suaves colocam abaixo da barreira, onde o modelo prova que a probabilidade de colapso é zero.' },
        { value: '80,13% contra 36,57%', text: 'Numa parede de concreto armado de 8 andares sob vibração ressonante forte, com intensidade de Arias média 40 vezes a barreira, as simulações RK4 idealizadas colapsam em 80,13% dos casos, enquanto a curva lognormal de banda larga integrada prevê 36,57%: uma subestimação de 2,19×.' },
        { value: 'Largura de banda', text: 'Para uma vibração gaussiana de modos finitos com energia média abaixo da barreira, a probabilidade de colapso é no máximo exp(−N_eff·Ψ(r)/2), onde r é a razão de segurança e N_eff a largura de banda efetiva: estreitar a banda com a mesma energia média eleva o limite.' },
        { value: '0 de 57.000', text: 'Simulações RK4 não lineares idealizadas abaixo da barreira que colapsaram. Uma varredura Monte Carlo espectral de 50.000 amostras não encontrou violações da envoltória (0 em 52 verificações).' },
      ],
      figureAlt: 'Dois gráficos. Esquerda: probabilidade de colapso contra a razão de segurança, com curvas de limite superior certificadas para quatro tipos de vibração, de um pulso de um só modo a registros de subducção de banda larga, e pontos Monte Carlo que ficam todos abaixo de suas curvas. Direita: probabilidade de colapso contra intensidade de Arias para um hospital com isolamento sísmico, onde a curva lognormal da FEMA P695 coloca risco abaixo da barreira demonstrada, embora o modelo prove risco zero ali.',
      figureCaption: 'As envoltórias certificadas limitam todas as estimativas Monte Carlo e sobem à medida que a banda se estreita (esquerda). Uma curva de fragilidade lognormal suave coloca risco de colapso abaixo da barreira, onde o modelo prova que não há nenhum (direita).',
      machine: [
        'A biblioteca em Lean 4 StochasticFragility reúne 39 declarações provadas (35 teoremas e 4 lemas), com 0 sorry.',
        'A partir das medidas gaussianas do Mathlib, prova a envoltória de largura de banda, uma versão a partir de primeiros princípios do limite de cauda de Laurent–Massart (2000), e que toda curva lognormal suave coloca risco positivo abaixo da barreira.',
      ],
      numerical: [
        '149 registros sísmicos de 21 terremotos: os registros de campo próximo são 2,49× mais estreitos que os de subducção num indicador de tempo e largura de banda (1,93× agrupando por terremoto).',
        'Uma varredura Monte Carlo espectral de 50.000 amostras e 57.000 simulações RK4 não lineares idealizadas, com 0 de 57.000 colapsos abaixo da barreira.',
      ],
      limits: 'A biblioteca cobre vibrações formadas por um número finito de modos gaussianos; a extensão de Itô–Freidlin–Wentzell em dimensão infinita e tempo contínuo continua em aberto. O limite conta a energia total, então pode ser muito conservador para estruturas reais, e as simulações RK4 testam osciladores idealizados, não edifícios reais. O risco ao longo da vida útil supõe chegadas de Poisson estacionárias, e as réplicas são tratadas por um modelo à parte.',
    },
  },
};
