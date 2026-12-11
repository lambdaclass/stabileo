# ASCE strength combination generation

The US basis adapter now refuses automatic strength combinations when applied fluid pressure, earth pressure or temperature actions would be absent from the generated rules. Define project combinations covering those actions before design. Previously the generator returned numerical strength combinations and put the omitted symbols in a note.

For other automatic strength combinations, the reduced accompanying live load under §2.3.1 Exception 1 now ends at the converted 100 psf threshold. A pressure just above that threshold previously received the reduced factor because comparison included a numerical allowance. Regenerate and check saved US automatic combinations before reuse.
