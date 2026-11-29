### Fixed

#### Route size verifier credits a traced public dictionary selector

The route verifier now follows every call of a function that picks one public dictionary from the lazy loader table. When each startup call names the page's own locale and every other call comes from a language-switch handler, it counts the dictionaries as alternatives instead of charging all of them to every route. A call site or argument it cannot trace still charges every dictionary, and the verifier names that site.

#### Route size verifier treats an export's locale load as a user action

Report and export writers now load the dictionary of their chosen locale through a dedicated module that is only imported on demand. The verifier accepts a dictionary load from that module, called with the export's own locale, as one user action, but not when the module is imported statically or at startup. The same call from any other module still charges every dictionary.

#### The research gallery no longer ships the Ferrari page text

The gallery, card titles and card hooks read the Ferrari–Sigmund title and lead from a small card module instead of the whole page's strings, so a visitor to the research gallery no longer downloads that page's text in their language.
