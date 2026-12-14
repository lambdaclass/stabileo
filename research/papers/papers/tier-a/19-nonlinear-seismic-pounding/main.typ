#import "../../_template/article.typ": *

#show: article.with(
  title: [Inelastic Seismic Separation Bounds: Exact Equal-Period Yield-Asymmetry Pounding, Play-Operator Difference Bounds, and Breakdown of Equivalent-Linear Rules],
  short-title: [Inelastic Seismic Separation Bounds],
  authors: [Federico Carrone#super[1,2,\*], Bautista Chesta#super[1,2], and Diego Kingston#super[1,2]],
  affiliations: (
    [#super[1]Facultad de Ingeniería, Universidad de Buenos Aires, Av. Paseo Colón 850, C1063ACV Buenos Aires, Argentina],
    [#super[2]Stabileo, Buenos Aires, Argentina · #super[\*]Corresponding author: `mail@fcarrone.com`],
  ),
  venue: [Manuscript prepared for submission to *Earthquake Engineering & Structural Dynamics* (EESD)],
  abstract: [
    Two identical linear oscillators starting from rest under common ground motion exhibit identically zero relative displacement, and under a flat constant-displacement spectrum $S_d (T) equiv D$ our companion linear study (Paper 17) proves a spectral-ordinate SRSS safe zone for dimensionless detuning $delta < 1.20$. Here we show—via five exact theorems (43 Lean 4 declarations, zero `sorry`), a 149-record (21-earthquake) benchmark across four hysteretic models, grid-screened two-lobe pulses, and OpenSeesPy 3.8.0 tapered 1D shear-chain simulations—that *inelastic yield asymmetry destroys equal-period cancellation and drives pre-impact separation demand systematically beyond SRSS*. Subtracting equal-period, equal-damping equations cancels arbitrary ground acceleration $a_g (t)$, giving a universal bilinear play-operator $L^1$ bound (0/2,384 Study 1 and 0/1,043 Study 2 violations). From a prescribed equal-peak zero-velocity release, an elastic--EPP pair rebounds without reverse yielding to $(x_2 - x_1)/"SRSS" = ((1 + gamma(zeta))/sqrt(2))(1 - 1/mu_2)$, crossing $0.7$-SRSS at $mu_(0.7) (5\%) approx 2.145$ and SRSS at $mu_"SRSS" (5\%) approx 4.212$. Self-centering flag-shaped envelopes ($0 <= alpha <= 1, 0 <= beta < 1$) enforce unique zero-force static equilibrium $x = 0$ (collapsing static Residual-Augmented SRSS to SRSS) while elongating their conservative skeleton period strictly past $2 T_0$ by $mu = 6$ ($alpha = 0.05$). Algebraically, equivalent-linear DDC obeys $G_"DDC" < "SRSS"$ unconditionally for any positive parameters on the same positive peaks $(D_1, D_2)$. Across 149 records at $T_0 = 1.0" s", R = (1, 6)$, achieved-peak SRSS fails on $55.7\%$ (EPP), $61.1\%$ (Modified Clough), and $63.1\%$ (SC-PT); grid-screened EN 1998-1 Annex A and ASCE/SEI 7-22 pulses reach $1.281times$--$1.303times$ SRSS (ASCE pulses also reaching $1.392times$--$1.560times$ spectral-ordinate SRSS); and OpenSeesPy 1D shear chains confirm $53.7\%$ (equal-period 4-story) and $75.8\%$ (4-story vs. 8-story Floor 4) SRSS exceedance.
  ],
  keywords: [seismic pounding, inelastic building separation, yield asymmetry, self-centering hysteresis, SRSS, Lean 4],
)

// =============================================================================
// Section 1: Introduction
// =============================================================================
= 1. Introduction

Adjacent urban buildings separated by inadequate seismic expansion joints suffer severe structural pounding during strong earthquakes, as documented repeatedly from the 1985 Mexico City and 1989 Loma Prieta events through the 2011 Christchurch earthquake @Anagnostopoulos1988 @MaisonKasai1992 @KasaiMaison1997 @ColeDhakalTurner2012. Modern seismic standards combine individual building peak displacements $D_1, D_2$ using the square-root-of-sum-of-squares (SRSS) combination rule,
#num-eq("1.1")[$
  G_"SRSS" = sqrt(D_1^2 + D_2^2)
$]
in ASCE/SEI 7-22 §12.12.2 @ASCE7_22 and EN 1998-1:2004 §4.4.2.7 @EN1998_1_2004 (for adjacent buildings belonging to the same property; §4.4.2.7 separately governs property-line setbacks when structures belong to different properties), with Eurocode 8 permitting a further $30\%$ reduction to
#num-eq("1.2")[$
  G_("EC8",0.7) = 0.7 sqrt(D_1^2 + D_2^2)
$]
whenever the floor elevations of the two buildings coincide. Note that seismic codes combine prescribed design displacements evaluated under code-specific hazard levels and amplification factors; throughout this paper, we benchmark these combination formulas primarily against the *achieved* nonlinear peak displacements $(D_1, D_2)$ (and also report elastic-record-peak SRSS $sqrt(D_("el",1)^2 + D_("el",2)^2)$ separately) to isolate uncoupled pre-impact peak-combination kinematics from code drift-estimation rules.

In a companion linear study @CarronePaper17_2026 (Paper 17, Theorems 1--6 and Section 6 in the companion repository archive), we determined the sharp deterministic maximum pre-impact separation achievable by two linear single-degree-of-freedom (SDOF) oscillators starting from rest under a common ground acceleration constrained by a *flat (constant-displacement) elastic response spectrum* $S_d (T) equiv D$ across all periods $T > 0$, normalized by the spectral-ordinate SRSS denominator $sqrt(2) D$ (for unequal spectral ordinates $S_d(T_1) != S_d(T_2)$ across general non-flat envelopes, Paper 17's two-oscillator crossing shifts to $delta_2^"SRSS" = (d_+^2 + d_-^2)/(2 d_+ d_-)$ and arbitrary non-constant envelopes need not preserve the flat-spectrum threshold). For the flat-spectrum class, that linear theory revealed a crisp phase transition governed by the dimensionless frequency-detuning ratio $delta = frac(|omega_2 - omega_1|, zeta_1 omega_1 + zeta_2 omega_2)$:
- For well-separated elastic periods ($delta >= 1.24$), multi-harmonic periodic witnesses inside the EN 1998-1 and ASCE 7-22 spectra reach $97.6\%$--$97.7\%$ of the absolute sum $D_1 + D_2$ ($1.31times$ SRSS, $1.87times$ EC8 $0.7$-SRSS), and $61\%$--$73\%$ of 149 records (from 21 earthquakes) exceed achieved-peak SRSS across $2:1$ period pairs.
- Conversely, inside the *flat-spectrum linear SRSS safe zone* $delta < 1.20$, $G_"lin" < sqrt(2) D$ holds rigorously across *all* ground motions obeying $S_d (T) <= D$ (and empirically our equal-damping close-period linear ensemble yields $0/149$ achieved-peak SRSS exceedances). Independently of any spectral-shape assumption, when both linear operators are identical ($omega_1 = omega_2$ and $zeta_1 = zeta_2$) and start from identical rest states under common support excitation, linear relative displacement is *identically zero* ($x_2 (t) - x_1 (t) equiv 0$), guaranteeing $G_"lin" = 0$ under *every* ground motion and denominator. (Notice carefully that an upper bound in the spectral-ordinate denominator does not automatically imply an achieved-peak bound when $D_i < S_d (T_i)$, and $delta = 0$ alone requires only $omega_1 = omega_2$: with unequal dampings $zeta_1 != zeta_2$, even linear equal-period pairs can exceed achieved-peak SRSS under tailored inputs.)

A fundamental practical question immediately arises: *Do identical-linear-twin cancellation and close-period linear safety survive realistic inelastic yielding?* In real cities—especially after seismic retrofits, code updates, or mixed structural typologies—adjacent buildings of identical height and closely matched elastic periods routinely possess *dramatically different yield strengths* (e.g., an essential facility, stiff braced/walled building, or freshly retrofitted code-elastic structure beside an older ductile moment frame). Prior pounding investigations studied linear spectral combination and stochastic assessment @JengKasaiMaison1992 @LopezGarciaSoong2009 alongside nonlinear time-history ensembles, equivalent-linear phase theory, directional-average spectral difference rules, and probabilistic approximations @FiliatraultCervantes1995 @KasaiJagiasiJeng1996 @Penzien1997 @LinWeng2001 @Kasai2004. Most influentially, Kasai, Jagiasi, and Jeng @KasaiJagiasiJeng1996 (and Kasai and Tran @Kasai2004) extended the linear Double Difference Combination (DDC) method of Jeng, Kasai, and Maison @JengKasaiMaison1992 by substituting model-specific empirical effective periods and viscous dampings—$T_i^* = T_i (1 + 0.09 (mu_i - 1)_+)$, $zeta_i^* = zeta_i + 0.084 (mu_i - 1)_+^(1.3)$ for bilinear systems, and $T_i^* = T_i (1 + 0.18 (mu_i - 1)_+)$, $zeta_i^* = zeta_i + 0.16 (mu_i - 1)_+^(0.9)$ for stiffness-degrading systems (calibrated for $mu_i <= 6$ in @Kasai2004)—into the Der Kiureghian @DerKiureghian1980 modal correlation formula:
#num-eq("1.3")[$
  G_"iDDC" = sqrt(D_1^2 + D_2^2 - 2 rho_"DDC" (frac(T_2^*, T_1^*), zeta_1^*, zeta_2^*) D_1 D_2).
$]

This paper combines exact analytical proofs (43 core declarations formalized in Lean 4), a synchronized 149-record (21-earthquake) benchmark across four hysteretic models, dense-grid spectrum-screened numerical two-lobe pulses, and independent OpenSeesPy 3.8.0 tapered 1D shear-chain MDOF simulations to establish five linked results:

+ *Theorem 1 (Exact Difference-ODE Cancellation & Bilinear Play-Operator $L^1$ Bound, Section 2).* For equal-period, equal-damping nonlinear oscillators ($omega_1 = omega_2 = omega_0$, $zeta_1 = zeta_2 = zeta$) starting from identical zero initial states, subtracting the equations of motion cancels arbitrary ground acceleration $a_g (t)$ explicitly from the difference ODE, reducing $z(t) = x_2(t) - x_1(t)$ to a linear damped oscillator driven solely by the inelastic restoring-force deficit $Delta q(t) = q_2(t) - q_1(t)$ (which itself depends implicitly on $a_g$). For bilinear associative play-operator systems @BrokateSprekels1996, combining the play maximum principle with the exact kernel $L^1$ norm $\|h\|_(L^1(0, infinity)) = coth(pi zeta / (2 sqrt(1 - zeta^2)))$ yields a universal separation bound verified with *0/2,384 running-substep violations* across 16 distinct equal-period bilinear configurations (plus *0/1,043* in Study 2), together with a sufficient piecewise small-ductility SRSS safe zone.
+ *Theorem 2 & Theorem 3 (Exact Free-Vibration Rebound Separation & Hardening Mitigation, Section 3).* For an elastic oscillator paired with an equal-period EPP oscillator released from simultaneous positive peaks $(D_1, D_2)$ with zero velocity, active positive yield, and $a_g equiv 0$ thereafter, Building 2 *never yields in reverse* ($|e_2 (t)| < u_(y 2)$ for all $t > t_0$). This yields the exact half-cycle separation
  #num-eq("1.4")[$
    x_2(t_1) - x_1(t_1) = gamma(zeta) D_1 + (1 - (1 + gamma(zeta)) / mu_2) D_2
    quad arrow.r^(D_1 = D_2) quad
    (1 + gamma(zeta)) / sqrt(2) (1 - 1 / mu_2) G_"SRSS",
  $]
  where $gamma(zeta) = e^(-pi zeta / sqrt(1 - zeta^2))$ ($gamma(5\%) approx 0.8545$). For this idealized equal-peak release, (1.4) crosses $0.7$-SRSS at $mu_(0.7) (5\%) approx 2.145$ (Lean certified $< 2.15$) and full SRSS at $mu_"SRSS" (5\%) approx 4.212$ (Lean certified $< 4.22$; undamped limit $2 + sqrt(2) approx 3.414$) with *zero fitted parameters*, providing a conditional analytical reference curve that tracks 149-record EPP medians across $mu_2 in [1.5, 8.0]$ (@fig-equal-period a). Under the exact no-reverse-yield condition $(1 + gamma)[1 + alpha(mu_2 - 1)] <= 2$ with $mu_2 > 1$, positive hardening $alpha > 0$ strictly lowers the signed half-cycle rebound separation at fixed $(D_1, D_2, mu_2)$ (Theorem 3, verified to $< 1.12 times 10^(-15)$ by fixed-state RK4 integration); empirically, constant-$R_2$ exceedance also drops monotonically from $55.7\%$ ($alpha = 0$) to $27.5\%$ ($alpha = 0.25$) at $R_2 = 6$.
