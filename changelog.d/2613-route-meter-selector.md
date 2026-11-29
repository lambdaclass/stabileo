### Fixed

#### Route size verifier credits a traced public dictionary selector

The route verifier now follows every call of a function that picks one public dictionary from the lazy loader table. When each startup call names the page's own locale and every other call comes from a language-switch handler, it counts the dictionaries as alternatives instead of charging all of them to every route. A call site or argument it cannot trace still charges every dictionary, and the verifier names that site.
