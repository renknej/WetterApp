export function InfoPage() {
  return (
    <div>
      <h1>Unsicherheit der Vorhersage verstehen</h1>
      <p>
        Eine Wettervorhersage ist keine Gewissheit, sondern eine Einschätzung dessen, was
        wahrscheinlich passieren wird. Die Unsicherheitsansicht zeigt daher nicht nur eine einzige
        Prognose, sondern wie stark 51 Modellläufe voneinander abweichen. Je weiter die Vorhersage
        in die Zukunft reicht, desto größer wird diese Streuung – und desto vorsichtiger sollten die
        Werte gelesen werden.
      </p>

      <h2>Was ist ein Ensemble?</h2>
      <p>
        Ein Ensemble besteht aus vielen Modellläufen, die von der gleichen Ausgangslage starten,
        aber mit leicht variierten Startbedingungen und Modellannahmen gerechnet werden. Dadurch
        entstehen 51 mögliche Wetterverläufe für denselben Ort und denselben Zeitpunkt – statt nur
        einer einzigen Prognose.
      </p>
      <p>
        Die Daten stammen aus der Open-Meteo Ensemble API mit dem Modell{' '}
        <strong>ecmwf_ifs025</strong> – dem 51-köpfigen Ensemble des ECMWF IFS mit einer Auflösung
        von 0,25°. Die Mitgliederzahl wird aus den zurückgegebenen Daten ermittelt und kann sich
        daher in Einzelfällen von 51 unterscheiden.
      </p>

      <h2>Was bedeuten 25–75 % und 10–90 %?</h2>
      <p>
        Die Bänder sind Quantile der Ensemblemitglieder: Das Band von 25–75 % umschließt die
        mittleren 50 % der Mitglieder – also die Hälfte aller Läufe. Das Band von 10–90 % umschließt
        die mittleren 80 % der Mitglieder und zeigt damit einen deutlich weiteren Bereich möglicher
        Ergebnisse.
      </p>
      <p>
        Beispiel: Steht bei der Tageshöchsttemperatur „25–75 %: 12–15 °C · 10–90 %: 10–17 °C“,
        liegen 50 % der 51 Läufe zwischen 12 °C und 15 °C und 80 % der Läufe zwischen 10 °C und 17
        °C. Die Linie in der Mitte ist der Median, also der Wert, bei dem die Hälfte der Läufe
        darunter und die Hälfte darüber liegt.
      </p>

      <h2>Warum weichen die Linien voneinander ab?</h2>
      <p>
        Die Unsicherheit wächst mit dem Vorhersagezeitraum: Je weiter in die Zukunft gerechnet wird,
        desto mehr verzweigen sich die möglichen Verläufe, weil kleine Unterschiede in den
        Startbedingungen immer stärker wirken.
      </p>
      <p>
        Die gestrichelte Linie zeigt die deterministische Prognose. Diese kann ein anderes Modell
        oder den von Open-Meteo als „best match“ ausgewählten Modelllauf verwenden und muss daher
        nicht mit dem Ensemble-Median übereinstimmen – sie ist eine einzelne Einschätzung, keine
        Zusammenfassung aller 51 Läufe.
      </p>

      <h2>Warum steht beim Regen x von n?</h2>
      <p>
        Beim Niederschlag wird für jeden Tag gezählt, bei wie vielen Ensemblemitgliedern die
        24-Stunden-Summe mindestens 1 mm (≥ 1 mm) beträgt. Die Angabe „x von n“ bedeutet also: x der
        n gültigen Mitglieder prognostizieren mindestens 1 mm Regen an diesem Tag.
      </p>
      <p>
        Der Nenner n ist die Zahl der gültigen Mitglieder zu diesem Zeitpunkt – nicht pauschal 51.
        Fehlen einzelne Mitglieder für einen Zeitpunkt, wird der Anteil entsprechend auf die
        tatsächlich verfügbaren Läufe bezogen.
      </p>

      <h2>Was das Modell nicht abbildet</h2>
      <p>
        Selbst ein Ensemble bildet nicht alles ab: Lokale Gewitter, kleinräumige Schauer und andere
        sehr lokale Phänomene können in der Auflösung des Modells fehlen. Dazu kommen Modellfehler
        und gemeinsame systematische Fehler, die alle Mitglieder teilen, weil sie dasselbe Modell
        verwenden.
      </p>
      <p>
        Ensembles streuen oft zu wenig – Fachleute sprechen von Underdispersion: Die Bänder sind
        häufig enger als die tatsächlichen Abweichungen. Die Quantile sind daher keine Garantie
        dafür, dass der wirkliche Wert im Band liegt.
      </p>

      <h2>Grenzen</h2>
      <p>
        Die Bänder beschreiben, wie stark die Modellläufe streuen – sie sind keine Eintritts-
        wahrscheinlichkeit und keine Garantie. Weil Ensembles oft zu wenig streuen (Underdispersion)
        und gemeinsame systematische Fehler nicht vollständig abbilden, kann das tatsächliche Wetter
        auch außerhalb des 10–90-%-Bandes liegen. Die Gegenüberstellung mit der deterministischen
        Prognose macht sichtbar, dass unterschiedliche Modelle zu unterschiedlichen Ergebnissen
        kommen können.
      </p>

      <h2>Quellen</h2>
      <p>
        Daten: <a href="https://open-meteo.com/">Open-Meteo</a> (Open-Meteo, CC BY 4.0) – Ensemble
        API, Modell ecmwf_ifs025.
      </p>

      <p>
        <a href="#/">Zurück zum Wetter</a>
      </p>
    </div>
  );
}
