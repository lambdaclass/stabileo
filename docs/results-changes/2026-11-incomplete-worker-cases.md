# Missing worker results for listed load cases

A 3D linear batch can include a load case that is listed on its own and has no factor in any combination. If the worker batch omitted that case, the combination could still solve and the service returned a successful bundle with the listed result missing. Re-run the analysis and verify each listed case before using the combination results.

The service now requires a reply for each dispatched case before combining or publishing results. In the shell regression, a complete batch returns both requested case IDs. Removing only the standalone case’s reply returns a translated refusal naming that case. A complete batch uses the same solve and combination calculations as before.
