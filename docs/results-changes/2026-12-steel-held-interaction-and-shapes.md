# CIRSOC 301: a refused H.1 holds the member, and flexure of tubes, tees and angles is checked (2026-12-04)

**A refused H.1 failed the member.** A member pulled in tension without its end connections described has its tension refused (D.3), and H.1 at that demand is refused with it. The engine reports that refusal with no demand of its own, and the app read a refusal without demand as a failure: the member failed on an interaction nothing had computed, with an infinite ratio. Such a member is held now, as every refused check is. Picking the governing H.1 over the demands also took the refused one (infinite) over a real failure at another demand; a refused interaction now governs over a pass, never over a failure. The members that changed in the corpus are the tower's and the pipe rack's ties and struts with no end connection described.

**Flexure of other shapes.** The member check refused flexure of every shape but I and channel. It now reads:
- rectangular tubes and welded boxes by F.7. This covers yielding with Mp ≤ 1.5·Fy·S, flange and web local buckling with the limits of Table B.4.1b, a slender flange's effective section by E.7.17, and lateral-torsional buckling with the load height of F.7.2;
- round tubes by F.8;
- tees and double angles in their plane of symmetry by F.9. Both stem orientations are read unless the member declares one;
- equal-leg single angles about a geometric axis by F.10.2(3.a). With an axial force or a second moment, they go by H.2 on the principal axes, the three ratios summed in absolute value, never below what H.2 asks;
- solid rectangular bars by F.11.

An unequal-leg angle in flexure stays refused, and so do a slender box web and a tee bent out of its plane of symmetry.

**Shear of rectangular tubes** takes both walls along the depth (G.2, Aw = 2·d·t), where one was read.

Re-run the steel check; a member held for its end connections asks for them to be described.
