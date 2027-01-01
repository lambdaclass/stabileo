### Fixed

#### Ten more benchmark pages are prerendered with their results, the same on every build

The pages of Bathe, Iosilevich and Chapelle (2000), Calladine (1978), Chapelle and Bathe (1998), Courant (1943), Kane and Lubensky (2014), Maxwell (1864), Schek (1974), Strogatz et al. (2005), Zheng et al. (2014) and Zienkiewicz and Zhu (1987) solve their model when they open, and the prerender captured them without waiting for it. The solve nearly always finished first. When it did not, a build published the placeholder in some language, and `Switch-off production parity` failed on a pull request that does not touch these pages. They now hold the prerender until that solve has finished, as five other pages already did.