+ *Theorem 4 (Zero-Residual Equilibrium, Conservative Skeleton Period Elongation & Anti-Phase Kinematics, Section 4).* Flag-shaped self-centering post-tensioned (SC-PT) envelopes @Christopoulos2002 ($0 <= alpha <= 1, 0 <= beta < 1$) satisfy $f_"lo" <= f_"hi"$ everywhere and enforce $x = 0$ uniquely at zero static force, collapsing static signed Residual-Augmented SRSS ($G_"RA" = |r_2 - r_1| + G_"SRSS"$) identically to plain SRSS whenever both static offsets vanish ($r_1 = r_2 = 0$). Yet for the conservative bilinear-elastic skeleton ($beta = 0, zeta = 0$), the exact closed-form undamped period ratio $frac(T_"sc" (mu, alpha), T_0)$ grows unboundedly as $mu -> infinity$ when $alpha = 0$ (and approaches $1 / sqrt(alpha)$ for fixed $alpha > 0$), strictly exceeding $2$ at $mu = 6$ for $alpha = 0.05$ ($approx 2.0165$) and $alpha = 0$ ($approx 2.2082$, so the exact $2:1$ crossing occurs strictly below $mu = 6$). A conditional kinematic lemma shows that for $x_1(t) = D_1 cos(omega_0 t)$ ($x_1(0) = D_1$) and any zero-residual anti-periodic signal $x_2$ with $x_2(0) = D_2$ and $x_2(t + T_0) = -x_2(t)$ (so $2 T_0$ is a period), $x_1(T_0) - x_2(T_0) = D_1 + D_2$ (reaching $100\%$ of the peak absolute sum whenever $D_1 = sup|x_1|$ and $D_2 = sup|x_2|$, and equaling $sqrt(2) G_"SRSS"$ when $D_1 = D_2$). Across 149 records (21 earthquakes) at $T_0 = 1.0" s", R = (1, 6)$, forced SC-PT ($beta = 0.60, zeta = 5\%$) breaks SRSS on *94/149 ($63.1\%$)* vs. *83/149 ($55.7\%$)* for EPP, and breaks RA-SRSS on *94/149 ($63.1\%$)* (exact zero static offset) vs. *12/149 ($8.1\%$)* for EPP (frozen-branch offset estimator).
+ *Theorem 5 (Symmetric Yielding Cancellation & Algebraic Ceiling of Equivalent-Linear iDDC, Section 5).* When equal-period, equal-damping buildings share identical deficit histories ($q_1 = q_2$) from rest, $z(t) equiv 0$ at any ductility; empirically, strong symmetric yielding ($R_1 = R_2$) also sharply cuts achieved-peak SRSS exceedance on well-separated $2:1$ pairs (e.g., $69.1\% -> 24.2\%$ EPP and $1.3\%$ Modified Clough at $1.2/0.6" s"$, relative to each pair's own SRSS; minor non-monotonic increases occur at $T_2/T_1 = 1.20, zeta = 5\%$ for $R = 1.5, 2$). Conversely, a sum-of-squares identity proves $0 < rho_"DDC" (r, z_1, z_2) <= 1$ for *every* positive $(r, z_1, z_2)$, forcing $G_"iDDC" < G_"SRSS"$ *strictly and unconditionally* for any positive pair $(D_1, D_2)$ evaluated identically in both formulas. Thus no positive-damping effective-period substitution into DDC can serve as a deterministic upper bound in the $G >= G_"SRSS"$ regime (distinct from its original statistical directional-average expected-value role); across the asymmetric configurations in Table 1, model-matched iDDC is exceeded on 97--143/149 ($65.1\%$--$96.0\%$) of records (including sub-SRSS underprediction at $R=(1,2)$).
+ *Dense-Grid Spectrum-Screened $delta = 0$ Pulses, Machine-Checked Lean 4 Proofs, and OpenSeesPy 3.8.0 Validation (Sections 6--8).* Piecewise-linear interpolants of discrete-velocity-balanced two-lobe samples (floating-point terminal velocity residual $|v_"end"| <= 1.03 times 10^(-15)" m/s"$) screened numerically across 1,000 log-spaced periods ($T in [0.005, 20.0]" s"$), ZPA intercept, and $40" s"$ ground-displacement caps under EN 1998-1:2004 §3.2.2.2 + Annex A ($d_g = 0.0345" m"$) and the ASCE/SEI 7-22 §11.4.5.2 two-period spectrum ($S_(d,infinity) = 1.1923" m"$)—independently verified by analytic PWL response with continuous-time extremum search in binary64 (grid utilization $0.99900 < 1$)—reach $1.296times$--$1.303times$ achieved-peak SRSS ($1.852times$--$1.862times$ $0.7$-SRSS, up to $99.1\%$ ABS) for EPP and $1.281times$ achieved-peak SRSS ($1.829times$ $0.7$-SRSS, 40 s endpoint $|u_"end"| < 2.72 times 10^(-7)" m"$) for SC-PT at $delta = 0$, with all three ASCE/SEI 7-22 pulses also exceeding the spectral-ordinate SRSS denominator ($1.392times$--$1.560times$; EC8 Annex A pulses sit at $0.220$--$0.432$ due to the tighter $d_g$ cap). All 43 core analytical declarations are formalized with zero `sorry` in Lean 4 (`NonlinearPounding/`, strict allow-list axiom check; paper-side extensions noted in Table 5), and independent OpenSeesPy 3.8.0 @McKenna2011 @ZhuMcKennaScott2018 simulations (`1,341` tapered 1D shear-chain MDOF histories with `-doRayleigh 1` verified on the $0.80" s"$ 4-story and $1.20" s"$ 8-story exemplars at $4.999\%$ initial elastic modal damping in Modes 1--2, forming `894` paired comparisons across 149 records from 21 earthquakes) confirm $53.7\%$ SRSS / $98.7\%$ $0.7$-SRSS exceedance for equal-period 4-story pairs and $75.8\%$ SRSS / $100\%$ $0.7$-SRSS exceedance (separate per-configuration maxima $1.40times$ SRSS and $99.0\%$ ABS) at Floor 4 of asymmetric 4-story vs. 8-story pairs.

// =============================================================================
// Section 2: Difference-ODE Cancellation & Play-Operator L1 Bound
// =============================================================================
= 2. Equal-Period Difference-ODE Cancellation and Universal Play-Operator Bound

Consider two unit-mass nonlinear SDOF oscillators with common initial circular frequency $omega_0 = 2 pi / T_0 > 0$, common viscous damping ratio $zeta in (0, 1)$, and mass-normalized hysteretic restoring forces $f_1(t), f_2(t)$ driven from identical rest conditions ($x_i (0) = dot(x)_i (0) = 0$) by a common ground acceleration $a_g (t)$:
#num-eq("2.1")[$
  dot.double(x)_i (t) + 2 zeta omega_0 dot(x)_i (t) + f_i (t) = -a_g (t), quad i in {1, 2}.
$]
Decompose each restoring force relative to its initial elastic stiffness $omega_0^2$ by defining the *inelastic displacement deficit*
#num-eq("2.2")[$
  q_i (t) := x_i (t) - frac(f_i (t), omega_0^2).
$]
For a bilinear kinematic-hardening oscillator with yield displacement $u_(y i) > 0$, post-yield stiffness ratio $alpha_i in [0, 1]$, and plastic displacement $p_i (t)$ governed by the associative Moreau/Prandtl--Ishlinskii play operator @BrokateSprekels1996 (with elastic component $e_i (t) = x_i (t) - p_i (t) in [-u_(y i), u_(y i)]$), the restoring force is $f_i = omega_0^2 [alpha_i x_i + (1 - alpha_i)(x_i - p_i)]$, giving the exact identity
#num-eq("2.3")[$
  q_i (t) = (1 - alpha_i) p_i (t).
$]
(Notice that (2.2) holds for arbitrary restoring forces, whereas the linear deficit representation (2.3) is specific to associative bilinear plasticity; Clough and flag-shaped laws do not obey (2.3).) Let $omega_d := omega_0 sqrt(1 - zeta^2)$, define the half-cycle damping decay factor
#num-eq("2.4")[$
  gamma(zeta) := e^(-pi zeta / sqrt(1 - zeta^2)) in (0, 1),
$]
and denote the normalized damped impulse response by
#num-eq("2.5")[$
  h(tau) := (omega_0^2 / omega_d) e^(-zeta omega_0 tau) sin(omega_d tau), quad tau >= 0.
$]

#statement-block("Theorem 1 (Exact Difference-ODE Cancellation and Bilinear Play-Operator L¹ Bound).")[
  Let $x_1, x_2 in C^2([0, T])$ satisfy (2.1) with identical initial frequency $omega_0 > 0$, damping $zeta in (0, 1)$, and zero initial conditions under any continuous ground acceleration $a_g (t)$, and let $z(t) := x_2(t) - x_1(t)$ and $Delta q(t) := q_2(t) - q_1(t)$. Then:
  + *(Exact Ground-Motion Cancellation)* $z(t)$ solves the linear forced damped oscillator equation
    #num-eq("2.6")[$
      dot.double(z)(t) + 2 zeta omega_0 dot(z)(t) + omega_0^2 z(t) = omega_0^2 Delta q(t), quad z(0) = dot(z)(0) = 0,
    $]
    where $a_g (t)$ cancels explicitly (entering only implicitly through $Delta q$), with unique Duhamel representation $z(t) = integral_0^t h(t - s) Delta q(s) d s$ for continuous $Delta q$.
  + *(Play-Operator Maximum Principle)* For any bilinear oscillator with continuous $x_i$ on $[0, T]$, peak displacement $D_i = sup_(t in [0, T]) |x_i (t)|$, and play trajectory $p_i$ starting from $p_i (0) = 0$—either continuous on $[0, T]$ and differentiable on $(0, T)$ (as formalized in Lean 4) or absolutely continuous on $[0, T]$ with a.e.\ normality—obeying $|x_i - p_i| <= u_(y i)$ and normality ($dot(p)_i > 0 arrow.r x_i - p_i = u_(y i)$, $dot(p)_i < 0 arrow.r x_i - p_i = -u_(y i)$),
    #num-eq("2.7")[$
      sup_(t in [0, T]) |p_i (t)| <= (D_i - u_(y i))_+ = cases((1 - 1 / mu_i)_+ D_i & quad D_i > 0, 0 & quad D_i = 0),
    $]
    where $mu_i := D_i / u_(y i)$ and $(u)_+ := max(u, 0)$.
  + *(Exact Impulse $L^1$ Norm)* Summing the exact half-cycle integrals of $|h(tau)|$ over $[k pi / omega_d, (k + 1) pi / omega_d]$ gives
    #num-eq("2.8")[$
      integral_0^infinity |h(tau)| d tau = sum_(k=0)^infinity gamma(zeta)^k (1 + gamma(zeta)) = (1 + gamma(zeta)) / (1 - gamma(zeta)) = coth(pi zeta / (2 sqrt(1 - zeta^2))).
    $]
  + *(Universal Bilinear Separation Bound and Piecewise Small-Ductility Safe Zone)* For bilinear pairs obeying (2.1)--(2.3),
    #num-eq("2.9")[$
      sup_(t in [0, T]) |x_2(t) - x_1(t)| <= min(D_1 + D_2, (1 + gamma(zeta)) / (1 - gamma(zeta)) [(1 - alpha_1)(D_1 - u_(y 1))_+ + (1 - alpha_2)(D_2 - u_(y 2))_+]).
    $]
    Set $C := (1 - alpha_2)(1 + gamma(zeta)) / (1 - gamma(zeta))$. Whenever Building 1 remains elastic ($D_1 <= u_(y 1)$) with $D_1 > 0, D_2 >= 0$, the right-hand side of (2.9) is at most $D_2 < G_"SRSS"$ across *all* ground accelerations $a_g (t)$ under the sufficient condition that either $C <= 1$ (any ductility $mu_2 >= 1$) or $C > 1$ and
    #num-eq("2.10")[$
      mu_2 <= C / (C - 1).
    $]
]

*Proof.* Subtracting (2.1) for $i = 1$ from $i = 2$ cancels $-a_g (t)$ identically (`NonlinearPounding.equal_period_difference_ode_exact`), and substituting (2.2) yields (2.6). Because $h(0) = 0$, $h'(0) = omega_0^2$, and $h'' + 2 zeta omega_0 h' + omega_0^2 h = 0$, Leibniz differentiation verifies that the Duhamel convolution solves (2.6) (`duhamel_difference_ode_solution`); standard linear ODE uniqueness identifies it with $z(t)$ (in our Lean 4 library, the convolution representation is accepted as an explicit hypothesis `hduhamel` in `equal_period_universal_separation_bound`).

For (2.7), in Lean 4 we formalize `play_operator_maximum_principle` for play paths $p_i$ continuous on $[0, T]$ and differentiable on $(0, T)$ via last-crossing and the Mean Value Theorem: at any interior increase of $|p_i|$, normality forces $|p_i(t)| = |x_i(t)| - u_(y i) <= D_i - u_(y i)$. For absolutely continuous play paths with yield-onset kinks @BrokateSprekels1996, setting $M := (D_i - u_(y i))_+$ shows $((p_i - M)_+)' <= 0$ a.e. (since positive slip on ${p_i > M}$ would require $p_i = x_i - u_(y i) <= M$), so integrating from $p_i(0) = 0$ yields $p_i <= M$ (and symmetrically $-p_i <= M$). Moreover, because the strip constraint $|x_i - p_i| <= u_(y i)$ implies $D_i <= \|p_i\|_infinity + u_(y i)$, genuine play trajectories starting from rest attain *equality* $\|p_i\|_infinity = (D_i - u_(y i))_+$.

For (2.8), $H(tau) = -e^(-zeta omega_0 tau) [cos(omega_d tau) + (zeta / sqrt(1 - zeta^2)) sin(omega_d tau)]$ satisfies $H' = h$ everywhere (`damped_impulse_antideriv_hasDerivAt`). Integrating $|h|$ over each half-cycle $[k pi / omega_d, (k+1) pi / omega_d]$ gives $gamma^k (1 + gamma)$ (`damped_impulse_half_cycle_integral`), whose geometric series equals $(1 + gamma)/(1 - gamma)$ (`damped_impulse_L1_norm_exact`, bounding $integral_0^t |h(tau)| d tau$ uniformly on all finite horizons $t >= 0$, with improper integral identification by passage to the limit; `duhamel_Linf_bound` also proves sharpness of the first-half-cycle convolution bound for constant forcing, without claiming attainability by two initially virgin play oscillators). Combining $|z(t)| <= \|Delta q\|_infinity integral_0^t |h(tau)| d tau$ with $|x_2 - x_1| <= D_1 + D_2$ gives (2.9) (`equal_period_universal_separation_bound`), and enforcing $C (D_2 - u_(y 2))_+ <= D_2$ gives the sufficient criterion (2.10) (`equal_period_asymmetric_srss_safe_zone`, alongside `equal_period_srss_safe_zone`). #h(1fr) $qed$

