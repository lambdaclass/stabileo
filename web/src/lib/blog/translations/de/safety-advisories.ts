import type { PostBody } from '../../types';
import { nextReleaseAdvisoryBlocks } from '../../next-release-advisories';

const body: PostBody = {
  "title": "Sicherheitshinweise: welche Ergebnisse sich geändert haben und was zu tun ist",
  "excerpt": "Die Fehler in Stabileo, die falsche Ergebnisse oder Ergebnisse auf der unsicheren Seite liefern konnten: wen sie betreffen, wie man erkennt, ob ein Modell betroffen ist, was bis zur Korrektur zu tun ist und wann sie behoben wurden.",
  "blocks": [
    {
      "k": "p",
      "t": "Mit den Ergebnissen von Stabileo werden reale Tragwerke bemessen. Wenn wir einen Fehler finden, der ein falsches Ergebnis erzeugt haben könnte, und besonders eines auf der unsicheren Seite, veröffentlichen wir ihn als Sicherheitshinweis: was falsch war, welche Modelle betroffen sind, wie man sie erkennt, was zu tun ist, bis die Korrektur online ist, und was an bereits verwendeten Ergebnissen erneut zu prüfen ist."
    },
    {
      "k": "p",
      "t": "Fast alle dieser Fehler hat unser eigenes Verifikationsprogramm gefunden: Vergleich mit sieben anderen Finite-Elemente-Programmen, veröffentlichte Rechenbeispiele, Tests physikalischer Invarianten und eine Durchsicht der Herleitung jedes Elements. Sie zu veröffentlichen gehört zu dieser Arbeit: Ein Fehler, der nicht gemeldet wird, bleibt in den bereits abgegebenen Berechnungen."
    },
    {
      "k": "note",
      "t": "Stand 12. November 2026: SA-2026-001 bis 004 wurden in Version 0.2.0 behoben, SA-2026-005 bis 020 in Version 0.3.0, SA-2026-021 bis 024 in Version 0.4.0 und SA-2026-025 bis 047 in Version 0.5.0, mit zwei Ausnahmen (SA-2026-040 eingedämmt: Die Prüfung ist als unvollständig gekennzeichnet), außer SA-2026-044: Der plastische Kollaps in 2D bleibt abgelehnt, bis #758 geschlossen ist. SA-2026-048 wurde nach Version 0.5.0 behoben und ist seit dem 8. November 2026 auf stabileo.com online. SA-2026-049, SA-2026-050, SA-2026-051, SA-2026-052 und SA-2026-053 wurden nach Version 0.5.0 behoben und sind seit dem 9. November 2026 auf stabileo.com online. Die Veröffentlichung gehört zu unserer Art, die Ergebnisse zu verifizieren, und ist kein Zeichen dafür, dass die Hinweise noch offen sind. Ein Sicherheitshinweis gilt als behoben, wenn die Korrektur auf stabileo.com online ist, nicht schon, wenn die Änderung existiert. Solange ein Hinweis offen ist, verwenden Sie die angegebene Umgehung und prüfen Sie das betroffene Ergebnis von Hand, bevor Sie unterschreiben. SA-2026-054 — Entwurf: Korrektur noch nicht zusammengeführt oder veröffentlicht. SA-2026-055 — Entwurf: Korrektur noch nicht zusammengeführt oder veröffentlicht. SA-2026-056 — Entwurf: ungelöst; keine Korrektur integriert oder veröffentlicht. SA-2026-057 — Entwurf: Korrektur noch nicht zusammengeführt oder veröffentlicht. SA-2026-059 — In PR #1921 behoben, Veröffentlichung ausstehend. SA-2026-060 — Entwurf: lokale Korrektur wartet auf Prüfung und Veröffentlichung. SA-2026-062 — Entwurf: lokale Korrektur wartet auf Prüfung und Veröffentlichung."
    },
    {
      "k": "note",
      "t": "SA-2026-058 — In PR #1922 behoben, Veröffentlichung ausstehend."
    },
    {
      "k": "note",
      "t": "SA-2026-061 — Behoben in PR #1952, Veröffentlichung ausstehend."
    },
    {
      "k": "note",
      "t": "SA-2026-063 — In PR #2009 behoben, Veröffentlichung ausstehend."
    },
    {"k": "note", "t": "SA-2026-064 — Behoben in 0.6.1."},
    {"k": "ext", "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-064-steel-cb-combination.md", "label": "SA-2026-064", "t": "Betroffene Eingaben und erforderliche Maßnahmen."},
    {"k": "note", "t": "SA-2026-065 — Behoben in 0.6.1."},
    {"k": "ext", "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-065-snow-roof-step.md", "label": "SA-2026-065", "t": "Betroffene Eingaben und erforderliche Maßnahmen."},
    {"k": "note", "t": "SA-2026-066 — Behoben in 0.6.1."},
    {"k": "ext", "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-066-cirsoc201-transverse-cm.md", "label": "SA-2026-066", "t": "Betroffene Eingaben und erforderliche Maßnahmen."},
    {"k": "note", "t": "SA-2026-067 — Behoben in 0.6.1."},
    {"k": "ext", "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-067-snow-roof-rotation.md", "label": "SA-2026-067", "t": "Betroffene Eingaben und erforderliche Maßnahmen."},
    {"k": "note", "t": "SA-2026-068 — Behoben in 0.6.1."},
    {"k": "ext", "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-068-provided-torsion-stirrups.md", "label": "SA-2026-068", "t": "Betroffene Eingaben und erforderliche Maßnahmen."},
    {"k": "note", "t": "SA-2026-069 — Behoben in 0.6.2."},
    {"k": "ext", "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-069-torsion-secondary-shear.md", "label": "SA-2026-069", "t": "Betroffene Eingaben und erforderliche Maßnahmen."},
    {"k": "note", "t": "SA-2026-070 — Behoben in 0.6.2."},
    {"k": "ext", "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-070-interior-member-couples.md", "label": "SA-2026-070", "t": "Betroffene Eingaben und erforderliche Maßnahmen."},
    {"k": "note", "t": "SA-2026-071 — Behoben in 0.6.2."},
    {"k": "ext", "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-071-incomplete-concurrent-demands.md", "label": "SA-2026-071", "t": "Betroffene Eingaben und erforderliche Maßnahmen."},
    {"k": "note", "t": "SA-2026-072 — Behoben in 0.6.2."},
    {"k": "ext", "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-072-snow-ridge-subdivision.md", "label": "SA-2026-072", "t": "Betroffene Eingaben und erforderliche Maßnahmen."},
    {"k": "note", "t": "SA-2026-073 — Behoben in 0.6.2."},
    {"k": "ext", "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-073-snow-crossing-moment.md", "label": "SA-2026-073", "t": "Betroffene Eingaben und erforderliche Maßnahmen."},
    {"k": "note", "t": "SA-2026-074 — Behoben in 0.6.2."},
    {"k": "ext", "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-074-snow-panel-subdivision.md", "label": "SA-2026-074", "t": "Betroffene Eingaben und erforderliche Maßnahmen."},
    {"k": "note", "t": "SA-2026-075 — Behoben in 0.6.2."},
    {"k": "ext", "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-075-cirsoc201-secondary-stirrup-legs.md", "label": "SA-2026-075", "t": "Betroffene Eingaben und erforderliche Maßnahmen."},
    {"k": "note", "t": "SA-2026-076 — Behoben in 0.6.2."},
    {"k": "ext", "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-076-wind-enclosure.md", "label": "SA-2026-076", "t": "Betroffene Eingaben und erforderliche Maßnahmen."},
    {"k": "note", "t": "SA-2026-077 — Behoben in 0.6.2."},
    {"k": "ext", "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-077-wind-wall-height-transfer.md", "label": "SA-2026-077", "t": "Betroffene Eingaben und erforderliche Maßnahmen."},
    {"k": "note", "t": "SA-2026-078 — Behoben in 0.6.2."},
    {"k": "ext", "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-078-wind-roof-pressure-zones.md", "label": "SA-2026-078", "t": "Betroffene Eingaben und erforderliche Maßnahmen."},
    {"k": "note", "t": "SA-2026-079 — Behoben in 0.6.2."},
    {"k": "ext", "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-079-gravity-shell-coverage.md", "label": "SA-2026-079", "t": "Betroffene Eingaben und erforderliche Maßnahmen."},
    {"k": "note", "t": "SA-2026-080 — Behoben in 0.6.2."},
    {"k": "ext", "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-080-floor-zone-eccentricity.md", "label": "SA-2026-080", "t": "Betroffene Eingaben und erforderliche Maßnahmen."},
    {"k": "note", "t": "SA-2026-082 — Behoben in 0.6.2."},
    {"k": "ext", "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-082-snow-companion-basis.md", "label": "SA-2026-082", "t": "Betroffene Eingaben und erforderliche Maßnahmen."},
    {"k": "note", "t": "SA-2026-083 — Behoben in 0.6.2."},
    {"k": "ext", "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-083-concentrated-live-actions.md", "label": "SA-2026-083", "t": "Betroffene Eingaben und erforderliche Maßnahmen."},
    {"k": "note", "t": "SA-2026-084 — Behoben in 0.6.2."},
    {"k": "ext", "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/results-changes/2026-11-fillet-weld-physical-runs.md", "label": "SA-2026-084", "t": "Betroffene Eingaben und erforderliche Maßnahmen."},
    {"k": "note", "t": "SA-2026-085 — Behoben in 0.6.2."},
    {"k": "ext", "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/results-changes/2026-11-fillet-weld-physical-runs.md", "label": "SA-2026-085", "t": "Betroffene Eingaben und erforderliche Maßnahmen."},
    {"k": "note", "t": "SA-2026-086 — In #2316 behoben, Veröffentlichung ausstehend."},
    {"k": "ext", "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-086-seismic-static-story-forces.md", "label": "SA-2026-086", "t": "Betroffene Eingaben und erforderliche Maßnahmen."},
    {"k": "note", "t": "SA-2026-087 — Generierung in #2316 gesperrt, Veröffentlichung ausstehend."},
    {"k": "ext", "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-087-seismic-modal-load-generation.md", "label": "SA-2026-087", "t": "Betroffene Eingaben und erforderliche Maßnahmen."},
    {"k": "note", "t": "SA-2026-088 — Behoben in 0.6.2."},
    {"k": "ext", "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/results-changes/2026-11-gravity-core.md#combined-member-diagram-extrema", "label": "SA-2026-088", "t": "Betroffene Eingaben und erforderliche Maßnahmen."},
    {"k": "note", "t": "SA-2026-089 — Behoben in 0.6.2."},
    {"k": "ext", "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-089-roller-z-fixed.md", "label": "SA-2026-089", "t": "Betroffene Eingaben und erforderliche Maßnahmen."},
    {"k": "note", "t": "SA-2026-090 — Behoben in 0.6.2."},
    {"k": "ext", "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/results-changes/2026-11-gravity-core.md#width-mode-level-mass-follows-loaded-carriers", "label": "SA-2026-090", "t": "Betroffene Eingaben und erforderliche Maßnahmen."},
    {"k": "note", "t": "SA-2026-091 — In #2338 abgesichert, Veröffentlichung ausstehend."},
    {"k": "ext", "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-091-rc-torsion-shear-verification.md", "label": "SA-2026-091", "t": "Betroffene Eingaben und erforderliche Maßnahmen."},
    {"k": "note", "t": "SA-2026-092 — Kombinierter Fall in #2372 gesperrt, Schnitte in #2382 korrigiert, Veröffentlichung ausstehend."},
    {"k": "ext", "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-092-section-stress-shear.md", "label": "SA-2026-092", "t": "Das Beispiel mit dem dünnwandigen Rohr gibt die Faser in lokalen Stabachsen an (y = 0,0995 m, z = 0). Die frühere Berechnung ergab 4,5697 MPa Gesamtschubspannung und 7,9149 MPa von-Mises-Spannung. Der Nachweis war bei beiden Vorzeichen des Torsionsmoments erfüllt. Unabhängige Vergleichsrechnung — Bei gleichgerichteten Beiträgen ergibt die vorzeichenrichtige Summe der Schubspannungen 6,4625 MPa. Die zugehörige von-Mises-Spannung von 11,1934 MPa überschreitet die Streckgrenze von 9 MPa. Heben sich die Beiträge gegenseitig auf, liegt die von-Mises-Spannung nahe null und der Nachweis ist erfüllt."},
    {"k": "note", "t": "SA-2026-093 — Behoben in #2381, Veröffentlichung ausstehend."},
    {"k": "ext", "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-093-plane-moving-load-axial-force.md", "label": "SA-2026-093", "t": "Betroffene Eingaben und erforderliche Maßnahmen."},
    {"k": "note", "t": "SA-2026-094 — Behoben in #2364, Veröffentlichung ausstehend."},
    {"k": "ext", "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-094-plane-free-body-end-moments.md", "label": "SA-2026-094", "t": "Betroffene Eingaben und erforderliche Maßnahmen."},
    {"k": "note", "t": "SA-2026-095 — Behoben in #2364, Veröffentlichung ausstehend."},
    {"k": "ext", "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-095-plane-signed-scoped-self-weight.md", "label": "SA-2026-095", "t": "Betroffene Eingaben und erforderliche Maßnahmen."},
    {"k": "note", "t": "SA-2026-096 — Behoben in 0.6.3."},
    {"k": "ext", "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-096-static-seismic-stories-and-rafters.md", "label": "SA-2026-096", "t": "Betroffene Eingaben und erforderliche Schritte."},
    {"k": "note", "t": "SA-2026-097 — Behoben in 0.6.3."},
    {"k": "ext", "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-097-workbook-inputs-and-plane-springs.md", "label": "SA-2026-097", "t": "Betroffene Eingaben und erforderliche Schritte."},
    {"k": "note", "t": "SA-2026-098 — Behoben in 0.6.3."},
    {"k": "ext", "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-098-rc-drawn-reinforcement-verification.md", "label": "SA-2026-098", "t": "Betroffene Eingaben und erforderliche Schritte."},
    {"k": "note", "t": "SA-2026-099 — In 0.6.3 durch Sperren eingedämmt."},
    {"k": "ext", "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-099-gravity-and-roof-step-loads.md", "label": "SA-2026-099", "t": "Betroffene Eingaben und erforderliche Schritte."},
    {"k": "note", "t": "SA-2026-100 — Nächste Version (0.6.4)."},
    {"k": "ext", "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-100-result-display-signs.md", "label": "SA-2026-100", "t": "Betroffene Eingaben und erforderliche Schritte."},
    {"k": "note", "t": "SA-2026-101 — Nächste Version (0.6.4)."},
    {"k": "ext", "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-101-plate-analysis-conformity.md", "label": "SA-2026-101", "t": "Betroffene Eingaben und erforderliche Schritte."},
    {"k": "note", "t": "SA-2026-102 — Nächste Version (0.6.4)."},
    {"k": "ext", "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-102-diagram-extrema-and-span-demands.md", "label": "SA-2026-102", "t": "Betroffene Eingaben und erforderliche Schritte."},
    {"k": "note", "t": "SA-2026-103 — Nächste Version (0.6.4)."},
    {"k": "ext", "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-103-rc-torsion-evidence.md", "label": "SA-2026-103", "t": "Betroffene Eingaben und erforderliche Schritte."},
    {"k": "note", "t": "SA-2026-104 — Nächste Version (0.6.4)."},
    {"k": "ext", "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-104-member-load-reversal-and-planar-couples.md", "label": "SA-2026-104", "t": "Betroffene Eingaben und erforderliche Schritte."},
    {"k": "note", "t": "SA-2026-105 — Nächste Version nach 0.6.3."},
    {"k": "ext", "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-105-restored-planar-moment-edits.md", "label": "SA-2026-105", "t": "Betroffene Eingaben und erforderliche Schritte."},
    {"k": "note", "t": "SA-2026-106 — Nächste Version nach 0.6.3 (Eindämmung)."},
    {"k": "ext", "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-106-complementary-plate-remesh-arc.md", "label": "SA-2026-106", "t": "Betroffene Eingaben und erforderliche Schritte."},
    {"k": "note", "t": "SA-2026-107 — Nächste Version nach 0.6.3 (Eindämmung)."},
    {"k": "ext", "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-107-plate-remesh-shell-edits.md", "label": "SA-2026-107", "t": "Betroffene Eingaben und erforderliche Schritte."},
    ...nextReleaseAdvisoryBlocks('Nächste Version nach 0.6.4.', 'Betroffene Eingaben und erforderliche Schritte.'),
    {"k": "img", "base": "blog/recheck-stale", "w": 1600, "h": 1000, "alt": "Stabileo PRO mit einem Stahlbetonrahmen, gespeichert, bevor Ergebnisse versioniert wurden. Ein Hinweis unten meldet veraltete Ergebnisse: Das Projekt wurde mit einer älteren Version gelöst, und 19 registrierte Änderungen betreffen es; daneben die Schaltflächen, um die Änderungen zu sehen und neu zu rechnen.", "caption": "Wie eine Korrektur ein gespeichertes Projekt erreicht: Bis es neu gelöst ist, bleiben seine Ergebnisse als veraltet markiert, und die Änderungen, die es betreffen, sind einen Klick entfernt."},
    {
      "k": "h",
      "t": "Übersicht"
    },
    {
      "k": "table",
      "caption": "Veröffentlichte Sicherheitshinweise. Schweregrad: kritisch, wenn Tragfähigkeit oder Beanspruchung ohne sichtbares Anzeichen weit auf der unsicheren Seite liegen konnten.",
      "head": [
        "Hinweis",
        "Was",
        "Schweregrad",
        "Status"
      ],
      "rows": [
        [
          "SA-2026-001",
          "Erzeugte Kombinationen und Lasten (CIRSOC 101, 102, 103) auf der unsicheren Seite",
          "Hoch",
          "Behoben in 0.2.0"
        ],
        [
          "SA-2026-002",
          "Betonnachweise (CIRSOC 201, ACI 318) überschätzten die Tragfähigkeit",
          "Kritisch",
          "Behoben in 0.2.0"
        ],
        [
          "SA-2026-003",
          "Nachweise für Stahl, kaltgeformte Profile und Anschlüsse überschätzten die Tragfähigkeit",
          "Kritisch",
          "Behoben in 0.2.0"
        ],
        [
          "SA-2026-004",
          "Berechnungen, die einen Teil des Modells ignorierten (Dynamik, Knicken, plastischer Kollaps)",
          "Kritisch",
          "Behoben in 0.2.0"
        ],
        [
          "SA-2026-005",
          "Geneigte Stäbe in 2D: Normalkraft ohne die Lastkomponente in Stablängsrichtung",
          "Hoch",
          "Behoben am 2026-10-21"
        ],
        [
          "SA-2026-006",
          "Ebenes Modell in 3D berechnet: Knotenmomente und eingeprägte Verdrehungen umgekehrt",
          "Hoch",
          "Behoben am 2026-10-21"
        ],
        [
          "SA-2026-007",
          "3D-Knicken ohne Drill- oder Biegedrillknickformen",
          "Hoch",
          "Behoben am 2026-10-21"
        ],
        [
          "SA-2026-008",
          "Antwortspektrum: Gesamterdbebenkraft unter CQC mit SRSS überlagert; Beteiligung ohne die an die Auflager gekoppelte Masse",
          "Hoch",
          "Behoben am 2026-10-21"
        ],
        [
          "SA-2026-009",
          "Volumenschale SHB8 bei Biegung dünner Platten 22 % zu steif (Durchbiegungen 18 % zu niedrig)",
          "Mittel (höher in statisch unbestimmten Tragwerken)",
          "Behoben am 2026-10-19"
        ],
        [
          "SA-2026-010",
          "Spektrales Zertifikat ließ nicht endliche Ergebnisse durch",
          "Mittel",
          "Behoben am 2026-10-19"
        ],
        [
          "SA-2026-011",
          "3D-Auflager, von Feder auf eingespannt oder gelenkig umgestellt, als Feder berechnet",
          "Hoch",
          "Behoben am 2026-10-20"
        ],
        [
          "SA-2026-012",
          "Materiell nichtlineare Berechnung (nur Rechenkern und WASM): elastische Stabschnittgrößen nach dem Fließen",
          "Mittel",
          "Behoben in 0.3.0"
        ],
        [
          "SA-2026-013",
          "Gekrümmte Schalen: Biegemomente als null ausgegeben; Spannungen enthielten die freie Temperaturdehnung",
          "Hoch",
          "Behoben in 0.3.0"
        ],
        [
          "SA-2026-014",
          "Plastischer Kollaps in 3D: Der Faktor hing von der Elementnummerierung ab (bis zum 2,4-Fachen der Traglast)",
          "Hoch",
          "Behoben in 0.3.0"
        ],
        [
          "SA-2026-015",
          "Seile mit Eigengewicht erhielten in statisch unbestimmten Tragwerken zu wenig Zugkraft",
          "Hoch",
          "Behoben in 0.3.0"
        ],
        [
          "SA-2026-016",
          "Bögen (gekrümmte Balken im Rechenkern, Bogenwerkzeug der App): Iy und Iz an nahezu senkrechten Segmenten vertauscht",
          "Mittel",
          "Behoben in 0.3.0"
        ],
        [
          "SA-2026-017",
          "Boden-Bauwerk-Interaktion: Die Kennlinien p-y, t-z und q-z wichen von ihren Referenzen ab",
          "Hoch",
          "Behoben in 0.3.0"
        ],
        [
          "SA-2026-018",
          "MITC9-Schalen (nur Rechenkern und WASM) auf gekrümmter Geometrie durch Starrkörperbewegung verzerrt",
          "Mittel",
          "Behoben in 0.3.0"
        ],
        [
          "SA-2026-019",
          "Temperaturlasten auf Stäben (Rechenkern und WASM; die App glich seit 2026-10-07 aus): α von Stahl und Höhe eines Vollrechtecks",
          "Mittel",
          "Behoben in 0.3.0"
        ],
        [
          "SA-2026-020",
          "Materiell nichtlineare Berechnung in 3D (nur Rechenkern und WASM): Fließfläche weniger konservativ als in 2D",
          "Mittel",
          "Behoben in 0.3.0"
        ],
        [
          "SA-2026-021",
          "Freistehende Dächer: kein Wind in Firstrichtung und quer dazu weniger als das Minimum nach §2.1.5 (17 % davon bei 20 m/s)",
          "Hoch",
          "Behoben in 0.4.0"
        ],
        [
          "SA-2026-022",
          "Bei Erddruck H fehlte die Kombination, in der die ständige Last ihm entgegenwirkt (in einem Beispiel 27 bis 45 % zu niedrig)",
          "Hoch",
          "Behoben in 0.4.0"
        ],
        [
          "SA-2026-023",
          "Stahlbetonstützen: Der Nachweis las nur ein Vorzeichen des Moments; ungleichmäßige Stabanordnungen (6, 10, 14…) bestanden auf der stärkeren Seite",
          "Kritisch",
          "Behoben in 0.4.0"
        ],
        [
          "SA-2026-024",
          "Fundamente, Knoten, Decken, Wände und der Stahloptimierer wurden für die Lasten ohne Teilsicherheitsbeiwerte bemessen, wenn Kombinationen definiert, aber nicht berechnet waren (Live-Berechnung, eine fehlgeschlagene Berechnung der Kombinationen oder eine leere Liste aktiver Kombinationen)",
          "Hoch",
          "Behoben in 0.4.0"
        ],
        [
          "SA-2026-025",
          "AISC 360 G2 Querkraft (nur Rechenkern und WASM): ohne Stegfläche mit Ausnutzung 0 bestanden, und zertifiziert",
          "Mittel",
          "Behoben in 0.5.0 (#1234)"
        ],
        [
          "SA-2026-026",
          "EC3 6.2.6 Querkraft (nur Rechenkern und WASM): ohne Schubfläche Av = 0,5·A angesetzt, Vpl,Rd bei HEB 300 57 % zu hoch, und zertifiziert",
          "Mittel",
          "Behoben in 0.5.0 (#1234)"
        ],
        [
          "SA-2026-027",
          "Schalen-Umhüllende: übernahm die Kombination mit der größten Von-Mises-Spannung statt des Extremwerts jeder Komponente (mx in einem Beispiel 14 % zu niedrig)",
          "Hoch",
          "Behoben in 0.5.0"
        ],
        [
          "SA-2026-028",
          "Biegung nach EN 1992-1-1 (andere Normen in PRO, zertifiziert): nahm an, dass der Zugstahl fließt, und iterierte die obere Bewehrung nicht; MRd bis zu 22 % zu hoch",
          "Hoch",
          "Behoben in 0.5.0"
        ],
        [
          "SA-2026-029",
          "3D: CIRSOC-201-Stützen in der App wurden mit Mz über die Querschnittshöhe bemessen (36 % zu wenig Bewehrung in einem Beispiel); die zertifizierten 3D-Nachweise des Rechenkerns lasen die Querkraft Vy als Stegquerkraft",
          "Kritisch",
          "Behoben in 0.5.0"
        ],
        [
          "SA-2026-030",
          "CIRSOC 301 Druck: ein Querschnitt mit einer Fläche kleiner als seine Bleche ergab ein negatives Qa und eine Tragfähigkeit über der vollplastischen Normalkraft und galt als nachgewiesen",
          "Hoch",
          "Behoben in 0.5.0"
        ],
        [
          "SA-2026-031",
          "Zeitverlaufsberechnung: eine bei t = 0 auf einen masselosen Freiheitsgrad aufgebrachte Last ging im ersten Schritt verloren (Reziprozität bis zum 33-Fachen verletzt, eine Kette mit zwei Freiheitsgraden um 24 % von ihrer geschlossenen Lösung abweichend)",
          "Mittel",
          "Behoben in 0.5.0"
        ],
        [
          "SA-2026-032",
          "Modalanalyse: die Eigenform mit Frequenz null eines Mechanismus wurde verworfen und die übrigen Eigenformen als vollständig ausgegeben",
          "Mittel",
          "Behoben in 0.5.0"
        ],
        [
          "SA-2026-033",
          "Lastgenerator: eine Decke mit einem einzigen niedrigen Stab über einem Teil davon verlor ihre gesamte Flächenlast (36 m² einer 6 × 6 m großen Decke in einem Beispiel); Fachwerke zählten nicht als Dachtragwerk",
          "Hoch",
          "Behoben in 0.5.0"
        ],
        [
          "SA-2026-034",
          "Die Gleichgewichtsprüfung meldete Lasten und Auflagerkräfte als übereinstimmend für Lastfälle, deren Prüfung Lasten ausließ; Bearbeitungen ähnlicher Geschosse erreichten Stäbe des anderen Typs, und Kopien verloren ihre Gelenke",
          "Mittel",
          "Behoben in 0.5.0"
        ],
        [
          "SA-2026-035",
          "Wechsel von 3D zu 2D: Der Schnitt bog Stäbe um die falsche Querschnittsachse (ein Rahmen in der Y–Z-Ebene 13,5-mal zu steif)",
          "Hoch",
          "Behoben in 0.5.0"
        ],
        [
          "SA-2026-036",
          "Wechsel von 3D zu 2D auf Y–Z oder X–Y: Zwangsbedingungen wurden gelesen, als stünde der Rahmen in X–Z (Verschiebungskopplungen verloren oder außerhalb der Ebene angesetzt)",
          "Hoch",
          "Behoben in 0.5.0"
        ],
        [
          "SA-2026-037",
          "Korotationale 3D-Analyse: Rotationsvektoren wurden subtrahiert (der Bathe–Bolourchi-Bogen 1,3 % daneben, ohne Besserung bei Netzverfeinerung)",
          "Mittel",
          "Behoben in 0.5.0"
        ],
        [
          "SA-2026-038",
          "3D-Knicken: Der Faktor von Stäben, deren Druck sich im Bereich der größten Querneigung der Knickform konzentriert, kam zu hoch heraus (+43 % bei einem Stab), und ein nur zwischen seinen Enden gedrückter Stab wurde abgelehnt",
          "Hoch",
          "Behoben in 0.5.0"
        ],
        [
          "SA-2026-039",
          "Excel- und IFC-Import: Iy und Iz von Rechtecken und Rohren vertauscht (ein Kragträger 20 × 40 viermal zu weich, einer 40 × 20 viermal zu steif)",
          "Hoch",
          "Behoben in 0.5.0"
        ],
        [
          "SA-2026-040",
          "ACI-318- und EN-1992-Nachweise: Stahlbetonstäbe bestanden, ohne dass ihre Torsion nachgewiesen wurde",
          "Hoch",
          "In 0.5.0 eingedämmt"
        ],
        [
          "SA-2026-041",
          "Stahlbetonstützen: das größte Moment wurde nur mit der größten Druckkraft nachgewiesen",
          "Hoch",
          "Behoben in 0.5.0"
        ],
        [
          "SA-2026-042",
          "Beim 2D-Kragarm mit einem Stab lag der Faktor bei maximalem Druck an der Spitze um 43 % zu hoch, bei maximalem Druck am Auflager um 37 % zu niedrig. Eine Druckkonzentration im Bereich der größten Querneigung |w′| der Knickform kann die Näherung mit der mittleren Stabkraft unsicher machen.",
          "Hoch",
          "Behoben in 0.5.0"
        ],
        [
          "SA-2026-043",
          "Harmonische Analyse: Die Korrektur der weggelassenen Moden verlor ihre Stellen, wenn eine Mode viel weicher war als die übrigen (79-fach bei 2,3 Hz in einem Beispiel)",
          "Hoch",
          "Behoben in 0.5.0"
        ],
        [
          "SA-2026-044",
          "2D-Plastischer Kollaps: Der Kollapsfaktor änderte sich mit Knotennummerierung, Stabrichtung und Einheiten (bis zum 4,6-Fachen bei derselben Struktur)",
          "Hoch",
          "In 0.5.0 nicht behoben: Der plastische Kollaps in 2D bleibt gesperrt, bis #758 geschlossen ist. Die Traglastberechnung ist in 0.5.0 enthalten."
        ],
        [
          "SA-2026-045",
          "3D-Plastischer Kollaps: Ein Stab ohne verwendbares plastisches Moment wurde behandelt, als würde er nie plastifizieren (6-fach zu hoch in einem Beispiel, und zertifiziert)",
          "Hoch",
          "Behoben in 0.5.0"
        ],
        [
          "SA-2026-046",
          "Harmonische Analyse: Wählte je Last zwischen Modalsuperposition und direkter Lösung, sodass Superposition und Reziprozität versagten (107 % an einem Knoten in einem Beispiel); stabileo.com und Engine-/WASM-Builds von main, vom 5. November 2026 bis zur Korrektur",
          "Hoch",
          "Behoben in 0.5.0"
        ],
        [
          "SA-2026-047",
          "Schalen: Ein Lastfall mit eingeprägter Auflagerverschiebung verlor seine Schalenspannungen, und Kombinationen und Umhüllende summierten nur die der anderen Lastfälle (möglicherweise unsicher, ohne Warnung); 0.2.0 bis 0.4.0",
          "Hoch",
          "Behoben in 0.5.0"
        ],
        [
          "SA-2026-048",
          "CIRSOC-301-Stahl: Cb übersah einen Vorzeichenwechsel an den Enden einer angegebenen nicht ausgesteiften Länge, die kürzer als der Stab ist (ein U-Profil mit doppelter Krümmung erhielt Cb = 2,55 statt 1, die Biegedrillknick-Tragfähigkeit wurde überschätzt); 0.2.0 bis 0.5.0, die Desktop-Alphas und stabileo.com bis zum 8. November 2026",
          "Hoch",
          "Behoben nach 0.5.0; auf stabileo.com seit dem 8. November 2026"
        ],
        [
          "SA-2026-049",
          "Auflager mit positiver Feder und starrer Bindung am selben Freiheitsgrad: In 3D hob die Feder die Bindung auf und änderte die Randbedingung; Engine-Code in 0.2.0 bis 0.5.0",
          "Hoch",
          "Behoben nach 0.5.0; auf stabileo.com seit dem 9. November 2026"
        ],
        [
          "SA-2026-050",
          "Knicken konnte eine fehlgeschlagene Schlankheitsberechnung in null umwandeln, und Lastfallkombinationen konnten nicht endliche Werte in einem erfolgreichen Ergebnis liefern",
          "Mittel",
          "Behoben nach 0.5.0; auf stabileo.com seit dem 9. November 2026"
        ],
        [
          "SA-2026-051",
          "3D-Wanderlasten: Hüllkurven übersahen innere Schnittgrößenextrema und verloren die axiale Komponente des Achsgewichts bei geneigten Stäben, wodurch die Beanspruchung ohne Warnung unterschätzt werden konnte; 0.2.0 bis 0.5.0 und desktop-v0.1.0-alpha.1 bis alpha.3",
          "Hoch",
          "Behoben nach 0.5.0; auf stabileo.com seit dem 9. November 2026"
        ],
        [
          "SA-2026-052",
          "2D- und 3D-Wanderlasten im Rechenkern: Normalkrafthüllkurven mit ständigen axialen Teilstreckenlasten übersahen Extrema an Lastabschnittsgrenzen zwischen Auswertestellen, wodurch die Beanspruchung ohne Warnung unterschätzt werden konnte; keine Grenze veröffentlichter Versionen wird behauptet",
          "Hoch",
          "Behoben nach 0.5.0; auf stabileo.com seit dem 9. November 2026"
        ],
        [
          "SA-2026-053",
          "2D- und 3D-Wanderlasten: Punktlasten an Stabenden nahmen Kräfte außerhalb des Stabs in die Hüllkurven auf, erzeugten dadurch falsche Normal- und Querkraftextrema und überschätzten die Beanspruchung; keine Grenze veröffentlichter Versionen wird behauptet",
          "Niedrig",
          "Behoben nach 0.5.0; auf stabileo.com seit dem 9. November 2026"
        ],
        [
          "SA-2026-054",
          "Die lineare Analyse konnte bei nicht auflösbarer Steifigkeit oder von PCG übersehenen Lastkomponenten ohne Warnung ungenaue Ergebnisse liefern",
          "Hoch",
          "Entwurf: Korrektur noch nicht zusammengeführt oder veröffentlicht"
        ],
        ["SA-2026-055", "P-Delta in 2D und 3D konnte Vergrößerungen unterschätzen und Stabilität melden, wenn die Normalkraft unter Strecken- oder Einzellasten entlang eines Rahmenstabs variierte", "Hoch", "Entwurf: Korrektur noch nicht zusammengeführt oder veröffentlicht"],
        [
          "SA-2026-056",
          "3D-Modelle mit Rahmen, Schalen und Zwangsbedingungen: harmonische und erzwungene Zeitverlaufsanalysen liefern bei gleichwertigen Beschreibungen unterschiedliche Ergebnisse; der Umfang über das gespeicherte Modell hinaus ist nicht geklärt",
          "Hoch",
          "Entwurf: ungelöst; keine Korrektur integriert oder veröffentlicht"
        ],
        [
          "SA-2026-057",
          "Die Anzeige plastischer Zertifikate konnte Faktoren außerhalb des zertifizierten Intervalls als innerhalb einstufen; die exakte Mechanismenermittlung verwarf Ressourcenablehnungen in Builds von PR #1888 vor der Korrektur",
          "Mittel",
          "Entwurf: Korrektur noch nicht zusammengeführt oder veröffentlicht"
        ],
        [
          "SA-2026-058",
          "Große harmonische 2D/3D-Modelle mit mehr als 3000 unabhängigen freien Freiheitsgraden konnten außerhalb von q ≤ 1/16 ungenaue Antworten ausgelassener Moden bei Frequenzen außerhalb der Abschneidewarnung behalten (gemessener komplexer Fehler der Zielantwort: 8,079 %)",
          "Hoch",
          "In PR #1922 behoben, Veröffentlichung ausstehend"
        ],
        [
          "SA-2026-059",
          "Erweiterte Webanalysen konnten Seilen ohne Warnung Drucktragfähigkeit zuweisen (P-Delta-Reproduktion: −4,599884347090908 kN); Beanspruchungen aus erweiterten Analysen, direkter Analyse und Lehrassistenten für Seilmodelle prüfen",
          "Hoch",
          "In PR #1921 behoben, Veröffentlichung ausstehend"
        ],
        ["SA-2026-060", "Die Bauphasenanalyse konnte reale Drehungen nach Einheitenwechseln oder an freigegebenen Enden mit Auflagerfedern ohne Warnung versteifen; Bauphasenmodelle mit Freigaben erneut prüfen", "Hoch", "Entwurf: lokale Korrektur wartet auf Prüfung und Veröffentlichung"],
        [
          "SA-2026-061",
          "Bogenlängen- und Verschiebungssteuerung ließen Reaktionen weg und verwendeten unskalierte Stablasten; auch fehlende Ergebnisse bei 2D/3D-Zwangsbedingungen, Guyan, Bauphasen und Zeitverläufen prüfen. Betroffene Ergebnisse neu berechnen oder unabhängig prüfen; 0.2.0–0.5.0 und spätere betroffene main-Builds.",
          "Hoch",
          "Behoben in PR #1952, Veröffentlichung ausstehend"
        ],
        ["SA-2026-062", "Die rohe plastische 3D-Analyse konnte beim Scheitern des elastischen Anfangszustands ohne Warnung null melden; ältere zertifizierte Versionen behielten diesen Faktor. Main liefert bereits eine positive zertifizierte Schranke mit Warnung; PR #1943 gibt die anfängliche Ablehnung weiter", "Hoch", "Entwurf: lokale Korrektur wartet auf Prüfung und Veröffentlichung"],
        ["SA-2026-063", "Bauphasen- und nichtlineare Analysen mit Zwangsbedingungen verloren vorgegebene Masterbewegungen; Seil- und Zeitverlaufsanalysen lehnen nicht unterstützte Auflagerbewegungen nun ab. Bestehende allgemeine Dynamikwarnungen benannten diese Auslassung nicht", "Hoch", "In PR #2009 behoben, Veröffentlichung ausstehend"],
        ["SA-2026-064", "Cb für Stahl konnte aus einer anderen Kombination oder einem kurzen Abschnitt ohne bekannte Halterungspositionen stammen (#1316, #2088). CIRSOC-301-Nachweise erneut ausführen und Biegetragfähigkeit, Interaktionsausnutzung und maßgebende Kombinationen prüfen. Bei unbekannten Halterungspositionen nahm der Nachweis einen mittig liegenden Abschnitt an und konnte den tatsächlichen ungestützten Abschnitt übergehen. Bis die Halterungspositionen und der Momentenverlauf in diesem Abschnitt für dieselbe Kombination bekannt sind, Cb = 1 verwenden.", "Hoch", "Behoben in 0.6.1"],
        ["SA-2026-065", "Schneeverwehungen an Dachstufen konnten auf geneigten aufnehmenden Dachflächen fehlen (#2082). CIRSOC-104-Schneelasten neu erzeugen und betroffene Analysen und Nachweise wiederholen.", "Hoch", "Behoben in 0.6.1"],
        ["SA-2026-066", "Cm für Beton konnte trotz Querlast zwischen den Auflagern durch Endmomente reduziert werden (#2089). Schlanke Stützen und Wände, vergrößerte Momente und Bewehrung erneut prüfen.", "Hoch", "Behoben in 0.6.1"],
        ["SA-2026-067", "Eine Grundrissdrehung konnte erzeugte Schneelasten ändern (#2093). Lasten mit der tatsächlichen Dachgeometrie neu erzeugen und Analysen und Nachweise wiederholen; Zurückdrehen repariert alte Ergebnisse nicht.", "Hoch", "Behoben in 0.6.1"],
        ["SA-2026-068", "Der Torsionsnachweis konnte mit unzureichenden bemessenen Bügeln bestehen (#2141). Betonnachweise erneut ausführen und tatsächliche Querbewehrungstragfähigkeit, Bügelabstände und Torsionsversagen prüfen. Ungeprüfte Längsbewehrung bedeutet keinen bestandenen Bewehrungskorb.", "Hoch", "Behoben in 0.6.1"],
        ["SA-2026-069", "Die Torsionsquerschnittsgrenze ließ die gleichzeitige sekundäre Querkraft aus (#2142). Betonbemessungen erneut ausführen und Querschnittsversagen sowie fehlende Bügel prüfen; zusätzliche Bügel beheben eine überschrittene Querschnittsgrenze nicht.", "Hoch", "Behoben in 0.6.2"],
        ["SA-2026-070", "Innere Stabdurchbiegung und Rotation ließen Stablasten aus (#2143). Verformte Linien, Lernanzeigen und Gebrauchstauglichkeitsprüfungen für Stahl und Beton prüfen, einschließlich voller und partieller Trapezlasten. Belastete Stäbe ohne ausreichendes EI werden nun ausdrücklich abgelehnt.", "Hoch", "Behoben in 0.6.2"],
        ["SA-2026-071", "Bauteilnachweise konnten mit unvollständigen gleichzeitigen Beanspruchungen bestehen (#2096). Beton- und Stahlbemessungen erneut ausführen und Kombinationen, Bauteile, Stationen sowie Zertifikate prüfen.", "Hoch", "Behoben in 0.6.2"],
        ["SA-2026-072", "Eine ungleiche Unterteilung der Dachränder konnte den First verschieben und erzeugte Schneelasten ändern (#2144). Schneelasten neu erzeugen und Analysen, Kombinationen und Nachweise wiederholen. Erneutes Lösen gespeicherter Lasten allein korrigiert sie nicht.", "Hoch", "Behoben in 0.6.2"],
        ["SA-2026-073", "Stäbe über den First erhielten gleichmäßigen Druck und verloren das physikalische Lastmoment. Lasten werden jetzt am geometrischen First geteilt. Alle betroffenen erzeugten Flächenlasten neu erzeugen und Analysen, Kombinationen und Nachweise wiederholen. Erneutes Lösen gespeicherter Lasten allein korrigiert sie nicht. (#2176).", "Hoch", "Behoben in 0.6.2"],
        ["SA-2026-074", "Die Unterteilung eines geneigten Sparrens konnte ein explizites Dachfeld als Geschossdecke einstufen und seine Traufschneelast ohne Warnung entfernen. Die Einstufung verwendet jetzt die physischen Feldgrundrisse. Alle betroffenen erzeugten Flächenlasten neu erzeugen und Analysen, Kombinationen und Nachweise wiederholen. Erneutes Lösen gespeicherter Lasten allein korrigiert sie nicht. (#2172). Ein ungeteilter geneigter Sparren über einem separaten tieferen Feld konnte dieses ebenfalls als Dach einstufen, Dach- und Geschossflächenlasten ändern und im Breitenmodus ohne Warnung Schnee hinzufügen.", "Hoch", "Behoben in 0.6.2"],
        ["SA-2026-075", "Die Nachweise für sekundäre Querkraft und Torsion nach CIRSOC 201-2005 und 2025 konnten Bügelschenkel und Querschnittsbreite der Hauptrichtung ansetzen. Dadurch konnten Balken und Stützen mit unzureichender Bügelbewehrung in der Sekundärrichtung den Nachweis ohne Warnung bestehen (#2171). Führen Sie nach dem Update die Stahlbetonbemessung erneut durch und beachten Sie den Hinweis zur Neuberechnung des gespeicherten Projekts.", "Hoch", "Behoben in 0.6.2"],
        ["SA-2026-076", "Eine offene Wand konnte das Gebäude als offen einstufen und den Innendruck entfallen lassen (#2203). Alle Wand- und Dachöffnungen prüfen, neu einstufen, W und Wa neu erzeugen und Analysen, Kombinationen und Nachweise wiederholen. Erneutes Lösen gespeicherter Lasten allein korrigiert sie nicht.", "Hoch", "Behoben in 0.6.2"],
        ["SA-2026-077", "Windlasten an Wänden ließen Fundamentkräfte aus und änderten sich bei Unterteilung (#2204). Alle Wand- und Dachöffnungen prüfen, neu einstufen, W und Wa neu erzeugen und Analysen, Kombinationen und Nachweise wiederholen. Erneutes Lösen gespeicherter Lasten allein korrigiert sie nicht.", "Hoch", "Behoben in 0.6.2"],
        ["SA-2026-078", "Dachdruckzonen und ihre ersten Momente hingen von der Unterteilung ab (#2205). Alle Wand- und Dachöffnungen prüfen, neu einstufen, W und Wa neu erzeugen und Analysen, Kombinationen und Nachweise wiederholen. Erneutes Lösen gespeicherter Lasten allein korrigiert sie nicht.", "Hoch", "Behoben in 0.6.2"],
        ["SA-2026-079", "Bei teilweiser Schalenabdeckung konnten Eigen- und Nutzlastanteile verloren gehen oder an falschen Stellen wirken. Erzeugen Sie die betroffenen Flächenlasten im Panelmodus neu und wiederholen Sie Berechnung und Bemessung. (#2199, #2200)", "Hoch", "Behoben in 0.6.2"],
        ["SA-2026-080", "Lastbereiche mit erforderlichen exzentrischen Stablasten werden abgelehnt. Prüfen Sie die Flächenlastdefinition vor der Berechnung. Ein Lastbereich, der ein ganzes Feld abdeckt, verwendet die üblichen Feldreaktionen. (#2201)", "Hoch", "Behoben in 0.6.2"],
        ["SA-2026-082", "Begleitkombinationen verwendeten ohne Warnung neigungsreduzierten Schnee statt Flachdach-Stablasten. Alte Erdbebenspezifikationen können zudem physischen Schnee und Flachdachschnee vermischen. Schneelasten neu erzeugen. Vor Neubildung der Kombinationen den Schneeanteil am Erdbebengewicht berichtigen und betroffene Erdbebenlastfälle neu erzeugen. Kombinationen neu erzeugen, danach Analysen und Nachweise wiederholen. (#2211).", "Hoch", "Behoben in 0.6.2"],
        ["SA-2026-083", "SA-2026-083: Die automatische Lasterzeugung nach CIRSOC 101 sperrt konzentrierte Nutzlasten und Dacheinwirkungen, deren maßgebende Laststellungen nicht ausgewertet werden (§4.4). Zuvor erzeugte Flächenlasten können maßgebende Einwirkungen auslassen. Betroffene Modelle prüfen und konzentrierte Einwirkungen vor erneuter Analyse und Bemessung manuell nachweisen. (#2207).", "Hoch", "Behoben in 0.6.2"],
        ["SA-2026-084", "Das Unterteilen einer stirnseitig belasteten Kehlnaht konnte die Abminderung ihrer wirksamen Länge aufheben (#2243). Wiederholen Sie die Nachweise betroffener Nahtgruppen.", "—", "Behoben in 0.6.2"],
        ["SA-2026-085", "Bei einer kurzen Kehlnaht konnte ein zu großes wirksames Schenkelmaß angesetzt werden (#2244). Wiederholen Sie die Nachweise betroffener Nahtgruppen.", "—", "Behoben in 0.6.2"],
        ["SA-2026-086", "Automatisch erzeugte statische Erdbebenlasten konnten falsche Geschosskräfte und Stabschnittgrößen liefern. Erzeugen Sie die betroffenen Lasten neu und wiederholen Sie die Berechnungen und Nachweise. Lasten mit einer Version mit #2316 neu erzeugen. Bei betroffenen Versionen Geschosskräfte, Angriffshöhen und Kippmomente vor Verwendung der Schnittgrößen unabhängig prüfen.", "Hoch", "In #2316 behoben, Veröffentlichung ausstehend"],
        ["SA-2026-087", "Die modale Erdbebenlasterzeugung konnte falsche Stabschnittgrößen liefern. Erzeugen Sie die Lasten mit dem statischen Verfahren neu, soweit es anwendbar ist, oder warten Sie auf die Lösung von #2319.", "Hoch", "Generierung in #2316 gesperrt, Veröffentlichung ausstehend"],
        ["SA-2026-088", "ABS- und SRSS-Stabdiagramme enthalten die Extrema der kombinierten Funktion zwischen Lastgrenzen. Kombinationen, Diagramme und abhängige Nachweise erneut ausführen (#2273).", "—", "Behoben in 0.6.2"],
        ["SA-2026-089", "Ein 3D-Lager vom Typ rollerZ oder custom3d ohne explizite Bindungen oder ein unbekannter Lagertyp wurde ohne Warnung als vollständig eingespannt berechnet. Prüfen Sie die vorgesehenen Lagerbedingungen und wiederholen Sie Analyse, Kombinationen und Bemessung. (#2276).", "Hoch", "Behoben in 0.6.2"],
        ["SA-2026-090", "Geschossfläche und Erdbebengewicht im Breitenmodus konnten von den erzeugten Stablasten abweichen, da Knotenausdehnungen verwendet oder geschlossene Flächen verlangt wurden. Nun gelten die Lasteinzugsflächen der belasteten Stäbe. Schwerkraftlastpläne, Erdbebengewichte und Erdbebenlasten neu erzeugen, dann abhängige Analysen, Kombinationen und Nachweise wiederholen. Erneutes Lösen gespeicherter Lasten korrigiert die Erdbebeneinwirkungen nicht (#2269). (#2210)", "—", "Behoben in 0.6.2"],
        ["SA-2026-091", "Querkraft-, Torsions- und Erdbebenbügelnachweise für Stahlbeton konnten ohne ausreichende Bewehrungsgrundlage bestehen. Wiederholen Sie zertifizierte Bemessungen und prüfen Sie die maßgebenden Schnitte, Bewehrungspläne und Berichte.", "Hoch", "In #2338 abgesichert, Veröffentlichung ausstehend"],
        ["SA-2026-092", "Die detaillierte Querschnittsauswertung konnte die Gesamtschub- und von-Mises-Spannung unterschätzen und ein Bestehen melden. Berechnen Sie betroffene Spannungen neu und prüfen Sie Diagramme, Nachweise und Berichte.", "Hoch", "Kombinierter Fall in #2372 gesperrt, Schnitte in #2382 korrigiert, Veröffentlichung ausstehend"],
        ["SA-2026-093", "Wanderlasten in ebenen Rahmen konnten Normalkraftsprünge an konzentrierten Achslasten verwischen. Berechnen Sie betroffene Einhüllende und Normalkraft-Einflusslinien neu und prüfen Sie die darauf gestützten Berichte.", "Hoch", "Behoben in #2381, Veröffentlichung ausstehend"],
        ["SA-2026-094", "Die 2D-Freikörperansicht konnte globale Stabendmomente mit falschem Vorzeichen anzeigen. Die Berechnungsergebnisse waren davon unberührt. Prüfen Sie die Stäbe erneut, erstellen Sie betroffene Berichte neu und prüfen Sie diese.", "Mittel", "Behoben in #2364, Veröffentlichung ausstehend"],
        ["SA-2026-095", "Gespeicherte 2D-Projekte mit Eigengewichtsregeln mit Vorzeichen oder begrenztem Geltungsbereich konnten ohne Warnung falsche Auflagerreaktionen liefern. Beim Öffnen betroffener Projekte erscheint ein Hinweis zur Neuberechnung. Berechnen Sie die Ergebnisse neu und erstellen und prüfen Sie die betroffenen Berichte erneut.", "Hoch", "Behoben in #2364, Veröffentlichung ausstehend"],
        ["SA-2026-096", "Die statische Erdbebenlasterzeugung konnte Aussteifungs- oder Netzknoten als Geschosse zählen und die Trägheitslast geneigter Dachstäbe an deren Enden ansetzen. Prüfen Sie die Geschosshöhen und die Belastung der Dachstäbe. Erzeugen Sie die Lastfälle vor der erneuten Berechnung und Bemessung neu.", "Hoch", "Behoben in 0.6.3"],
        ["SA-2026-097", "Beim Arbeitsmappenimport konnten Modelldaten verloren gehen und beim 2D-Export konnte eine Drehfeder als Wegfeder beschriftet werden. Vergleichen Sie das importierte Modell mit der Originaldatei, korrigieren Sie diese und importieren Sie sie erneut. Prüfen Sie Auflager und Lasten und wiederholen Sie die betroffenen Berechnungen und Exporte.", "Hoch", "Behoben in 0.6.3"],
        ["SA-2026-098", "Stahlbetonnachweise konnten zu große Bügelabstände zulassen oder am Schnitt fehlende Bewehrung anrechnen. Stützenpläne konnten falsche Stabdurchmesser ausweisen. Wiederholen Sie die Nachweise mit der vorhandenen Bewehrung und gleichzeitig wirkenden Schnittgrößen. Prüfen Sie betroffene Pläne, Stahllisten und Berichte. Prüfen Sie jede anwendbare aktive Kombination mit den gleichzeitig wirkenden Schnittgrößen und bestimmen Sie erst danach die maßgebende Kombination.", "Hoch", "Behoben in 0.6.3"],
        ["SA-2026-099", "Die Schwerkraftlasterzeugung konnte Flächen auf Schalen und Trägern doppelt belasten oder die Zuordnung zu tragenden Stäben nach Drehung oder Unterteilung ändern. Bei der Übertragung von Schneeverwehungslasten an Dachversätzen konnten Kraft und Moment verloren gehen. Erzeugen Sie die Lasten neu und verwenden Sie bei einer Sperre unabhängig geprüfte Lastfälle.", "Hoch", "In 0.6.3 durch Sperren eingedämmt"],
        ["SA-2026-100", "Auflagermomente, Freikörperdarstellungen und Einzellastlisten konnten falsche Vorzeichen oder Achsen anzeigen. Prüfen Sie die Werte anhand des Gleichgewichts und der Lastrichtungen. Prüfen Sie die betroffenen Ergebnisse und erstellen Sie die Berichte neu.", "Mittel", "Nächste Version (0.6.4)"],
        ["SA-2026-101", "PRO konnte mit fehlenden Platten, Netzen aus unvollständigen Eingaben oder unverbundenen Wand-Decken-Anschlüssen rechnen. Vergleichen Sie das Netz mit der vorgesehenen Geometrie, korrigieren Sie betroffene Platten und Anschlüsse und wiederholen Sie Berechnung und Nachweise.", "Hoch", "Nächste Version (0.6.4)"],
        ["SA-2026-102", "Diagramme konnten falsche Spitzen- oder Schnittgrößenwerte nahe Einzellasten zeigen. Umgekehrt orientierte Stababschnitte konnten die Bemessungsseiten im Stahlbeton vertauschen. Prüfen Sie maßgebende Schnittgrößen, Bewehrungsseiten und Momentenverlaufswerte im Stahlbau und wiederholen Sie die betroffenen Berechnungen und Nachweise.", "Hoch", "Nächste Version (0.6.4)"],
        ["SA-2026-103", "Torsions- und Querkraftnachweise im Stahlbeton konnten zu geringe Querbewehrung zulassen oder ungeprüfte Umfangs- oder Zugbewehrung anrechnen. Wiederholen Sie die Nachweise mit der tatsächlich vorhandenen Bewehrung und den gleichzeitig wirkenden Schnittgrößen und prüfen Sie die Berichte. Prüfen Sie jede anwendbare aktive Kombination mit den gleichzeitig wirkenden Schnittgrößen und bestimmen Sie erst danach die maßgebende Kombination.", "Hoch", "Nächste Version (0.6.4)"],
        ["SA-2026-104", "Das Umkehren von Stäben konnte Streckenlasten umlenken. Die Berechnung konnte ältere ebene Einzelmomente auslassen. Prüfen Sie Lastrichtungen, Endordinaten und gespeicherte Momentenfelder. Korrigieren Sie die Lasten und wiederholen Sie die betroffenen Berechnungen und Nachweise.", "Hoch", "Nächste Version (0.6.4)"],
        ["SA-2026-105", "Beim Nullsetzen eines wiederhergestellten ebenen Einzelmoments konnte das alte Moment weiterwirken. Prüfen Sie die vorgesehenen Momente, geben Sie sie erneut ein und wiederholen Sie die betroffenen Berechnungen und Nachweise.", "Hoch", "Nächste Version nach 0.6.3"],
        ["SA-2026-106", "Bei der Neuvernetzung konnte der Ergänzungsbogen eines gekrümmten Plattenrands verwendet werden. Vergleichen Sie das Netz mit dem vorgegebenen Bogen, erstellen Sie die betroffenen Netze neu und wiederholen Sie die Berechnung und die Nachweise.", "Hoch", "Nächste Version nach 0.6.3 (Eindämmung)"],
        ["SA-2026-107", "Bei der Neuvernetzung konnten Änderungen am Schalenversatz und an der Krümmung verloren gehen. Prüfen Sie die vorgesehenen Schaleneigenschaften, stellen Sie sie wieder her und wiederholen Sie die Berechnung und die Nachweise.", "Hoch", "Nächste Version nach 0.6.3 (Eindämmung)"],
        ["SA-2026-108", "Bei der Projektion auf die XZ- oder YZ-Ebene konnte die zur Berechnungsebene senkrechte Komponente einer Knotenkraft ohne Warnung entfallen. Prüfen Sie die Knotenkräfte in jedem Lastfall und wiederholen Sie die betroffenen Berechnungen und Nachweise mit dem räumlichen Modell.", "Hoch", "Nächste Version nach 0.6.4"],
        ["SA-2026-109", "Unbekannte Auflagerbezeichnungen in einer ebenen DXF-Zeichnung konnten ohne Warnung als gelenkige Auflager importiert werden. Vergleichen Sie die importierten Auflager mit der Originalzeichnung, korrigieren Sie Abweichungen und wiederholen Sie die betroffenen Berechnungen.", "Hoch", "Nächste Version nach 0.6.4"],
        ["SA-2026-110", "Die Webanwendung konnte eine Feder mit nicht endlicher Steifigkeit oder einen Lastfall in einer Kombination ohne Warnung auslassen. Prüfen Sie die Federsteifigkeiten, die Lastfallnamen und die resultierenden Faktoren. Berechnen Sie die betroffenen Fälle und Kombinationen erneut.", "Hoch", "Nächste Version nach 0.6.4"],
        ["SA-2026-111", "Die automatische Erzeugung von Schwerelasten für Deckenfelder konnte dieselbe Deckenlast doppelt ansetzen. Prüfen Sie überlappende Schalen und angeschlossene Trägerfelder, erzeugen Sie betroffene gespeicherte Schwerelastpläne neu und wiederholen Sie die betroffenen Berechnungen.", "Hoch", "Nächste Version nach 0.6.4"],
        ["SA-2026-112", "Die 3D-Berechnung im Basic-Modus konnte alle Schalenelemente ohne Warnung auslassen. Berechnen Sie die betroffenen Lastfälle und Lastkombinationen in PRO 3D mit dem vollständigen Schalennetz erneut und wiederholen Sie die darauf beruhenden Bemessungsnachweise.", "Hoch", "Nächste Version nach 0.6.4"],
        ["SA-2026-113", "Die native Rust-API konnte übergebene lineare Ergebnisse für einen Lastfall zertifizieren, den der Solver ablehnte. Wiederholen Sie die betroffenen Berechnungen und Zertifizierungen, einschließlich der davon abhängigen Lastkombinationen und Einhüllenden.", "Mittel", "Nächste Version nach 0.6.4"],
        ["SA-2026-114", "Gespeicherte Kombinationsregeln konnten Faktoren ohne Warnung der falschen Lastgruppe zuordnen. Stellen Sie die vorgesehenen Gruppen wieder her, erzeugen Sie betroffene Lastkombinationen und zusammengesetzte Lastfälle neu und wiederholen Sie die zugehörigen Berechnungen und Einhüllenden.", "Hoch", "Nächste Version nach 0.6.4"],
        ["SA-2026-115", "Bei der Erzeugung von Schwerelasten für Deckenfelder konnte derselbe Deckenbereich über mehrere tragende Elemente belastet werden. Erzeugen Sie betroffene Lastpläne neu, klären Sie Konflikte bei Lasten oder Geometrie und wiederholen Sie die betroffenen Berechnungen.", "Hoch", "Nächste Version nach 0.6.4"],
        ["SA-2026-116", "Nichtlineare Löser konnten einen fehlerhaften Bogenlängenpfad akzeptieren oder die Tangentialkraft an einem geneigten Rollenlager auslassen. Wiederholen Sie betroffene ebene nichtlineare und räumliche korotationale Berechnungen, auch für gekrümmte Stäbe mit versetztem Schubmittelpunkt.", "Hoch", "Nächste Version nach 0.6.4"],
        ["SA-2026-117", "Eine negative oder als null gespeicherte Schalendichte konnte das Eigengewicht umkehren oder entfallen lassen. Stellen Sie die vorgesehenen Dichten wieder her und wiederholen Sie die betroffenen statischen Lastfälle, Kombinationen und Nachweise.", "Hoch", "Nächste Version nach 0.6.4"],
        ["SA-2026-118", "Bei einer ungültigen Gruppenzuordnung konnte das Eigengewicht der Gruppe entfallen. Korrigieren Sie die Zuordnung, berechnen Sie die betroffenen Lastfälle und Kombinationen neu und erstellen Sie deren Einhüllende erneut.", "Hoch", "Nächste Version nach 0.6.4"],
        ["SA-2026-119", "Eine fehlende Materialdichte konnte zu falschen Eigenfrequenzen führen. Stellen Sie die Dichte wieder her, erstellen Sie die Massenquelle neu und wiederholen Sie die betroffenen dynamischen Berechnungen.", "Hoch", "Nächste Version nach 0.6.4"],
        ["SA-2026-120", "Die automatische Lasterzeugung konnte Schwerelasten doppelt ansetzen, auf Felder oberhalb der Spannweitengrenze des automatischen Verfahrens übertragen oder Dach- und Deckenbereiche falsch zuordnen. Erzeugen Sie betroffene Schwerelast-, Schnee- und Windlastpläne neu, prüfen Sie die Lasten und wiederholen Sie die zugehörigen Berechnungen.", "Hoch", "Nächste Version nach 0.6.4"],
        ["SA-2026-121", "Bei ebenen nichtlinearen Berechnungen konnten Stablasten zu falschen Ergebnissen führen. Wiederholen Sie die betroffenen Berechnungen, einschließlich der Berechnungen für die Anfangszustände einer Fortsetzung, und prüfen Sie Verschiebungen, Auflagerreaktionen und Stabendkräfte.", "Mittel", "Nächste Version nach 0.6.4"],
        ["SA-2026-122", "Erzeugte Lastkombinationen konnten erforderliche Varianten oder manuell angesetzte Dachnutzlasten auslassen, eine falsche Schneelastbasis verwenden oder veraltete Windlastfälle enthalten. Prüfen Sie die Lasten, Regelfaktoren und die Zuordnung zu den Einhüllenden. Entfernen Sie nachweislich veraltete leere Lastfälle aus dem Modell, auch wenn sie bereits in Version 0.6.4 leer waren. Erzeugen Sie die Kombinationen neu und prüfen Sie, dass sie diese Lastfall-IDs ausschließen, bevor Sie die betroffenen Berechnungen wiederholen.", "Hoch", "Nächste Version nach 0.6.4"],
        ["SA-2026-123", "Die automatische Erzeugung von Schwerelasten konnte Lasten unter Deckenfeldern mit zu geringer lichter Höhe beibehalten oder bei unbestimmter Überdeckung Lasten zuweisen. Erzeugen Sie die betroffenen Schwerelasten, Dachwindlasten und Schneelasten neu, prüfen Sie die Zuordnung und wiederholen Sie die zugehörigen Berechnungen.", "Hoch", "Nächste Version nach 0.6.4"],
        ["SA-2026-124", "Bei gezielt zugewiesenem Eigengewicht konnten fehlende Ziele übergangen oder das Gewicht eines ausgewählten Stabs nur einem Segment zugewiesen werden. Korrigieren Sie die Auswahl, prüfen Sie das angesetzte Gewicht und wiederholen Sie die betroffenen Berechnungen und die Antwortberechnungen im Kurs zur ebenen Dynamik mit unterteilten Stäben.", "Hoch", "Nächste Version nach 0.6.4"],
        ["SA-2026-125", "Native und WASM-Berichte zur Kinematik konnten eine gemeinsame starre Lagerbindung doppelt zählen. Prüfen Sie den Grad der statischen Unbestimmtheit, die Einstufung und die Diagnose erneut und aktualisieren Sie die betroffenen Berichte.", "Mittel", "Nächste Version nach 0.6.4"],
        ["SA-2026-126", "Wiederholte Terme konnten maßgebende Lastanordnungen auslassen oder eine Variante ohne Schnee erzeugen. Prüfen Sie die Regeln, erzeugen Sie die betroffenen Kombinationen und zusammengesetzten Lastfälle neu und wiederholen Sie die Berechnungen, Einhüllenden und Bemessungsnachweise.", "Hoch", "Nächste Version nach 0.6.4"],
        ["SA-2026-127", "Deckenplatten konnten bei unvollständiger Netzverbindung am Anschluss keine Last auf Wände übertragen. Vernetzen Sie beide Flächen mit gemeinsamen Netzkanten über die gesamte vorgesehene Anschlusslänge, prüfen Sie den Lastabtrag und wiederholen Sie die betroffenen räumlichen Berechnungen, Einhüllenden und Bemessungsnachweise.", "Hoch", "Nächste Version nach 0.6.4"],
        ["SA-2026-128", "Bei der Umrechnung konnten axiale Streckenlasten mit Vorzeichenwechsel an ebenen Stäben oder räumlichen Fachwerkstäben entfallen. Prüfen Sie die Streckenlasten und ihre äquivalenten Endkräfte und wiederholen Sie die betroffenen Berechnungen, Einhüllenden und Bemessungsnachweise.", "Mittel", "Nächste Version nach 0.6.4"],
        ["SA-2026-129", "Wanderlastumhüllende konnten Quer- oder Normalkräfte falsch angeben. In gespeicherten Fahrzeugpositionslastfällen konnten Normalkraftsprünge in räumlichen Fachwerken fehlen. Liegen Achse und ständige Einzellast exakt an derselben Stelle, ergibt sich ein einziger Querkraftsprung aus beiden Lasten. Die Querkraft zwischen den Lasten hat einseitige Grenzwerte, wenn sich die Achse der Einzellast nähert oder sie passiert. Prüfen Sie beide Grenzwerte mit der Achse unmittelbar vor und unmittelbar hinter der Einzellast. Berechnen Sie die betroffenen Umhüllenden neu, erzeugen Sie die gespeicherten Lastfälle erneut und wiederholen Sie die darauf aufbauenden Berechnungen und Bemessungsnachweise.", "Hoch", "Nächste Version nach 0.6.4"],
        ["SA-2026-130", "Die ebene elastische Berechnung konnte für einen Mechanismus ohne Warnung ausschließlich Nullverschiebungen ausgeben. Prüfen Sie Biegegelenke und Lagerungen, beseitigen Sie unbeabsichtigte Mechanismen und wiederholen Sie die betroffenen Berechnungen und Bemessungsnachweise.", "Hoch", "Nächste Version nach 0.6.4"],
        ["SA-2026-131", "Die Berechnung konnte Eingaben zur Struktur, Zwangsbedingungen, Kombinationsverfahren, Bodenbewegungen oder Lasten einzelner Bauzustände ohne Warnung übergehen oder falsch auswerten. Korrigieren Sie die Eingaben und wiederholen Sie die betroffenen Berechnungen, Kombinationen und Bemessungsnachweise.", "Hoch", "Nächste Version nach 0.6.4"],
        ["SA-2026-132", "Beim Öffnen von Basic-Projekten ohne gespeicherte Zeichenebene konnte die Berechnung in der falschen Ebene erfolgen. Prüfen Sie die vorgesehene Ebene, die Lastrichtungen und die Lagerungen und wiederholen Sie die betroffenen Berechnungen, Kombinationen und Bemessungsnachweise.", "Hoch", "Nächste Version nach 0.6.4"],
        ["SA-2026-133", "Prüfen Sie die Bewehrung von Balken mit Normalkraft erneut, auch bei T- und L-Querschnitten. Unzureichende Duktilität konnte unentdeckt bleiben.", "Hoch", "Nächste Version nach 0.6.4"],
        ["SA-2026-134", "Die Spannungen an Ober- und Unterseite von Platten und Schalen wurden in der Ergebnistabelle, der Arbeitsmappe und der Farbdarstellung auf der jeweils anderen Seite angezeigt. Lesen Sie sie erneut ab.", "Hoch", "Nächste Version nach 0.6.4"],
        ["SA-2026-135", "Stabileo AI kehrte Streckenlasten um, die es auf von rechts nach links gezeichnete 2D-Stäbe setzte. Eine erneute Berechnung behebt das nicht: Prüfen und korrigieren Sie das Vorzeichen dieser Lasten und wiederholen Sie dann Berechnungen und Nachweise.", "Kritisch", "Nächste Version nach 0.6.4"],
        ["SA-2026-136", "In 2D-Projekten in Basic, die in der XZ- oder YZ-Ebene gezeichnet sind, fehlte ein Teil der Knotenlasten in der Berechnung oder wirkte in einer anderen Richtung. Berechnen Sie erneut, vergleichen Sie die Auflagerreaktionen mit den Lasten und wiederholen Sie Kombinationen und Nachweise.", "Kritisch", "Nächste Version nach 0.6.4"],
        ["SA-2026-137", "2D-Projekte in Basic in der XZ- oder YZ-Ebene und in 2D überführte 3D-Modelle konnten freie Knoten festhalten und Stäbe ohne Kräfte lassen. Berechnen Sie erneut; stammt das Modell aus 3D, überführen Sie es noch einmal in 2D. Wiederholen Sie dann Kombinationen und Nachweise.", "Kritisch", "Nächste Version nach 0.6.4"],
        ["SA-2026-138", "Rechteckige Hohlprofile und runde mit Naht wurden nach CIRSOC 301 nachgewiesen, obwohl CIRSOC 302 gilt: Tragfähigkeiten etwa 6 % zu hoch, beim Schub kann die Änderung größer sein. Führen Sie den Stahlnachweis erneut aus und prüfen Sie Stäbe, die nur knapp erfüllt waren.", "Hoch", "Nächste Version nach 0.6.4"],
        ["SA-2026-139", "In PRO wurde ein Winkelpaar, das im Stahlnachweis anstelle eines anderen Paars übernommen wurde, mit Fläche und Trägheitsmomenten eines vollen Rechtecks berechnet: Verschiebungen und Spannungen zu klein, Schnittgrößen in statisch unbestimmten Systemen falsch verteilt. Öffnen Sie das Projekt, berechnen Sie erneut und prüfen Sie die benachbarten Stäbe.", "Kritisch", "Nächste Version nach 0.6.4"],
        ["SA-2026-140", "Die Durchbiegung zwischen den Knoten eines Stabs mit Trägheitsfaktor oder mit einem auf ein anderes Material bezogenen Verbundquerschnitt wurde mit der vollen Trägheit gelesen und war zu klein. Die Schnittgrößen ändern sich nicht. Berechnen Sie erneut und prüfen Sie die Durchbiegungen.", "Hoch", "Nächste Version nach 0.6.4"],
        ["SA-2026-141", "Die Durchbiegung von Stäben mit starren Anschlusslängen wurde von Knoten zu Knoten gezeichnet: zu klein, wenn diese den Stab verlängern, zu groß, wenn sie ihn verkürzen. Berechnen Sie erneut und prüfen Sie die Durchbiegungen.", "Hoch", "Nächste Version nach 0.6.4"],
        ["SA-2026-142", "Ein 3D-Tragwerk mit Stabendgelenken und fehlendem Auflager, das sich als Ganzes drehen kann, konnte ohne Warnung berechnet werden. Jetzt wird es abgelehnt. Berechnen Sie erneut und ergänzen Sie bei Ablehnung das fehlende Auflager.", "Hoch", "Nächste Version nach 0.6.4"],
        ["SA-2026-143", "AISC-Doppelwinkel, Schubflächen sowie ebene Tragwerke und Fachwerke wurden aus STAAD.Pro-Dateien falsch gelesen, meist ohne Hinweis. Importieren Sie die Datei erneut: Eine neue Berechnung korrigiert das Projekt nicht.", "Hoch", "Nächste Version nach 0.6.4"],
        ["SA-2026-144", "Eine in PRO bei z = 0 gezeichnete Decke ohne Netz und Auflager konnte beim Wechsel zu Basic 3D und zurück aufgestellt und als Wand berechnet werden. Zeigt die 3D-Ansicht sie stehend, zeichnen Sie sie neu.", "Hoch", "Nächste Version nach 0.6.4"],
        ["SA-2026-145", "In 2D las die Farbkarte jeden Stab nur an seinen beiden Enden: Ein Einfeldträger unter Streckenlast erschien ohne Moment und mit zu kleinem σ/fy. Berechnung und Verläufe waren richtig. Öffnen Sie die Karte erneut und prüfen Sie Entscheidungen, die darauf beruhen.", "Hoch", "Nächste Version nach 0.6.4"],
        ["SA-2026-146", "Bei Winkeln, U- und T-Profilen, Profilpaaren und gedrehten Querschnitten konnten die Spannungstabelle, das Querschnittsfenster und die Spannungskarten einen falschen, fast immer zu kleinen Wert zeigen: bis zu siebenmal zu klein bei einem um 90° gedrehten Profil. Schnittgrößen und Nachweise waren richtig. Lesen Sie diese Spannungen erneut ab und prüfen Sie Entscheidungen, die darauf beruhen.", "Kritisch", "Nächste Version nach 0.6.4"],
        ["SA-2026-147", "Das Moment in der Ebene einer Betonwand fiel zu klein aus, je nach Zeichenrichtung und Netz: um 6 % bei einer vier Schalen langen Wand und um bis zu 39 % bei umgekehrter Zeichenrichtung. Die Momente der Stürze über den Öffnungen betrugen etwa die Hälfte der wirklichen. Beide stehen jetzt mit den Lasten im Gleichgewicht, unabhängig von der Zeichenrichtung. Bemessen Sie Ihre Wände neu: Sie können mehr Bewehrung brauchen. Ein Sturz mit nur einer Schale über die Höhe verlangt ein feineres Netz.", "Kritisch", "Nächste Version nach 0.6.4"],
        ["SA-2026-148", "Bemessen Sie die Stahlbetonstützen und -wände erneut. Nach NBR 6118 und IS 456 wurde eine zweiachsig gebogene Stütze mit einem rechteckigen Spannungsblock nachgewiesen, der nur bei konstanter Breite der Druckzone gilt. In einer Ecke ergab er zu viel Tragfähigkeit: nach NBR 6118 bis zu 12 % mehr Moment bis C50 und bis zu 29 % bei C70, nahe der größten Normalkraft noch mehr; nach IS 456 bis zu 3 %. Jetzt wird die Spannungslinie der jeweiligen Norm über die Druckzone integriert. Balken und Platten ändern sich nicht.", "Kritisch", "Nächste Version nach 0.6.4"],
        ["SA-2026-149", "Prüfen Sie jede runde, rohrförmige, L- oder T-förmige Betonstütze und jeden Balken mit umgekehrtem L-, Kasten-, Rund- oder I-Querschnitt erneut. Die Bewehrungstabellen bemaßen sie als das volle Rechteck um ihren Querschnitt. Eine runde Stütze erhielt 16 bis 25 % mehr Normalkraft- und 13 bis 75 % mehr Momententragfähigkeit, als sie hat; ein umgekehrter L-Balken wurde auf Querkraft mit der Breite seines Flansches nachgewiesen. Fundamente und Decken an runden Stützen hatten einen zu langen kritischen Rundschnitt. Die Tabellen bemessen jetzt rechteckige Stützen sowie Rechteck-, T- und umgekehrte L-Balken, die beiden letzten mit ihrem Steg; jedes andere Bauteil wird als nicht bemessen aufgeführt.", "Kritisch", "Nächste Version nach 0.6.4"],
        ["SA-2026-150", "Ein Träger, der an einer mit dem Deckenrand bündigen Stütze endet, bekam bis zum Doppelten der vorhandenen Verankerungslänge angerechnet: Bei einer 30 cm breiten Stütze und Stäben Ø20 ergab die Verankerung 73 %, richtig sind 161 %, und sie galt als nachgewiesen. Rechteckige Randstützen standen nicht an ihrem Platz, und die Schal-, Absteck- und Stützenpläne zeigten sie um eine Vierteldrehung verdreht. Berechnen und bemessen Sie neu und prüfen Sie die Trägerenden und die Fundamente an den Rändern. Bauen Sie nicht nach früher exportierten Plänen, ohne die Drehung jeder Stütze zu prüfen.", "Kritisch", "Nächste Version nach 0.6.4"],
        ["SA-2026-151", "Bemessen Sie die Tabellen nach TS 500 erneut. Ein Teil ihrer Regeln stammte aus ACI 318 und folgt jetzt dem Text von TS 500:2000. Die Durchstanzkraft von Decken an Rand- und Eckstützen mit Moment wurde 16 bis 35 % zu niedrig angesetzt. An den Enden von Rahmenbalken konnten die Bügel mehr als doppelt so weit auseinanderliegen, wie 8.1.6 erlaubt. Torsion zwischen 48 und 100 % des Rissmoments konnte ohne Bewehrung bleiben. Die Mindestdicke der Decken wurde nicht geprüft. Auch Stützen, Wände, mitwirkende Breiten, Verankerungen, Stöße und Durchbiegungen ändern sich, teils zu weniger Stahl.", "Kritisch", "Nächste Version nach 0.6.4"],
        ["SA-2026-152", "Betonbalken mit gedrehtem Querschnitt oder in PRO umgekehrte (I ↔ J) erhielten obere und untere Bewehrung vertauscht und galten als nachgewiesen. Bei Stahlträgern wurde der gehaltene Gurt vertauscht. Bemessen Sie sie neu.", "Kritisch", "Nächste Version nach 0.6.4"],
        ["SA-2026-153", "Das Umkehren eines Stabs in PRO (I ↔ J) verlegte seine Halterungen auf den anderen Gurt, drehte seinen Querschnitt andersherum und verschob bei Versätzen in Stabrichtung seine Teillasten. Prüfen Sie umgekehrte Stäbe von Hand.", "Hoch", "Nächste Version nach 0.6.4"],
        ["SA-2026-154", "Bemessen Sie die Balken der Bewehrungstabellen erneut. Die Längsstäbe, die Torsion rund um den Bügel verlangt, standen in der Feldtabelle und im Berechnungsbericht, fehlten aber in den Ansichten, den Schnitten, dem 3D-Modell, dem Schnittplan und der Biegeliste. Auch die oberen und unteren Stäbe enthielten den Anteil der Torsion nicht. Die Oberflächenbewehrung hoher Balken fehlte ebenso. Jetzt steht sie in allen Ausgaben, und der obere und untere Stahl trägt Biegung und Torsion zusammen. In einem Beispielgebäude mit sieben Geschossen nach CIRSOC 201 fehlte sie in 82 von 126 Feldern.", "Kritisch", "Nächste Version nach 0.6.4"],
        ["SA-2026-155", "Bemessen Sie die Tabellen nach ACI 318-19 erneut. Die Verankerungslänge der Stäbe mit Haken stammte aus der Ausgabe 2014, die CIRSOC 201 beibehält. In der Ausgabe 2019 wächst sie mit dem Durchmesser hoch 1,5 und um den Faktor 1,6, wo die Stäbe enger als sechs Durchmesser liegen. Bei eng liegenden Stäben ab 20 mm war die Länge zu kurz: 64 cm für einen 32-mm-Stab, der 89 cm braucht. In einem Beispielgebäude hielten 30 der 120 Balkenenden an Randstützen ACI nicht ein. Stäbe mit 32 mm nach CIRSOC 201-25 erhalten jetzt deren Größenbeiwert 1,15.", "Kritisch", "Nächste Version nach 0.6.4"],
        ["SA-2026-156", "In den Bewehrungsblättern gab eine Wind- oder Erdbebenkombination, deren Resultierende außerhalb des Fundaments liegt, weder Moment noch Querkraft und galt als erfüllt: Für 600 kN und 900 kN·m wurden 1,80 m vorgeschlagen, wo 3,50 m nötig sind. Berechnen Sie erneut und prüfen Sie die Gründung.", "Kritisch", "Nächste Version nach 0.6.4"],
        ["SA-2026-157", "In den Blättern nach CIRSOC 201 mit Erdbebenbemessung reichten die Diagonalstäbe der Koppelbalken das 1,25-Fache ihrer Verankerungslänge in jede Wand, INPRES-CIRSOC 103 Teil II verlangt das 1,50-Fache: Ein Stab Ø20 war an jedem Ende 18 cm zu kurz. Bemessen Sie diese Wände erneut und geben Sie ihre Pläne neu aus.", "Hoch", "Nächste Version nach 0.6.4"],
        ["SA-2026-158", "Nach CIRSOC 201 und ACI 318-19 erhielten Stahlbetonbalken mit Zug entlang ihrer Achse eine zu hohe Biegetragfähigkeit, weil die Zugkraft nicht durch φ geteilt wurde: 1,7 % zu viel bei einem Zug von 30 % dessen, was ihre Stäbe tragen, und 7,5 % bei 80 %. Berechnen und bemessen Sie diese Projekte erneut.", "Hoch", "Nächste Version nach 0.6.4"],
      ]
    },
    {
      "k": "table",
      "caption": "In jedem Sicherheitshinweis dokumentierte Fälle: der richtige Wert und der Wert, den Stabileo ausgab.",
      "head": [
        "Hinweis",
        "Fall",
        "Richtig",
        "Ausgegeben",
        "Einheit"
      ],
      "rows": [
        [
          "SA-2026-024",
          "Rahmen 6 × 4 m, 20 kN/m ständige Last auf dem Riegel, 15 kN Wind, 1.2D + 1.6W, nach einer Bearbeitung mit eingeschalteter Live-Berechnung: vertikale Auflagerreaktion des luvseitigen Fundaments",
          "65,61",
          "56,01",
          "kN"
        ],
        [
          "SA-2026-023",
          "Stütze 30×30 cm, 6 Ø20 (drei an der Unterseite), Nu = 100 kN: φMn mit gedrückter Seite mit drei Stäben",
          "78,57",
          "101,57",
          "kN·m"
        ],
        [
          "SA-2026-013",
          "Kragarm aus vier gekrümmten Schalen, 4 × 1 × 0,2 m, 10 kN am freien Ende: mx im Element an der Einspannstelle",
          "35,0",
          "0",
          "kN·m/m"
        ],
        [
          "SA-2026-014",
          "Räumlicher Rahmen mit 10 Stäben (frame3d-2), umnummeriert: plastischer Traglastfaktor",
          "176,47",
          "424,3",
          "—"
        ],
        [
          "SA-2026-015",
          "Abgespannter Mast 20 m, Abspannseil aus Stahl 1 cm², 5 kN an der Spitze: Seilkraft",
          "5,18",
          "4,34",
          "kN"
        ],
        [
          "SA-2026-011",
          "Balken mit Auflagern bei 0, 4 und 8 m, Auflager bei 8 m als eingespannt gezeichnet: Durchbiegung an diesem Auflager",
          "0",
          "-14,4",
          "mm"
        ],
        [
          "SA-2026-017",
          "Weicher Ton c = 20 kPa, D = 1 m, z = 4 m: Grenzwiderstand des Bodens p_u",
          "124",
          "84",
          "kN/m"
        ],
        [
          "SA-2026-008",
          "Zwei Eigenformen bei ω und 1.1ω: Gesamterdbebenkraft bezogen auf den CQC-Wert",
          "1,00",
          "0,81",
          "—"
        ],
        [
          "SA-2026-007",
          "Stütze mit Kreuzquerschnitt 200×10 mm, 1,5 m: kritische Last",
          "2993",
          "5860",
          "kN"
        ],
        [
          "SA-2026-006",
          "Rahmen mit Knotenmomenten und Knotenkräften: Seitenverschiebung",
          "0,92",
          "2,52",
          "mm"
        ],
        [
          "SA-2026-005",
          "Sparren eines Satteldachs: Normalkraft am Fußpunkt",
          "-56,67",
          "-41,67",
          "kN"
        ],
        [
          "SA-2026-019",
          "IPE 300, beidseitig eingespannt, Temperaturgradient 20 °C: Endmoment",
          "14,04",
          "9,76",
          "kN·m"
        ],
        [
          "SA-2026-012",
          "Plastizierter Kragarm 4 m, Einzellast am Ende 1.2·Mp/L: Moment an der Einspannung",
          "1012,5",
          "101250",
          "kN·m"
        ],
        [
          "SA-2026-016",
          "Halbkreisbogen 5 m in der Y–Z-Ebene, 40 Segmente: Durchbiegung im Scheitel",
          "-7,29",
          "-6,18",
          "mm"
        ],
        [
          "SA-2026-018",
          "Zylindrisches MITC9-Feld 2×2 m, Stich 0,2 m, Stahl, 50 mm, Starrkörperdrehung um 1 mrad: größte Vergleichsspannung nach von Mises an den Knoten",
          "0",
          "101",
          "MPa"
        ],
        [
          "SA-2026-020",
          "3D-Kragarm 4 m, N = 0.5·Np, Einzellast am Ende: Last bei Fließbeginn",
          "158,2",
          "182,7",
          "kN"
        ],
        [
          "SA-2026-009",
          "Dünne Platte unter Biegung, ν = 0,3: Steifigkeit bezogen auf den richtigen Wert",
          "1,000",
          "1,225",
          "—"
        ]
      ]
    },
    {
      "k": "h",
      "t": "SA-2026-021: Mindestwindlast auf freistehenden Dächern"
    },
    {
      "k": "p",
      "t": "Ein freistehendes Dach (eine offene Halle, ein Carport, ein Vordach) erhielt nur die Nettodrücke der Abbildungen 2.4-4 bis 2.4-7, senkrecht zur Dachfläche. CIRSOC 102-2025 §2.1.5 verlangt außerdem, dass die Windkraft auf ein offenes Gebäude mindestens 0.75 kN/m² × Af beträgt, als eigener horizontaler Lastfall. Ohne dieses Minimum war die horizontale Kraft bei Wind in Firstrichtung null, und quer dazu lag sie bei niedrigen und mittleren Geschwindigkeiten unter dem Minimum. Jede Richtung hat jetzt diesen Lastfall."
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-021-free-roof-wind-minimum.md",
      "label": "SA-2026-021 vollständig",
      "t": "Der Sicherheitshinweis mit den Messungen:"
    },
    {
      "k": "h",
      "t": "SA-2026-022: Erddruck, dem die ständige Last entgegenwirkt"
    },
    {
      "k": "p",
      "t": "Bei Lasten H verlangt CIRSOC 101-2025 die Auswirkungen nicht wirkender Lasten zu berücksichtigen. Die Kombinationen 0.9 D + 1.6 H und 1.2 D + 1.6 H wurden nie erzeugt, sodass dort, wo die ständige Last dem Erddruck entgegenwirkt (Kippen oder Gleiten einer Wand), die Auswirkung zu niedrig ausfiel. Sie werden jetzt erzeugt, mit oder ohne Wind oder Erdbeben im Modell."
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-022-earth-pressure-dead-load-resisting.md",
      "label": "SA-2026-022 vollständig",
      "t": "Der Sicherheitshinweis mit dem Beispiel:"
    },
    {
      "k": "h",
      "t": "SA-2026-023: Stahlbetonstützen mit ungleichmäßiger Stabanordnung"
    },
    {
      "k": "p",
      "t": "Die Momente an den Auswertungsstellen gehen als Beträge in den Stützennachweis ein, die Tragfähigkeit unter Normalkraft und einachsiger Biegung wurde aber nur für ein Vorzeichen berechnet, mit gedrückter Oberseite. Bei 6, 10, 14, 18 oder 22 Stäben legt die Bemessung die zusätzlichen Stäbe an die Unterseite und die rechte Seite, das ist also das starke Vorzeichen: Bei umgekehrtem Moment ist die Tragfähigkeit geringer, und das wurde nie nachgewiesen. Eine Stütze 30×30 cm mit 6 Ø20 unter 100 kN Druck trägt in der einen Richtung 101,57 kN·m und in der anderen 78,57, und sie bestand bei Mu = 100 kN·m. Betroffen ist der Stützennachweis nach CIRSOC 201 bei einachsiger Biegung (für die vorhandenen Stäbe eines Bauteils, für die Bemessung und für die Nachprüfung im Rechenkern); der Nachweis für zweiachsige Biegung nahm bereits den ungünstigsten Quadranten."
    },
    {
      "k": "ul",
      "items": [
        "Wie Sie erkennen, ob Sie betroffen sind: Das Modell hat Betonstützen mit Nachweis nach CIRSOC 201, deren Stäbe nicht symmetrisch zur Biegeachse liegen: 6, 10, 14, 18 oder 22 Stäbe aus der Bemessung oder von Hand eingegebene Seiten mit unterschiedlicher Stabanzahl auf gegenüberliegenden Seiten.",
        "Was zu tun ist: Verwenden Sie in einer Version vor der Korrektur symmetrische Anordnungen (4, 8, 12, 16, 20 oder 24 Stäbe oder gleiche gegenüberliegende Seiten), oder weisen Sie die Stütze zusätzlich mit gespiegelten Stäben nach: Die kleinere der beiden Tragfähigkeiten ist maßgebend.",
        "Status: behoben in 0.4.0, online auf stabileo.com seit dem 25. Oktober 2026. Der Rechenkern berechnet beide Vorzeichen und nimmt das schwächere; symmetrische Anordnungen liefern genau dasselbe wie vorher."
      ]
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-023-column-moment-sign.md",
      "label": "SA-2026-023 vollständig",
      "t": "Der Sicherheitshinweis mit dem Testfall:"
    },
    {
      "k": "h",
      "t": "SA-2026-024: Fundamente, Knoten, Decken und Wände für Lasten ohne Teilsicherheitsbeiwerte bemessen"
    },
    {
      "k": "p",
      "t": "Waren Kombinationen definiert, aber keine davon berechnet, lasen Fundamente und Knoten das Ergebnis auf dem Bildschirm, das dann alle Lasten mit dem Faktor 1 enthält: Sie wurden für die Gebrauchslasten statt für die Bemessungskombinationen bemessen. Das geschah bei eingeschalteter Live-Berechnung (nach einer Bearbeitung berechnet sie nur „Alle Lasten“ neu, solange die Einzelansicht angezeigt wird) oder wenn die Berechnung der Kombinationen fehlschlug und die Einzelberechnung an ihre Stelle trat. In einem Rahmen unter 1.2D + 1.6W fiel die Auflagerreaktion eines Fundaments 15 % zu niedrig aus; mit ständiger Last und Nutzlast 29 bis 38 %. Dasselbe geschah bei Decken und Wänden, beim Stahloptimierer und bei einer leeren Liste aktiver Kombinationen. Jede Bemessung verweigert jetzt die Ausführung und nennt den Grund, bis die Kombinationen berechnet sind."
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-024-design-on-unfactored-results.md",
      "label": "SA-2026-024 vollständig",
      "t": "Der Sicherheitshinweis mit dem Beispiel:"
    },
    {
      "k": "h",
      "t": "SA-2026-014: Plastischer Kollaps in 3D hing von der Nummerierung ab"
    },
    {
      "k": "p",
      "t": "Bei zweiachsiger Biegung konnten die Prüfungen, die ein rückwärts drehendes Gelenk schließen und ein geschlossenes, aus der Fließfläche gedrücktes wieder öffnen, in einen Zyklus geraten. Der Gleichungslöser machte in dem Zustand weiter, in dem ihn die Elementreihenfolge zurückließ, und drückte einen geschlossenen Querschnitt durch die Fließfläche: Dasselbe Tragwerk ergab umnummeriert Traglastfaktoren von 75,9 bis 424,3, gegenüber einem zertifizierten Wert von 176,47. Die Berechnung hält jetzt beim letzten konsistenten Zustand an und gibt diesen Faktor als untere Schranke aus, mit einer Warnung, gleich für jede Nummerierung. Betroffen ist der 3D-Pushover im PRO-Tab."
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-014-plastic-3d-element-order.md",
      "label": "SA-2026-014 vollständig",
      "t": "Der Sicherheitshinweis mit dem Testmodell und dem zertifizierten Wert:"
    },
    {
      "k": "h",
      "t": "SA-2026-011: 3D-Auflager von Feder auf eingespannt umgestellt"
    },
    {
      "k": "p",
      "t": "Wurde der Typ eines Auflagers mit Federn geändert, blieben seine Federkonstanten erhalten. Im 3D-Modus wurden sie zusammen mit der Festhaltung an den Gleichungslöser übergeben, und dieser behandelte den Freiheitsgrad als elastisch: Das als eingespannt gezeichnete Auflager wurde als Feder berechnet. Betroffen sind im 3D-Modus berechnete Modelle, einschließlich ebener Modelle, die in 3D berechnet wurden; der 2D-Modus ist nicht betroffen."
    },
    {
      "k": "ul",
      "items": [
        "Wie Sie erkennen, ob Sie betroffen sind: Ein Auflager war zunächst eine Feder (oder hatte Federkonstanten) und wurde dann auf eingespannt, gelenkig oder verschieblich umgestellt oder bekam einen Freiheitsgrad als festgehalten markiert. In den Ergebnissen zeigt dieses Auflager eine Verschiebung oder Verdrehung ungleich null.",
        "Was zu tun ist: Berechnen Sie auf stabileo.com die 3D-Modelle neu, deren Auflager von Federn auf starr umgestellt wurden, und vergleichen Sie die Ergebnisse in der Nähe dieser Auflager mit denen, die Sie bereits verwendet haben.",
        "Status: auf stabileo.com am 20. Oktober 2026 behoben. Jeder festgehaltene Freiheitsgrad wird als festgehalten berechnet, auch in zuvor gespeicherten Projekten."
      ]
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-011-springs-on-fixed-supports.md",
      "label": "SA-2026-011 vollständig",
      "t": "Der Sicherheitshinweis mit der Reproduktion und dem Testmodell:"
    },
    {
      "k": "h",
      "t": "SA-2026-013: Momente und Temperaturspannungen gekrümmter Schalen"
    },
    {
      "k": "p",
      "t": "Gekrümmte Schalen (als gekrümmt markierte Vierecke) gaben unabhängig von der Biegung mx = my = mxy = 0 aus, und unter einer Temperaturlast enthielten ihre Spannungen die freie Temperaturdehnung: Eine frei dehnbare Schale ergab E·α·ΔT/(1−ν), eine behinderte keine. Außerdem übergab die App die Temperatur eines gekrümmten Vierecks wie die eines ebenen, und der Rechenkern verwarf sie: Die Schale wurde ohne Erwärmung berechnet. Diese Ergebnisse lasen die Isoliniendarstellungen der Schalen (auch in exportierten Abbildungen), die Ergebnistabelle und der PDF-Bericht von PRO sowie die Deckenbemessung, wenn ein Feld ein gekrümmtes Viereck war; die Ergebnis-Arbeitsmappe und die CSV-Dateien ließen diese Momente bereits leer."
    },
    {
      "k": "ul",
      "items": [
        "Wie Sie erkennen, ob Sie betroffen sind: Das Modell hat gekrümmte Vierecke und Sie haben deren Momente verwendet (Isolinien, Tabelle oder Bericht von PRO, Deckenbemessung), oder es hat eine Temperaturlast auf einem gekrümmten Viereck.",
        "Was zu tun ist: Berechnen Sie diese Modelle neu und wiederholen Sie jede Bemessung oder jeden Nachweis, der ihre Momente oder ihre Spannungen unter Temperatur verwendet hat. Bis dahin modellieren Sie die Fläche mit ebenen Vierecken (MITC4).",
        "Status: behoben in 0.3.0, online auf stabileo.com seit dem 21. Oktober 2026."
      ]
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-013-curved-shell-moments-and-thermal.md",
      "label": "SA-2026-013 vollständig",
      "t": "Der Sicherheitshinweis mit dem Test-Kragarm und den Temperaturfällen:"
    },
    {
      "k": "h",
      "t": "SA-2026-017: Bodenkennlinien in der Boden-Bauwerk-Interaktion"
    },
    {
      "k": "p",
      "t": "Die Bodenkennlinien folgten nicht den Referenzen, die sie angaben. Bei weichem Ton fehlte der J-Term nach Matlock (Grenzwiderstand nahe der Oberfläche um ein Drittel bis die Hälfte zu niedrig); bei Sand wurde immer der zyklische Faktor A = 0,9 und eine gestufte k-Tabelle verwendet; bei steifem Ton sprang der Widerstand bei y50 von der Hälfte auf den vollen Wert und fiel danach auf 70 %. Bei den Kennlinien t-z und q-z (nur Rechenkern und WASM) fehlten der Schaftumfang und die Fußfläche. Betroffen ist PRO → Erweitert → Boden-Bauwerk-Interaktion. Das Fenster fragt jetzt nach J und der Belastungsart des Sandes, und der Rechenkern weist eine Kennlinie mit fehlender Eingabe zurück, statt sie anzunehmen. Was zu tun ist: Berechnen Sie diese Modelle neu und prüfen Sie Durchbiegungen und Momente der Pfähle erneut. Bei t-z und q-z auch axiale Setzung, Mantel- und Spitzenwiderstand prüfen."
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-017-soil-curves.md",
      "label": "SA-2026-017 vollständig",
      "t": "Der Sicherheitshinweis mit Werten vorher und nachher für jede Kennlinie:"
    },
    {
      "k": "h",
      "t": "SA-2026-019: Temperaturlasten auf Stäben"
    },
    {
      "k": "p",
      "t": "Der Rechenkern berechnete die Temperaturlast jedes Stabs mit α = 12·10⁻⁶ /°C (dem Wert von Stahl) und mit der Höhe des äquivalenten Vollrechtecks, √(12·I/A). Bei einem IPE fiel ein Moment aus Temperaturgradient 30 % zu niedrig aus, und bei Aluminium die Normalkraft aus Temperatur fast um die Hälfte. Die App glich beides seit dem 7. Oktober 2026 aus; betroffen sind daher die direkte Nutzung des Rechenkerns oder seiner WASM-API sowie Temperaturmodelle, die vor diesem Datum in der App berechnet wurden."
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-019-frame-thermal-alpha-depth.md",
      "label": "SA-2026-019 vollständig",
      "t": "Der Sicherheitshinweis mit den Testfällen:"
    },
    {
      "k": "h",
      "t": "SA-2026-012: Stabschnittgrößen in der materiell nichtlinearen Berechnung"
    },
    {
      "k": "p",
      "t": "Nachdem ein Stab plastiziert war, brachte der Gleichungslöser die Lasten mit der abgeminderten Steifigkeit ins Gleichgewicht, gab aber Schnittgrößen aus, die mit der elastischen Steifigkeit berechnet waren. Verschiebungen und Auflagerreaktionen waren richtig, Stabschnittgrößen und Ausnutzung nicht: An einem Kragarm war das ausgegebene Moment 100-mal so groß wie das tatsächliche. Dieser Gleichungslöser ist nur über den Rechenkern oder seine WASM-API erreichbar: Kein Bildschirm der App ruft ihn auf, daher sind auf stabileo.com erhaltene Ergebnisse nicht betroffen."
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-012-material-nonlinear-member-forces.md",
      "label": "SA-2026-012 vollständig",
      "t": "Der Sicherheitshinweis mit dem Test-Kragarm:"
    },
    {
      "k": "h",
      "t": "SA-2026-016: Querschnittsachsen an den nahezu senkrechten Segmenten eines Bogens"
    },
    {
      "k": "p",
      "t": "Die geraden Segmente eines Bogens übernahmen die standardmäßigen lokalen Achsen eines geraden Stabs, die bei einem Stab mit weniger als 2,56° Abweichung von der Senkrechten die globale X-Achse als Bezug nehmen. Im Beispielbogen in der Y–Z-Ebene drehte das den Querschnitt der nahezu senkrechten Segmente an den Kämpfern um 90°: Iy und Iz waren dort vertauscht. Bei einem Halbkreis aus 40 Segmenten in der Y–Z-Ebene fiel die Durchbiegung im Scheitel 15 % zu niedrig aus. Betroffen sind gekrümmte Balken im Rechenkern und Bögen, die mit dem Bogenwerkzeug im Tab Stäbe (PRO) gezeichnet wurden, wenn ein Segment nahezu senkrecht ist; Kurven im Grundriss sind nicht betroffen. Zuvor gespeicherte Bögen erhalten beim Öffnen des Projekts die korrigierten Achsen."
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-016-curved-member-axes.md",
      "label": "SA-2026-016 vollständig",
      "t": "Der Sicherheitshinweis mit dem Testbogen:"
    },
    {
      "k": "h",
      "t": "SA-2026-015: Zugkraft in Seilen mit Eigengewicht"
    },
    {
      "k": "p",
      "t": "Die Seilberechnung verwendete den Ernst-Modul, die Tangente des Sehnengesetzes eines unter Eigengewicht durchhängenden Seils, als wäre er eine Sekante ausgehend von der geraden Sehne. Der Durchhang verbraucht Sehnenlänge, daher braucht ein Seil für eine gegebene Dehnung mehr Zugkraft als EA·ε, nicht weniger. Wo das Gleichgewicht allein die Seilkraft festlegt, war die Zugkraft richtig; wo das Seil die Last mit anderen Stäben teilt (ein abgespannter Mast, ein Seil, das einen Rahmen aussteift), erhielt das Seil zu wenig Zugkraft und die benachbarten Stäbe zu viel: im Testmast 4,34 kN statt 5,18 kN, und bei kleineren Lasten konvergierte die Iteration nicht. In der App betrifft das 3D-Modelle mit Stäben, deren Verhalten „Seil“ ist und deren Material eine Dichte hat. Hier bezieht sich ε = (Lch − L₀)/L₀ auf die Sehne Lch zwischen den Enden und die spannungsfreie Länge L₀. Die Materialdehnung wird entlang des Seils gemessen."
    },
    {
      "k": "ul",
      "items": [
        "Wie Sie es erkennen: Das Modell hat Stäbe mit dem Verhalten „Seil“, ihr Material hat eine Dichte. Verschiebungen des Seils und der von ihm getragenen Knoten auch bei einzigem Lastpfad prüfen.",
        "Was zu tun ist: Prüfen Sie die maßgebenden Seil- und Verankerungskräfte unabhängig und berücksichtigen Sie dabei das Eigengewicht des Seils. Rechnen Sie mit einer korrigierten Version erneut.",
        "Status: behoben in 0.3.0. Die Seilberechnung löst jetzt das Sehnengesetz selbst mit einer Newton-Iteration."
      ]
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-015-cable-tension-chord-law.md",
      "label": "SA-2026-015 vollständig",
      "t": "Der Sicherheitshinweis mit dem Testmast und seiner geschlossenen Lösung:"
    },
    {
      "k": "h",
      "t": "SA-2026-018: MITC9-Schalen auf gekrümmter Geometrie"
    },
    {
      "k": "p",
      "t": "Das MITC9-Element ist eben: Es projiziert seine neun Knoten auf eine Ebene. Lagen die Seitenmitten- oder Mittelknoten außerhalb dieser Ebene (jedes gekrümmte MITC9-Netz), fehlte der Projektion die Korrektur über starre Kopplungen des MITC4, sodass eine Starrkörperdrehung das Element verzerrte: Ein gekrümmtes Netz widerstand den Drehungen seiner Elemente und gab dafür Spannungen aus (101 MPa an einem Testfeld, das um 1 mrad gedreht wurde). Dieses Element wird nur über den Rechenkern oder seine WASM-API verwendet: Die App erzeugt keine Elemente mit neun Knoten, daher sind auf stabileo.com erhaltene Ergebnisse nicht betroffen."
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-018-mitc9-curved-rigid-motion.md",
      "label": "SA-2026-018 vollständig",
      "t": "Der Sicherheitshinweis mit dem Testfeld und der Halbkugel:"
    },
    {
      "k": "h",
      "t": "SA-2026-020: Fließfläche der materiell nichtlinearen Berechnung in 3D"
    },
    {
      "k": "p",
      "t": "In 2D fließt ein Stab, wenn (N/Np)² + |M|/Mp den Wert 1 überschreitet. In 3D verwendete der Gleichungslöser (N/Np)² + (My/Mpy)² + (Mz/Mpz)², mit quadrierten Momentenverhältnissen, sodass ein 3D-Stab unter Normalkraft oder zweiachsiger Biegung später fließt als derselbe Stab in 2D und die ausgegebene Ausnutzung zu niedrig war: Bei N = 0.5·Np fiel die Last bei Fließbeginn 15 % zu hoch aus. In 3D gilt jetzt (N/Np)² + |My|/Mpy + |Mz|/Mpz, was bei einachsiger Biegung der 2D-Fläche entspricht. Dieser Gleichungslöser ist nur über den Rechenkern oder seine WASM-API erreichbar: Kein Bildschirm der App ruft ihn auf, daher sind auf stabileo.com erhaltene Ergebnisse nicht betroffen."
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-020-material-nonlinear-3d-yield-surface.md",
      "label": "SA-2026-020 vollständig",
      "t": "Der Sicherheitshinweis mit den Testfällen:"
    },
    {
      "k": "h",
      "t": "SA-2026-008: Gesamterdbebenkraft und modale Beteiligung in der Antwortspektrenberechnung"
    },
    {
      "k": "p",
      "t": "Bei der CQC-Regel wurde die ausgegebene Gesamterdbebenkraft weiterhin mit SRSS überlagert. Die modalen Gesamterdbebenkräfte in einer Richtung haben dasselbe Vorzeichen, daher liefert CQC mehr als SRSS: Bei zwei nahe beieinanderliegenden Eigenformen war der ausgegebene Wert 19 % zu niedrig. Außerdem fehlte in den Beteiligungsfaktoren die Masse, die die konsistente Massenmatrix an die Auflager koppelt, was die Antwort in Modellen mit wenigen Elementen je Stütze unterschätzte."
    },
    {
      "k": "ul",
      "items": [
        "Wie Sie erkennen, ob Sie betroffen sind: Sie haben eine Antwortspektrenberechnung mit CQC durchgeführt und die ausgegebene Gesamterdbebenkraft verwendet (zum Beispiel, um sie auf die statische Gesamterdbebenkraft zu skalieren), oder Sie haben eine konsistente Masse mit Stützen aus einem oder zwei Elementen verwendet.",
        "Was zu tun ist: Berechnen Sie die betroffenen Modelle auf stabileo.com neu und vergleichen Sie mit den Ergebnissen, die Sie bereits verwendet haben. Die Umgehung, die dieser Hinweis vor der Korrektur angab, gilt nicht mehr.",
        "Status: auf stabileo.com am 21. Oktober 2026 behoben."
      ]
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-008-spectral-combination.md",
      "label": "SA-2026-008 vollständig",
      "t": "Der Sicherheitshinweis mit den beiden Fehlern getrennt dargestellt:"
    },
    {
      "k": "h",
      "t": "SA-2026-007: Drill- und Biegedrillknicken in 3D"
    },
    {
      "k": "p",
      "t": "Die geometrische Steifigkeit von 3D-Stäben enthielt nur die Biegeterme: keinen Wagner-Term und keine Kopplung über den Schubmittelpunkt. Drill- und Biegedrillknicken traten nie auf, stattdessen wurde die Euler-Last ausgegeben. Bei einer Stütze mit Kreuzquerschnitt lag die ausgegebene Last 96 % über der maßgebenden."
    },
    {
      "k": "ul",
      "items": [
        "Wie Sie erkennen, ob Sie betroffen sind: Sie haben den 3D-Knickfaktor oder 3D-P-Delta für Tragwerke mit offenen dünnwandigen Querschnitten geringer Torsionssteifigkeit verwendet: Kreuzquerschnitte, Einzel- oder Doppelwinkel, T-Profile, U-Profile. Doppeltsymmetrische I-Profile, bei denen Biegeknicken maßgebend ist, sind nicht betroffen. Der unabhängig bestimmte Drillknickwiderstand (CIRSOC 301 E.4) bleibt gültig. Betroffene 3D-P-Delta-Analysen und alle Nachweise mit deren Schnittgrößen wiederholen.",
        "Was zu tun ist: Berechnen Sie die betroffenen Modelle auf stabileo.com neu und vergleichen Sie mit den Ergebnissen, die Sie bereits verwendet haben. Die Umgehung, die dieser Hinweis vor der Korrektur angab, gilt nicht mehr.",
        "Status: auf stabileo.com am 21. Oktober 2026 behoben."
      ]
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-007-torsional-buckling.md",
      "label": "SA-2026-007 vollständig",
      "t": "Der Sicherheitshinweis mit der durchgerechneten Stütze mit Kreuzquerschnitt:"
    },
    {
      "k": "h",
      "t": "SA-2026-006: Ebenes Modell in 3D mit Knotenmomenten berechnet"
    },
    {
      "k": "p",
      "t": "Ein vom 3D-Gleichungslöser berechnetes ebenes Modell liegt in der X–Z-Ebene, in der die Verdrehung in der Ebene eine Drehung um −Y ist. Knotenmomente und eingeprägte Verdrehungen hätten das Vorzeichen wechseln müssen, taten es aber nicht, sodass sie als ihr Spiegelbild wirkten. Zusammen mit Kräften können sie sich addieren, statt sich aufzuheben."
    },
    {
      "k": "ul",
      "items": [
        "Wie Sie erkennen, ob Sie betroffen sind: Das Modell ist eben (alle Knoten in einer Ebene), wurde im 3D-Modus berechnet und hat Knotenmomente oder eingeprägte Auflagerverdrehungen. Drehfedern sind nicht betroffen.",
        "Was zu tun ist: Berechnen Sie die betroffenen Modelle auf stabileo.com neu und vergleichen Sie mit den Ergebnissen, die Sie bereits verwendet haben. Die Umgehung, die dieser Hinweis vor der Korrektur angab, gilt nicht mehr.",
        "Status: auf stabileo.com am 21. Oktober 2026 behoben."
      ]
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-006-mirrored-moments-2d-in-3d.md",
      "label": "SA-2026-006 vollständig",
      "t": "Der Sicherheitshinweis mit den drei Testfällen:"
    },
    {
      "k": "h",
      "t": "SA-2026-005: Normalkraft in geneigten 2D-Stäben"
    },
    {
      "k": "p",
      "t": "Der 2D-Lastaufbau verschob die Komponente einer Last in Stablängsrichtung auf einem geneigten Stab zu dessen Endknoten. Auflagerreaktionen und Verschiebungen waren richtig, aber der Stab sah diese Last nicht in seinem Feld, sodass seine Normalkraft konstant auf dem Mittelwert ihrer tatsächlichen Endwerte blieb: am Fußpunkt eines Sparrens 26 % zu niedrig. Das Diagramm, der Inspektor, der Bericht, der Excel-Export und die Bemessung verwendeten alle diesen Wert. Außerdem ging ein auf einen Stab aufgebrachtes Kräftepaar verloren, wenn ein ebenes Modell in 3D berechnet wurde."
    },
    {
      "k": "ul",
      "items": [
        "Wie Sie erkennen, ob Sie betroffen sind: ein seit dem 25.09.2026 berechnetes 2D-Modell mit geneigten Stäben (Sparren, Treppen, Verbände, als Segmente gezeichnete Bögen), die Strecken-, Einzel- oder Eigengewichtslasten mit einer Komponente in Stablängsrichtung tragen; oder ein ebenes Modell mit einem Kräftepaar auf einem Stab, das in 3D berechnet wurde. Am stärksten gefährdet sind auf Druck bemessene Stäbe.",
        "Was zu tun ist: Berechnen Sie die betroffenen Modelle auf stabileo.com neu und vergleichen Sie mit den Ergebnissen, die Sie bereits verwendet haben. Die Umgehung, die dieser Hinweis vor der Korrektur angab, gilt nicht mehr.",
        "Status: auf stabileo.com am 21. Oktober 2026 behoben."
      ]
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-005-inclined-member-loads.md",
      "label": "SA-2026-005 vollständig",
      "t": "Der Sicherheitshinweis mit dem Sparren und dem 3-4-5-Stab:"
    },
    {
      "k": "h",
      "t": "Behoben am 19. Oktober 2026"
    },
    {
      "k": "ul",
      "items": [
        "SA-2026-009: Das Volumenschalenelement SHB8 war bei Biegung dünner Platten 22 % zu steif (Querdehnungs-Locking in Dickenrichtung) und unterschätzte daher Durchbiegungen um etwa 18 %. Prüfen Sie Schlussfolgerungen zu Durchbiegung und Schwingungen bei Modellen mit Volumenschalen-Platten, die vor diesem Datum berechnet wurden, erneut; MITC4, MITC9, DKT und die gekrümmte Schale waren nicht betroffen.",
        "SA-2026-010: Das Zertifikat der Antwortspektrenberechnung konnte nicht endliche Ergebnisse (NaN) durchlassen. Die Zahlen waren sichtbar ungültig; falsch war die Aussage der Verifikation. Nichts muss erneut geprüft werden, es sei denn, ein abgegebenes Ergebnis zeigte nicht endliche Werte."
      ]
    },
    {
      "k": "h",
      "t": "Behoben in Version 0.2.0"
    },
    {
      "k": "p",
      "t": "Version 0.2.0 vom 18. Oktober 2026 hat die vier rückwirkenden Sicherheitshinweise behoben. Sie betreffen alle Projekte, die vor dem 17. Oktober 2026 berechnet wurden, und die Empfehlung ist für jeden dieselbe: Lasten und Kombinationen neu erzeugen, berechnen und die Bemessungsnachweise durchsehen sowie jedes mit einer früheren Version erstellte Dokument erneut prüfen."
    },
    {
      "k": "ul",
      "items": [
        "SA-2026-001: erzeugte Kombinationen und Lasten nach CIRSOC 101, 102 und 103 auf der unsicheren Seite (in einem Beispiel war die Normalkraft einer Stütze 29 % zu niedrig).",
        "SA-2026-002: Betonnachweise nach CIRSOC 201 und ACI 318 überschätzten die Tragfähigkeit (φMn bis zu 18 % zu hoch).",
        "SA-2026-003: Nachweise für Stahl, kaltgeformte Profile und Anschlüsse überschätzten die Tragfähigkeit (Querkrafttragfähigkeit des Stegs bis zu 60 % zu hoch).",
        "SA-2026-004: Berechnungen, die einen Teil des Modells ignorierten (Zeitverlaufsberechnung mit Bodenbewegung verlor bis zur Hälfte der Erdbebenlast; plastischer Kollaps in 3D bis zum 2,3-Fachen auf der unsicheren Seite)."
      ]
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/README.md",
      "label": "Alle Sicherheitshinweise",
      "t": "Die vollständige Liste mit jedem Sicherheitshinweis, seiner Korrektur und seinem Schweregrad:"
    },
    {
      "k": "link",
      "slug": "how-stabileo-checks-its-results",
      "t": "Wie wir diese Fehler gefunden haben und was keine Verifikation garantieren kann:"
    }
  ]
};

export default body;
