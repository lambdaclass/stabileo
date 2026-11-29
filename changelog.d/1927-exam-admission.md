### Fixed

#### Assignment admission and deadlines

Timed assignments check declared parameter names, expression syntax, prompt fields and legacy ranges before starting an attempt. Writes use the clock after acquiring the attempt lock. Reading expired work finalizes it before disclosing the marking key.