At $zeta = 5\%$, $gamma(5\%) approx 0.854468$ and $\|h\|_(L^1(5\%)) approx 12.7427$, so (2.10) gives $C / (C - 1) approx 1.0852$ at $alpha_2 = 0$ (and $approx 1.305$ at $zeta = 15\%$). Across all *16 distinct* equal-period bilinear configurations in Study 1 ($16 times 149 = 2,384$ flagged record--configuration pairs), checking *both* buildings' running play-operator bound (2.7) (tolerance $10^(-11) max(1, D_i)$) and running Duhamel-$L^1$ bound (2.9) (tolerance $10^(-6) max(1, D_(1,"run") + D_(2,"run"))$; max archived Study 1 Duhamel-branch ratio $approx 0.391$, evaluated against the $L^1$ branch rather than the tighter ABS branch in (2.9)) at *every* synchronized substep ($8$ substeps per sample) flags *0/2,384 play violations and 0/2,384 $L^1$ violations* (plus *0/1,043 = 0/(7 x 149)* bilinear/EPP record--configuration pairs across Study 2's constant-ductility sweeps).

// =============================================================================
// Section 3: Exact Free-Vibration Rebound Breakdown Theorem
// =============================================================================
= 3. Exact Free-Vibration Rebound Breakdown and Hardening Sensitivity

Theorem 1 provides an input-free upper bound. We now analyze an idealized *free-rebound mechanism* explaining why equal-period elastic--EPP pairs systematically exceed Eurocode 8's $0.7$-SRSS and ASCE 7's full SRSS under impulsive earthquakes.

Consider an equal-period elastic Building 1 and EPP Building 2 ($alpha_2 = 0$, $u_(y 2) > 0$) released from simultaneous positive peaks $x_1(t_0) = D_1 > 0$ and $x_2(t_0) = D_2 = mu_2 u_(y 2)$ ($mu_2 >= 1$) with zero velocities ($dot(x)_1(t_0) = dot(x)_2(t_0) = 0$), active positive yield ($p_2(t_0) = D_2 - u_(y 2)$, $e_2(t_0) = u_(y 2)$), and zero ground acceleration ($a_g (t) equiv 0$) for $t >= t_0$.

#statement-block("Theorem 2 (Exact Equal-Period Free-Vibration Rebound Separation and Critical Ductilities).")[
  Under the free-rebound release state above with $omega_0 > 0$, $zeta in (0, 1)$, $D_1 > 0$, $u_(y 2) > 0$, and $mu_2 = D_2 / u_(y 2) >= 1$:
  + *(Zero Reverse Yielding)* For all $t >= t_0$, Building 2 remains elastic about its frozen plastic offset $p_2(t) equiv D_2 - u_(y 2)$, with elastic excursion $e_2 (t) = u_(y 2) e^(-zeta omega_0 (t - t_0)) [cos(omega_d (t - t_0)) + (zeta / sqrt(1 - zeta^2)) sin(omega_d (t - t_0))]$ satisfying $|e_2 (t)| <= u_(y 2)$ for all $t >= t_0$ and $|e_2 (t)| < u_(y 2)$ strictly for all $t > t_0$.
  + *(Exact Half-Cycle Separation)* At the first half-cycle rebound instant $t_1 = t_0 + pi / omega_d$, Building 1 rebounds to $-gamma(zeta) D_1$ while Building 2 rebounds only to $D_2 - (1 + gamma(zeta)) u_(y 2)$, yielding
    #num-eq("3.1")[$
      x_2(t_1) - x_1(t_1) = gamma(zeta) D_1 + (1 - (1 + gamma(zeta)) / mu_2) D_2.
    $]
    For equal release amplitudes ($D_1 = D_2 = D > 0$, where $G_"SRSS" = sqrt(2) D$), (3.1) factorizes into
    #num-eq("3.2")[$
      (x_2(t_1) - x_1(t_1)) / G_"SRSS" = (1 + gamma(zeta)) / sqrt(2) (1 - 1 / mu_2).
    $]
  + *(Exact Idealized Rebound Thresholds)* For every $zeta in (0, 1)$, $1 + gamma(zeta) > 0.7 sqrt(2)$ holds unconditionally and the equal-peak release separation (3.2) strictly exceeds $0.7 G_"SRSS"$ iff $mu_2 > mu_(0.7) (zeta)$. Whenever $1 + gamma(zeta) > sqrt(2)$ (equivalently $0 < zeta < L / sqrt(pi^2 + L^2) approx 0.27012$ with $L = ln(1 + sqrt(2))$), (3.2) strictly exceeds full $G_"SRSS"$ iff $mu_2 > mu_"SRSS" (zeta)$, where
    #num-eq("3.3")[$
      mu_"SRSS" (zeta) = (1 + gamma(zeta)) / (1 + gamma(zeta) - sqrt(2)), quad
      mu_(0.7) (zeta) = (1 + gamma(zeta)) / (1 + gamma(zeta) - 0.7 sqrt(2)).
    $]
    As $zeta arrow.b 0^+$, $mu_"SRSS" (0) = 2 + sqrt(2) approx 3.4142$ and $mu_(0.7) (0) approx 1.980$. At $zeta = 5\%$:
    #num-eq("3.4")[$
      gamma(5\%) approx 0.8545, quad (1 + gamma(5\%)) / sqrt(2) approx 1.3113, quad mu_(0.7) (5\%) approx 2.1451, quad mu_"SRSS" (5\%) approx 4.2123.
    $]
]

*Proof.* For damped free vibration $e(tau) = A e^(-zeta omega_0 tau) [cos(omega_d tau) + (zeta / sqrt(1 - zeta^2)) sin(omega_d tau)]$ with $A > 0$, the Lyapunov energy $E(tau) := (1/2) (dot(e)^2 + omega_0^2 e^2)$ satisfies $dot(E)(tau) = -2 zeta omega_0 dot(e)^2 <= 0$ and decreases strictly since $dot(e) = -A h$ cannot vanish identically on $(0, tau)$, proving $|e(tau)| < A$ for all $tau > 0$ (`NonlinearPounding.free_vibration_exact_ode`). Setting $A = u_(y 2)$ proves Building 2 never yields in reverse (`epp_free_rebound_no_reverse_yield`). Evaluating $x_1(t_1) = -gamma D_1$ and $x_2(t_1) = (D_2 - u_(y 2)) - gamma u_(y 2)$ gives (3.1)--(3.3) (`equal_period_rebound_separation_exact`, `equal_peak_rebound_srss_factorization`, `equal_period_srss_threshold_exact`, `equal_period_ec8_07srss_threshold_exact`), and `equal_period_zeta5_concrete_bounds` certifies $gamma(5\%) > 0.854$, $(1+gamma)/sqrt(2) > 1.31$, $mu_"SRSS" (5\%) < 4.22$, and $mu_(0.7) (5\%) < 2.15$. #h(1fr) $qed$

*Physical mechanism and conditional scope.* At release $t_0$, both buildings sit together at $+D$. Half a damped cycle later ($t_1 = t_0 + T_d / 2$), elastic Building 1 snaps back to $-gamma D approx -0.854 D$, whereas EPP Building 2—whose restoring force is capped at $omega_0^2 u_(y 2)$—unloads only by $(1 + gamma) D / mu_2$ and stays stranded near $+D$. Because Theorem 2 evaluates a specific free-rebound release from $D_1 = D_2$ rather than arbitrary forced trajectories, $mu_(0.7) approx 2.145$ and $mu_"SRSS" approx 4.212$ are *conditional mechanism thresholds*, not sharp record-by-record cutoffs: under real earthquakes, forced-excitation phase scatter causes some records to exceed $0.7$-SRSS already at $mu_2 = 2.0$ (31/149) or full SRSS at $mu_2 = 3.0$ (7/149), while others stay below SRSS at $mu_2 = 5.0$ (89/149 below, 60/149 above). Nevertheless, (3.2) provides a zero-parameter conditional reference that tracks the 149-record constant-ductility EPP median closely at moderate ductility (@fig-equal-period a and Table 2: $0.437, 0.656, 0.874, 0.983, 1.093$ vs. empirical medians $0.434, 0.637, 0.830, 0.910, 1.005$ at $mu_2 = 1.5, 2, 3, 4, 6$). At $mu_2 = 8$, the equal-peak curve ($1.147$) sits about $10.5\%$ above the observed median ($1.038$); substituting the observed median amplitude ratio $D_2 / D_1 = 1.238$ into the unequal-peak release formula (3.1) still gives $1.135$, leaving most of the gap—consistent with forced-excitation differences in release velocity, ongoing forcing, yield state, and peak timing rather than amplitude imbalance alone.

#statement-block("Theorem 3 (Positive Bilinear Hardening Strictly Mitigates Fixed-State Rebound Separation).")[
  Inheriting the equal-period ($omega_0 > 0$), equal-damping ($zeta in (0, 1)$), elastic Building 1 ($x_1(t_0) = D_1 > 0$), simultaneous zero-velocity ($dot(x)_1(t_0) = dot(x)_2(t_0) = 0$), and zero subsequent ground-acceleration ($a_g (t) equiv 0$ for $t >= t_0$) release state of Theorem 2, suppose Building 2 has positive post-yield stiffness ratio $alpha in (0, 1)$, is released from $x_2(t_0) = D_2 = mu_2 u_(y 2)$ with strictly inelastic ductility $mu_2 > 1$, restoring force $f_2(t_0) = omega_0^2 u_(y 2) [1 + alpha(mu_2 - 1)]$, and equilibrium shift $x_"eq" = (1 - alpha)(mu_2 - 1) u_(y 2)$, and obeys the exact no-reverse-yield condition
  #num-eq("3.5")[$
    (1 + gamma(zeta)) [1 + alpha(mu_2 - 1)] <= 2.
  $]
  Then for all $t >= t_0$, $x_2(t)$ stays within its closed elastic unloading interval $[D_2 - 2 u_(y 2), D_2]$, and the signed half-cycle rebound separation at $t_1 = t_0 + pi / omega_d$ equals
  #num-eq("3.6")[$
    x_2(t_1) - x_1(t_1) = gamma(zeta) D_1 + (1 - alpha) (1 - 1 / mu_2) D_2 - gamma(zeta) (1 + alpha(mu_2 - 1)) / mu_2 D_2,
  $]
  which is strictly smaller than the EPP rebound separation (3.1) at the same fixed $(D_1, D_2, mu_2)$ by the exact hardening reduction
  #num-eq("3.7")[$
    Delta G_"hard" = alpha (1 + gamma(zeta)) (1 - 1 / mu_2) D_2 > 0.
  $]
]

*Proof.* The elastic unloading amplitude is $A_2 = D_2 - x_"eq" = u_(y 2)[1 + alpha(mu_2 - 1)]$. Because free vibration drops at most by $(1 + gamma) A_2$ on $[t_0, infinity)$, condition (3.5) enforces $(1 + gamma) A_2 <= 2 u_(y 2)$, keeping $x_2(t) in [D_2 - 2 u_(y 2), D_2]$ without crossing the reverse-yield boundary $D_2 - 2 u_(y 2)$. Evaluating $x_2(t_1) = x_"eq" - gamma A_2$ and subtracting $x_1(t_1) = -gamma D_1$ yields (3.6) and (3.7) (`NonlinearPounding.bilinear_hardening_rebound_separation`). #h(1fr) $qed$

Direct RK4 integration of the fixed-state free-rebound ODE on the assumed frozen unloading branch at $mu_2 = 4, D_1 = D_2, zeta = 5\%$ across $alpha in {0, 0.01, 0.02, 0.025}$ (where the left-hand side of (3.5) ranges from $1.854$ to $1.994 <= 2$) matches (3.6) to $< 1.12 times 10^(-15)$ (`thm3_fixed_state_release` in `verified_nonlinear_pounding.json`). Under forced seismic records at fixed $R_2 = 6$ (Table 1), where archived *median* ductilities for positive-hardening cases ($alpha >= 0.05$) exceed the release bound (3.5) and median $mu_2$ simultaneously decreases from $7.27$ ($alpha = 0$) to $5.21$ ($alpha = 0.25$), empirical SRSS exceedance declines monotonically from $55.7\%$ down to $45.0\%, 38.3\%$, and $27.5\%$ (though p90 increases slightly from $1.16$ to $1.17$ at $alpha = 0.05$).

// =============================================================================
// Section 4: The Self-Centering Anti-Phase Paradox
// =============================================================================
= 4. The Self-Centering Anti-Phase Paradox and Period-Elongation Law

Theorem 2 naturally asks whether eliminating permanent plastic drift cures equal-period pounding—for instance, by replacing Building 2 with a flag-shaped self-centering post-tensioned (SC-PT) system @Christopoulos2002. Surprisingly, across many equal-period asymmetric configurations, *self-centering matches or exceeds EPP SRSS exceedance while defeating residual-offset corrections completely*.

In the Christopoulos et al. @Christopoulos2002 and OpenSees `SelfCentering` @McKenna2011 flag-shaped law (without slip or bearing activation), with initial stiffness $k_0 = omega_0^2$, post-activation stiffness ratio $0 <= alpha <= 1$, activation displacement $u_y > 0$ ($F_y = k_0 u_y$), and flag-width parameter $beta in [0, 1)$, the restoring force $f(t)$ lies inside upper and lower envelopes $f_"lo" (x) <= f <= f_"hi" (x)$ whose positive lower unloading branch passes through the knee $(u_"knee", (1 - beta) F_y)$ with $u_"knee" = (1 - beta) u_y$ and slope $alpha k_0$:
#num-eq("4.1")[$
  f_"lo" (x) = cases(k_0 x & quad 0 <= x <= u_"knee", (1 - beta) F_y + alpha k_0 (x - u_"knee") & quad x > u_"knee"), quad
  f_"hi" (x) = cases(k_0 x & quad 0 <= x <= u_y, F_y + alpha k_0 (x - u_y) & quad x > u_y),
