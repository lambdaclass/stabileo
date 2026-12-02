### Fixed

#### Route-size meter tests build their fixture with the offered locales

The route-size meter tests give their fixture artifact the offered-locale list and one dictionary chunk per offered locale, the same inputs a real build records. Every expected route total now includes the largest dictionary chunk, and a missing Italian dictionary chunk is refused by name. (#2595)
