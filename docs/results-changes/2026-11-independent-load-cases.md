# Inspect individual load cases without defining a combination

With load cases enabled and no combinations defined, a manual solve could publish only the all-loads state. On main, selecting the dead-load case of a cantilever with a downward dead load and a horizontal wind load still returned the horizontal support reaction from wind. Reopen the model, solve it again and check the selected case before relying on a figure or report from that view.

The web application now publishes independently solved cases for plane and spatial models. Each case uses its own loads and self-weight. A common prescribed support displacement has its own result. A selected case remains selected after a live solve. Case-only publication produces no combination or envelope.

The same review corrected two displayed envelope quantities. Explore reads axial demand from both signed spatial envelope curves. It reports upper bounds for spatial bending and shear resultants composed from component envelopes. A named envelope whose contributor list is unavailable stays unavailable after an edit. These changes concern result selection and presentation. The structural equations and native solver outputs for an individual load state are unchanged.

The planar canvas previously labelled the magnitude of a negative nodal load or support reaction with its signed component name. The same error affected constraint reactions and moments applied along a member. Read the corrected component in the chosen display axes, including the pseudovector transformation for moments. A drawn arrow still points along the physical action.