$]
extended to $x < 0$ by odd envelope reflection swapping upper and lower bounds ($f_"lo" (-x) = -f_"hi" (x)$ and $f_"hi" (-x) = -f_"lo" (x)$).

#statement-block("Theorem 4 (Zero-Residual Equilibrium, Conservative Skeleton Period Elongation, and Anti-Phase Kinematics).")[
  Let $k_0 = omega_0^2 > 0$, $u_y > 0$, $0 <= alpha <= 1$, and $0 <= beta < 1$ in the flag-shaped envelope (4.1):
  + *(Envelope Ordering, Unique Zero-Force Equilibrium & RA-SRSS Collapse)* For every $x in RR$, $f_"lo" (x) <= f_"hi" (x)$; moreover $f_"lo" (x) > 0$ for every $x > 0$ and $f_"hi" (x) < 0$ for every $x < 0$. Hence any static zero-force equilibrium state ($f = 0$) satisfies $x = 0$ uniquely (exact static self-centering). Consequently, signed Residual-Augmented SRSS ($G_"RA" = |r_2 - r_1| + G_"SRSS"$) collapses identically to $G_"SRSS"$ whenever $r_1 = r_2 = 0$.
  + *(Exact Closed-Form Undamped Skeleton Period Ratio)* For the conservative bilinear-elastic skeleton ($beta = 0$, $zeta = 0$) oscillating freely at peak ductility $mu = D / u_y >= 1$, the exact full-cycle period $T_"sc" (mu, alpha)$ relative to $T_0 = 2 pi / omega_0$ is
    #num-eq("4.2")[$
      (T_"sc" (mu, alpha)) / T_0 = cases(
        (2 / pi) [arcsin(1 / sqrt(1 + 2(mu - 1) + alpha(mu - 1)^2)) + (1 / sqrt(alpha)) arccos(1 / (1 + alpha(mu - 1)))] & quad alpha > 0,
        (2 / pi) [arcsin(1 / sqrt(2 mu - 1)) + sqrt(2(mu - 1))] & quad alpha = 0.
      )
    $]
  + *(Asymptotic Growth and Strict $> 2$ Ratio at $mu = 6$ — $2:1$ Crossing Below $mu = 6$)* For $alpha = 0$, $frac(T_"sc" (mu, 0), T_0) >= (2 / pi) sqrt(2(mu - 1)) -> infinity$ as $mu -> infinity$ (while for fixed $alpha > 0$, $T_"sc" (mu, alpha) / T_0 -> 1 / sqrt(alpha)$ as $mu -> infinity$). At $mu = 6$, even with $alpha = 0.05$, the conservative skeleton period strictly exceeds $2 T_0$ (crossing $2 T_0$ strictly below $mu = 6$):
    #num-eq("4.3")[$
      (T_"sc" (6, 0.05)) / T_0 approx 2.0165 > 2, quad (T_"sc" (6, 0)) / T_0 approx 2.2082 > 2.
    $]
  + *(Conditional Anti-Periodic Kinematic Attainment of $D_1 + D_2$)* For $x_1(t) = D_1 cos(omega_0 t)$ and any zero-residual anti-periodic signal $x_2$ satisfying $x_2(0) = D_2$ and $x_2(t + T_0) = -x_2(t)$ (so $2 T_0$ is a period, not necessarily fundamental), $x_1(T_0) - x_2(T_0) = D_1 + D_2$ (reaching $100\%$ of the actual peak sum whenever $D_1 = sup|x_1|$ and $D_2 = sup|x_2|$, and equaling $sqrt(2) G_"SRSS"$ when $D_1 = D_2$). Note that this kinematic hypothesis is separate from Part 3: for the demonstrated values $alpha in {0, 0.05}$ (or any $alpha$ with $T_"sc" (6, alpha) > 2 T_0$; note $T_"sc" equiv T_0$ at $alpha = 1$), continuity of (4.2) between $mu = 1$ ($T_"sc"/T_0 = 1$) and $mu = 6$ ($T_"sc"/T_0 > 2$) implies an exact $2:1$ conservative skeleton orbit exists strictly below $mu = 6$.
]

*Proof.* Part 1 follows from $(1 - alpha) >= 0$, $(1 - beta) F_y > 0$, and $alpha k_0 (x - u_"knee") >= 0$ (`NonlinearPounding.flag_lower_le_upper`, `flag_lower_pos_of_pos`, `flag_upper_neg_of_neg`, `self_centering_zero_residual`, `ra_srss_collapses_on_self_centering`).

For Part 2, by symmetry of the conservative skeleton $dot.double(x) + omega_0^2 f_"sc" (x) = 0$, $T_"sc" = 4 (t_1 + t_2)$ where $x(0) = 0$, $x(t_1) = u_y$, $x(t_1 + t_2) = mu u_y$, and $dot(x)(t_1 + t_2) = 0$. Setting $E(mu, alpha) := 1 + 2(mu - 1) + alpha(mu - 1)^2$ and $t_1 = (1/omega_0) arcsin(1/sqrt(E))$, the harmonic arc $x(t) = u_y sqrt(E) sin(omega_0 t)$ solves $dot.double(x) + omega_0^2 x = 0$ on $[0, t_1]$ with $x(0) = 0$, $x(t_1) = u_y$, and $dot(x)(t_1) = omega_0 u_y sqrt(2(mu - 1) + alpha(mu - 1)^2)$ (`sc_seg1_ode_and_endpoints`). On $[t_1, t_1 + t_2]$, the post-yield harmonic branch (for $alpha > 0$, `sc_seg2_pos_ode_and_c1_match`) or parabola (for $alpha = 0$, `sc_seg2_zero_ode_and_c1_match`) matches both $x(t_1)$ and $dot(x)(t_1)$ ($C^1$ continuity) and reaches peak rest at $t_1 + t_2$. Forming $4(t_1 + t_2)/(2 pi / omega_0)$ gives (4.2) (`sc_period_ratio_pos_exact`, `sc_period_ratio_zero_exact`). At $(mu, alpha) = (6, 1/20)$, double-angle certification of $cos(0.642) > 4/5$ proves $T_"sc" (6, 0.05)/T_0 > 2$ strictly (`sc_period_ratio_pos_gt_two_at_mu6_alpha005`, `sc_period_ratio_zero_gt_two_at_mu6`), and evaluating $x_1(T_0) - x_2(T_0) = D_1 + D_2$ proves Part 4 (`antiphase_period_doubling_reaches_abs_sum`). #h(1fr) $qed$

#figure(
  image("figures/fig1_equal_period_asymmetry.svg", width: 100%),
  caption: [*Equal-period yield-asymmetry breakdown ($delta = 0$, $T_1 = T_2 = 1.0" s"$, $zeta = 5\%$, 149 records from 21 earthquakes).* (a) Constant-ductility medians and 10th--90th percentiles for EPP and zero-static-residual SC-PT overlaid with Theorem 2's conditional free-rebound curve $((1+gamma)/sqrt(2))(1 - 1/mu)$ and idealized thresholds $mu_(0.7) approx 2.15$, $mu_"SRSS" approx 4.21$. (b) SRSS and EC8 $0.7$-SRSS exceedance rates vs. $R_2$ ($R_1 = 1$) for SC-PT, Modified Clough RC, and EPP, plus bilinear hardening points ($alpha = 5\%, 10\%$) at $R_2 = 6$. (c) Exact conservative-skeleton self-centering period elongation $frac(T_"sc" (mu, alpha), T_0)$ (Theorem 4), crossing $2.0$ by $mu = 6$ ($approx 2.0165$ at $alpha = 0.05$).],
) <fig-equal-period>

*Connecting the conservative skeleton to forced earthquake response.* Theorem 4(2)--(4) establishes the exact conservative ($beta = 0, zeta = 0$) quarter-cycle period elongation (with full-orbit symmetry reflection and the positive-$alpha$ asymptote $1/sqrt(alpha)$ supplied as paper arguments) and a separate conditional anti-periodic kinematic lemma rather than proving forced $180 degree$ phase locking or establishing causality for damped flag-shaped systems ($beta = 0.60, zeta = 5\%$). We treat the elongated post-activation half-cycle duration (@fig-equal-period c) as a candidate physical mechanism consistent with the large opposite-sign peaks observed in forced strong motion despite decaying toward $x = 0$ after shaking ends (@fig-mechanisms b).

// =============================================================================
// Section 5: Symmetric Cancellation & Impossibility of Equivalent-Linear iDDC
// =============================================================================
= 5. Symmetric Yielding Cancellation and Algebraic Ceiling of Equivalent-Linear iDDC

Why did the classic inelastic DDC method of Kasai, Jagiasi, and Jeng @KasaiJagiasiJeng1996—which substitutes empirical effective periods $T_i^* >= T_i$ and dampings $zeta_i^* >= zeta_i$ (increasing strictly whenever $mu_i > 1$) into the Der Kiureghian @DerKiureghian1980 spectral correlation formula—underpredict asymmetric inelastic separation systematically? Define the modal correlation coefficient for effective period ratio $r = T_2^* / T_1^* > 0$ and positive effective dampings $z_1, z_2 > 0$:
#num-eq("5.1")[$
  rho_"DDC" (r, z_1, z_2) := (8 sqrt(z_1 z_2) (z_2 + z_1 r) r^(3/2)) / ((1 - r^2)^2 + 4 z_1 z_2 r(1 + r^2) + 4(z_1^2 + z_2^2) r^2),
$]
and $G_"DDC" (D_1, D_2; r, z_1, z_2) := sqrt(D_1^2 + D_2^2 - 2 rho_"DDC" (r, z_1, z_2) D_1 D_2)$.

#statement-block("Theorem 5 (Symmetric Cancellation, Residual Decomposition, and Universal Ceiling of iDDC).")[
  + *(Exact Symmetric Yielding Cancellation)* If two equal-period, equal-damping oscillators start from identical rest states ($x_i(0) = dot(x)_i(0) = 0$, giving $z(0) = dot(z)(0) = 0$) and experience identical inelastic deficit trajectories $q_1(t) = q_2(t)$ (as occurs for identical structural parameters and initial internal states under common well-posed evolution), then $z(t) = x_2(t) - x_1(t) equiv 0$ for all $t >= 0$ at any ductility $mu >= 1$.
  + *(Residual-Plus-Dynamic Decomposition)* Writing $x_i (t) = r_i + tilde(x)_i(t)$ for any static offsets $(r_1, r_2)$, $|x_2(t) - x_1(t)| <= |r_2 - r_1| + |tilde(x)_2(t) - tilde(x)_1(t)|$, attained with equality whenever $(r_2 - r_1)$ and $(tilde(x)_2 - tilde(x)_1)$ have the same sign (both nonnegative or both nonpositive).
  + *(Exact Sum-of-Squares Bound & Universal iDDC Ceiling)* For *every* positive effective period ratio $r > 0$ and *every* pair of positive effective dampings $z_1, z_2 > 0$,
    #num-eq("5.2")[$
      0 < rho_"DDC" (r, z_1, z_2) <= 1,
    $]
    and therefore, for any positive pair $(D_1, D_2)$ evaluated identically in both formulas,
    #num-eq("5.3")[$
      G_"DDC" (D_1, D_2; r, z_1, z_2) < sqrt(D_1^2 + D_2^2) = G_"SRSS"
    $]
    *strictly and unconditionally*. Consequently, whenever actual two-sided separation satisfies $G_"true" >= G_"SRSS"$ (including the equal-peak rebound regime of Theorem 2 and anti-periodic regime of Theorem 4), *no* choice of positive effective periods or effective dampings in the raw Kasai--Jagiasi--Jeng correlation formula can reach $G_"SRSS"$ (distinct from external practical safety multipliers such as $1.2$--$1.45$ in @Kasai2004 Eq. 16; note also that in Theorem 2's single-sign release $z(t) >= 0$, so $G_"avg" = G/2 -> 0.6557 G_"SRSS"$ at $zeta = 5\%$, meaning directional-average bias is evaluated empirically below).
]

*Proof.* Part 1 follows from Theorem 1(1) with $Delta q equiv 0$ (`NonlinearPounding.symmetric_yielding_zero_separation`), and Part 2 is the triangle inequality (`residual_plus_dynamic_decomposition`, `residual_plus_dynamic_attained`, `residual_plus_dynamic_attained_nonpos`). For Part 3, $rho_"DDC" > 0$ is immediate (`kasai_ddc_rho_pos`). Setting $u = sqrt(z_1)$, $v = sqrt(z_2)$, and $s = sqrt(r) > 0$ reveals the exact sum-of-squares identity
#num-eq("5.4")[$
  "Den" - "Num" = (1 - r^2)^2 + 4 s^2 [(u v - v^2 s)^2 + (u v s^2 - u^2 s)^2] >= 0,
$]
proving $rho_"DDC" <= 1$ (`kasai_ddc_rho_le_one`, with equality at $r = 1, z_1 = z_2$). Because $0 < rho_"DDC" <= 1$ and $D_1, D_2 > 0$, $0 <= (D_1 - D_2)^2 <= D_1^2 + D_2^2 - 2 rho_"DDC" D_1 D_2 < D_1^2 + D_2^2$; taking square roots yields (5.3) (`kasai_ddc_strictly_below_srss`, `kasai_ddc_fails_in_rebound_regime`, `linear_safe_zone_destroyed_by_asymmetry`). #h(1fr) $qed$

