# Model — Gravitational Waves

Educator-facing description of what this simulation models. Audience: introductory
university physics. All quantities are SI unless a unit is stated. Companion developer notes are in
[implementation-notes.md](./implementation-notes.md).

## Overview

A gravitational wave is a ripple in spacetime that stretches distances along one
direction and squeezes them along the perpendicular direction, transverse to the
direction of travel. The sim follows a detection from end to end:

1. **Waves** — what the wave does to a ring of free-falling test masses; the strain
   \(h = \Delta L / L\) and the two polarizations (+ and ×).
2. **Interferometer** — how a Michelson interferometer turns a differential change in
   arm length into a change in light power, and which noise sources limit it.
3. **Chirp** — what an inspiralling binary emits, how the masses and distance set the
   chirp, and how matched filtering finds a signal hidden in noise. Five real
   detections from GWOSC can be compared with the model.
4. **Network** — how several detectors locate the source on the sky from the
   differences in arrival time and response.

Learning goals. Students will be able to:

1. Describe a gravitational wave as a transverse stretch/squeeze of space and define strain \(h = \Delta L/L\).
2. Explain how an interferometer converts a tiny *differential* arm-length change into a measurable light signal, and why detectors are kilometres long.
3. Identify the main noise sources and the frequency band where ground detectors are most sensitive.
4. Relate a binary's masses and distance to the chirp (frequency sweep, time in band, amplitude).
5. Explain how matched filtering recovers a signal buried in noise, and interpret the signal-to-noise ratio (SNR).
6. Explain how arrival-time differences across a detector network locate a source, why two detectors give a ring and more detectors shrink it, and how detector orientation (blind spots) matters.

## Constants

| Name | Value |
|---|---|
| \(G\) | \(6.674\,30\times10^{-11}\ \mathrm{m^3\,kg^{-1}\,s^{-2}}\) |
| \(c\) | \(2.997\,924\,58\times10^{8}\ \mathrm{m/s}\) |
| \(M_\odot\) | \(1.988\,41\times10^{30}\ \mathrm{kg}\) |
| \(T_\odot = GM_\odot/c^3\) | \(4.925\,49\times10^{-6}\ \mathrm{s}\) |
| 1 Mpc | \(3.085\,678\times10^{22}\ \mathrm{m}\) |
| Laser wavelength \(\lambda\) | 1064 nm |

## Screen 1 — Waves

The wave travels along \(+z\) (out of the screen). A free test mass at rest position
\((x, y)\) in the transverse plane is displaced, to first order in \(h\), by

\[
\begin{aligned}
\delta x &= \tfrac12\left(h_+\,x + h_\times\,y\right),\\
\delta y &= \tfrac12\left(h_\times\,x - h_+\,y\right),
\end{aligned}
\qquad
h_+(t) = h_0\cos\varphi,\quad h_\times(t) = h_0\cos\varphi,\quad \dot\varphi = 2\pi f
\]

with only one polarization active at a time (the other is zero). The phase \(\varphi\) is
accumulated step by step, so changing \(f\) changes the pace without making the wave jump. The + pattern stretches
along \(x\) while squeezing along \(y\); the × pattern is the same rotated by 45°.

Two masses a distance \(L\) apart along \(x\) change their separation by
\(\delta L_x = \tfrac12 h_+ L\), while a pair along \(y\) changes by
\(\delta L_y = -\tfrac12 h_+ L\). The *difference* between the two directions is
\(\Delta L = \delta L_x - \delta L_y = h L\): this is the quantity an interferometer
measures, and the readout the Waves screen reports.

**Display exaggeration.** Real strains are \(\sim10^{-21}\). The ring is drawn with a
visual strain \(h_\text{vis}\) (0–0.4) chosen by the student; a readout shows the real
\(h\) and the corresponding real \(\Delta L = hL\) for a chosen baseline
(1 m, 4 km, Earth–Sun distance) next to familiar sizes (atom \(10^{-10}\) m, proton
\(1.7\times10^{-15}\) m).

