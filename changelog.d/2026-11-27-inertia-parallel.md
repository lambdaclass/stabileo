### Changed
#### Native builds can count the inertia on several threads (2026-11-27)

With the `parallel` feature, which the web build does not use, the factorization that counts
the eigenvalues under a frequency spreads independent subtrees of its supernode tree over
threads, and the widest supernodes over their columns. Every column takes its contributors in
the same order as on one thread, so the count, the pivots and the refusals are the same
whatever the number of threads. On four threads the count on a slab of 100,000 degrees of
freedom takes 0.36 s where it took 0.80 s.