Because stationary white-noise random vibration yields positive cross-correlation ($rho_"DDC" > 0$) between two damped linear oscillator displacement filters under common input, $G_"iDDC"$ cannot exceed SRSS as a deterministic combination of fixed peaks $(D_1, D_2)$ (even though it was originally calibrated as a statistical expected-value estimator). Asymmetric inelastic pairs routinely develop opposite-sign peak excursions ($x_1(t) x_2(t) < 0$), pushing separation well above SRSS.

// =============================================================================
// Section 6: 149-Record Benchmark Across 4 Hysteretic Families & Pulses
// =============================================================================
= 6. 149-Record (21-Earthquake) Benchmark and Spectrum-Screened $delta = 0$ Pulses

We test Theorems 1--5 across the 149-record, 21-earthquake historical strong-motion catalog from @CarronePaper17_2026 (including 1971 San Fernando, 1989 Loma Prieta, 1994 Northridge, 1995 Kobe, 1999 Chi-Chi, 1999 İzmit, 2010 Maule, 2011 Christchurch, 2011 Tōhoku, 2016 Kumamoto, and 2023 Kahramanmaraş). Because records are clustered across 21 earthquakes, we report *both* pooled record counts ($N = 149$) and event-level summaries (number of events out of 21 with $>= 1$ exceedance and equal-event-weight mean exceedance rate). Every record is zero-padded by $12" s"$ and integrated via synchronized substepped Newmark average-acceleration return maps @Newmark1959 ($8$ substeps per sample; all $D_1, D_2, p_i$, and $G = max_t |x_2 - x_1|$ evaluated on the identical substepped grid) for four hysteretic models:
1. *EPP (`bilin`, $alpha = 0$)* and *Bilinear kinematic hardening* ($alpha in {0.02, 0.05, 0.10, 0.25}$);
2. *Global-peak-targeted Modified Clough RC variant* @Clough1966 ($alpha = 0.02$; unloading slope $k_0$, reloading directed directly toward the opposite global historical peak $(u_max, f_max)$ or $(u_min, f_min)$ initialized at $(plus.minus u_y, plus.minus F_y)$ with slope clipped to $[alpha k_0, k_0]$, without a separate last-unloading-point memory for interrupted partial unload--reload cycles and without the Takeda unloading-stiffness degradation exponent @TakedaSozenNielsen1970; reported Clough counts are specific to this implementation);
3. *Elastic-trial flag-shaped Self-Centering PT projection* inspired by @Christopoulos2002 ($alpha = 0.05, beta = 0.60$, advancing elastic trial force $f_"tr" = f_"prev" + k_0 Delta x$ and projecting onto the flag envelope (4.1), without slip or bearing branches; Section 7 benchmarks this custom projection against OpenSeesPy's `SelfCentering` material at one parameter point across 12 records, rather than claiming analytical equivalence of complete history evolution).

Yield displacements are parameterized record-by-record via the record-normalized strength-reduction parameter $R_i = D_("el", i) / u_(y i)$ for $R_i > 1$ (with $R_i = 1$ denoting a permanently elastic oscillator, $u_(y i) = 10^9$); we emphasize that fixing $R_i$ varies $u_(y i)$ across records rather than modeling a single fixed-strength building. Two-sided pre-impact separation demand $G = max(G_+, G_-)$ (with $G_+ = max_t (x_2 - x_1)_+$ and $G_- = max_t (x_1 - x_2)_+$) is compared against five estimators: (i) achieved-peak SRSS $sqrt(D_1^2 + D_2^2)$; (ii) Eurocode 8's $0.7$-SRSS; (iii) elastic-record-peak SRSS $sqrt(D_("el",1)^2 + D_("el",2)^2)$ ("El.-SRSS"); (iv) model-matched Kasai--Jagiasi--Jeng iDDC @KasaiJagiasiJeng1996 using the bilinear regression $T_i^* / T_i = 1 + 0.09(mu_i - 1)_+$, $zeta_i^* - zeta_i = 0.084(mu_i - 1)_+^(1.3)$ for bilinear/EPP, the stiffness-degrading regression $1 + 0.18(mu_i - 1)_+$, $0.16(mu_i - 1)_+^(0.9)$ for Modified Clough, and an explicit bilinear-regression extrapolation for SC-PT where no standard iDDC regression exists (the JSON archive retains both calibrations for every row; for identical elastic twins, $G = G_"iDDC" = 0$ is logged as $0$ via a $10^(-12)$ floor); and (v) estimator-specific signed Residual-Augmented SRSS $G_"RA" = |r_2 - r_1| + sqrt(D_1^2 + D_2^2)$, where $r_i = 0$ identically for linear and SC-PT oscillators (exact static equilibrium, Theorem 4), $r_i = (1 - alpha_i) p_(i,"end")$ is the frozen-branch zero-force proxy for bilinear models (valid as a static equilibrium when $|alpha_i p_(i,"end")| <= u_(y i)$ and no post-tail slip occurs), and $r_i = u_(i,"end")$ is the $12" s"$ finite-tail endpoint displacement for Modified Clough (raw $12" s"$ endpoint RA is archived separately as `G_over_RA_tail`). Because the SPD literature @Kasai2004 targets the directional average $G_"avg" = (G_+ + G_-) / 2$ rather than two-sided $G$, we also archive $G_"avg"$ alongside $G$: while $G$ tests iDDC as a deterministic upper bound, $G_"avg"$ evaluates statistical bias against its published target.

== 6.1 Equal-Period Yield Asymmetry Across Four Hysteretic Families

#captioned-table[
  *Table 1.* Equal-period yield-asymmetry pre-impact separation benchmark ($delta = 0$, $zeta = 5\%$, 149 records from 21 earthquakes, $12" s"$ tail, $8$ substeps/sample). "El.-SRSS" denotes elastic-record-peak SRSS; "iDDC" uses bilinear regression for EPP/bilinear, stiffness-degrading regression @KasaiJagiasiJeng1996 for Modified Clough, and bilinear extrapolation for SC-PT; "RA" uses static zero for SC-PT, frozen-branch $(1-alpha)p_"end"$ for bilinear/EPP, and $12" s"$ endpoint for Clough. Med., p90, and Max report $G / "SRSS"$. All 16 distinct equal-period bilinear configurations ($2,384$ flagged pairs) satisfy Theorem 1 with 0/2,384 running play and Duhamel-$L^1$ violations.
][
  #table(
    columns: (24%, 13%, 11%, 9%, 9%, 9%, 8%, 8%, 9%),
    align: (left, right, right, right, right, right, right, right, right),
    inset: (x: 3.1pt, y: 2.3pt),
    table.header(
      [*Configuration ($T_0, R_1, R_2$)*],
      [*$> "SRSS"$ (ev.)*],
      [*$> 0.7$-SRSS*],
      [*$> "iDDC"$*],
      [*$> "El.-SRSS"$*],
      [*$> "RA"$*],
      [*Med.*],
      [*p90*],
      [*Max*],
    ),
    [$1.0" s"$, EPP, $R=(1,1)$], [0 (0.0%, 0/21)], [0 (0.0%)], [0], [0], [0], [0.00], [0.00], [0.00],
    [$1.0" s"$, EPP, $R=(1,2)$], [0 (0.0%, 0/21)], [47 (31.5%)], [143], [9], [0], [0.62], [0.79], [0.92],
    [$1.0" s"$, SC-PT, $R=(1,2)$], [14 (9.4%, 10/21)], [76 (51.0%)], [136], [28], [14], [0.71], [0.98], [1.17],
    [$1.0" s"$, EPP, $R=(1,4)$], [52 (34.9%, 19/21)], [144 (96.6%)], [141], [73], [6], [0.93], [1.12], [1.22],
    [$1.0" s"$, SC-PT, $R=(1,4)$], [73 (49.0%, 19/21)], [138 (92.6%)], [134], [78], [73], [1.00], [1.18], [1.35],
    [$1.0" s"$, EPP ($alpha=0$), $R=(1,6)$], [*83 (55.7%, 19/21)*], [*148 (99.3%)*], [139], [96], [12], [1.02], [1.16], [1.37],
    [$1.0" s"$, Bilin. ($alpha=0.05$), $R=(1,6)$], [67 (45.0%, 17/21)], [146 (98.0%)], [127], [73], [37], [0.97], [1.17], [1.37],
    [$1.0" s"$, Bilin. ($alpha=0.10$), $R=(1,6)$], [57 (38.3%, 18/21)], [142 (95.3%)], [126], [62], [39], [0.93], [1.15], [1.34],
    [$1.0" s"$, Bilin. ($alpha=0.25$), $R=(1,6)$], [41 (27.5%, 18/21)], [135 (90.6%)], [103], [45], [37], [0.88], [1.09], [1.19],
    [$1.0" s"$, Mod. Clough, $R=(1,6)$], [*91 (61.1%, 21/21)*], [*148 (99.3%)*], [124], [85], [42], [1.05], [1.24], [1.38],
    [$1.0" s"$, SC-PT (0 res.), $R=(1,6)$], [*94 (63.1%, 20/21)*], [*146 (98.0%)*], [131], [95], [*94*], [1.04], [1.25], [1.37],
    [$1.0" s"$, EPP, $R=(1,8)$], [103 (69.1%, 21/21)], [149 (100%)], [140], [110], [11], [1.06], [1.21], [1.35],
    [$1.0" s"$, Mod. Clough, $R=(1,8)$], [*107 (71.8%, 21/21)*], [147 (98.7%)], [127], [95], [53], [1.06], [1.21], [*1.40*],
    [$1.0" s"$, EPP, $R=(2,6)$], [19 (12.8%, 12/21)], [109 (73.2%)], [97], [62], [0], [0.80], [1.04], [1.15],
    [$1.0" s"$, SC-PT, $R=(2,6)$], [*33 (22.1%, 14/21)*], [131 (87.9%)], [140], [70], [*33*], [0.90], [1.06], [1.22],
    [$0.4" s"$, EPP, $R=(1,6)$], [97 (65.1%, 20/21)], [149 (100%)], [136], [118], [10], [1.04], [1.21], [1.32],
    [$0.4" s"$, Mod. Clough, $R=(1,6)$], [*108 (72.5%, 21/21)*], [*149 (100%)*], [129], [119], [53], [1.08], [1.23], [1.34],
    [$0.4" s"$, SC-PT, $R=(1,6)$], [94 (63.1%, 20/21)], [*149 (100%)*], [126], [*123*], [*94*], [1.06], [1.23], [1.34],
    [$2.0" s"$, EPP, $R=(1,6)$], [78 (52.3%, 21/21)], [146 (98.0%)], [132], [89], [5], [1.00], [1.16], [1.32],
  )
]

Four structural insights emerge directly from Table 1 and @fig-equal-period (verified by a $4times$ time-step refinement audit at 32 vs. 8 substeps/sample yielding *0/149* SRSS classification flips for EPP, Clough, and SC-PT at $T_0 = 1.0" s", R = (1, 6)$ with $max|Delta(G/"SRSS")| approx 1.38 times 10^(-4)$):
1. *Severe equal-period SRSS breakdown across events:* At $T_0 = 1.0" s", R = (1, 6)$, SRSS fails on 83/149 ($55.7\%$, 19/21 events, event-mean $53.1\%$) for EPP, 91/149 ($61.1\%$, 21/21 events, event-mean $59.1\%$) for Modified Clough, and 94/149 ($63.1\%$, 20/21 events, event-mean $62.4\%$) for SC-PT, while EC8 $0.7$-SRSS fails on $98.0\%$--$99.3\%$. Maximum $G / "SRSS"$ ratios at $T_0 = 1.0" s", R = (1, 6)$ are $1.37$ (EPP), $1.38$ (Clough), and $1.37$ (SC-PT), with separate per-configuration $max[G / (D_1 + D_2)]$ maxima of $99.3\%$, $98.1\%$, and $98.1\%$ (at $R = (1, 8)$, Clough reaches $1.40times$ SRSS and EPP reaches $99.8\%$ ABS).
2. *Period dependence ($0.4" s"$ to $2.0" s"$):* At $R = (1, 6)$, EPP SRSS exceedance varies from $65.1\%$ ($T_0 = 0.4" s"$) to $55.7\%$ ($1.0" s"$) and $52.3\%$ ($2.0" s"$). At short period ($0.4" s"$), Modified Clough reaches $72.5\%$ SRSS exceedance and $100\%$ $0.7$-SRSS exceedance, while elastic-record-peak SRSS ("El.-SRSS") fails on 118/149 (EPP), 119/149 (Clough), and 123/149 ($82.6\%$, SC-PT).
3. *The Self-Centering Paradox vs. signed RA-SRSS:* At $T_0 = 1.0" s", R = (1, 6)$, paired outcomes across the 21 earthquakes show SC-PT exceeding SRSS without EPP on 29 records vs. 18 for EPP without SC-PT (102 concordant; SC-PT rate higher in 11/21 events, EPP higher in 4/21, tied in 6/21, two-sided sign-test $p = 0.1185$, event-mean difference $+9.23$ percentage points), and SC-PT also exceeds EPP in pooled counts at $R = (1, 2), (1, 4)$, and $(2, 6)$ ($22.1\%$ vs. $12.8\%$), whereas EPP slightly exceeds SC-PT at $T_0 = 1.0" s", R = (1, 8)$ (103 vs. 94) and $T_0 = 0.4" s", R = (1, 6)$ (97 vs. 94). Crucially, estimator-specific signed Residual-Augmented SRSS ($G_"RA" = |r_2 - r_1| + G_"SRSS"$) sharply reduces EPP failures (cutting $1.0" s", R = (1, 6)$ from 83 to 12 frozen-branch and $R = (2, 6)$ from 19 to 0; at $1.0" s", R = (1, 8)$ frozen-branch RA gives 11 vs. 10 for the raw 12 s endpoint), partially reduces the printed $T_0 = 1.0" s"$ positive-hardening and Clough rows (37--42 failures at $R = (1, 6)$; unprinted $alpha = 0.02$ gives 27 and $0.4" s"$ Clough gives 53), and leaves zero-static-residual SC-PT completely unrepaired (94/149 at $R = (1, 6)$ and 33/149 at $R = (2, 6)$, exact static zero offset)!
4. *Model-matched Kasai--Jagiasi--Jeng iDDC & in-calibration directional-average comparison:* Across the asymmetric configurations in Table 1, raw model-matched iDDC (bilinear for EPP/bilinear, stiffness-degrading for Modified Clough, bilinear extrapolation for SC-PT) is exceeded by two-sided $G$ on 97--143/149 ($65.1\%$--$96.0\%$) of records (at $T_0=1.0" s", R=(1,6)$: 124 degrading Clough, 131 bilinear-extrapolated SC-PT [119 under degrading regression], and 139 bilinear EPP; across all asymmetric Study 1 configs, 80--143/149), consistent with Theorem 5's unconditional ceiling $G_"iDDC" < G_"SRSS"$. Restricting strictly to records within Kasai and Tran's @Kasai2004 published calibration range ($max(mu_1, mu_2) <= 6$) separates statistical directional-average calibration from two-sided bounding cleanly: at $T_0 = 1.0" s", R = (1, 6)$, in-calibration EPP ($N=56$) and Modified Clough ($N=76$) yield near-unbiased directional averages $G_"avg" / G_"iDDC"$ (medians $0.951$ and $0.978$, means $0.972$ and $0.989$, exceeded on $44.6\%$ and $47.4\%$; likewise $0.980$/$0.997$ medians on in-calibration $1.0/1.2" s"$ [$N=63$] and $1.2/0.6" s"$ [$N=40$] EPP), yet still breach raw iDDC on *91.1%* (51/56) and *80.3%* (61/76) of in-calibration records under two-sided $G$ (and $94.6\%$, $86.3\%$ for $mu_2 > 6$). In contrast, in-calibration SC-PT ($N=60$, bilinear extrapolation) is systematically underpredicted even on the directional average $G_"avg" / G_"iDDC"$ (median and mean *$1.148$*, exceeded on *48/60 = 80.0%*; pooled *107/149 = 71.8%* > iDDC and *55/149 = 36.9%* > plain SRSS)!

