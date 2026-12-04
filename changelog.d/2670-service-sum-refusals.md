### Fixed

#### A service sum the engine refuses is a named refusal, not a crash (2026-12-02)

When the engine refused to add up the service load cases (a case it withholds, distorted shell elements summed beyond their bound, cases listing different shells), the reinforcement sheets and the Deflections table stopped with an error. They now refuse visibly instead: each beam and slab of the sheets has no service state, and where its depth does not spare the calculated deflection, its deflection step names the load cases and the engine's reason, or the load case that has no result of its own; the Deflections table shows the refused gravity sum and its reason and lists no deflections. The EN 1992 slab crack check refuses where the dead and live element fields do not list the same elements, instead of reading a missing one as zero.

#### A deflection that cannot be computed reads as not verified, not as no check (2026-12-02)

When the gravity load cases could not be added up for the deflection check (the engine refused the sum, or a loaded dead, live, roof, snow or rain case had no result of its own), every beam lost its deflection check without a word, and a loaded case without a result was left out of the sum, so the deflection read was under the dead load alone. Now such a case is never left out: every beam a deflection limit covers, concrete or steel, is listed as not verified with the load cases and the reason, in the verification verdict (a hold, never a pass), the calculation report, the memoria, the beam listing and the Deflections table, and the steel optimiser refuses its deflection criterion with the same reason. The CIRSOC 201 Tabla 24.2.2 readings refuse in the same way when one of their load sums cannot be formed.

#### Ordinary load plans are not refused by the deflection check (2026-12-02)

A reference load case (loads taken only by a composite case) and a case not solved on its own outside every combination, such as the flat-roof snow case a load plan writes, made every beam's deflection read as not verified; they are no longer waited for. A floor live load on a model with no dead load (self-weight off) now reads the immediate live-load deflection of the CIRSOC 201 Tabla 24.2.2 row instead of the long-term total, and a load sum that cannot be formed refuses only the Tabla 24.2.2 readings that use it: an unsolved snow case no longer blocks the ℓ/360 floor check.

#### A steel member's verdict carries its deflection check (2026-12-02)

A steel member checked to CIRSOC 301 took its verdict from its strength checks alone: a beam whose deflection exceeded its limit, or could not be computed, still read as passing in the verdict, the counts and the viewport. Its deflection now fails the verdict, or leaves it not verified with the reason, as it does for a concrete member.

#### Not-verified deflections in the Deflections table and in each language (2026-12-02)

The Deflections table shows each member whose deflection is not verified, with the reason, in its check column and in its CSV export, also under a service envelope. A refusal's reason is translated when it is shown: a language change after the calculation, a listing exported in another language, and the report follow the language they are shown in. The reinforcement sheets no longer wait for a reference load case.

#### Loads carried only through a composite case are in the deflection sums (2026-12-02)

A load in a reference case reaches a solved result only through the composite case that takes it. The deflection check, its CIRSOC 201 Tabla 24.2.2 readings and the reinforcement sheets' service groups left that composite out of their sums, so the reading checked the other loads alone: with the dead load in such a case, the long-term deflection was computed as if there were no dead load. The composite is now added to each sum whose load types it holds, once. Where it cannot be added without dropping or repeating a load (a factor other than 1, a solved case also taken in, a reference case in two composites, or dead and live loads in one composite where a reading needs them apart), the reading is not verified and names the cases. The zero dead-load baseline applies only when no dead load acts: Basic mode's self-weight counts as dead load, a loaded dead case left out of the calculation refuses, and a sum that gives no deflection for a member refuses the reading instead of reading zero. An engine reason in a listing or report exported in another language is in that language.

#### Roof plans in the reinforcement sheets read composite cases too (2026-12-02)

With roof live, snow or rain cases, the reinforcement sheets build their service sums from the same case selection as every other deflection reading. A load carried only through a composite case is now in each sum that holds its load type (the dead sum, the sustained sum's dead and live loads, and the total service combination) instead of making the sheets refuse its reference case as unsolved; a reference case taken by two composites still refuses, naming it. A stored service combination that leaves out a loaded dead case, or a case of a load type it takes (a composite added after the combinations were generated), now refuses the roof plan's deflection, naming the combination and the cases it leaves out, instead of reading a total without them. Eurocode quasi-permanent (6.16b) combinations are checked the same way as the characteristic (6.14b) ones. Alternative roof patterns are read: a combination may leave out a roof live, snow or rain case of an alternatives group from which it takes another case (D + Lr-A beside D + Lr-B, or two snow drift layouts, generated as alternatives). Two roof cases of one type that no alternatives group joins act together: a combination that takes one and leaves out the other refuses, naming them, as does a roof case no service combination takes. A Eurocode quasi-permanent (6.16b) combination that holds no live case refuses, naming the live cases, where the sheets apply a positive live share; an intentional zero share still reads it.

#### The engine's reason in a sheet's deflection step follows the reader's language (2026-12-02)

When the engine refuses to sum a member's service cases, the reinforcement sheets keep the engine's own reason and translate it where the step is shown, so switching the language translates it too instead of leaving it in the language the sheets were designed in.

#### Every load a solve applies enters the deflection sums once (2026-12-02)

A dead case that carries only self-weight in PRO is read as loaded, as the solver applies it. Cases with Solve unticked that a solved composite takes count like reference cases, and a zero-factor inclusion no longer makes a composite refuse. A reference case that a combination takes directly has no listed result, so the deflection check and the reinforcement sheets now refuse it by name instead of leaving its load out; an unsolved composite that carries reference loads refuses the same way. A composite of an empty dead reference and a loaded live reference no longer reads a null immediate deflection at ℓ/360. The deflection after attachment (ℓ/480, ℓ/240) is now the peak of λΔ·δ(all)(x) + δ(all)(x) − δ(D)(x) along the member instead of the sum of each field's own peak.

A composite that takes the same loaded case more than once now counts that case at the sum of its factors: at a total other than 1 the deflection check refuses by name instead of summing the load twice. A composite with Solve unticked that no combination uses no longer blocks the service sum of a load another, solved composite carries, and an empty case in a composite no longer makes the dead-load sum refuse.
