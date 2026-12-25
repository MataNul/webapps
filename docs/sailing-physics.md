# How a Sailing Dinghy Makes Thrust: The Basic Physics

You already know that a sail and a daggerboard are both wings: each makes lift (perpendicular to the flow) and drag (parallel to the flow). This explainer shows how the two wings, one in air and one in water, combine into forward motion.

**Conventions used throughout**

- Angles are measured from the boat's direction of motion. 0° means wind or water coming from dead ahead and 180° means from dead astern.
- **Track** is the direction the boat actually moves through the water. **Heading** is where the bow points. The two differ by the **leeway angle λ**: the bow points λ to windward of the track.
- ρ_air ≈ 1.225 kg/m³ and ρ_water ≈ 1025 kg/m³ (seawater).

---

## 1. Apparent wind

The sail only feels the wind relative to the boat:

```
V_A = V_T − V_B          (vectors: apparent = true − boat velocity)
```

When the boat moves, it creates a headwind equal to its own speed. That headwind adds to the true wind:

```
            V_T (true wind)
          ─────────▶
          ▲       ╱
 −V_B     │     ╱  V_A (apparent wind)
(headwind │   ╱
 from     │ ╱
 motion)  │╱
```

Let TWS be the true wind speed, TWA the true wind angle measured from the track, and BS the boat speed. Then:

```
AWS = √( TWS² + BS² + 2·TWS·BS·cos(TWA) )            (law of cosines)
AWA = atan2( TWS·sin(TWA),  BS + TWS·cos(TWA) )
```

Two consequences:

- The apparent wind always comes from **further forward** than the true wind (AWA < TWA).
- When the boat is sailing upwind or reaching, the apparent wind is **stronger** than the true wind.

The faster the boat goes, the further forward the apparent wind moves. That is why fast boats sheet in harder as they accelerate.

Because AWA is measured from the track, the apparent wind angle relative to the bow is `AWA − λ`. Below, **β** means AWA measured from the track.

---

## 2. Sail force

```
L = ½ ρ_air V_A² S C_L(α)      lift, perpendicular to the apparent wind
D = ½ ρ_air V_A² S C_D(α)      drag, parallel to the apparent wind
```

- **S** is the sail area (m²).
- **α** is the sail's angle of attack to the apparent wind.
- **C_L** and **C_D** are the lift and drag coefficients.

How the coefficients behave for a soft sail:

- **C_L** rises roughly linearly with α up to about 1.2–1.5 at roughly 15–25°. Past that point the flow separates on the leeward side and the sail **stalls**: lift flattens or falls.
- **C_D** has a floor of about 0.05–0.1 (profile drag plus rig and windage). It then rises with lift-induced drag (∝ C_L²) and climbs sharply past stall.
- At very large α, which is what happens on a dead run, the sail is a flat plate across the flow. Then C_L ≈ 0 and C_D ≈ 1.2–1.3.

Define the **aerodynamic drag angle** ε_A as the angle the total sail force leans back from the perpendicular to the apparent wind:

```
tan ε_A = D / L
```

A low ε_A means an efficient sail plan. It typically ranges from about 8–15° for a good upwind rig to much more when the sail is badly over-sheeted or stalled.

---

## 3. Driving force and side force

Split the sail force into components along the track and across it, using β, the apparent wind angle measured from the track:

```
F_drive = L·sin β − D·cos β       (forward, along track)
F_side  = L·cos β + D·sin β       (sideways, to leeward)
```

```
          apparent wind
            ╲  β
             ╲
     L        ╲         track ──▶
      ╲  ε_A   ╲
       ╲▏──────▶ F_total
        D (along wind)
```

**Why pointing higher costs drive.** As β gets smaller, sin β shrinks and cos β grows. Less of the lift points forward, more of it points sideways, and drag pushes increasingly backwards.

Drive falls to zero when `tan β = D/L`, that is, when β = ε_A. So a sail can never drive a boat with the apparent wind closer to the track than its own drag angle. On a beam or broad reach, sin β is large, almost all of the lift becomes drive, and drag barely matters.

---

## 4. The hydrodynamic side

The side force has to be resisted by the water. The daggerboard and rudder are symmetric foils, so they only make lift if they meet the water at an angle. **That angle is the leeway λ**: the boat slips slightly sideways so the foils get an angle of attack.

```
L_h = ½ ρ_water V_B² A C_L,h(λ)       (A = foil area, C_L,h ≈ 2π·AR/(AR+2) per radian, small λ)
```

AR is the foil's aspect ratio. Water is about 840× denser than air, so a small foil at a few degrees of leeway can balance a large sail.

**Induced drag** is the price of making lift with a foil of finite span b:

```
D_i ≈ L_h² / ( ½ ρ_water V_B² · π · b² · e )      (e ≈ 0.8–0.95, span efficiency)
```

At a given speed, induced drag scales with lift². It falls with span². When the boat is slow, the ½ρV² term is small, so the foils need much more leeway and much more drag for the same side force.

**Hull resistance**

- **Friction** ≈ ½ ρ_water V² S_wet C_f, with C_f ≈ 0.075/(log₁₀Re − 2)² (the ITTC-57 line). It grows roughly as V^1.8–2.
- **Wave-making** grows very steeply as the boat approaches **hull speed**, where the bow wave's length equals the waterline length:

  ```
  V_hull ≈ 1.34·√LWL   (knots, LWL in feet)   ≈ 0.4·√(g·LWL)   (m/s, LWL in m)
  ```

  This is a Froude number Fn = V/√(g·LWL) ≈ 0.4.
- **Planing.** A light dinghy with a flat aft hull can climb over the wave-making hump (Fn ≈ 0.5) and **plane**. Dynamic lift raises the hull, so the resistance-to-speed curve flattens and speed can rise sharply for a modest extra push.