== 6.2 Constant-Ductility Verification and Selected Real-Earthquake Illustration

In Study 2, 32-step bisection with verified bracket signs solves for record-specific $u_(y 2)$ hitting target ductility $mu_2 in {1.5, 2, 3, 4, 5, 6, 8}$ to relative error $< 1.4 times 10^(-8)$ across all 149 records. As shown in Table 2 and @fig-equal-period (a), Theorem 2's conditional free-rebound curve tracks the 149-record EPP medians closely at moderate ductility ($0.437$ vs. $0.434$ at $mu_2 = 1.5$; $0.874$ vs. $0.830$ at $mu_2 = 3.0$) and sits about $10.5\%$ above the observed median at $mu_2 = 8.0$ (where median $D_2 / D_1 = 1.238$ departs from the equal-peak hypothesis), while zero-static-residual SC-PT exceeds EPP at every target ductility $mu_2 >= 2.0$ (hitting 94/149 vs. 76/149 at $mu_2 = 6.0$ and 98/149 vs. 89/149 at $mu_2 = 8.0$; a $4times$ fixed-input substep refinement check at 32 substeps/sample on the near-threshold SC $mu_2 = 2.0$ case at the calibrated $u_(y 2)$ produces *0/149* flips, retaining $2/149$ exceedances with $max|Delta(G/"SRSS")| approx 6.8 times 10^(-5)$).

#captioned-table[
  *Table 2.* Constant-ductility verification ($T_1 = T_2 = 1.0" s"$, $zeta = 5\%$, $R_1 = 1$, 149 records from 21 earthquakes, achieved $|Delta mu_2|/mu_2 < 1.4 times 10^(-8)$): Theorem 2 equal-peak free-rebound curve vs. empirical EPP and zero-static-residual SC-PT $G / "SRSS"$ medians, 90th percentiles, and SRSS exceedance counts (0/1,043 Study 2 play and running-$L^1$ violations).
][
  #table(
    columns: (10%, 12%, 12%, 12%, 13%, 13%, 13%, 15%),
    align: (center, right, right, right, right, right, right, right),
    inset: (x: 3.5pt, y: 2.4pt),
    table.header(
      [*Target $mu_2$*],
      [*Thm. 2*],
      [*EPP Med.*],
      [*EPP p90*],
      [*EPP $> "SRSS"$*],
      [*SC-PT Med.*],
      [*SC-PT p90*],
      [*SC $> "SRSS"$*],
    ),
    [$1.5$], [$0.437$], [$0.434$], [$0.528$], [0/149], [$0.450$], [$0.590$], [0/149],
    [$2.0$], [$0.656$], [$0.637$], [$0.749$], [0/149], [$0.698$], [$0.876$], [2/149],
    [$3.0$], [$0.874$], [$0.830$], [$0.963$], [7/149], [$0.890$], [$1.067$], [33/149],
    [$4.0$], [$0.983$], [$0.910$], [$1.046$], [35/149], [$0.966$], [$1.134$], [60/149],
    [$5.0$], [$1.049$], [$0.970$], [$1.105$], [60/149], [$1.010$], [$1.167$], [76/149],
    [$6.0$], [$1.093$], [$1.005$], [$1.154$], [76/149], [$1.034$], [$1.207$], [*94/149*],
    [$8.0$], [$1.147$], [$1.038$], [$1.179$], [89/149], [$1.067$], [$1.231$], [*98/149*],
  )
]

@fig-mechanisms (a)--(b) presents a selected high-exceedance illustration—the recorded *2011 Christchurch (NZ) $M_w 6.2$* accelerogram (`NZ.CCCC HN2`, chosen by maximizing $min(G_"EPP" / "SRSS", G_"SC" / "SRSS")$ among records with sample-count duration `n_raw * dt <= 45 s`, i.e., interval `(n_raw - 1) * dt` up to `45 s - dt`) at $T_1 = T_2 = 1.0" s", R = (1, 6)$ (exported over an $18" s"$ plotting window $[1.98, 19.98]" s"$):
- *Mechanism I (EPP Plastic Ratchet + Rebound, @fig-mechanisms a):* After reaching a maximum negative plastic slip of $p_2 / D_1 = -0.837$ at $t = 7.19" s"$ (`max_p2_epp_signed_norm` in JSON) and reversing into positive plastic drift ($p_2 / D_1 = +0.829$ at peak separation), elastic Building 1 swings sharply negative to $x_1 / D_1 = -0.982$ at $t = 7.98" s"$ while EPP Building 2 remains at $x_2 / D_1 = +0.960$, generating a peak separation of *$1.370times$ SRSS* (settling to $p_(2,"end") / D_1 = +0.775$).
- *Mechanism II (SC-PT Zero-Residual Opposite-Sign Peak, @fig-mechanisms b):* Under the identical record, SC-PT Building 2 settles to $|u_(2,"end")| / D_1 = 3.35 times 10^(-4)$ after shaking, yet at $t = 8.00" s"$ it reaches $x_2 / D_1 = +1.333$ opposite Building 1 ($x_1 / D_1 = -0.997$), illustrating an opposite-sign separation of *$1.371times$ SRSS* with essentially zero permanent offset.

#figure(
  image("figures/fig2_mechanisms_christchurch_and_witness.svg", width: 100%),
  caption: [*Physical pounding mechanisms at $delta = 0$ ($T_1 = T_2 = 1.0" s"$, $R = (1, 6)$) and dense-grid spectrum-screened pulses.* (a)--(b) High-exceedance illustration on 2011 Christchurch ($M_w 6.2$, `NZ.CCCC HN2`) contrasting EPP plastic-ratchet rebound ($1.370times$ SRSS at $t = 7.98" s"$) with zero-static-residual SC-PT opposite-sign peak ($1.371times$ SRSS at $t = 8.00" s"$). (c)--(d) Piecewise-linear interpolants of discrete-velocity-balanced two-lobe samples grid-screened across 1,000 log-spaced periods ($T in [0.005, 20.0]" s"$), the two-period $0.4 S_(D S)$ ZPA intercept, and the $40" s"$ $1.1923" m"$ displacement-plateau cap inside ASCE/SEI 7-22 (measured grid utilization $0.99900$, independently confirmed by exact piecewise-linear Duhamel propagation), attaining $1.296times$ achieved-peak SRSS ($99.1\%$ ABS; $1.549times$ spectral-ordinate SRSS) for EPP and $1.281times$ achieved-peak SRSS ($1.392times$ spectral-ordinate SRSS) for SC-PT, vs. $G_"lin" equiv 0$.],
) <fig-mechanisms>

== 6.3 Dense-Grid Spectrum-Screened Two-Lobe Pulses at $delta = 0$

To demonstrate numerically that dense-grid elastic spectral upper-envelope screening—including both zero-period PGA and long-period ground-displacement caps—does not suppress equal-period inelastic SRSS breakdown, Study 4 constructs three elementary waveforms defined mathematically as the *piecewise-linear interpolants* on a $Delta t = 0.002" s"$ grid of two-lobe sine-sampled sequences: sample generators $A_+ sin(pi t_k / t_p)$ on $[0, t_p]$ followed by $-A_- sin(pi (t_k - t_p) / t_n)$ on $[t_p, t_p + t_n]$, where the ideal lobe-area ratio $A_- / A_+$ is defined by exact discrete trapezoidal balance (giving exact zero mathematical impulse and finite all-time PGD for the ideal waveform; the stored binary64 arrays retain terminal velocity residual $|v_"end"| <= 1.03 times 10^(-15)" m/s"$ and have PGD screened over the $40" s"$ horizon). Each waveform is scaled separately to two code-standard displacement spectra—*EN 1998-1:2004 §3.2.2.2 + Annex A Type-1 Soil C* ($a_g = 1.0" m/s"^2, S = 1.15, T_B = 0.20, T_C = 0.60, T_D = 2.00" s"$, Annex A Table A.1 transition $T_E = 6.00" s", T_F = 10.00" s"$ via Eq. (A.1) $S_(D e)(T) = d_g [2.5 + ((T - T_E)/(T_F - T_E))(1 - 2.5)]$ for 5% damping $eta = 1$ to design ground displacement $d_g = 0.025 a_g S T_C T_D = 0.0345" m"$ for $T >= T_F$, using the $S_e(T_E)(T_E/2pi)^2 approx 0.08739" m"$ branch on $T <= T_E$ and switching at $T > T_E$ to the Annex A branch starting at $2.5 d_g = 0.08625" m"$) and the *ASCE/SEI 7-22 §11.4.5.2 two-period design spectrum* ($S_(D S) = 1.0 g, S_(D 1) = 0.60 g, T_L = 8.0" s"$, $g = 9.80665" m/s"^2$, ZPA intercept $0.4 S_(D S)$, and derived long-period displacement plateau $S_(d,infinity) = S_(D 1) T_L g / (2 pi)^2 = 1.1923" m"$ for $T > T_L$, used as an upper-envelope screen rather than full multi-period site-specific design)—and verified post-scaling across *1,000 log-spaced periods* $T in [0.005, 20.0]" s"$, exact $T = 0$ PGA, and exact analytical piecewise-linear $40" s"$ ground displacement ($Delta d_k = h v_k + (h^2 / 6)(2 a_k + a_(k+1))$ with a cancellation-resistant Citardauq quadratic velocity-root solver unit-tested on $[-2, 1, 1 + 2^(-52)]$ giving $0.625$ exactly, verified separately from the finite-period oscillator maxima archived as `finite_period_exact_pwl_max_utilization`). Finite-period oscillator demands are checked using *both* substepped Newmark (`sub=4`) *and* an independent *analytic PWL response verifier with continuous-time extremum search, evaluated in binary64* that uses a cancellation-free 18-term ODE Taylor series for $omega tau <= 0.1$ (unit-tested on $[0, 1, 0, -1, 0]$ at $T = 10^7" s"$ giving $2.000000$), enumerates all exact zeros of $v'(tau) = 0$ via cancellation-free $C_a = p_0 - omega^2 u - 2 zeta omega v$ to partition $[0, Delta t]$ into strictly monotone velocity intervals, bisects every velocity root ($v(tau) = 0$, 52 iterations bounding the mathematical bracket width by $2^(-52)$ of the sub-interval conditional on accurate velocity signs), and evaluates exact closed-form post-pulse free-vibration extrema over all $t >= t_p + t_n$ (measured grid utilization $0.99900 < 1$ under both solvers; PGA utilization $0.136$--$0.960$; $40" s"$ PGD utilization $0.317$--$0.999$). Because the constitutive laws are homogeneous under simultaneous scaling of $a_g$ and $u_(y 2) = D_1 / R_2$, the dimensionless ratios $G / "SRSS"$ and $G / "ABS"$ are identical across both spectra while physical amplitudes scale with each spectrum's controlling branch (Table 3). These are dense-grid numerical upper-envelope screening examples (not continuum interval bounds over $(0, infinity)$ or code record-selection / spectrum-matching compliance), yet they show elementary spectrum-screened pulses reaching *$1.281times$--$1.303times$ achieved-peak SRSS* (*$1.829times$--$1.862times$ $0.7$-SRSS*, up to *$99.1\%$ ABS*) at $delta = 0$. All three ASCE/SEI 7-22 pulses also exceed the *spectral-ordinate* SRSS denominator $sqrt(2) S_d (1" s")$ by *$1.392times$--$1.560times$*, whereas under EN 1998-1:2004 Annex A the tighter ground-displacement limit $d_g = 0.0345" m"$ caps two-lobe pulse amplitudes (`G / SRSS_env = 0.220`--`0.432`) without reducing their achieved-peak ratios.

