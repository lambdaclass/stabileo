### Fixed

#### Assignment admission and deadlines

Timed assignments check declared parameter names, expression syntax, prompt fields and legacy ranges before starting an attempt. The service resolves the selected parameter values on the same numeric grid as the browser and refuses a collapsed member or undefined load before allocating a deadline. Writes use the clock after acquiring the attempt lock. Reading expired work finalizes it before disclosing the marking key.