Define the **hydrodynamic drag angle**:

```
tan ε_H = R_total / F_side
```

---

## 5. Steady-state equilibrium: the course theorem

At constant speed, the forces in the horizontal plane balance:

```
F_drive = R_total        (hull + foil drag, along track)
F_side  = L_hydro        (foil + hull side force)
```

The total aero force and the total hydro force must therefore be equal and opposite. Combine that with the two drag-angle definitions and you get **Lanchester's course theorem**:

```
β = ε_A + ε_H
```

In words: the apparent wind angle measured from the track equals the sail's drag angle plus the hull-and-foil drag angle.

**Why this matters.** The closest a boat can sail to the apparent wind is set entirely by how efficient its two wings are.

- A sail that makes lots of lift for little drag (low ε_A) lets the boat point higher.
- Deep, high-aspect, clean foils and a slippery hull (low ε_H) let it point higher too.
- Losing efficiency on either side, for example a stalled sail, a raised board, or a draggy hull, opens β and the boat sails lower for the same speed.

Upwind, both drag angles are small, typically ε_A ≈ 10° and ε_H ≈ 10–20°. On a reach, ε_H is large because the side force is small compared with the resistance.

---

## 6. Heeling moment and righting moment

The side force acts high up at the sail's centre of effort (CE). The hydrodynamic resistance acts low down, at the centre of lateral resistance (CLR). Together they make a heeling couple:

```
M_heel  = F_side · h_CE                  (h_CE = vertical distance CE → CLR)
M_right = W_boat · GZ + W_crew · y_crew  (GZ = hull righting arm, y_crew = hiking lever)
```

A dinghy has almost no form stability compared with the crew's weight, so **the crew is the ballast**. When M_heel exceeds the most the crew can supply, the boat heels. Heel then hurts the boat in three ways:

- it twists the sail out of the wind,
- it tilts the foils, so less of their lift resists the side force,
- it creates weather helm.

This puts a **cap on usable sail force**. In a puff, V_A² jumps, so the sailor **eases** the sheet (smaller α, which cuts C_L and swings the force forward) or **flattens and twists** the sail (cutting C_L high up, where the lever arm is biggest). Either way you trade some lift for staying upright. Being upright is worth more drive than the lift you give up.

---

## 7. Worked example (all numbers approximate)

**Boat:** a Laser-like dinghy with S = 7 m², total mass 150 kg (W ≈ 1470 N), LWL ≈ 4 m, wetted area ≈ 3 m², foil area ≈ 0.37 m².
**Conditions:** TWS = 12 kn (6.17 m/s), beam reach (TWA = 90°).
**Guess:** boat speed BS = 6 kn (3.09 m/s).

**Apparent wind**

```
AWS = √(6.17² + 3.09²) = 6.90 m/s ≈ 13.4 kn
AWA = β = atan2(6.17, 3.09) ≈ 63°
```

**Sail force** (trimmed reaching: C_L ≈ 1.1, C_D ≈ 0.22, so ε_A ≈ 11°)

```
q·S = ½·1.225·6.90²·7 ≈ 204 N
L ≈ 225 N,  D ≈ 45 N
F_drive = 225·sin63° − 45·cos63° ≈ 201 − 20 ≈ 181 N
F_side  = 225·cos63° + 45·sin63° ≈ 101 + 40 ≈ 141 N
```

**Resistance at 6 kn** (Fn = 3.09/√(9.81·4) ≈ 0.49, right on the hump)

| Component | Approx. force |
|---|---|
| Hull friction (q_w ≈ 4.9 kPa, C_f ≈ 0.003, 3 m²) | 44 N |
| Foil profile drag | 15 N |
| Foil induced drag (b ≈ 0.9 m) | 2 N |
| Wave-making and form drag (near hull speed) | ~120 N |
| **Total R** | **~180 N** |

So F_drive ≈ R and 6 kn is roughly the equilibrium speed. With a bit more wind or a good bear-away in a puff, the boat gets over the hump and planes.

**Leeway.** The foils need C_L,h ≈ 141 / (4894·0.37) ≈ 0.08. With a lift slope of about 4 per radian, that gives λ ≈ 1–2°. Leeway on a reach is small.

**Course-theorem check**

```
ε_H = atan(180/141) ≈ 52°
ε_A + ε_H ≈ 11° + 52° = 63° = β  ✓
```

**Heel**

```
M_heel ≈ 141 N × 2.5 m ≈ 350 N·m
```

An 80 kg sailor hiking at about 0.9 m supplies about 700 N·m, so the boat is not power-limited here. Upwind, F_side would be roughly 2–3× larger and the boat would be.

---

## 8. Downwind and reaching

**Dead run (TWA = 180°).** The sail is stalled, at roughly 90° to the flow, and works as pure drag:

```
F_drive = ½ ρ_air (TWS − BS)² S C_D,    C_D ≈ 1.2–1.3
```

The apparent wind is TWS − BS, so it **shrinks as you speed up**. Drive reaches zero as BS approaches TWS, so a boat running dead downwind is always slower than the wind. In practice it reaches only about 40–60% of TWS.

**Reaching.** The sail is flying as a wing (lift-driven). As the boat accelerates, the apparent wind grows and moves forward, and the sail is sheeted in to follow it. Drive keeps coming as long as the course theorem can still be satisfied, which needs β > ε_A + ε_H.

Boats with very low drag angles can therefore sail faster than the true wind. Examples are planing skiffs, foilers, catamarans and iceboats. Their speed is limited by drag, not by wind speed. This is also why fast boats "tack downwind": a broad reach with a lot of apparent wind beats a slow, drag-limited dead run.