#captioned-table(breakable: false)[
  *Table 3.* Dense-grid numerical upper-envelope screening of piecewise-linear interpolants of discrete-velocity-balanced two-lobe samples at equal elastic periods ($T_1 = T_2 = 1.0" s"$, $delta = 0$, $zeta = 5\%$, 1,000 log-spaced periods in $[0.005, 20.0]" s"$ + ZPA intercept + $40" s"$ ground-displacement cap, cross-checked by analytic PWL response with continuous-time extremum search in binary64; max grid utilization $0.99900 < 1$, $|v_"end"| <= 1.03 times 10^(-15)" m/s"$). Here $A_+$ is positive-lobe sample amplitude, $T^*$ is controlling period ($infinity$ denotes PGD-cap control), $G / "SRSS"_"env"$ normalizes by spectral-ordinate $sqrt(2) S_d (1" s")$, and $|r_"end"|$ reports frozen-branch $(1 - alpha)|p_"end"|$ for EPP vs. instantaneous $40" s"$ endpoint displacement for SC-PT. Linear equal-period separation is identically $0$.
][
  #table(
    columns: (18%, 11%, 9%, 7%, 7%, 7%, 8%, 9%, 7%, 8%, 9%),
    align: (left, left, right, right, right, right, right, right, right, right, right),
    inset: (x: 1.9pt, y: 2.2pt),
    table.header(
      [*Target Spectrum*],
      [*Model ($R_2$)*],
      [*$(t_p, t_n)" s"$*],
      [*$A_+" (m/s"^2)$*],
      [*$T^*" (s)"$*],
      [*$mu_2$*],
      [*$G / "SRSS"$*],
      [*$G / (0.7 G_"SRSS")$*],
      [*$G / "ABS"$*],
      [*$G / "SRSS"_"env"$*],
      [*$|r_"end"|" (m)"$*],
    ),
    [EC8 Annex A Soil C], [EPP ($R_2=6$)], [$(0.30, 2.00)$], [$0.157$], [$infinity$], [$14.33$], [*$1.296$*], [*$1.852$*], [*$0.991$*], [$0.220$], [$5.91 times 10^(-3)$],
    [EC8 Annex A Soil C], [EPP ($R_2=8$)], [$(0.30, 1.35)$], [$0.219$], [$infinity$], [$16.70$], [*$1.303$*], [*$1.862$*], [*$0.977$*], [$0.315$], [$4.80 times 10^(-3)$],
    [EC8 Annex A Soil C], [SC-PT ($R_2=6$)], [$(0.30, 0.80)$], [$0.328$], [$infinity$], [$8.15$], [*$1.281$*], [*$1.829$*], [*$0.916$*], [$0.432$], [*$2.47 times 10^(-8)$*],
    [ASCE/SEI 7-22], [EPP ($R_2=6$)], [$(0.30, 2.00)$], [$3.764$], [$2.94$], [$14.33$], [*$1.296$*], [*$1.852$*], [*$0.991$*], [*$1.549$*], [$1.42 times 10^(-1)$],
    [ASCE/SEI 7-22], [EPP ($R_2=8$)], [$(0.30, 1.35)$], [$3.699$], [$2.07$], [$16.70$], [*$1.303$*], [*$1.862$*], [*$0.977$*], [*$1.560$*], [$8.12 times 10^(-2)$],
    [ASCE/SEI 7-22], [SC-PT ($R_2=6$)], [$(0.30, 0.80)$], [$3.604$], [$1.36$], [$8.15$], [*$1.281$*], [*$1.829$*], [*$0.916$*], [*$1.392$*], [*$2.71 times 10^(-7)$*],
  )
]
(40 s ground displacements are $"PGD" = 0.03446553" m" < d_g = 0.03450000" m"$ for all three EN 1998-1:2004 Annex A Soil C pulses and $0.827, 0.583, 0.379" m" < 1.192" m"$ for the three ASCE/SEI 7-22 pulses.)

== 6.4 Destruction of the Linear Safe Zone vs. Symmetric Yielding Suppression

@fig-phase-diagrams maps SRSS exceedance over a $7 times 7$ sampled grid on the $(T_2/T_1, R)$ plane ($T_1 = 1.0" s", T_2 >= T_1, zeta = 5\%$, 149 records), contrasting *asymmetric yielding* ($R_1 = 1$, Panel a) against *symmetric yielding* ($R_1 = R_2$, Panel b). Note that for equal $zeta = 5\%$ damping, $delta < 1.20$ holds iff $0.94 / 1.06 < T_2 / T_1 < 1.06 / 0.94$ (i.e., $max(T_1, T_2) / min(T_1, T_2) < 1.06/0.94 approx 1.128$):
- *Asymmetric yielding ($R_1 = 1$) destroys the equal-damping close-period safe zone ($delta < 1.20$):* Across the three sampled close-period ratios $T_2 / T_1 in {1.00, 1.05, 1.10}$, linear pairs have $0\%$ SRSS exceedance, whereas asymmetric EPP leaps to $55.7\%$--$67.8\%$ at $R_2 = 6$ and $69.1\%$--$74.5\%$ at $R_2 = 8$. Even at higher damping $zeta = 10\%$ and $(1.0, 1.2)" s"$ ($delta = 0.91 < 1.20$), where linear pairs have 0/149 SRSS exceedances, asymmetric EPP $R=(2, 6)$ jumps to 22/149 ($14.8\%$, 13/21 events) and $R=(1, 6)$ jumps to *89/149 ($59.7\%$, 19/21 events; 148/149 > 0.7-SRSS, 139/149 > iDDC)*, while SC-PT $R=(1, 6)$ reaches *93/149 ($62.4\%$, 21/21 events)*.
- *Symmetric yielding ($R_1 = R_2$) strongly suppresses pounding (with small unequal-period exceptions):* On the three sampled ratios $T_2/T_1 in {1.00, 1.05, 1.10}$ at $zeta = 5\%$, symmetric EPP maintains $0\%$ SRSS exceedance across all seven sampled $R$ values (at $(1.0, 1.2)" s", zeta = 10\%, delta = 0.91$, symmetric EPP still shows 1/149 exceedance at $R=(4,4)$ and 2/149 at $R=(6,6)$, demonstrating that exact cancellation holds only at $T_1 = T_2$). Across separated $2:1$ pairs, symmetric yielding suppresses SRSS exceedance sharply: on the heatmap's $T_2/T_1 = 2.0$ row, linear $67.8\%$ drops to $20.8\%$ at $R=(6,6)$ and $20.1\%$ at $R=(8,8)$; on $(1.2, 0.6)" s"$, linear $69.1\%$ (103/149) drops to $24.2\%$ (EPP $R=(6,6)$), $18.1\%$ (SC-PT $R=(6,6)$), and *1.3%* (2/149, Modified Clough $R=(6,6)$).
- *Rule failure audit (@fig-phase-diagrams c):* Across the six canonical asymmetric cases plotted, EC8 $0.7$-SRSS is exceeded on $80.5\%$--$100\%$ of records; model-matched iDDC is exceeded on $65.8\%$--$94.6\%$ ($98$--$141/149$); and frozen-branch RA-SRSS strongly reduces EPP failures (cutting $1.0/1.0" s", zeta=5\%, R=(1,6)$ from 83 to 12, $1.0/1.2" s", zeta=10\%, R=(2,6)$ from 22 to 0, and $1.2/0.6" s", zeta=5\%, R=(1,6)$ from 92 to 12) while static signed RA-SRSS leaves zero-static-residual SC-PT completely unrepaired (94/149 at $1.0/1.0" s", zeta=5\%, R=(1,6)$ and 65/149 at $1.0/1.2" s", zeta=5\%, R=(2,6)$, matching plain SRSS identically; the finite-tail $12" s"$ endpoint estimator gives 64/149 at $1.0/1.2" s", zeta=5\%, R=(2,6)$).

#figure(
  image("figures/fig3_phase_diagrams_and_rules.svg", width: 100%),
  caption: [*Nonlinear pre-impact separation phase diagrams and design-rule audit (149 records from 21 earthquakes, achieved-peak SRSS denominator).* (a) Asymmetric EPP yielding ($R_1 = 1$) eliminates identical-twin cancellation and drives $55.7\%$--$74.5\%$ achieved-peak SRSS exceedance at $R_2 in {6, 8}$ (vs. $0\%$--$0.67\%$ at $R_2 = 2$) across the sampled close-period ratios ($delta < 1.20$, $T_2/T_1 < 1.06/0.94 approx 1.128$ for $T_2 >= T_1$, dashed line; compare Paper 17's flat-spectrum linear safe zone). (b) Symmetric EPP yielding ($R_1 = R_2$) preserves $0\%$ exceedance across sampled $T_2/T_1 <= 1.10$ and cuts $2:1$ exceedance (relative to each pair's own SRSS) from $67.8\%$ to $20.8\%$ ($R=6$) and $20.1\%$ ($R=8$) (note slight increases at $T_2/T_1 = 1.20$ for $R = 1.5, 2$: $4.70\%, 4.03\%$ vs. $3.36\%$ linear). (c) Exceedance rates of EC8 $0.7$-SRSS, model-matched iDDC (bilinear for EPP, stiffness-degrading for RC, bilinear extrapolation for SC-PT; Theorem 5), ASCE 7 SRSS, and estimator-specific signed Residual-Augmented SRSS across six canonical asymmetric cases.],
) <fig-phase-diagrams>

// =============================================================================
// Section 7: Independent OpenSeesPy 3.8.0 Cross-Verification & Shear-Chain MDOF
// =============================================================================
= 7. Independent OpenSeesPy 3.8.0 Verification and Shear-Chain MDOF Benchmark

To eliminate single-code risk and verify that yield-asymmetry pounding persists in multi-degree-of-freedom (MDOF) shear structures with higher modes and story-level yielding, we perform a two-tier independent verification in *OpenSeesPy 3.8.0* @McKenna2011 @ZhuMcKennaScott2018 (`verify_opensees_pounding.py`, $12" s"$ zero-padding, strict zero-silent-failure stepping):

1. *Tier 1 — 12-Record SDOF Parity Oracle ($8$ substeps/sample):* Across 12 catalog records ($T = 1.0" s", zeta = 5\%, R = 6$, Newmark $(0.5, 0.25)$, single leading zero sample for matching initial acceleration), our Numba integrators match OpenSeesPy 3.8.0 on *both* individual peaks ($D_1, D_2$) and peak gap $G$: `Elastic` $D_1$ max error *$1.61 times 10^(-9)\%$*, `Steel01` ($b = 10^(-12)$ EPP proxy) $D_2$ max *$1.14 times 10^(-8)\%$* and $G$ max *$1.01 times 10^(-8)\%$*, `Steel01` ($b = 0.05$) $D_2$ max *$1.49 times 10^(-9)\%$* and $G$ max *$1.16 times 10^(-9)\%$*, and `SelfCentering` ($beta = 0.60, r = 0.05$) $G$ mean *$0.058\%$* (max *$0.21\%$*) and $D_2$ mean *$0.16\%$* (max *$1.15\%$*).
2. *Tier 2 — Tapered 1D Shear-Chain MDOF Benchmark Across All 149 Records (21 Earthquakes):* We construct 4-story ($T_1 = 0.80" s", 0.88" s"$, or $0.60" s"$) and 8-story ($T_1 = 1.20" s"$) uniform-mass (`m = 1`) 1D shear chains (`-ndm 1 -ndf 1`, triangular-shear stiffness taper, `zeroLength` interstory springs using `Steel01` with $b = 0.02$, $4$ substeps/sample). Crucially, we pass `-doRayleigh 1` explicitly on every `zeroLength` spring so committed-tangent Rayleigh damping anchored at Modes 1 and 2 engages element stiffness damping—verified live via elastic logarithmic-decrement free-decay tests in OpenSeesPy on the $0.80" s"$ 4-story and $1.20" s"$ 8-story exemplars (`4.999%` initial elastic modal damping in both Modes 1 and 2; note that yielding modifies the committed tangent stiffness during nonlinear excursions, and Modified Clough has no external OpenSees check). For each record, every story's yield strength is set to its sampled elastic peak story shear divided by $R_i$ (a story-wise record-normalized prescription). Running 9 single-building histories per record (`1,341` OpenSeesPy histories) forms 6 paired comparisons (`894` pairs, Table 4 and @fig-mdof), comparing roof Floor 4 displacement for equal-height 4-story chains and the specific shared Floor 4 level (not the envelope over Floors 1--4) for the 4-story vs. 8-story chain (note that `Steel01` only is tested in MDOF; no impact element is included).

