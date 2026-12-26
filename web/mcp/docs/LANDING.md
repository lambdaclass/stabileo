# Propuesta de landing: stabileo.com/mcp (0.3.0-beta.2)

Borrador para revisión, sin desplegar. Inglés y portugués se escriben aparte, en cada idioma. Nada de lo que dice depende de algo que la beta no haga.

---

## Español

### Encabezado

**Stabileo en tu asistente de IA.**
Pedile a Claude, Codex o Cursor un pórtico, un reticulado o un galpón. El motor de Stabileo lo calcula en tu computadora y el modelo se abre en Stabileo para seguir trabajándolo.

[Instalar en Claude Desktop] [Otros asistentes]
Sin cuenta de Stabileo y sin créditos. [Condiciones de uso y de precio: a confirmar por Bautista antes de publicar.]

### Del chat a la app

1. **Lo pedís como a un colega.** "Un galpón de 20 m de luz y 30 m de largo, con 0,3 kN/m² de permanente." El asistente usa los generadores de Stabileo PRO o arma el modelo barra por barra.
2. **Lo ves en la conversación.** Modelo en 3D con ejes, deformada, axiles y momentos, modos y pandeo, con los números de cada barra.
3. **Seguís en Stabileo.** Un link abre el mismo modelo en la app web, con los mismos resultados, para editarlo, calcularlo con todas las herramientas de la app y guardarlo.

### Cada número dice qué es

- Qué caso o combinación se calculó, con o sin peso propio.
- Si el motor demostró una cota del error de ese número en particular (una reacción, un esfuerzo, una frecuencia), o por qué no.
- Si el resultado es un equilibrio del modelo: cuando una iteración no converge, lo dice.
- Si un número de otro programa o de un cálculo a mano coincide, difiere o tiene el signo invertido.

### Qué queda en tu computadora y qué ve tu asistente

| Queda en tu computadora | Lo recibe el proveedor de tu asistente |
|---|---|
| El cálculo: el motor corre localmente y el servidor no se conecta a internet | Lo que le escribís y lo que el asistente decide pedirle a Stabileo |
| Los archivos: modelos, memorias en PDF y paquetes reproducibles, en una carpeta que elegís | El modelo y los resultados que las herramientas le devuelven, bajo las condiciones de ese proveedor |
| No hay cuenta, telemetría ni registro de uso de Stabileo | — |

El link para abrir el modelo en Stabileo lleva el modelo dentro del propio link; se genera solo cuando lo pedís.

### Lo que no hace

No verifica barras, uniones ni fundaciones según reglamento y no genera cargas de viento ni sismo. Esas verificaciones quedan a cargo del ingeniero, o en la app.

### Instalación

Pestañas: Claude Desktop (archivo .mcpb), Claude Code, Codex, Cursor. Comando de diagnóstico: `npx -y @stabileo/mcp --doctor`.

---

## English

### Header

**Stabileo in your AI assistant.**
Ask Claude, Codex or Cursor for a frame, a truss or a shed. Stabileo's engine solves it on your computer, and the model opens in Stabileo for you to keep working on it.

[Install in Claude Desktop] [Other assistants]
No Stabileo account, no credits. [Terms of use and price: to be confirmed by Bautista before publishing.]

### From the chat to the app

1. **Ask as you would ask a colleague.** "A 20 m by 30 m steel shed with 0.3 kN/m² of dead load." The assistant uses Stabileo PRO's generators or writes the model member by member.
2. **See it in the conversation.** The 3D model with axes, the deformed shape, axial forces and moments, modes and buckling, with each member's numbers.
3. **Keep going in Stabileo.** A link opens the same model in the web app, with the same results, to edit it, analyse it with everything the app has and save it.

### Every number says what it is

- Which load case or combination was solved, with or without self-weight.
- Whether the engine proved a bound on the error of that very number (a reaction, a force, a frequency), or why not.
- Whether the result is an equilibrium of the model: when an iteration does not converge, it says so.
- Whether a number from another program or a hand calculation agrees, differs or has the opposite sign.

### What stays on your computer and what your assistant sees

| Stays on your computer | Your assistant's provider receives |
|---|---|
| The analysis: the engine runs locally and the server makes no network connection | What you write, and what the assistant decides to ask Stabileo |
| Your files: models, PDF reports and reproducibility bundles, in a folder you choose | The model and the results the tools return, under that provider's terms |
| No Stabileo account, telemetry or usage log | — |

The link that opens the model in Stabileo carries the model inside the link; it is made only when you ask for it.

### What it does not do

It does not check members, connections or foundations against a design code, and it does not generate wind or earthquake loads. Those checks are the engineer's, or the app's.
