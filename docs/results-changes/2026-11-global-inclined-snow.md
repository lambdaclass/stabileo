# Global snow line loads

## Seismic weight of global snow loads on sloping members

For a member with a 4 m horizontal run and a 3 m rise, a uniform vertical global snow load of 1 kN/m has a 5 kN resultant. The seismic load-plan helper previously returned 4 kN, as if the load had been specified per metre of horizontal projection. Projected loading still contributes 4 kN. Over a partial span the calculation integrates the mean of the two end intensities over the loaded length.

The shipped foreign-code snow adapters generate projected member loads. A saved global load alone does not establish that the seismic generator used that load. Review the derivation if a custom plan supplied global snow loading.
