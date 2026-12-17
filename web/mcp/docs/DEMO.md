# Guion de demostración (75 s)

Grabación de pantalla de Claude Desktop con la extensión instalada, en español. Cada pedido se tipea en pantalla; las respuestas se aceleran solo mientras el asistente escribe, nunca en los números.

| Tiempo | Pantalla | Voz |
|---|---|---|
| 0–6 s | Chat vacío. Se tipea: "Modelá un galpón de acero de 20 m de luz, 30 m de largo y 7 m de altura, con 0,3 kN/m² de permanente y 0,5 de sobrecarga en la cubierta." | "Le pido a Claude un galpón, como se lo pediría a un colega." |
| 6–18 s | Llamadas a generate_structure, edit_model y set_combinations. Aparece el visor 3D con el galpón. | "Usa los generadores de Stabileo PRO y carga las correas." |
| 18–32 s | solve. El visor pasa a axiles: azul compresión, rojo tracción, "certificado" en verde. | "El motor de Stabileo corre en esta computadora. Cada resultado dice si el motor demostró una cota de su error." |
| 32–44 s | Se tipea: "¿Pandea con 1,2D + 1,6L?" Respuesta con λ y el modo en el visor; si λ < 1, la advertencia en naranja. | "Pandeo bajo la combinación que nombro, no con todas las cargas juntas." |
| 44–56 s | Se tipea: "Otro programa me dio 120 kN de reacción en la columna 1. ¿Coincide?" verify_result responde con el valor de Stabileo y la diferencia. | "Puedo contrastar números de otro programa contra el modelo." |
| 56–68 s | Se tipea: "Pasame el link para abrirlo en Stabileo." Se hace clic: se abre la app con el mismo galpón. | "Y sigo trabajando el mismo modelo en Stabileo." |
| 68–75 s | Tarjeta: "Stabileo MCP Local. Gratis, sin cuenta, en tu computadora. stabileo.com/mcp" | "Stabileo en tu asistente." |

Antes de grabar: perfiles de la demo que verifiquen razonablemente (los de fábrica del generador son livianos y el galpón pandea), y comprobar cada número dicho contra la respuesta.
