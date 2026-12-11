### Fixed
#### Member clicks in the XZ plane use the drawn member (2026-11-30)

In the XZ drawing plane, the section-stress marker, a clicked diagram value, a point load
or hinge placed by clicking a member, and a slider end were found from the member's
unprojected coordinates. On an inclined member the marker was not perpendicular to it.
They now use the member as drawn, as the hover already did.