| Quantity | Symbol | Units | Range |
|---|---|---|---|
| Visual strain | \(h_\text{vis}\) | — | 0 – 0.4 |
| Real strain (readout) | \(h\) | — | \(10^{-23}\) – \(10^{-18}\) (log slider) |
| Frequency (animation) | \(f\) | Hz (sim time) | 0.2 – 2 |
| Baseline | \(L\) | m | 1, 4000, \(1.496\times10^{11}\) |

## Screen 2 — Interferometer

### Antenna response

The detector arms lie along \(x\) and \(y\). For a wave arriving from polar angle
\(\theta\) (from the zenith) and azimuth \(\phi\), with polarization angle \(\psi\):

\[
\begin{aligned}
F_+ &= \tfrac12(1+\cos^2\theta)\cos2\phi\cos2\psi - \cos\theta\sin2\phi\sin2\psi,\\
F_\times &= \tfrac12(1+\cos^2\theta)\cos2\phi\sin2\psi + \cos\theta\sin2\phi\cos2\psi,
\end{aligned}
\qquad h_\text{det} = F_+h_+ + F_\times h_\times .
\]

The sim exposes \(\theta\) and \(\psi\) (with \(\phi = 0\)) plus a "blind spot" preset
(\(\theta = 90^\circ,\ \phi = 45^\circ\) gives \(F_+ = F_\times = 0\)). Overhead + wave
(\(\theta = \psi = 0\)) gives \(F_+ = 1\).

### Arm lengths and output power

\[
L_x = L\left(1 + \tfrac12 h_\text{det}\right),\qquad
L_y = L\left(1 - \tfrac12 h_\text{det}\right),\qquad
\Delta L = L_x - L_y = h_\text{det}\,L .
\]

Fabry–Pérot arm cavities make the light bounce many times; the sim uses an effective
gain \(N = 300\) (off: \(N = 1\)). The round-trip phase difference between the arms and
the power at the photodetector are

\[
\Delta\varphi = \frac{4\pi N\,\Delta L}{\lambda},\qquad
P_\text{out} = P_\text{in}\,\sin^2\!\left(\frac{\Delta\varphi + \varphi_0}{2}\right),
\]

with a small fixed offset \(\varphi_0\) (DC readout) so the output responds linearly.
Neither change is visible at true scale, so the drawing exaggerates both: \(\Delta L\) is
multiplied by a visual factor for the mirror positions, and \(\Delta\varphi\) by
\(5\times10^7\) for the brightness of the output beam, drawn as
\(\tfrac12(1+\sin\Delta\varphi_\text{vis})\) about a half-bright fringe. The screen labels this
as exaggerated; the readouts and the power chart always report the real values.

### Noise and sensitivity

Strain noise is shown as an amplitude spectral density (ASD) in \(\mathrm{Hz^{-1/2}}\)
on log–log axes from 10 Hz to 5 kHz. Three toy terms, added in quadrature, reproduce
the familiar "bucket" of a ground detector:

\[
\begin{aligned}
h_\text{seis}(f) &= 1.0\times10^{-22}\,\frac{L_0}{L}\left(\frac{10\ \text{Hz}}{f}\right)^{4},\\
h_\text{therm}(f) &= 3.0\times10^{-24}\,\frac{L_0}{L}\left(\frac{100\ \text{Hz}}{f}\right)^{1/2},\\
h_\text{shot}(f) &= 2.5\times10^{-24}\,\frac{L_0 N_0}{L N}\sqrt{\frac{P_0}{P_\text{in}}}\sqrt{1+\left(\frac{f}{150\ \text{Hz}}\right)^2},\\
h_n(f) &= \sqrt{h_\text{seis}^2 + h_\text{therm}^2 + h_\text{shot}^2},
\end{aligned}
\]

with reference values \(L_0 = 4\) km, \(N_0 = 300\), \(P_0\) = the default laser power
(normalized to 1). Seismic and thermal noise are *displacement* noise, so their strain
falls as \(1/L\) but is not helped by Fabry–Pérot cavities or laser power. Shot noise is
photon-counting noise, so it falls as \(1/(LN\sqrt{P})\). Each term can be toggled.
The default total has its minimum ≈ \(4\times10^{-24}\) near 120 Hz. With every
term switched off there is no curve and no best sensitivity.

