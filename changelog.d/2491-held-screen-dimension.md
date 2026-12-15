### Fixed

#### Keep the results view consistent across a 2D/3D switch and a re-solve

A picture kept on screen while a re-solve runs is judged by the results it shows, so a refused 2D case no longer hides a valid 3D envelope after switching workspaces. An envelope view comes back after a re-solve only when that solve produced an envelope; otherwise the solved case stays on screen. (#2491)
