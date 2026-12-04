### Added
#### A registered-users counter on the landing and a public map of where they are (2026-12-03)

The landing's first screen shows how many people have a Stabileo account and in how many countries,
and links to `/map`: a world map shaded by the accounts in each country, the cities that three or
more accounts share, and the list of countries. Each account is placed by the address it signed up
from, and only these totals leave the server (`GET /api/v1/community`).

The public map and the admin site's map are now the same component: both zoom (buttons, Ctrl or ⌘
with the scroll wheel, a trackpad pinch, two fingers on a phone) and pan by dragging, the city dots
are smaller, sized by each city's share of the largest and shrunk when there are many, and a
checkbox in the legend hides them, remembered in that browser. Both maps draw the Malvinas as part
of Argentina, and accounts located there count for Argentina.

The design section shows the reinforcement sheets on the seven-storey example (an interior joint in
3D, a continuous beam with its bars and laps, and the bar schedule by diameter), and the Stabileo AI
section plays the clip of the AI proposing a structure from an architectural DXF plan.