#captioned-table[
  *Table 4.* Independent OpenSeesPy 3.8.0 tapered 1D shear-chain MDOF benchmark across 149 records from 21 earthquakes (`Steel01`, $b = 0.02$, explicit `-doRayleigh 1` verified at $5.0\%$ initial elastic modal damping in Modes 1--2, `1,341` histories forming `894` paired comparisons). Med., p90, and Max report $G / "SRSS"$; Max/ABS reports $max_("rec")[G / (D_1 + D_2)]$.
][
  #table(
    columns: (28%, 16%, 12%, 11%, 11%, 11%, 11%),
    align: (left, right, right, right, right, right, right),
    inset: (x: 3.1pt, y: 2.4pt),
    table.header(
      [*OpenSeesPy 1D Shear-Chain Pair*],
      [*$> "SRSS"$ (ev., ev-mean)*],
      [*$> 0.7$-SRSS*],
      [*Med.*],
      [*p90*],
      [*Max*],
      [*Max/ABS*],
    ),
    [4-st vs 4-st ($T=0.80" s"$), $R=(1,6)$ asym.], [*80 (53.7%, 19/21, 52.4%)*], [*147 (98.7%)*], [$1.016$], [$1.242$], [*$1.345$*], [$95.1\%$],
    [4-st vs 4-st ($T=0.80" s"$), $R=(2,6)$ asym.], [20 (13.4%, 12/21, 12.6%)], [106 (71.1%)], [$0.786$], [$1.009$], [$1.179$], [$86.4\%$],
    [4-st vs 4-st (0.80/0.88 s), $R=(6,6)$ close], [0 (0.0%, 0/21, 0.0%)], [1 (0.7%)], [$0.254$], [$0.451$], [$0.873$], [$62.3\%$],
    [4-st vs 8-st (Floor 4), Linear], [93 (62.4%, 19/21, 56.5%)], [149 (100%)], [$1.040$], [$1.208$], [$1.379$], [$97.7\%$],
    [4-st vs 8-st (Floor 4), $R=(6,6)$ sym.], [12 (8.1%, 8/21, 7.8%)], [84 (56.4%)], [$0.733$], [$0.970$], [$1.156$], [$86.5\%$],
    [4-st vs 8-st (Floor 4), $R=(1,6)$ asym.], [*113 (75.8%, 20/21, 72.9%)*], [*149 (100%)*], [*$1.102$*], [*$1.259$*], [*$1.399$*], [*$99.0\%$*],
  )
]

#figure(
  image("figures/fig4_mdof_opensees_validation.svg", width: 100%),
  caption: [*Independent OpenSeesPy 3.8.0 tapered 1D shear-chain MDOF validation across 149 records from 21 earthquakes (verified 5.0% initial elastic Rayleigh modal damping in Modes 1--2).* (a) Exceedance rates of achieved-peak SRSS and $0.7$-SRSS for equal-height 4-story chains (Floor 4) and 4-story vs. 8-story chains (shared Floor 4 index). (b) Median, p90, and max $G / "SRSS"$ distributions alongside the 12-record SDOF parity oracle.],
) <fig-mdof>

The shear-chain MDOF simulations confirm the core qualitative contrast between asymmetric and symmetric yielding under bilinear `Steel01` ($b = 0.02$) hysteresis:
- *Equal-height, equal-period 4-story chains ($T_1 = T_2 = 0.80" s"$):* Asymmetric $R=(1, 6)$ breaks achieved-peak SRSS on *80/149 ($53.7\%$, 19/21 events, event-mean $52.4\%$)* and $0.7$-SRSS on *147/149 ($98.7\%$)*, with separate per-configuration maxima of *$1.345times$ SRSS* and *$95.1\%$ ABS*, whereas moderate asymmetry $R=(2, 6)$ gives 20/149 ($13.4\%$) SRSS and 106/149 ($71.1\%$) $0.7$-SRSS exceedances, and close-period symmetric $R=(6, 6)$ (0.80/0.88 s) gives *0/149 SRSS* and *1/149 $0.7$-SRSS* exceedances.
- *Unequal-height 4-story vs. 8-story chains at Floor 4:* Symmetric yielding $R=(6, 6)$ cuts linear achieved-peak SRSS exceedance from $62.4\%$ (event-mean $56.5\%$) down to *$8.1\%$* (event-mean $7.8\%$), whereas *asymmetric yielding $R=(1, 6)$* raises exceedance relative to each pair's own SRSS denominator to *113/149 ($75.8\%$, 20/21 events, event-mean $72.9\%$)* and $0.7$-SRSS to *149/149 ($100\%$)*, with separate per-configuration maxima of *$1.399times$ SRSS* and *$99.0\%$ of $D_1 + D_2$*!

// =============================================================================
// Section 8: Machine-Checked Lean 4 Verification & Design Implications
// =============================================================================
= 8. Machine-Checked Lean 4 Formalization and Practical Screening Guidance

The core algebraic and analytical propositions in Sections 2--5—within the explicit formalization boundaries documented in Table 5—have been formalized and verified mechanically in Lean 4 (`v4.34.1` / Mathlib, library `NonlinearPounding/`, audited via `papers/tier-a/19-nonlinear-seismic-pounding/scripts/check-axioms.sh`). The audit script builds `NonlinearPounding`, enforces zero build or audit warnings and zero `sorry`, parses the `#print axioms` output of all *43 core declarations* (`12 + 8 + 14 + 9` across four modules), and verifies that every theorem's axiom footprint is a subset of `{propext, Classical.choice, Quot.sound}`. Table 5 maps each paper result to its Lean 4 declarations and distinguishes machine-checked statements from paper arguments (namely: continuous/interior-differentiable play paths vs. a.e.-normality extension, `hduhamel` / improper-integral limit / linear ODE uniqueness in Theorem 1; prescribed free-rebound release states without constructing the preceding ground motion in Theorems 2--3 and `linear_safe_zone_destroyed_by_asymmetry`; quarter-cycle conservative skeleton arcs vs. full-orbit reflection and positive-$alpha$ asymptote in Theorem 4; and `q_1 = q_2` zero convolution with identical-history model evolution in Theorem 5).

#captioned-table[
  *Table 5.* Paper-to-Lean 4 formalization map for `NonlinearPounding/` (43 audited core theorems, `0 sorry`, strict allow-list `{propext, Classical.choice, Quot.sound}`).
][
  #table(
    columns: (21%, 39%, 40%),
    align: (left, left, left),
    inset: (x: 3.3pt, y: 2.3pt),
    table.header(
      [*Paper Result*],
      [*Lean 4 Module & Core Declarations*],
      [*Machine-Checked Statement & Scope*],
    ),
    [Theorem 1 (Diff. ODE, Play & $L^1$ Bound)],
    [`DifferenceODE.lean` (12): `equal_period_difference_ode_exact`, `play_operator_maximum_principle`, `damped_impulse_L1_norm_exact`, `duhamel_difference_ode_solution`, `equal_period_universal_separation_bound`, `equal_period_srss_safe_zone`, `equal_period_asymmetric_srss_safe_zone`],
    [Explicit $a_g (t)$ cancellation, continuous/interior-diff. play bound $|p_i| <= (D_i - u_(y i))_+$, series & finite-horizon $\|h\|_(L^1)$ bound, Duhamel candidate ODE check, universal bound (given `hduhamel`), and sufficient safe zones.],
    [Theorem 2 (Rebound Breakdown & $zeta=5\%$)],
    [`ReboundBreakdown.lean` (7): `free_vibration_exact_ode`, `epp_free_rebound_no_reverse_yield`, `equal_period_rebound_separation_exact`, `equal_peak_rebound_srss_factorization`, `equal_period_srss_threshold_exact`, `equal_period_ec8_07srss_threshold_exact`, `equal_period_zeta5_concrete_bounds`],
    [Prescribed release state: strict $|e_2| < u_y$ ($t > t_0$), exact release separation, thresholds $mu_"SRSS"$ & $mu_(0.7)$, certified bounds $gamma(5\%) > 0.854$, $(1+gamma)/sqrt(2) > 1.31$, $mu_"SRSS" < 4.22$, $mu_(0.7) < 2.15$.],
    [Theorem 3 (Hardening)],
    [`ReboundBreakdown.lean` (1): `bilinear_hardening_rebound_separation`],
    [Prescribed release state: closed unloading range under $(1+gamma)[1+alpha(mu-1)] <= 2$, exact signed formula (3.6), and strict fixed-state reduction (3.7).],
    [Theorem 4 (SC-PT Equilibrium, Period & Kinematics)],
    [`SelfCenteringParadox.lean` (14): `flag_lower_le_upper`, `self_centering_zero_residual`, `ra_srss_collapses_on_self_centering`, `sc_seg1_ode_and_endpoints`, `sc_seg2_pos_ode_and_c1_match`, `sc_seg2_zero_ode_and_c1_match`, `sc_period_ratio_pos_exact`, `sc_period_ratio_pos_gt_two_at_mu6_alpha005`, `antiphase_period_doubling_reaches_abs_sum`],
    [Envelope ordering ($0 <= alpha <= 1$), unique static $x = 0$, RA-SRSS collapse, quarter-cycle conservative skeleton ODE & $C^1$ match, certified $T_"sc" (6, 0.05)/T_0 > 2$, and conditional anti-periodic $x_2(t+T_0)=-x_2(t)$ lemma.],
    [Theorem 5 (Symmetry, iDDC & Safe Zone)],
    [`UnequalPeriodAndDDC.lean` (9): `symmetric_yielding_zero_separation`, `residual_plus_dynamic_decomposition`, `residual_plus_dynamic_attained`, `residual_plus_dynamic_attained_nonpos`, `kasai_ddc_rho_pos`, `kasai_ddc_rho_le_one`, `kasai_ddc_strictly_below_srss`, `kasai_ddc_fails_in_rebound_regime`, `linear_safe_zone_destroyed_by_asymmetry`],
    [Zero convolution for $q_1 = q_2$, two-sign triangle attainment, sum-of-squares $0 < rho_"DDC" <= 1$, unconditional $G_"DDC" < "SRSS"$, and prescribed-release achieved-peak SRSS exceedance at $delta = 0, zeta = 5\%$.],
  )
]

== 8.1 Practical Screening Guidance and Explicit Scope Boundaries

For practicing structural engineers evaluating seismic separation joints—especially mixed-era urban infill, seismic retrofits, or self-centering PT frames next to stiffer structures—our theorems and benchmarks motivate four transparent screening guidelines (distinct from formal building-code provisions, which involve site-specific hazard and drift amplification factors):
1. *Screen yield-strength asymmetry alongside elastic period ratio:* Equal elastic periods ($T_1 approx T_2$) do *not* ensure small relative displacements when one building yields strongly and its neighbor remains nearly elastic. Across our tested $R = (1, 6)$ equal-period pairs, achieved-peak $0.7$-SRSS is exceeded on $90.6\%$--$100\%$ of records (depending on hardening and period) and full SRSS on $27.5\%$--$72.5\%$ (SDOF) and $53.7\%$ (4-story shear chain). Even moderate asymmetry $R = (2, 6)$ breaches $0.7$-SRSS on $69.8\%$--$87.9\%$ of records and full SRSS on $6.7\%$--$22.1\%$ across the tested equal-period SDOF (EPP, Modified Clough, SC-PT) and equal-period 4-story MDOF configurations (and reaches $43.6\%$ SRSS / $95.3\%$ $0.7$-SRSS at unequal-period $1.0/1.2" s", zeta = 5\%$ SC-PT and $26.8\%$ SRSS at $1.2/0.6" s"$ EPP).
2. *Do not rely on self-centering PT systems or signed RA-SRSS alone to eliminate close-period pounding:* While static signed RA-SRSS ($|r_2 - r_1| + G_"SRSS"$) substantially reduces EPP failure counts, zero static residual drift collapses $G_"RA" equiv G_"SRSS"$ identically on SC-PT pairs, where post-activation period elongation still produces $63.1\%$ SRSS exceedance at $T_0 = 1.0" s", R = (1, 6)$.
3. *Do not use Kasai--Jagiasi--Jeng iDDC as a conservative envelope under yield asymmetry:* Because $G_"iDDC" < G_"SRSS"$ unconditionally at fixed positive peaks (Theorem 5), iDDC cannot cover regimes where actual separation exceeds SRSS.
4. *When SRSS is inadequate, use paired nonlinear response-history analysis or the absolute-sum upper bound $G <= D_1 + D_2$:* In our benchmark, closely matched *and* symmetrically yielding EPP pairs (sampled ratios $max(T_1, T_2) / min(T_1, T_2) in {1.00, 1.05, 1.10}$ at $zeta = 5\%$ with $R_1 = R_2$, noting that exact cancellation requires identical operators and internal states, and that reported exceedance reductions are relative to each pair's own SRSS denominator rather than absolute gap in meters)—as well as weakly asymmetric equal-period EPP pairs $R = (1, 1.5)$ and $(1, 2)$—maintained $0/149$ SRSS exceedance (rising to $1$--$2/149$ at $1.0/1.2" s", zeta = 10\%$ for symmetric EPP). Whenever significant strength asymmetry or well-separated unequal heights occur and contact is unacceptable, joints should be verified by paired nonlinear response-history analysis using site-appropriate ground motions (capturing near-fault pulses where applicable) or bounded conservatively by the kinematic ceiling $G <= D_1 + D_2$.

*Limitations and scope.* The analytical bounds and simulations assume uncoupled adjacent structures (two-sided pre-impact separation demand $|x_2 - x_1|$; a single-sided joint closes in one signed direction), uniform support excitation (neglecting soil--structure interaction and spatial incoherence), record-normalized strength factors $R_i$ (rather than fixed-strength building fragility curves), and planar SDOF or 1D shear-chain MDOF idealizations without 3D torsional coupling, flexural frame beam-column action, or $P$--$Delta$ collapse (furthermore, our Modified Clough SDOF implementation has no independent external material oracle, unlike our `Steel01` and `SelfCentering` OpenSeesPy cross-checks). Extending these bounds to fixed-strength 3D torsionally coupled frames and direct impact-element models remains an important direction for future work.

*Data and code availability.* All benchmark scripts (`run_nonlinear_pounding_study.py`, `verify_opensees_pounding.py`, `generate_figures.py`), verified JSON archives (`verified_nonlinear_pounding.json`, `verified_opensees_pounding.json`), the 149-record waveform catalog manifest (`earthquake-benchmark/data/catalog_manifest.json`), and the pinned Lean 4.34.1 / Mathlib library (`NonlinearPounding/` and `scripts/check-axioms.sh`) are openly archived at `https://github.com/unbalancedparentheses/research-structural-engineering/tree/v8.0.0/papers/tier-a/19-nonlinear-seismic-pounding` (with permanent Zenodo archival upon publication).

#bibliography("refs.bib", style: "ieee")