A real curve is overlaid for comparison: the LIGO Hanford ASD measured from the
32 s of GWOSC data around GW150914 (see Data provenance). It stops at 1.6 kHz: above that the
4 kHz GWOSC files are low-pass filtered, so the measured noise falls for reasons unrelated to the
detector.

| Quantity | Symbol | Units | Range |
|---|---|---|---|
| Arm length | \(L\) | km | 0.1 – 10 (default 4) |
| Fabry–Pérot gain | \(N\) | — | 1 or 300 |
| Laser power | \(P_\text{in}/P_0\) | — | 0.1 – 10 (log) |
| Source angle | \(\theta\) | ° | 0 – 90 |
| Polarization angle | \(\psi\) | ° | 0 – 90 |

## Screen 3 — Chirp

### Inspiral

Masses \(m_1, m_2\) are detector-frame masses in \(M_\odot\). Define total mass
\(M = m_1 + m_2\) and chirp mass

\[
\mathcal{M} = \frac{(m_1 m_2)^{3/5}}{M^{1/5}},\qquad
T_\mathcal{M} = \frac{G\mathcal{M}}{c^3} = T_\odot\,\frac{\mathcal{M}}{M_\odot}.
\]

At leading (quadrupole, Newtonian) order, with \(\tau = t_c - t\) the time remaining
before coalescence, the gravitational-wave frequency, phase and amplitude are

\[
\begin{aligned}
f(\tau) &= \frac{1}{\pi}\left(\frac{5}{256\,\tau}\right)^{3/8} T_\mathcal{M}^{-5/8},\\
\Phi(\tau) &= \Phi_c - 2\left(\frac{\tau}{5\,T_\mathcal{M}}\right)^{5/8},\\
A(\tau) &= \frac{4c}{D}\,T_\mathcal{M}^{5/3}\,\bigl(\pi f(\tau)\bigr)^{2/3},\\
h(t) &= A(\tau)\cos\Phi(\tau),
\end{aligned}
\]

for an optimally oriented source at luminosity distance \(D\). The Chirp screen
multiplies every amplitude (and hence the SNR) by the root-mean-square
sky-and-orientation factor \(\langle F\rangle = 2/5\), so a preset at its catalog
distance gives an SNR of the same order as the real detection rather than the
best case. The toy noise curve is more sensitive than LIGO was in 2015, so model
SNRs still run somewhat high; the sim says so next to the catalog SNR. The Newtonian
time to formal coalescence from frequency \(f\) is

\[
\tau(f) = \frac{5}{256}\,T_\mathcal{M}^{-5/3}\,(\pi f)^{-8/3}.
\]

The reported inspiral time in band is \(\tau(20\,\mathrm{Hz}) - \tau(f_\text{ISCO})\)
when ISCO lies above the cutoff, and zero otherwise.

### Merger and ringdown (phenomenological)

The inspiral is cut at the innermost stable circular orbit,
\(f_\text{ISCO} = 1/(6^{3/2}\pi\,T_M)\) with \(T_M = GM/c^3\). After that the remnant
rings down as a damped sinusoid at

\[
f_\text{ring} = \frac{0.0844}{T_{M_f}},\qquad \tau_\text{ring} = \frac{Q}{\pi f_\text{ring}},\quad Q = 3.2,
\]

with final mass \(M_f = 0.95\,M\). Phase and amplitude are joined continuously at the
cut, and the frequency is ramped linearly from \(f_\text{ISCO}\) to \(f_\text{ring}\)
over one ringdown cycle. This is a cartoon of merger, labelled as such in the sim; the
real merger needs numerical relativity.

For binary neutron stars (\(M < 5\,M_\odot\)) the ringdown is omitted: the signal ends
at \(f_\text{ISCO}\) (the stars merge before a black hole forms; the sim does not model
the remnant).

### Whitened detector output

Detector data are shown *whitened*: each frequency is divided by the noise ASD, so the
noise becomes white with unit variance per sample. At sample rate \(f_s\), the whitened
signal is approximately

