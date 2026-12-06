import type { PostBody } from '../../types';

const body: PostBody = {
  "title": "19 offene Fachartikel: bewiesene Theoreme und reale Erdbebenaufzeichnungen",
  "excerpt": "Wir haben 19 Arbeiten zur Strukturmechanik unter CC BY 4.0 veröffentlicht, mit 18 Beweisbibliotheken in Lean 4. Zehn sind angewandte Mathematik und formale Verifikation, neun Ingenieurbau, Erdbebeningenieurwesen und Geotechnik. Was sie fanden und was keine davon ist: ein Bemessungswerkzeug.",
  "blocks": [
    {
      "k": "p",
      "t": "Am 5. Dezember haben wir die Ausgabe v8.3.0 unserer Forschung zur Strukturmechanik veröffentlicht: 19 Manuskripte von Federico Carrone, Bautista Chesta und Diego Kingston (FIUBA und Stabileo) mit ihren Beweisen, Prüfprogrammen und Daten. Auf Zenodo gibt es 20 Einträge, einen pro Artikel und einen für das Gesamtarchiv, alle frei zugänglich unter CC BY 4.0. Zenodo enthält den vollständigen öffentlichen Stand, und das Stabileo-Repository auf GitHub hostet einen Spiegel der Ausgabe ohne die privaten internen Dateien."
    },
    {
      "k": "note",
      "t": "Forschung, kein Bemessungswerkzeug. Es handelt sich um Vorabdrucke: Keiner hat bisher die Begutachtung durch eine Fachzeitschrift durchlaufen, und die unten genannten Zeitschriften sind angestrebt, nicht zur Veröffentlichung angenommen. Nichts darin ändert, wie Stabileo ein Bemessungsergebnis berechnet."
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
      "k": "h",
      "t": "Zwei Arten von Artikeln"
    },
    {
      "k": "p",
      "t": "Die 19 Artikel teilen sich nicht nach Thema auf, sondern danach, was sie behaupten und wie die Behauptung geprüft wird. Zehn sind angewandte Mathematik: Sie fragen, was an einem mechanischen Modell exakt gilt, und antworten mit einem Theorem, einer scharfen Konstante und, für ausgewählte endlichdimensionale Aussagen, einem Beweis, den der Computer prüft. Die meisten richten sich an SIAM-Zeitschriften (SIAP, SICON), JMPS, CMAME und Structural and Multidisciplinary Optimization. Neun sind Ingenieurwesen: Sie fragen, was mit Rahmen, Isolatoren, Mauerwerk und Boden unter aufgezeichneten Erdbeben oder realen Lasten geschieht und wo die Regeln der Praxis versagen. Sie antworten mit nichtlinearer Simulation unter aufgezeichneten Bodenbewegungen, exakten Zertifikaten, einem unabhängigen zweiten Solver, wo einer anwendbar ist, und den Normabschnitten selbst. Die meisten richten sich an Earthquake Engineering and Structural Dynamics (EESD), das International Journal of Solids and Structures, Computers and Geotechnics und Engineering Structures."
    },
    {
      "k": "p",
      "t": "Erdbeben kommen in beiden Strängen vor, und genau darum geht es bei der Aufteilung. Artikel 17 beweist, wie weit sich zwei lineare Gebäude unter einem gemeinsamen Antwortspektrum gegeneinander verschieben können; Artikel 19 überträgt dieselbe Frage auf plastizierende Gebäude und 149 aufgezeichnete Bodenbewegungen und findet, wo die lineare Antwort nicht mehr gilt."
    },
    {
      "k": "h",
      "t": "Strang 1: was exakt gilt"
    },
    {
      "k": "p",
      "t": "Ein Artikel aus Strang 1 formuliert ein Theorem und beweist es. Die Werkzeuge sind die der angewandten Analysis: Theorie großer Abweichungen, Minimax-Regelung, Dualität von Radon-Maßen, symplektische Übertragungsmatrizen und inverse Spektraltheorie. Ausgewählte endlichdimensionale Aussagen, festgelegt in der Lean-Bibliothek des jeweiligen Artikels (Algebra, Matrizen, Energieungleichungen und rationale Zeugen), werden in Lean 4 erneut bewiesen, sodass der Computer bei diesen jeden Schritt prüft. Zahlen, die sich nicht in geschlossener Form schreiben lassen, werden durch Intervallarithmetik mit gerichteter Rundung eingeschlossen oder exakt in rationaler Arithmetik berechnet. Jeder Artikel gibt an, welche Aussagen maschinell geprüft und welche von Hand bewiesen sind."
    },
    {
      "k": "table",
      "caption": "Strang 1: angewandte Mathematik, optimale Steuerung und formale Verifikation.",
      "head": [
        "Artikel",
        "Frage",
        "Zielzeitschrift"
      ],
      "rows": [
        ["01", "Wann kollabiert ein elastoplastischer Schwinger unter Schwerelast bei schwacher zufälliger Anregung?", "JMPS / SIAP"],
        ["02", "Vertauscht die Minimierung der Anregungsenergie mit dem starr-plastischen Grenzübergang in einem gedämpften Schubstab?", "IJSS / JMPS"],
        ["08", "Lassen sich Fehlerschranken für 3D-Finite-Elemente exakt zertifizieren, mit einem maschinell geprüften Prüfprogramm?", "CMAME"],
        ["09", "Was lässt sich über die Kollapswahrscheinlichkeit oberhalb einer deterministischen Energiebarriere beweisen?", "Structural Safety"],
        ["12", "Ist ein gewichtsminimales Fachwerk mit Euler-Knicken global optimal, und lässt sich das zertifizieren?", "SMO"],
        ["13", "Ist eine Tensegrity-Struktur superstabil, und wie weit kann ein erschlaffendes Seilpaar zurückschnappen?", "IJSS / JSV"],
        ["14", "Wie knickt ein Stab auf zufällig verteilten Auflagern?", "SIAP"],
        ["15", "Was kann ein vollständiges Schwingungsspektrum über die statische Tragfähigkeit zertifizieren?", "SIAP"],
        ["16", "Was kostet es einen wegbegrenzten Isolator, das Erdbeben nicht im Voraus zu kennen?", "SICON"],
        ["17", "Wie weit können sich zwei lineare Gebäude unter einem gemeinsamen Antwortspektrum gegeneinander verschieben?", "SIAP"]
      ]
    },
    {
      "k": "ul",
      "items": [
        "Artikel 01: Bei einem elastoplastischen Schwinger, der durch die Schwerelast (P-Δ) destabilisiert und durch schwaches weißes Rauschen angeregt wird, stellt das erste Fließen die Kollapsuhr. Die mittleren Zeiten bis zum ersten Fließen, bis zum Eintritt in das Einzugsgebiet der Instabilität und bis zum Erreichen der Kollapsverschiebung haben denselben Freidlin–Wentzell-Exponenten, S = c(1 − θ)·Fy·qy, solange die Verfestigung unter dem Steifigkeitsverhältnis der Schwerelast bleibt (α < θ). Jeder deterministische Pfad zum Kollaps kostet strikt mehr, ohne Verfestigung bei θ = 0,2 mindestens das Fünffache. Erreicht die kinematische Verfestigung das Steifigkeitsverhältnis der Schwerelast, springt die Ratenfunktion: ein Phasenübergang mit eigener Skalierung. Bei zweigeschossigen dualen Rahmensystemen entscheidet eine einzige Umlagerungskennzahl, welcher von zwei Kollapsmechanismen eintritt.",
        "Artikel 14: Ein Balken auf Lagerpolstern mit zufälligen Abständen knickt unter einer Last, die durch seine einzige längste Lücke bestimmt wird, sobald jede Lücke um die Nachgiebigkeit ihrer Nachbarn korrigiert ist. Der Beweis führt über symplektische 4×4-Übertragungsmatrizen und eine Matrix-Riccati-Rekursion, und die zentrierte Knicklänge folgt einer um diese Nachgiebigkeit verschobenen Gumbel-Extremwertverteilung.",
        "Artikel 15: Bei einem elastisch-ideal plastischen Schubgebäude legt die vollständige Menge der Eigenfrequenzen die plastische Traglast nicht fest, und der Artikel schränkt die Mehrdeutigkeit exakt ein. Vollständige modale Daten, gemessen im ersten und im obersten Geschoss, legen jedes Steifigkeits- und Massenverhältnis bis auf einen Maßstabsfaktor fest, ohne Vorwissen über die Massen. Zusammenhängende Sensoranordnungen am Fuß oder am Dach haben exakte Schwellen, gemessen in der Zahl instrumentierter Geschosse, an denen die Rekonstruktion der Steifigkeiten von möglich zu unmöglich umschlägt, sofern die Massen bekannt sind: bei einer Anordnung am Fuß die instrumentierten Massen und die Gesamtmasse oberhalb der Anordnung, bei einer Anordnung am Dach die instrumentierten Massen am Dach. Mit zwei gemessenen Eigenformen und bekannten Massen lässt sich die Traglast unter einer angegebenen Bedingung zertifizieren, selbst wenn die Steifigkeiten der oberen Geschosse nicht rekonstruierbar sind. Mehrere Fälle werden durch Krawczyk-Intervallbeweise mit 55 Stellen entschieden.",
        "Artikel 16: der exakte Minimax-Preis fehlender Vorausschau bei einem wegbegrenzten Isolator. Wird die Bodenbewegung verspätet erkannt, gibt es einen scharfen Grenzweg, unterhalb dessen der Regelaufwand im ungünstigsten Fall wie 1/δ divergiert. Über das Kontinuum von Impulsen des Artikels ist die Konstante exakt v²/4, das Doppelte des Werts für die beiden extremen Impulse. Ohne Vorausschau und mit 0,25 m Weg zeigt ein exaktes rationales Zertifikat, dass die Kosten mindestens 19,80 % über denen des reinen Trägheits-Extrempaars liegen. Bei 83 aufgezeichneten Bodenbewegungen, die beim Entwurf nicht verwendet wurden, senkt eine Vorausschau von 2 Sekunden das Aufwandsverhältnis von etwa 8,6 auf etwa 1,5; diese letzte Zahl ist numerisch und bedingt.",
        "Artikel 17: Die größte Relativverschiebung zweier linearer Schwinger unter einem Antwortspektrum ist ein Problem minimalen Maßes über Radon-Maßen und wird exakt gelöst. Im Grenzfall langsamer Einhüllender hat es eine geschlossene Lösung in zwei Bereichen, mit einem expliziten Punkt, an dem die Regel der Quadratwurzel aus der Summe der Quadrate (SRSS) überschritten wird, und das Extremum bei gleichen Radien ist das √2-Fache der Grenzregel der Spektraldifferenz. Die Abstandsregeln für Gebäude in ASCE 7-22 §12.12.2 und EN 1998-1 §4.4.2.7 behandeln genau diese Frage.",
        "Artikel 08: garantierte Fehlerschranken für die 3D-Elastizität mit quadratischen Tetraederelementen, exakt berechnet. Ein nicht vertrauenswürdiger Solver erzeugt equilibrierte Spannungen auf Alfeld-Zerlegungen, wobei jedes Gleichgewichtsresiduum über den rationalen Zahlen exakt null ist; ein in Lean 4 bewiesenes Prüfprogramm nimmt sie an oder weist sie zurück. Es rechnet bis zu 50.400 Teiltetraeder (245.889 Freiheitsgrade) in 33,9 s nach, und an der Fichera-Ecke senkte adaptive Verfeinerung die zertifizierte Schranke des relativen Fehlers von 51,39 % auf 21,38 %.",
        "Artikel 12: gewichtsminimale Fachwerke unter Berücksichtigung des Euler-Knickens. Aus der plastischen Michell-Lösung skalierte Entwürfe sind bis zu 39,7 % schwerer als zertifiziert zulässige Entwürfe. Die globale Optimalität wird mit verzweigten Positivstellensatz-Bäumen zertifiziert, und bei elastischen Fachwerken liegt das Optimum auf einem entarteten Ast, der vom Inneren des Entwurfsraums getrennt ist.",
        "Artikel 02, 09 und 13: wann der dynamische starr-plastische Grenzübergang in einem gedämpften Schubstab mit der Energieminimierung vertauscht, mit einem trikritischen Punkt nahe α = 0,3873 und einer Abstrahlungslücke, die die Vertauschbarkeit bricht, bewiesen für ein reduziertes stationäres Kontaktmodell, während das entsprechende Ergebnis für die partielle Differentialgleichung des Kontinuums offen bleibt (02); eine nicht asymptotische Schranke für die Kollapswahrscheinlichkeit oberhalb einer deterministischen Energiebarriere, aufgebaut auf den Gaußmaßen von Mathlib (09); und die Superstabilität nach Connelly für Tensegrity-Strukturen, geprüft in exakter rationaler Arithmetik, mit Schranken für das Zurückschnappen eines erschlaffenden Seilpaars (13)."
      ]
    },
    {
      "k": "h",
      "t": "Strang 2: was unter echten Erdbeben geschieht"
    },
    {
      "k": "p",
      "t": "Ein Artikel aus Strang 2 geht von einem Tragwerk und einer Regel aus, die Ingenieure anwenden. Die Modelle sind nichtlinear: Fließgelenke, Kontakt, trockene Reibung, Kippschwingen, nicht assoziiertes Fließen. Die Bodenbewegungen sind aufgezeichnet, nicht synthetisch: Die Artikel 04 und 19 verwenden 149 Aufzeichnungen aus 21 Erdbeben zwischen 1999 und 2023. Die Artikel 04 und 19 werden mit einem unabhängigen Solver, OpenSeesPy 3.8.0, abgeglichen, und die inkrementellen dynamischen Analysen von Artikel 04 laufen auf Stabileos eigenem nichtlinearen Solver, mit Bandfaktorisierung und Woodbury-Aktualisierungen. Die Artikel 10 und 11 stützen sich stattdessen auf exakte rationale Zertifikate und Kollapszeugen. Die geprüften Regeln werden Abschnitt für Abschnitt benannt: ASCE 7-22, Eurocode 8, SRSS, DDC nach Kasai, äquivalente Linearisierung, die Reduktion nach Davis. Versagt eine Regel, sagt der Artikel, wo und um wie viel."
    },
    {
      "k": "table",
      "caption": "Strang 2: Ingenieurbau, Erdbebeningenieurwesen und Geotechnik.",
      "head": [
        "Artikel",
        "Frage",
        "Zielzeitschrift"
      ],
      "rows": [
        ["03", "Ist der Grenzübergang von elastischer zu starrer Steifigkeit regulär, wenn die Anregungsenergie beschränkt ist?", "IJSS / JMPS"],
        ["04", "Kann eine Querkrafteinhüllende die Lokalisierung des Kollapses in den oberen Geschossen biegesteifer Stahlrahmen verhindern?", "EESD / Engineering Structures"],
        ["05", "Wann schätzt die äquivalente Linearisierung die zum Versagen nötige seismische Energie falsch ein?", "EESD / Earthquake Spectra"],
        ["06", "Welches ist die kleinste Arias-Intensität, die einen kippenden Block umstürzt?", "EESD / PRSA"],
        ["07", "Welches ist die kleinste Arias-Intensität, die ein Reibungspendellager auf eine gegebene Verschiebung treibt?", "EESD / SIAP"],
        ["10", "Warum sinkt eine sichere untere Schranke für Trockenmauerwerk, wenn die Reibung steigt, und wie lässt sie sich korrigieren?", "IJSS / CMAME"],
        ["11", "Wann ist die assoziierte Reduktion nach Davis für Boden und Fels unsicher?", "Computers and Geotechnics"],
        ["18", "Energetische untere Schranken für zweiachsiges Fließen und Torsion von Deckenscheiben (Arbeitsfassung)", "Engineering Structures"],
        ["19", "Hebt Fließasymmetrie die Abstandsregeln für benachbarte Gebäude aus?", "EESD"]
      ]
    },
    {
      "k": "ul",
      "items": [
        "Artikel 04: Idealisierte, ebene, unausgefachte biegesteife Stahlrahmen, die mit dem Kraftverlauf des Ersatzkraftverfahrens nach ASCE 7-22 dimensioniert sind, neigen zum Kollaps in den oberen Geschossen. Ein Schubkontinuum mit parabolischer Steifigkeit hat ungerade Legendre-Polynome als Eigenformen, was eine Vergrößerung in geschlossener Form für die oberen Geschosse liefert. An Archetypen mit 4 bis 20 Geschossen, 149 Aufzeichnungen und 99.028 Stabileo-Berechnungen der Hauptserie, abgeglichen mit OpenSeesPy: Im 8-geschossigen Rahmen mit modaler Dämpfung senkt die Umverteilung der Stockwerksquerkraft die Kollapslokalisierung in der oberen Hälfte von 73,2 % auf 3,4 %, bei 1,3 % weniger Stahl und einer um 24,4 % höheren Kollapsintensität. Die Einhüllende für die oberen Geschosse beseitigt maßgebende Kollapse im obersten Geschoss (0 von 149) bei 8 bis 20 Geschossen. Sie übertrifft die Verteilung nach Chao–Goel–Lee bei 8 und 12 Geschossen deutlich; bei 20 Geschossen ist der Vergleich nicht entschieden. Die Archetypen lassen den Mindestwert der Fundamentquerkraft nach ASCE 7-22 außer Acht, und jeder 20-geschossige Archetyp überschreitet die Grenze des Stabilitätsbeiwerts; es sind daher Forschungsmodelle, keine normgerechten Bemessungen.",
        "Artikel 19: Zwei identische lineare Gebäude stoßen nie aneinander, und Artikel 17 liefert einen sicheren Bereich für SRSS, wenn sie sich unterscheiden. Fließasymmetrie zerstört diese Auslöschung. Der Artikel beweist fünf exakte Theoreme und prüft sie mit vier Hysteresemodellen: Eine universelle Schranke über den Play-Operator gilt mit 0 Verletzungen in 2.384 Paaren aus Aufzeichnung und Konfiguration (und 0 in 1.043 in einer zweiten Studie). Ist ein Gebäude elastisch und das andere für einen Festigkeitsabminderungsfaktor von 6 bemessen, beide mit einer Periode von 1,0 s, wird die SRSS der erreichten Spitzenwerte je nach Modell bei 55,7 % bis 63,1 % der Aufzeichnungen überschritten; das äquivalent-lineare DDC liegt stets unter SRSS; und 1.341 Zeitverläufe mit OpenSeesPy bestätigen den Trend.",
        "Artikel 06 und 07: die kleinste Energie der Bodenbewegung, gemessen als Arias-Intensität, die einen schlanken kippenden Block umstürzt oder ein Reibungspendellager auf eine gegebene Verschiebung treibt, über alle möglichen Anregungen. Für den Block ist das Infimum in normierten Einheiten exakt 2 bei einer Stoßzahl 0 < r ≤ 1/2, angenähert durch Umstürzen in endlicher Zeit, und für jedes r über 1/2 unterbietet es ein einzelner Stoß: ein Phasenübergang. Beim Isolator wächst die optimale Zahl der Richtungsumkehrungen mit abnehmender Reibung über eine unendliche Kaskade von Übergängen erster Ordnung; monotones Schieben ist oberhalb von μ = 0,37315… optimal, und wenn die normierte Reibung gegen null strebt, nähert sich das Minimum 16μ/π, dem Doppelten der äquivalent-linearen Vorhersage (Den Hartog).",
        "Die Artikel 10 und 11 untersuchen die nicht assoziierte Traglastanalyse mit Reibung. An einem Mauerwerkspfeiler aus zwei Blöcken fällt die übliche konvexe untere Schranke um mindestens 0,3685 genau dort, wo die Reibung 1/√2 erreicht, obwohl mehr Reibung den Pfeiler nur tragfähiger machen kann. Die Ursache ist ein unbelasteter Kontakt, der kostenloses aufgeteiltes Gleiten erlaubt; eine lokale Vorzeichenbedingung beseitigt es, und exakte rationale Zertifikate liefern lückenlose untere Schranken. Für Boden und Fels erweist sich die Reduktion nach Davis von 1968 über einen ganzen Bereich von Dilatanzwinkeln als unsicher: An einer reproduzierbaren Blockanordnung überschätzt sie die wahre Traglast bei zwei dieser Winkel um 9,1 % bzw. 16,24 %, während assoziierte Plastizität sie um 24,3 % überschätzt.",
        "Artikel 03 und 05: Unter Anregung mit beschränkter Energie ist der Übergang zu einer starren Basis ein singulärer Grenzübergang: Die zum Erreichen einer Verschiebung nötige Energie springt um mindestens ein Massenverhältnis, und der vorhergesagte Kollapsmechanismus kann sich umkehren (03). Im Grenzfall schwacher Dissipation schätzt die äquivalente Linearisierung die zum Versagen nötige Energie für Dämpfer mit Geschwindigkeitsexponent α um einen exakten Faktor 2/(α + 1) falsch ein: konservativ für Coulomb-Reibung und sublineare Flüssigkeitsdämpfer, exakt nur für lineare viskose Dämpfung, nicht konservativ für superlinearen Strömungswiderstand (05).",
        "Artikel 18 ist eine frühe Arbeitsfassung. Er hat unsere interne Blindprüfung noch nicht durchlaufen, und seine Ergebnisse sind als Entwurf zu lesen."
      ]
    },
    {
      "k": "h",
      "t": "Warum die beiden Stränge zusammengehören"
    },
    {
      "k": "p",
      "t": "Simulation allein zeigt, dass eine Regel in den gerechneten Fällen versagt hat. Ein Theorem zeigt, wo sie versagen muss und um wie viel, und dann zeigt die Simulation mit echten Aufzeichnungen, wie oft das in der Praxis vorkommt. Die Stränge sind bewusst gepaart: Artikel 17 beweist das lineare Bild der Gebäudeabstände, und Artikel 19 zeigt, dass Fließen es aufhebt; Artikel 05 beweist das Versagensgesetz der äquivalenten Linearisierung bei schwacher Dissipation, und Artikel 07 findet, dass sich das Minimum des Reibungspendellagers dem Doppelten seines äquivalent-linearen Werts nähert, wenn die Reibung gegen null strebt; die Artikel 10 und 11 beweisen, warum die Reduktion nach Davis und die konvexen Relaxationen versagen, und liefern zertifizierte Schranken, die nicht versagen."
    },
    {
      "k": "p",
      "t": "Die Ingenieursarbeit fließt auch in die Software zurück. Artikel 04 läuft auf Stabileos nichtlinearem dynamischem Solver, der in 47 von 48 Referenzfällen mit OpenSeesPy 3.8.0 übereinstimmt. Die eine Abweichung ging auf einen Fehler in OpenSees selbst zurück: IMKBilin::revertToLastCommit() stellt seine Tangentensteifigkeit nicht wieder her, und die maximale bezogene Stockwerksverschiebung (Drift-Verhältnis) im vierten Geschoss eines Kontrollrahmens springt von 7,72 % auf 10,03 %. Wir haben das als Fehlerbericht für OpenSees aufgeschrieben."
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/main/research/papers/docs/errata/OPENSEES-3.8.0-IMKBilin-rollback-bug-report.md",
      "label": "Fehlerbericht zu IMKBilin in OpenSees 3.8.0",
      "t": "Der Fehler, wie er sich reproduzieren lässt, und die A/B-Rahmen, die ihn aufdecken:"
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
        "Der nichtlineare dynamische Solver von Artikel 04 liegt im Pull Request #2740 und ist noch nicht in main. Die App führt diese Analysen nicht aus.",
        "Artikel 18 ist eine Arbeitsfassung, und die Zielzeitschriften sind nur angestrebt."
      ]
    },
    {
      "k": "h",
      "t": "Wo alles zu finden ist"
    },
    {
      "k": "p",
      "t": "Jeder Artikel hat einen eigenen Zenodo-Eintrag mit dem Manuskript, gegebenenfalls Begleitmaterial, einem Artefaktarchiv und SHA-256-Prüfsummen. Das Gesamtarchiv ist der vollständige öffentliche Stand: die Manuskripte und ihre Quellen, die Lean-Bibliotheken und die Verifikationsskripte. Das Stabileo-Repository auf GitHub hostet unter research/papers einen Spiegel der Ausgabe, ohne die privaten internen Dateien, und die 19 Artikel stehen im Katalog unter stabileo.com/research als „Vorgeschlagen“: Sie werden dort zitiert, und keiner ist bisher eine ausführbare Seite. Die Liste der DOIs und ein Manifest mit dem Hashwert jeder veröffentlichten Datei tragen Zeitstempel von OpenTimestamps, eingereicht bei vier unabhängigen öffentlichen Kalendern, die sie in Bitcoin verankern."
    },
    {
      "k": "table",
      "caption": "Die 20 Zenodo-Einträge der Ausgabe v8.3.0. Jeder DOI lässt sich über doi.org auflösen.",
      "head": [
        "Artikel",
        "Strang",
        "DOI"
      ],
      "rows": [
        ["Gesamtarchiv", "Beide", "10.5281/zenodo.24876554"],
        ["01", "Mathematik", "10.5281/zenodo.24876304"],
        ["02", "Mathematik", "10.5281/zenodo.24876314"],
        ["03", "Ingenieurwesen", "10.5281/zenodo.24876316"],
        ["04", "Ingenieurwesen", "10.5281/zenodo.24876324"],
        ["05", "Ingenieurwesen", "10.5281/zenodo.24876333"],
        ["06", "Ingenieurwesen", "10.5281/zenodo.24876337"],
        ["07", "Ingenieurwesen", "10.5281/zenodo.24876341"],
        ["08", "Mathematik", "10.5281/zenodo.24876344"],
        ["09", "Mathematik", "10.5281/zenodo.24876348"],
        ["10", "Ingenieurwesen", "10.5281/zenodo.24876353"],
        ["11", "Ingenieurwesen", "10.5281/zenodo.24876355"],
        ["12", "Mathematik", "10.5281/zenodo.24876358"],
        ["13", "Mathematik", "10.5281/zenodo.24876360"],
        ["14", "Mathematik", "10.5281/zenodo.24876362"],
        ["15", "Mathematik", "10.5281/zenodo.24876365"],
        ["16", "Mathematik", "10.5281/zenodo.24876369"],
        ["17", "Mathematik", "10.5281/zenodo.24876375"],
        ["18", "Ingenieurwesen", "10.5281/zenodo.24876377"],
        ["19", "Ingenieurwesen", "10.5281/zenodo.24876385"]
      ]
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
    {"k": "img", "base": "blog/research", "w": 1600, "h": 1000, "alt": "Die Seite Stabileo Research, „Forschung im konstruktiven Ingenieurbau“, mit dem Hinweis „Forschung, kein Bemessungswerkzeug“ und ihrem ersten ausführbaren Eintrag, dem Lee-Rahmen (1968), mit seinem Lastpfad.", "caption": "stabileo.com/research, wo die 19 Artikel in den Katalog aufgenommen werden."},
    {
      "k": "link",
      "slug": "research-tools-and-checking-our-tests",
      "t": "Wie Stabileo Research die Artikel prüft, die es ausführt, und seine eigenen Tests:"
    }
  ]
};

export default body;
