# Ambiguous roof planes in automatic snow generation

## Snow on panels with an unresolved roof slope

An integration build could treat a panel as horizontal after the geometry resolver had rejected the pitched roof surface over it. A test panel spanning x = 1 to 2 m and y = 0 to 1 m beneath a single sloping carrier crossing y = 0.25 m previously received an inferred flat slope. The ASCE, EN (including UK) and TS generators now block this plan with the roof-plane diagnostic. Determinate pitched surfaces still use their resolved slope. Review saved snow cases if a loaded panel met a partial pitched surface.