\[
w(t) = h(t)\,\frac{\sqrt{2/f_s}}{h_n\!\bigl(f(t)\bigr)}
\]

(slowly varying frequency), and the displayed data are \(d_i = w(t_i) + n_i\) with
\(n_i \sim \mathcal N(0,1)\) from a seeded generator. With this normalization
\(\sum_i w_i^2 \approx \rho_\text{opt}^2\).
The synthetic signal and template share a sample rate, starting at 2048 Hz and doubling
as needed to put their highest waveform frequencies below Nyquist.

### Optimal SNR

Using the stationary-phase Fourier amplitude of the inspiral,

\[
|\tilde h(f)| = \sqrt{\tfrac{5}{24}}\;\pi^{-2/3}\,\frac{c}{D}\,T_\mathcal{M}^{5/6}\,f^{-7/6},
\qquad
\rho_\text{opt}^2 = 4\int_{f_\text{low}}^{f_\text{ISCO}} \frac{|\tilde h(f)|^2}{h_n(f)^2}\,df,
\]

with \(f_\text{low} = 20\) Hz, evaluated numerically on a log grid. The 2/5 orientation factor multiplies \(\rho_\text{opt}\). A detection needs
\(\rho \gtrsim 8\).

This SNR counts the inspiral only. When \(f_\text{ISCO} \le 20\) Hz (total detector-frame mass
above about 220 \(M_\odot\), as for GW190521) no inspiral is in band, so the sim shows no SNR and
says “Merger only” instead of reporting a misleading zero.

### Matched filtering

The student chooses template masses \((m_1', m_2')\). The match between template and
signal uses the stationary-phase phase

\[
\Psi(f;\mathcal M) = \tfrac{3}{128}\left(\pi T_\mathcal{M} f\right)^{-5/3},
\]

