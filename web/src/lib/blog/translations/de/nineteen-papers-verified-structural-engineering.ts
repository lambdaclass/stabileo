import type { PostBody } from '../../types';

const body: PostBody = {
  "title": "Wo Tragwerksregeln versagen: 19 offene Artikel, Lean-Beweise und 149 Erdbebenaufzeichnungen",
  "excerpt": "Mit 1,3 % weniger Stahl, nach einer Legendre-Einhüllenden umverteilt, sinkt der Kollapsanteil eines 8-geschossigen Rahmens in der oberen Hälfte von 73,2 % auf 3,4 %. Mehr Reibung senkt eine Standardschranke am Steinpfeiler. 19 offene Artikel: wo Tragwerksregeln versagen. Kein Bemessungswerkzeug.",
  "blocks": [
    {
      "k": "p",
      "t": "Man nehme einen idealisierten 8-geschossigen biegesteifen Stahlrahmen, dimensioniert mit dem Kraftverlauf des Ersatzkraftverfahrens nach ASCE 7-22, und rüttle ihn mit 149 aufgezeichneten Bodenbewegungen bis zum Kollaps. Mit modaler Dämpfung ist bei 108 der 149 Aufzeichnungen das oberste Geschoss für den Kollaps maßgebend. Nun verteilt man die Bemessungsquerkraft entlang einer Legendre-Einhüllenden um und kommt am Ende mit 1,3 % weniger Stahl aus. Der Anteil der Kollapse, die sich in der oberen Hälfte lokalisieren, fällt von 73,2 % auf 3,4 %, und die Kollapsintensität steigt um 24,4 %: Es braucht stärkere Erschütterungen, um den Rahmen zum Einsturz zu bringen."
    },
    {
      "k": "p",
      "t": "Man nehme einen Pfeiler aus zwei trocken gefugten Steinblöcken und erhöhe die Reibung zwischen ihnen. Mehr Reibung kann den Pfeiler nur tragfähiger machen. Trotzdem fällt die übliche konvexe untere Schranke seiner Traglast um mindestens 0,3685, und zwar genau dort, wo der Reibungsbeiwert 1/√2 erreicht."
    },
    {
      "k": "p",
      "t": "Man stelle zwei identische Gebäude nebeneinander, beide mit einer Periode von 1,0 s. Nach linearer Theorie schwingen sie im Gleichtakt und berühren sich nie. Bleibt eines elastisch und wird das andere für einen Festigkeitsabminderungsfaktor von 6 bemessen, sodass es fließt, dann wird die Kombination nach der Quadratwurzel aus der Summe der Quadrate (SRSS), mit der Gebäudeabstände festgelegt werden, je nach Hysteresemodell bei 55,7 % bis 63,1 % von 149 aufgezeichneten Bodenbewegungen überschritten."
    },
    {
      "k": "p",
      "t": "Diese Ergebnisse stammen aus der am 5. Dezember veröffentlichten Ausgabe v8.3.0 unserer Forschung zur Strukturmechanik: 19 offene Artikel von Federico Carrone, Bautista Chesta und Diego Kingston (FIUBA und Stabileo) unter CC BY 4.0, mit 18 Lean-4-Bibliotheken, die mit null sorry bauen (62.618 Zeilen, 1.603 bewiesene Deklarationen), und allein in der Hauptserie von Artikel 04 mit 99.028 nichtlinearen Erdbebenberechnungen an 149 aufgezeichneten Akzelerogrammen. Zehn Artikel sind angewandte Mathematik und formale Verifikation (Strang 1), neun Ingenieurbau, Erdbebeningenieurwesen und Geotechnik (Strang 2). Die Aufteilung ist Absicht. Eine Simulation allein lässt sich als die Fälle abtun, die zufällig gerechnet wurden, ein Theorem allein als idealisiertes Modell. Zusammen sagt das Theorem, wo eine Regel versagen muss und um wie viel, und die aufgezeichneten Bodenbewegungen sagen, wie oft das geschieht."
    },
    {
      "k": "p",
      "t": "Auf Zenodo gibt es 20 Einträge, einen pro Artikel und einen für das Gesamtarchiv, alle frei zugänglich. Zenodo enthält den vollständigen öffentlichen Stand, und das Stabileo-Repository auf GitHub hostet einen Spiegel der Ausgabe ohne die privaten internen Dateien."
    },
    {
      "k": "note",
      "t": "Forschung, kein Bemessungswerkzeug. Es handelt sich um Vorabdrucke: Keiner hat bisher die Begutachtung durch eine Fachzeitschrift durchlaufen, und die unten genannten Zeitschriften sind angestrebt, nicht zur Veröffentlichung angenommen. Nichts darin ändert, wie Stabileo ein Bemessungsergebnis berechnet."
    },
    {
      "k": "h",
      "t": "Weniger Stahl, keine Kollapse im obersten Geschoss und ein Fehler in OpenSees"
    },
    {
      "k": "p",
      "t": "Idealisierte, ebene, unausgefachte biegesteife Stahlrahmen, die mit dem Kraftverlauf des Ersatzkraftverfahrens nach ASCE 7-22 dimensioniert sind, neigen zum Kollaps in den oberen Geschossen. Im 8-geschossigen Archetyp mit modaler Dämpfung lokalisieren sich 73,2 % der Kollapse in der oberen Hälfte, und das oberste Geschoss allein ist bei 108 der 149 Aufzeichnungen maßgebend. Artikel 04 erklärt das mit einem Stück klassischer Mathematik."
    },
    {
      "k": "p",
      "t": "Modelliert man den Rahmen als Schubkontinuum, dessen Steifigkeit mit der Höhe parabolisch abnimmt, erweisen sich seine Eigenformen als ungerade Legendre-Polynome. Zum Dach hin haben die zweite und die dritte Eigenform den 4- bzw. 8-fachen Hebel der ersten auf die Stockwerksquerkraft. Das liefert eine Vergrößerung in geschlossener Form für die oberen Geschosse und eine Einhüllende, nach der man sie dimensionieren kann. Im 8-geschossigen Rahmen mit modaler Dämpfung senkt die Umverteilung der Querkraft nach dieser Einhüllenden die Kollapslokalisierung in der oberen Hälfte von 73,2 % auf 3,4 %, bei 1,3 % weniger Stahl und einer um 24,4 % höheren Kollapsintensität."
    },
    {
      "k": "img",
      "base": "blog/papers-legendre-collapse",
      "w": 1600,
      "h": 494,
      "alt": "Dreiteilige Abbildung aus Artikel 04: Legendre-Eigenformen, die am Dach auf das 4- und 8-Fache des Hebels der ersten Eigenform ansteigen, ein Balkendiagramm, in dem die Kollapse im 8. Geschoss von 108 von 149 auf null fallen, und Kapazitätsgewinne für Rahmen mit 4 bis 20 Geschossen.",
      "caption": "Artikel 04. (a) Hebel der ungeraden Legendre-Eigenformen am Dach: Die Eigenformen 2 und 3 erreichen am Dach das 4- und 8-Fache des Hebels der ersten Eigenform auf die Stockwerksquerkraft. (b) Maßgebendes Kollapsgeschoss im 8-geschossigen Rahmen mit modaler Dämpfung, 149 Aufzeichnungen: Beim Verlauf nach ASCE 7-22 liegen 108 im 8. Geschoss; bei beiden Legendre-Einhüllenden, der mit 1,3 % weniger Stahl und einer, die Stahl hinzufügt, liegt dort keiner. (c) Kapazitätsgewinne von 4 bis 20 Geschossen, mit 95-%-Konfidenzintervallen."
    },
    {
      "k": "quote",
      "t": "Der Stahl musste nicht mehr werden. Er musste an eine andere Stelle."
    },
    {
      "k": "p",
      "t": "Die Einhüllende für die oberen Geschosse beseitigt maßgebende Kollapse im obersten Geschoss (0 von 149) bei 8 bis 20 Geschossen. Sie übertrifft die Verteilung nach Chao–Goel–Lee bei 8 und 12 Geschossen deutlich; bei 20 Geschossen ist der Vergleich nicht entschieden. Und es sind Forschungsmodelle, keine Bemessungen: Die Archetypen lassen den Mindestwert der Fundamentquerkraft nach ASCE 7-22 außer Acht, und jeder 20-geschossige Archetyp überschreitet die Grenze des Stabilitätsbeiwerts."
    },
    {
      "k": "p",
      "t": "Diese inkrementellen dynamischen Analysen laufen auf Stabileos eigenem nichtlinearem dynamischem Solver, mit Bandfaktorisierung und Woodbury-Aktualisierungen, deshalb wurde er mit einem unabhängigen Solver abgeglichen, OpenSeesPy 3.8.0. In 47 von 48 Referenzfällen stimmte er überein. Eine Abweichung in einer Verifikationssuite bedeutet meist einen Fehler im geprüften Code. Diese nicht: Sie ging auf OpenSees selbst zurück. IMKBilin::revertToLastCommit() stellt seine Tangentensteifigkeit nicht wieder her, und die maximale bezogene Stockwerksverschiebung (Drift-Verhältnis) im vierten Geschoss eines Kontrollrahmens springt von 7,72 % auf 10,03 %. Wir haben das als Fehlerbericht für OpenSees aufgeschrieben."
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/main/research/papers/docs/errata/OPENSEES-3.8.0-IMKBilin-rollback-bug-report.md",
      "label": "Fehlerbericht zu IMKBilin in OpenSees 3.8.0",
      "t": "Der Fehler, wie er sich reproduzieren lässt, und die A/B-Rahmen, die ihn aufdecken:"
    },
    {
      "k": "p",
      "t": "Artikel 03 stellt einen Grenzfall infrage, den Rahmenmodelle als selbstverständlich voraussetzen: die starre Basis. Unter Anregung mit beschränkter Energie ist der Übergang zu einer starren Basis ein singulärer Grenzübergang. Die zum Erreichen einer Verschiebung nötige Energie springt um mindestens ein Massenverhältnis, und der vorhergesagte Kollapsmechanismus kann sich umkehren."
    },
    {
      "k": "h",
      "t": "Das erste Fließen setzt die Kollapsuhr in Gang"
    },
    {
      "k": "p",
      "t": "Die Schwerkraft schwächt einen Rahmen umso mehr, je weiter er sich neigt: der P-Δ-Effekt. Artikel 01 reduziert das Problem auf einen einzigen elastoplastischen Schwinger, der durch die Schwerelast destabilisiert wird, und regt ihn mit schwachem weißem Rauschen an. Jeder Ausschlag über die Fließgrenze hinaus hinterlässt eine plastische Verschiebung, an der die Schwerkraft festhält; das Gleichgewicht verlagert sich, und der nächste Ausschlag beginnt weiter draußen: eine Ratsche. Der Artikel beweist, dass die mittleren Zeiten bis zum ersten Fließen, bis zum Eintritt in das Einzugsgebiet der Instabilität und bis zum Erreichen der Kollapsverschiebung denselben Freidlin–Wentzell-Exponenten haben, S = c(1 − θ)·Fy·qy, solange die Verfestigung unter dem Steifigkeitsverhältnis der Schwerelast bleibt (α < θ)."
    },
    {
      "k": "quote",
      "t": "Auf der exponentiellen Skala, die seltene Ereignisse bestimmt, kostet das erste Fließen so viel wie der Kollaps."
    },
    {
      "k": "p",
      "t": "Jeder deterministische Pfad zum Kollaps kostet strikt mehr, ohne Verfestigung bei θ = 0,2 mindestens das Fünffache. Und erreicht die kinematische Verfestigung das Steifigkeitsverhältnis der Schwerelast, springt die Ratenfunktion: ein Phasenübergang mit eigener Skalierung."
    },
    {
      "k": "img",
      "base": "blog/papers-first-yield-ratchet",
      "w": 1600,
      "h": 719,
      "alt": "Zweiteilige Abbildung aus Artikel 01: ein bilineares P-Δ-Kraft-Verschiebungs-Diagramm, das nach dem Fließen entfestigt, und ein Zeitverlauf, in dem Verschiebung und plastisches Gedächtnis vom ersten Fließen bis zum Kollaps stufenweise ansteigen.",
      "caption": "Artikel 01. (a) Bilineare P-Δ-Hysterese: Jenseits der Fließgrenze entfestigt die Rückstellkraft in Richtung des schwerkraftgetriebenen Durchgehens, und jeder plastische Ausschlag verschiebt den elastischen Ast und sein Gleichgewicht. (b) Eine Beispieltrajektorie unter schwachem Rauschen: erstes Fließen, Eintritt in das Einzugsgebiet der Instabilität und Kollaps, wobei das plastische Gedächtnis stufenweise nach oben rastet."
    },
    {
      "k": "p",
      "t": "Derselbe Artikel zeigt, dass bei zweigeschossigen dualen Rahmensystemen eine einzige Umlagerungskennzahl entscheidet, welcher von zwei Kollapsmechanismen eintritt. Artikel 09 macht aus Exponenten Wahrscheinlichkeiten: eine nicht asymptotische Schranke für die Kollapswahrscheinlichkeit oberhalb einer deterministischen Energiebarriere, aufgebaut auf den Gaußmaßen von Mathlib."
    },
    {
      "k": "p",
      "t": "Artikel 14 handelt von einem anderen seltenen Ereignis: einem Balken auf Lagerpolstern mit zufälligen Abständen. Er knickt unter einer Last, die durch seine einzige längste Lücke bestimmt wird, sobald jede Lücke um die Nachgiebigkeit ihrer Nachbarn korrigiert ist. Der Beweis führt über symplektische 4×4-Übertragungsmatrizen und eine Matrix-Riccati-Rekursion, und die zentrierte Knicklänge folgt einer um diese Nachgiebigkeit verschobenen Gumbel-Extremwertverteilung."
    },
    {
      "k": "h",
      "t": "Wenn „konservativ“ in die falsche Richtung geht: Reibung, Boden, Kippschwingen und Isolatoren"
    },
    {
      "k": "p",
      "t": "Zurück zum Steinpfeiler. Die Artikel 10 und 11 untersuchen die nicht assoziierte Traglastanalyse mit Reibung, wie sie für Trockenmauerwerk, Boden und Fels maßgebend ist. Am Pfeiler aus zwei Blöcken fällt die übliche konvexe untere Schranke um mindestens 0,3685 genau dort, wo die Reibung 1/√2 erreicht, obwohl mehr Reibung den Pfeiler nur tragfähiger machen kann. Die Ursache ist ein unbelasteter Kontakt, der kostenloses aufgeteiltes Gleiten erlaubt. Eine lokale Vorzeichenbedingung beseitigt es, und exakte rationale Zertifikate liefern lückenlose untere Schranken."
    },
    {
      "k": "img",
      "base": "blog/papers-friction-pier",
      "w": 1600,
      "h": 826,
      "alt": "Zweiteilige Abbildung aus Artikel 10: ein Pfeiler aus zwei Steinblöcken unter einer Horizontallast und ein Diagramm der Traglast über der Reibung, in dem die übliche untere Schranke bei einem Reibungsbeiwert von 1/√2 schlagartig abfällt.",
      "caption": "Artikel 10. (a) Der abgestützte Pfeiler aus zwei Blöcken. (b) Traglastfaktor über der Reibung: Die korrigierte Schranke folgt dem exakten Wert, die konvexe Ausgangsschranke fällt bei μ = 1/√2 unstetig ab, und die assoziierte Schranke schießt in einen unsicheren Bereich hinaus. Grüne Punkte sind exakte rationale Zertifikate, in Lean geprüft."
    },
    {
      "k": "p",
      "t": "Für Boden und Fels erweist sich die Reduktion nach Davis von 1968 über einen ganzen Bereich von Dilatanzwinkeln als unsicher. An einer reproduzierbaren Blockanordnung überschätzt sie die wahre Traglast bei zwei dieser Winkel um 9,1 % bzw. 16,24 %, während assoziierte Plastizität sie um 24,3 % überschätzt."
    },
    {
      "k": "quote",
      "t": "„Konservativ“ ist eine Behauptung mit Geltungsbereich. Diese Artikel finden, wo der Bereich endet."
    },
    {
      "k": "p",
      "t": "Die Artikel 06 und 07 fragen nach der kleinsten Energie der Bodenbewegung, gemessen als Arias-Intensität, die einen schlanken kippenden Block umstürzt oder ein Reibungspendellager auf eine gegebene Verschiebung treibt, über alle möglichen Anregungen. Für den Block ist das Infimum in normierten Einheiten exakt 2 bei einer Stoßzahl 0 < r ≤ 1/2, angenähert durch Umstürzen in endlicher Zeit, und für jedes r über 1/2 unterbietet es ein einzelner Stoß: ein Phasenübergang."
    },
    {
      "k": "p",
      "t": "Beim Isolator wächst die optimale Zahl der Richtungsumkehrungen mit abnehmender Reibung über eine unendliche Kaskade von Übergängen erster Ordnung. Monotones Schieben ist oberhalb von μ = 0,37315… optimal, und wenn die normierte Reibung gegen null strebt, nähert sich das Minimum 16μ/π, dem Doppelten der äquivalent-linearen Vorhersage (Den Hartog). Artikel 05 formuliert das allgemeine Gesetz: Im Grenzfall schwacher Dissipation schätzt die äquivalente Linearisierung die zum Versagen nötige Energie für Dämpfer mit Geschwindigkeitsexponent α um einen exakten Faktor 2/(α + 1) falsch ein. Sie ist konservativ für Coulomb-Reibung und sublineare Flüssigkeitsdämpfer, exakt nur für lineare viskose Dämpfung und nicht konservativ für superlinearen Strömungswiderstand."
    },
    {
      "k": "h",
      "t": "Zwei Gebäude nebeneinander und der Preis fehlender Vorwarnung"
    },
    {
      "k": "p",
      "t": "Hier greifen die beiden Stränge ineinander. Artikel 17 fragt, wie weit sich zwei lineare Schwinger unter einem Antwortspektrum gegeneinander verschieben können; das ist die Frage hinter den Abstandsregeln für Gebäude in ASCE 7-22 §12.12.2 und EN 1998-1 §4.4.2.7. Es ist ein Problem minimalen Maßes über Radon-Maßen und wird exakt gelöst. Im Grenzfall langsamer Einhüllender hat es eine geschlossene Lösung in zwei Bereichen, mit einem expliziten Punkt, an dem die SRSS-Regel überschritten wird, und das Extremum bei gleichen Radien ist das √2-Fache der Grenzregel der Spektraldifferenz."
    },
    {
      "k": "p",
      "t": "Artikel 19 bringt Fließasymmetrie in dasselbe Paar. Zwei identische lineare Gebäude stoßen nie aneinander, und Artikel 17 liefert einen sicheren Bereich für SRSS, wenn sie sich unterscheiden; Fließasymmetrie zerstört diese Auslöschung. Der Artikel beweist fünf exakte Theoreme und prüft sie mit vier Hysteresemodellen: Eine universelle Schranke über den Play-Operator gilt mit 0 Verletzungen in 2.384 Paaren aus Aufzeichnung und Konfiguration und mit 0 in 1.043 in einer zweiten Studie. Ist ein Gebäude elastisch und das andere für einen Festigkeitsabminderungsfaktor von 6 bemessen, beide mit einer Periode von 1,0 s, wird die SRSS der erreichten Spitzenwerte je nach Modell bei 55,7 % bis 63,1 % der Aufzeichnungen überschritten. Das äquivalent-lineare DDC liegt stets unter SRSS, und 1.341 Zeitverläufe mit OpenSeesPy bestätigen den Trend."
    },
    {
      "k": "quote",
      "t": "Nach linearer Theorie schwingen die Zwillinge im Gleichtakt. Lässt man einen von ihnen fließen, wird die Abstandsregel bei den meisten Aufzeichnungen überschritten."
    },
    {
      "k": "p",
      "t": "Artikel 16 beziffert den Preis der Vorwarnung selbst: was es einen wegbegrenzten Isolator kostet, die Bodenbewegung verspätet zu erkennen. Es gibt einen scharfen Grenzweg, unterhalb dessen der Regelaufwand im ungünstigsten Fall wie 1/δ divergiert. Über das Kontinuum von Impulsen des Artikels ist die Konstante exakt v²/4, das Doppelte des Werts für die beiden extremen Impulse. Ohne Vorausschau und mit 0,25 m Weg zeigt ein exaktes rationales Zertifikat, dass die Kosten mindestens 19,80 % über denen des reinen Trägheits-Extrempaars liegen. Bei 83 aufgezeichneten Bodenbewegungen, die beim Entwurf nicht verwendet wurden, senkt eine Vorausschau von 2 Sekunden das Aufwandsverhältnis von etwa 8,6 auf etwa 1,5; diese letzte Zahl ist numerisch und bedingt, kein Theorem."
    },
    {
      "k": "h",
      "t": "Ein Computer, der den Beweis prüft: Netze, Fachwerke, Seile und Sensoren"
    },
    {
      "k": "p",
      "t": "Artikel 08 verlangt von niemandem, dem Finite-Elemente-Solver zu vertrauen. Ein nicht vertrauenswürdiger Solver für die 3D-Elastizität mit quadratischen Tetraederelementen erzeugt equilibrierte Spannungen auf Alfeld-Zerlegungen, wobei jedes Gleichgewichtsresiduum über den rationalen Zahlen exakt null ist, und ein in Lean 4 bewiesenes Prüfprogramm nimmt sie an oder weist sie zurück. Es rechnet bis zu 50.400 Teiltetraeder (245.889 Freiheitsgrade) in 33,9 s nach, und an der Fichera-Ecke senkte adaptive Verfeinerung die zertifizierte Schranke des relativen Fehlers von 51,39 % auf 21,38 %."
    },
    {
      "k": "p",
      "t": "Artikel 12 nimmt sich gewichtsminimale Fachwerke unter Berücksichtigung des Euler-Knickens vor. Die naheliegende Abkürzung, die plastische Michell-Lösung umzuskalieren, liefert Entwürfe, die bis zu 39,7 % schwerer sind als zertifiziert zulässige Entwürfe. Die globale Optimalität wird mit verzweigten Positivstellensatz-Bäumen zertifiziert, und bei elastischen Fachwerken liegt das Optimum auf einem entarteten Ast, der vom Inneren des Entwurfsraums getrennt ist."
    },
    {
      "k": "p",
      "t": "Artikel 13 prüft die Superstabilität nach Connelly für Tensegrity-Strukturen in exakter rationaler Arithmetik, mit Schranken für das Zurückschnappen eines erschlaffenden Seilpaars. Artikel 15 fragt, was Schwingungsmessungen zertifizieren können. Bei einem elastisch-ideal plastischen Schubgebäude legt die vollständige Menge der Eigenfrequenzen die plastische Traglast nicht fest, und der Artikel schränkt die Mehrdeutigkeit exakt ein. Vollständige modale Daten, gemessen im ersten und im obersten Geschoss, legen dagegen jedes Steifigkeits- und Massenverhältnis bis auf einen Maßstabsfaktor fest, ohne Vorwissen über die Massen. Zusammenhängende Sensoranordnungen am Fuß oder am Dach haben exakte Schwellen, gemessen in der Zahl instrumentierter Geschosse, an denen die Rekonstruktion der Steifigkeiten von möglich zu unmöglich umschlägt, sofern die Massen bekannt sind: bei einer Anordnung am Fuß die instrumentierten Massen und die Gesamtmasse oberhalb der Anordnung, bei einer Anordnung am Dach die instrumentierten Massen am Dach. Mit zwei gemessenen Eigenformen und bekannten Massen lässt sich die Traglast unter einer angegebenen Bedingung zertifizieren, selbst wenn die Steifigkeiten der oberen Geschosse nicht rekonstruierbar sind. Mehrere Fälle werden durch Krawczyk-Intervallbeweise mit 55 Stellen entschieden."
    },
    {
      "k": "p",
      "t": "Artikel 02 fragt, wann der dynamische starr-plastische Grenzübergang in einem gedämpften Schubstab mit der Energieminimierung vertauscht. Er findet einen trikritischen Punkt nahe α = 0,3873 und eine Abstrahlungslücke, die die Vertauschbarkeit bricht, bewiesen für ein reduziertes stationäres Kontaktmodell; das entsprechende Ergebnis für die partielle Differentialgleichung des Kontinuums bleibt offen. Artikel 18 über energetische untere Schranken für zweiachsiges Fließen und Torsion von Deckenscheiben ist eine frühe Arbeitsfassung: Er hat unsere interne Blindprüfung noch nicht durchlaufen, und seine Ergebnisse sind als Entwurf zu lesen."
    },
    {
      "k": "h",
      "t": "Zwei Stränge auf einen Blick"
    },
    {
      "k": "p",
      "t": "Strang 1 formuliert Theoreme und beweist sie, mit den Werkzeugen der angewandten Analysis: Theorie großer Abweichungen, Minimax-Regelung, Dualität von Radon-Maßen, symplektische Übertragungsmatrizen und inverse Spektraltheorie. Ausgewählte endlichdimensionale Aussagen, festgelegt in der Lean-Bibliothek des jeweiligen Artikels (Algebra, Matrizen, Energieungleichungen und rationale Zeugen), werden in Lean 4 erneut bewiesen, sodass der Computer bei diesen jeden Schritt prüft. Zahlen ohne geschlossene Form werden durch Intervallarithmetik mit gerichteter Rundung eingeschlossen oder exakt in rationaler Arithmetik berechnet. Die meisten richten sich an SIAM-Zeitschriften (SIAP, SICON), JMPS, CMAME und Structural and Multidisciplinary Optimization."
    },
    {
      "k": "p",
      "t": "Strang 2 geht von einem Tragwerk und einer Regel aus, die Ingenieure anwenden. Die Modelle sind nichtlinear: Fließgelenke, Kontakt, trockene Reibung, Kippschwingen, nicht assoziiertes Fließen. Die Bodenbewegungen sind aufgezeichnet, nicht synthetisch: Die Artikel 04 und 19 verwenden 149 Aufzeichnungen aus 21 Erdbeben zwischen 1999 und 2023 und werden beide mit OpenSeesPy 3.8.0 abgeglichen, während sich die Artikel 10 und 11 auf exakte rationale Zertifikate und Kollapszeugen stützen. Die geprüften Regeln werden Abschnitt für Abschnitt benannt (ASCE 7-22, Eurocode 8, SRSS, DDC nach Kasai, äquivalente Linearisierung, die Reduktion nach Davis), und versagt eine, sagt der Artikel, wo und um wie viel. Die meisten richten sich an Earthquake Engineering and Structural Dynamics (EESD), das International Journal of Solids and Structures, Computers and Geotechnics und Engineering Structures."
    },
    {
      "k": "table",
      "caption": "Die Ausgabe v8.3.0 in Zahlen. Jede Lean-Bibliothek baut mit null sorry und verwendet nur die Standardaxiome propext, Classical.choice und Quot.sound.",
      "head": [
        "Kennzahl",
        "Anzahl"
      ],
      "rows": [
        ["Artikel", "19"],
        ["Zenodo-Einträge (19 Artikel und das Gesamtarchiv)", "20"],
        ["Lean-4-Bibliotheken", "18"],
        ["Lean-Dateien", "88"],
        ["Bewiesene Deklarationen", "1.603"],
        ["davon theorem", "844"],
        ["davon lemma", "759"],
        ["Zeilen Lean-Code", "62.618"],
        ["sorry", "0"],
        ["Aufgezeichnete Akzelerogramme in den Artikeln 04 und 19", "149"],
        ["Erdbeben, aus denen diese Aufzeichnungen stammen", "21"],
        ["Stabileo-Berechnungen der Hauptserie in Artikel 04", "99.028"],
        ["Gesamtkampagne von Artikel 04, mit 54 Berechnungen mit verfeinerter Schrittweite", "99.082"],
        ["Zeitverläufe mit OpenSeesPy 3.8.0 in Artikel 19", "1.341"],
        ["Dateien mit Hashwert im Manifest mit Zeitstempel", "1.244"]
      ]
    },
    {
      "k": "table",
      "caption": "Strang 1: angewandte Mathematik, optimale Steuerung und formale Verifikation. Jeder DOI lässt sich über doi.org auflösen.",
      "head": [
        "Artikel",
        "Frage",
        "Zielzeitschrift",
        "DOI"
      ],
      "rows": [
        ["01", "Wann kollabiert ein elastoplastischer Schwinger unter Schwerelast bei schwacher zufälliger Anregung?", "JMPS / SIAP", "10.5281/zenodo.24876304"],
        ["02", "Vertauscht die Minimierung der Anregungsenergie mit dem starr-plastischen Grenzübergang in einem gedämpften Schubstab?", "IJSS / JMPS", "10.5281/zenodo.24876314"],
        ["08", "Lassen sich Fehlerschranken für 3D-Finite-Elemente exakt zertifizieren, mit einem maschinell geprüften Prüfprogramm?", "CMAME", "10.5281/zenodo.24876344"],
        ["09", "Was lässt sich über die Kollapswahrscheinlichkeit oberhalb einer deterministischen Energiebarriere beweisen?", "Structural Safety", "10.5281/zenodo.24876348"],
        ["12", "Ist ein gewichtsminimales Fachwerk mit Euler-Knicken global optimal, und lässt sich das zertifizieren?", "SMO", "10.5281/zenodo.24876358"],
        ["13", "Ist eine Tensegrity-Struktur superstabil, und wie weit kann ein erschlaffendes Seilpaar zurückschnappen?", "IJSS / JSV", "10.5281/zenodo.24876360"],
        ["14", "Wie knickt ein Stab auf zufällig verteilten Auflagern?", "SIAP", "10.5281/zenodo.24876362"],
        ["15", "Was kann ein vollständiges Schwingungsspektrum über die statische Tragfähigkeit zertifizieren?", "SIAP", "10.5281/zenodo.24876365"],
        ["16", "Was kostet es einen wegbegrenzten Isolator, das Erdbeben nicht im Voraus zu kennen?", "SICON", "10.5281/zenodo.24876369"],
        ["17", "Wie weit können sich zwei lineare Gebäude unter einem gemeinsamen Antwortspektrum gegeneinander verschieben?", "SIAP", "10.5281/zenodo.24876375"]
      ]
    },
    {
      "k": "table",
      "caption": "Strang 2: Ingenieurbau, Erdbebeningenieurwesen und Geotechnik sowie das Gesamtarchiv der Ausgabe v8.3.0. Jeder DOI lässt sich über doi.org auflösen.",
      "head": [
        "Artikel",
        "Frage",
        "Zielzeitschrift",
        "DOI"
      ],
      "rows": [
        ["03", "Ist der Grenzübergang von elastischer zu starrer Steifigkeit regulär, wenn die Anregungsenergie beschränkt ist?", "IJSS / JMPS", "10.5281/zenodo.24876316"],
        ["04", "Kann eine Querkrafteinhüllende die Lokalisierung des Kollapses in den oberen Geschossen biegesteifer Stahlrahmen verhindern?", "EESD / Engineering Structures", "10.5281/zenodo.24876324"],
        ["05", "Wann schätzt die äquivalente Linearisierung die zum Versagen nötige seismische Energie falsch ein?", "EESD / Earthquake Spectra", "10.5281/zenodo.24876333"],
        ["06", "Welches ist die kleinste Arias-Intensität, die einen kippenden Block umstürzt?", "EESD / PRSA", "10.5281/zenodo.24876337"],
        ["07", "Welches ist die kleinste Arias-Intensität, die ein Reibungspendellager auf eine gegebene Verschiebung treibt?", "EESD / SIAP", "10.5281/zenodo.24876341"],
        ["10", "Warum sinkt eine sichere untere Schranke für Trockenmauerwerk, wenn die Reibung steigt, und wie lässt sie sich korrigieren?", "IJSS / CMAME", "10.5281/zenodo.24876353"],
        ["11", "Wann ist die assoziierte Reduktion nach Davis für Boden und Fels unsicher?", "Computers and Geotechnics", "10.5281/zenodo.24876355"],
        ["18", "Energetische untere Schranken für zweiachsiges Fließen und Torsion von Deckenscheiben (Arbeitsfassung)", "Engineering Structures", "10.5281/zenodo.24876377"],
        ["19", "Hebt Fließasymmetrie die Abstandsregeln für benachbarte Gebäude aus?", "EESD", "10.5281/zenodo.24876385"],
        ["Gesamtarchiv", "Der vollständige öffentliche Stand: Manuskripte und Quellen, Lean-Bibliotheken und Verifikationsskripte", "—", "10.5281/zenodo.24876554"]
      ]
    },
    {
      "k": "h",
      "t": "Was bewiesen ist und was nicht"
    },
    {
      "k": "ul",
      "items": [
        "Die Lean-Bibliotheken prüfen ausgewählte, festgelegte endlichdimensionale Aussagen: Algebra, Matrizen, Energieungleichungen, Intervall- und rationale Zeugen, endlichdimensionale Maßtheorie. Die analytischen und stochastischen Teile, etwa die Freidlin–Wentzell-Abschätzungen in Artikel 01, markierte Poisson-Prozesse in Artikel 14 und die Schwach-*-Kompaktheit in Artikel 16, sind in den Manuskripten von Hand bewiesen und als solche gekennzeichnet.",
        "Die Modelle sind bewusst idealisiert: Schwinger, Schubketten, Archetyp-Rahmen, starre Blöcke. Eine für sie bewiesene Schranke ist kein Bemessungswert für ein reales Gebäude, und nichts hier ersetzt einen Normnachweis.",
        "Der nichtlineare dynamische Solver von Artikel 04 ist ein Forschungssolver, entwickelt im Pull Request #2740; die Bemessungs-App führt diese Analysen nicht aus.",
        "Artikel 18 ist eine Arbeitsfassung, und die Zielzeitschriften sind nur angestrebt."
      ]
    },
    {
      "k": "h",
      "t": "Wo man alles lesen, prüfen und ausführen kann"
    },
    {
      "k": "p",
      "t": "Jeder Artikel hat einen eigenen Zenodo-Eintrag mit dem Manuskript, gegebenenfalls Begleitmaterial, einem Artefaktarchiv und SHA-256-Prüfsummen. Das Gesamtarchiv ist der vollständige öffentliche Stand: die Manuskripte und ihre Quellen, die Lean-Bibliotheken und die Verifikationsskripte. Das Stabileo-Repository auf GitHub hostet unter research/papers einen Spiegel der Ausgabe, ohne die privaten internen Dateien. Unter stabileo.com/research haben die 19 Artikel einen eigenen Abschnitt, „Eigene Forschung von Stabileo“, mit ihren Zenodo-DOIs und einem Filter nach Strang. Sie stehen dort als „Vorgeschlagen“: zitiert, und keiner ist bisher eine ausführbare Seite."
    },
    {
      "k": "p",
      "t": "Wir haben die Manuskripte noch nicht auf arXiv oder einem anderen Preprint-Server veröffentlicht. Um festzuhalten, wann sie existierten, haben wir die Ausgabe deshalb auf Zenodo veröffentlicht und die kryptografischen Hashes in Bitcoin verankert. Die Liste der DOIs, ZENODO_DOIS.json, und ein Manifest, das alle 1.244 veröffentlichten Dateien mit SHA-256 hasht, tragen Zeitstempel von OpenTimestamps, eingereicht bei vier unabhängigen öffentlichen Kalendern. Beide Beweise sind inzwischen in Bitcoin bestätigt, in den Blöcken 978935, 978939 und 978951: Jeder kann prüfen, dass genau diese Dateien spätestens zum Zeitpunkt dieser Blöcke existierten."
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/tree/main/research/papers",
      "label": "lambdaclass/stabileo/research/papers",
      "t": "Die Ausgabe im Stabileo-Repository, mit den Lean-Bibliotheken und den Prüfprogrammen:"
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/main/research/papers/timestamps/README.md",
      "label": "So prüfen Sie die Zeitstempel",
      "t": "Prüfen Sie die OpenTimestamps-Beweise selbst gegen Bitcoin:"
    },
    {"k": "img", "base": "blog/research", "w": 1600, "h": 1000, "alt": "Die Seite Stabileo Research, „Forschung im konstruktiven Ingenieurbau“, mit dem Hinweis „Forschung, kein Bemessungswerkzeug“ und ihrem ersten ausführbaren Eintrag, dem Lee-Rahmen (1968), mit seinem Lastpfad.", "caption": "stabileo.com/research, wo die 19 Artikel einen eigenen Abschnitt haben."},
    {
      "k": "link",
      "slug": "research-tools-and-checking-our-tests",
      "t": "Wie Stabileo Research die Artikel prüft, die es ausführt, und seine eigenen Tests:"
    }
  ]
};

export default body;