\[
\text{match}(\mathcal M,\mathcal M') =
\max_{\Delta t}\;
\frac{\left|\displaystyle\int_{f_\text{low}}^{\min(f_\text{ISCO},f'_\text{ISCO})} \frac{f^{-7/3}}{h_n^2}\,
e^{\,i[\Psi(f;\mathcal M) - \Psi(f;\mathcal M') + 2\pi f\Delta t]}\,df\right|}
{\sqrt{\displaystyle\int_{f_\text{low}}^{f_\text{ISCO}} \frac{f^{-7/3}}{h_n^2}\,df\;
\int_{f_\text{low}}^{f'_\text{ISCO}} \frac{f^{-7/3}}{h_n^2}\,df}},
\]

(the absolute value maximizes over phase). The phase difference is
\(\Delta\Psi = \kappa f^{-5/3}\), so an offset \(\Delta t\) lines the two waveforms up at the
frequency where \(2\pi\Delta t = \tfrac53\kappa f^{-8/3}\). The search runs over that frequency,
which covers every useful offset: many seconds for neutron stars. The integral treats the
weight and phase as straight lines between frequency nodes and integrates each segment
exactly, with enough nodes to keep the phase within 0.1 rad, so it stays accurate when the
phase turns through thousands of radians. The overlap runs only where both waveforms exist, while each waveform is
normalized over its own band, so a heavy template that ends at a low ISCO frequency
cannot match a lighter signal by ignoring its late inspiral. Templates are equal-mass in
the scan. The *recovered SNR*
is \(\rho = \rho_\text{opt}\times\text{match}\). A best-fit button scans a grid of
template chirp masses and shows the SNR-vs-\(\mathcal M'\) curve. A first pass of 120
log-spaced templates covers 0.8–140 \(M_\odot\); further passes add templates around the best one
until neighbours are nearly indistinguishable, because the peak for a neutron-star binary is
only about 0.1 % wide. The peak lands on the true chirp mass. (The exception is a very unequal
heavy binary, such as 160 + 2 \(M_\odot\): its inspiral ends far below that of any equal-mass
template with the same chirp mass, so a heavier template can score higher.) Editing the signal masses or distance clears the previous scan.
At leading order only \(\mathcal M\) is measurable from the phase;
individual masses are not, which the sim states.

### Audio

The chirp is played back as sound. Signal frequencies are already audible (tens to
hundreds of Hz). By default playback runs at twice the original rate, raising the frequencies by
one octave for small speakers; the `transposeChirpAudio` preference switches to the true pitch. Real-event playback uses the whitened,
band-passed strain.

| Quantity | Symbol | Units | Range |
|---|---|---|---|
| Mass 1 | \(m_1\) | \(M_\odot\) | 1 – 160 |
| Mass 2 | \(m_2\) | \(M_\odot\) | 1 – 160 (\(\le m_1\)) |
| Distance | \(D\) | Mpc | 10 – 5000 (log) |
| Template masses | \(m_1', m_2'\) | \(M_\odot\) | same as above |

## Screen 4 — Network

One detector hears a gravitational wave from almost every direction, so it cannot tell
where the wave came from. A network locates the source by **triangulation**: the wave
travels at the speed of light, so it reaches the sites at slightly different times.

### Sites

Positions and arm directions from LALSuite (`LALDetectors.h`) on a spherical Earth
(\(R = 6371\) km; elevation and flattening ignored). Azimuths are clockwise from north.

| Detector | Latitude | Longitude | x-arm, y-arm azimuth |
|---|---|---|---|
| LIGO Hanford (H1) | 46.455° N | 119.408° W | 324.0°, 234.0° |
| LIGO Livingston (L1) | 30.563° N | 90.774° W | 252.3°, 162.3° |
| Virgo (V1) | 43.632° N | 10.505° E | 19.4°, 289.4° |
| KAGRA (K1) | 36.412° N | 137.306° E | 60.4°, 330.4° |

### Arrival times

A source in the direction \(\hat n\) is shown as the point on Earth directly beneath it
(Earth-fixed longitude and latitude). A detector at \(\vec r_i\) receives the wave at

\[
t_i = t_\oplus - \frac{\vec r_i\cdot\hat n}{c},
\]

relative to the time \(t_\oplus\) at the Earth's centre. A pair of detectors measures
\(\Delta t_{ij} = t_i - t_j = -(\vec r_i - \vec r_j)\cdot\hat n / c\); it can be at most the
light-travel time between the sites (10.0 ms for Hanford–Livingston, 27 ms for
Hanford–Virgo). All directions with the same \(\Delta t_{ij}\) form a **ring** on the sky
around the line joining the two sites. Two detectors give a ring, three give two small
patches (mirror images through the plane of the three sites), four give one.

### Antenna response

Each detector has tensor \(D = \tfrac12(\hat x\hat x^{\mathsf T} - \hat y\hat y^{\mathsf T})\)
built from its arm directions. With wave-frame axes \(\hat a, \hat b\) (local east and north
at the sub-source point, rotated by \(\psi\)),
\(e_+ = \hat a\hat a^{\mathsf T} - \hat b\hat b^{\mathsf T}\),
\(e_\times = \hat a\hat b^{\mathsf T} + \hat b\hat a^{\mathsf T}\), and
\(F_{+,\times} = D : e_{+,\times}\). (Overhead and aligned with the arms this reduces to the
Interferometer screen's \(F_+ = 1\).)

The screen assumes a **face-on** binary, which is circularly polarized
(\(h_+ = A\cos\Phi,\ h_\times = A\sin\Phi\)). Then each detector records

\[
h_i(t) = R_i\,A(t - t_i)\cos\big(\Phi(t - t_i) - \varphi_i\big),\qquad
R_i = \sqrt{F_+^2 + F_\times^2},\quad \varphi_i = \operatorname{atan2}(F_\times, F_+),
\]

independent of \(\psi\). \(R_i\) (between 0 and 1) is the "response" readout. Hanford and
Livingston are nearly aligned but rotated by about 90°, so they record nearly inverted
copies of the same signal.

### Signal-to-noise ratio and timing error

For a custom source every detector has the same sensitivity, and the network SNR
\(\rho_\text{net}\) (slider) is shared in proportion to the responses:
\(\rho_i = \rho_\text{net}\,R_i/\sqrt{\sum_j R_j^2}\). A detector times the signal to

\[
\sigma_{t,i} = \frac{1}{2\pi\,\sigma_f\,\rho_i},\qquad \sigma_f = 100\ \text{Hz}
\]

(effective bandwidth; Fairhurst 2009). At \(\rho = 10\), \(\sigma_t \approx 0.16\) ms. With
"measurement noise" on, the observed times get Gaussian errors of size \(\sigma_{t,i}\) and
the observed SNRs unit Gaussian errors (fixed seed; "New noise" redraws).

### Sky map

For every cell of a 1° grid (longitude \(\lambda\), latitude \(\beta\)) the posterior is

\[
\ln P(\hat n) = -\tfrac12\left[\sum_i \frac{\big(t_i^\text{obs} - t_i(\hat n) - \bar t\big)^2}{\sigma_{t,i}^2}
+ \sum_i \big(\rho_i^\text{obs} - \hat A\,s_i R_i(\hat n)\big)^2\right],
\]

where \(\bar t\) (the unknown geocentre time) and \(\hat A\) (the unknown amplitude) are fitted
at each cell by least squares and \(s_i\) is the detector's relative sensitivity. The
first term is triangulation; the second asks whether the SNRs are consistent with the
responses (a quiet detector rules out directions it is sensitive to). The prior is
uniform on the sky. One detector alone constrains nothing (flat map).

The **90 % credible area** is the smallest set of cells holding 90 % of the probability
(cell area \(\cos\beta\) deg²). For comparison the full Moon is about 0.2 deg² and the
whole sky 41 253 deg².

### Presets

| Event | Detectors | SNRs (H1, L1, V1) | Sky position | Model / published 90 % area |
|---|---|---|---|---|
| GW150914 | H1, L1 | 17, 17 (equal split) | not known — ring from the measured delay | ≈ 200 / 182 deg² (GWTC-1) |
| GW170814 | H1, L1, V1 | 7.3, 13.7, 4.4 | RA 3h11m, Dec −44.95° (centre of the region) | ≈ 50 / 60 deg² |
| GW170817 | H1, L1, V1 | 18.8, 26.4, 2.0 | NGC 4993, RA 13h09m48s, Dec −23.38° | ≈ 30 / 28 deg² |

Per-detector SNRs are from the discovery papers (PRL 119, 141101 and 161101). For August
2017 the relative sensitivities are the BNS ranges divided by L1's
(H1 60, L1 100, V1 27 Mpc → 0.6, 1, 0.27). RA is converted to Earth-fixed longitude with
Greenwich mean sidereal time at the event's GPS time. The model reproduces the
published delays: for GW170814 H1 is 8.4 ms and V1 13.8 ms after L1 (published ≈ 8 and
14 ms); for GW170817 Virgo is 22 ms ahead of L1, and Virgo's response there is only 0.30
(H1 0.89, L1 0.75) — its SNR of 2 is what squeezed the region to tens of square degrees.

**GW150914 measured delay.** Cross-correlating the bundled whitened H1 and L1 strain
(last 0.35 s before merger) peaks at a lag of 7.3 ms with a negative coefficient: H1
recorded an inverted copy 7.3 ms after L1 (published 6.9 ms, +0.5/−0.4). The test
`tests/networkModel.test.ts` re-measures it. The same method gives 7.8 ms for GW170814;
it is unreliable for the long, quiet GW170817 inspiral in a 0.35 s window.

Coastlines: Natural Earth 1:110m (public domain), thinned by `npm run build-data`.

| Quantity | Symbol | Units | Range |
|---|---|---|---|
| Network SNR (custom source) | \(\rho_\text{net}\) | — | 5 – 50 (default 20) |
| Source longitude / latitude | \(\lambda, \beta\) | ° (Earth-fixed) | −180 – 180, −90 – 90 |

## Real-event presets (data provenance)

Strain data from the Gravitational Wave Open Science Center (GWOSC,
https://gwosc.org), released under CC BY 4.0 by the LIGO Scientific Collaboration,
the Virgo Collaboration and the KAGRA Collaboration. `npm run build-data` downloads the
32 s, 4 kHz plain-text strain for H1 and L1 around each event, then:

1. Estimates the ASD with Welch's method (4 s Hann segments, 50 % overlap).
2. Whitens the 32 s in the frequency domain (Tukey window, \(\alpha = 0.1\)).
3. Band-passes 30–350 Hz (35–350 Hz for GW170817 so its long inspiral is visible as
   a smear rather than drowned in low-frequency residue).
4. Keeps 1.5 s ending 0.1 s after the merger time (the GPS time in the catalog),
   resampled to 2048 Hz, as 16-bit integers with a scale factor.

| Event | \(m_1, m_2\) (source, \(M_\odot\)) | \(D\) (Mpc) | \(z\) | Network SNR | Catalog |
|---|---|---|---|---|---|
| GW150914 | 34.6, 30.0 | 470 | 0.10 | 26.0 | GWTC-2.1 |
| GW170814 | 30.9, 24.9 | 610 | 0.13 | 17.7 | GWTC-2.1 |
| GW170817 | 1.46, 1.27 | 40 | 0.01 | 33.0 | GWTC-1 |
| GW190521 | 98.4, 57.2 | 3310 | 0.56 | 14.3 | GWTC-2.1 |
| GW200129_065458 | 34.5, 29.0 | 890 | 0.18 | 26.8 | GWTC-3 |

The model overlay uses detector-frame masses \(m(1+z)\) — the redshift stretches the
signal, so GW190521 shows almost only its merger and ringdown.

**Model overlay on real events.** Catalog times are rounded to 0.1 s and the model's
\(t = 0\) is its ISCO cut, so the raw model does not line up with the data. When an event
loads, the model is whitened with the toy ASD, limited to the data's 30–350 Hz band, and fitted
to each detector separately: the time shift (within ±60 ms) and phase that give the largest
matched-filter output are used. The phase takes care of the sign, since Hanford and Livingston
record nearly inverted copies. Model and data are then each normalized to their peak; the sim
compares *shape* (frequency sweep and duration), not amplitude. The best correlations are modest
(about 0.3–0.5 for the three mid-mass black-hole events), as expected from a leading-order model
and noisy data; the fit to GW170817 is uncertain because the signal is weak in a 1.5 s window.

With an event selected, the strain plot and the spectrogram show the GWOSC data. The detector
output \(d(t)\) below stays simulated, and is labelled so: it is what the template, the
hidden signal and the SNR readouts refer to.

## Simplifications

- Leading-order (Newtonian) inspiral; no spins, no higher harmonics, no eccentricity.
  Phase errors grow near merger.
- Merger and ringdown are a phenomenological join, not numerical relativity.
- Toy three-term noise curve; real detectors have many more terms and spectral lines.
- Sky-and-orientation-averaged amplitude (\(\langle F\rangle = 2/5\)) on the Chirp screen;
  full antenna patterns appear on the Interferometer and Network screens.
- Whitened time series use a slowly-varying-frequency approximation.
- Chirp screen: one detector at a time.
- Network screen: face-on (circularly polarized) source; timing-and-amplitude posterior
  instead of a full coherent Bayesian analysis; uniform sky prior (no distance prior, so
  directions the network hears poorly are not penalized); spherical Earth; the Earth's
  rotation during the signal is ignored.

## References

- B. P. Abbott et al. (LIGO Scientific & Virgo Collaborations), "Observation of Gravitational Waves
  from a Binary Black Hole Merger," *Physical Review Letters* **116**, 061102 (2016); GW170814,
  *PRL* **119**, 141101 (2017); GW170817, *PRL* **119**, 161101 (2017).
- Michele Maggiore, *Gravitational Waves, Vol. 1: Theory and Experiments* (Oxford University Press,
  2007) — quadrupole inspiral, antenna pattern functions, stationary-phase SNR and matched
  filtering.
- Stephen Fairhurst, "Triangulation of gravitational wave sources with a network of detectors," *New
  Journal of Physics* **11**, 123006 (2009) — timing localization uncertainty `σ_t`.
- Gravitational Wave Open Science Center (GWOSC), <https://gwosc.org/> (GWTC-1, GWTC-2.1 and
  GWTC-3 catalogs and 4 kHz strain time series, CC BY 4.0), and LALSuite `LALDetectors.h` site
  coordinates.
