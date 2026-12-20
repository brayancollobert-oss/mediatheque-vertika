# Génère la base de bruitages de la Médiathèque Vertika (sons synthétisés, libres de droits).
# Usage : py -I outils\generer-bruitages.py   → écrit dans bruitages\<catégorie>\<nom>.wav
# Ne touche jamais au dossier « Mes sons » (sons importés à la main).
import os, sys, wave
import numpy as np

SR = 44100
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'bruitages')
rng = np.random.default_rng(7)

def T(d): return np.arange(int(d * SR)) / SR
def noise(d): return rng.standard_normal(int(d * SR))
def env_exp(d, tau, att=0.002):
    t = T(d); e = np.exp(-t / tau)
    a = int(att * SR)
    if a > 0: e[:a] *= np.linspace(0, 1, a)
    return e
def bell(d, peak=0.5, p=2.0):
    t = T(d) / d
    return np.where(t < peak, (t / peak) ** p, ((1 - t) / (1 - peak)) ** p)
def tone(f, d, phase=0.0):
    f = np.broadcast_to(np.asarray(f, float), (int(d * SR),))
    return np.sin(2 * np.pi * np.cumsum(f) / SR + phase)
def sweep(f0, f1, d, curve='exp'):
    n = int(d * SR); x = np.linspace(0, 1, n)
    return f0 * (f1 / f0) ** x if curve == 'exp' else f0 + (f1 - f0) * x

def svf(x, fc, q=0.7, mode='bp'):
    """Filtre à état variable (Chamberlin), fréquence de coupure fixe ou variable."""
    fc = np.broadcast_to(np.asarray(fc, float), x.shape)
    f = 2 * np.sin(np.pi * np.minimum(fc, 7000) / SR)
    damp = 1 / q
    lp = bp = 0.0; out = np.empty_like(x)
    for i in range(len(x)):
        hp = x[i] - lp - damp * bp
        bp += f[i] * hp
        lp += f[i] * bp
        out[i] = bp if mode == 'bp' else lp if mode == 'lp' else hp
    return out

def onepole_lp(x, fc):
    a = np.exp(-2 * np.pi * fc / SR); y = np.empty_like(x); s = 0.0
    for i in range(len(x)): s = (1 - a) * x[i] + a * s; y[i] = s
    return y

def pad(x, d):
    n = int(d * SR); y = np.zeros(max(n, len(x))); y[:len(x)] += x; return y
def mix(*parts):
    n = max(len(p) for p in parts); y = np.zeros(n)
    for p in parts: y[:len(p)] += p
    return y
def at(x, t, total):
    y = np.zeros(int(total * SR)); i = int(t * SR); m = min(len(x), len(y) - i)
    y[i:i + m] += x[:m]; return y
def softclip(x, k=1.5): return np.tanh(k * x) / np.tanh(k)

def save(cat, name, x, pan=None):
    x = np.asarray(x, float)
    fade = int(0.004 * SR)
    if len(x) > 2 * fade: x[-fade:] *= np.linspace(1, 0, fade)
    if pan is not None:  # pan : tableau -1 (gauche) → 1 (droite)
        p = np.broadcast_to(np.asarray(pan, float), x.shape)
        st = np.stack([x * np.cos((p + 1) * np.pi / 4), x * np.sin((p + 1) * np.pi / 4)], 1)
    else:
        st = x[:, None]
    st = st / (np.max(np.abs(st)) + 1e-9) * 0.89  # crête à -1 dBFS
    d = os.path.join(OUT, cat); os.makedirs(d, exist_ok=True)
    with wave.open(os.path.join(d, name + '.wav'), 'wb') as w:
        w.setnchannels(st.shape[1]); w.setsampwidth(2); w.setframerate(SR)
        w.writeframes((st * 32767).astype('<i2').tobytes())
    print(f'{cat}/{name}  {len(x) / SR:.2f} s')

def whoosh(d, f0, f1, f2, q=1.6, peak=0.5):
    n = int(d * SR); x = np.linspace(0, 1, n)
    fc = np.where(x < peak, f0 * (f1 / f0) ** (x / peak), f1 * (f2 / f1) ** ((x - peak) / (1 - peak)))
    return svf(noise(d), fc, q) * bell(d, peak, 2.2)

# ---------------------------------------------------------------- Transitions
C = 'Transitions'
save(C, 'Whoosh rapide', whoosh(0.45, 400, 3200, 700), pan=np.linspace(-0.7, 0.7, int(0.45 * SR)))
save(C, 'Whoosh lent', whoosh(1.2, 250, 2200, 400, q=1.3, peak=0.55), pan=np.linspace(-0.8, 0.8, int(1.2 * SR)))
save(C, 'Whoosh grave', whoosh(0.9, 120, 900, 150, q=1.2) + 0.4 * tone(sweep(60, 110, 0.9), 0.9) * bell(0.9, 0.5, 2))
save(C, 'Swoosh aigu', whoosh(0.3, 1500, 6000, 2500, q=2.2, peak=0.4), pan=np.linspace(0.6, -0.6, int(0.3 * SR)))
save(C, 'Swipe', svf(noise(0.14), sweep(1200, 6000, 0.14), 1.8, 'bp') * bell(0.14, 0.3, 1.5))
rev = svf(noise(1.4), 5000, 0.8, 'hp') * env_exp(1.4, 0.35)
save(C, 'Aspiration inversée', np.concatenate([rev[::-1], np.zeros(int(0.05 * SR))]))
save(C, 'Passage rapide (double)', mix(whoosh(0.28, 600, 3500, 900), at(whoosh(0.28, 500, 2800, 700), 0.16, 0.44)))

# ---------------------------------------------------------------- Impacts
C = 'Impacts'
d = 1.6
boom = tone(sweep(110, 38, d), d) * env_exp(d, 0.45, 0.003) + 0.6 * onepole_lp(noise(d), 300) * env_exp(d, 0.08)
save(C, 'Boom grave', softclip(boom, 2.0))
d = 0.5
save(C, 'Impact sourd', softclip(tone(sweep(90, 45, d), d) * env_exp(d, 0.12) + 0.8 * svf(noise(d), 250, 0.8, 'lp') * env_exp(d, 0.05), 1.8))
d = 0.35
save(C, 'Coup sec', svf(noise(d), 2500, 0.9, 'bp') * env_exp(d, 0.03, 0.0005) + 0.7 * tone(sweep(220, 120, d), d) * env_exp(d, 0.05))
d = 2.0
save(C, 'Bass drop', softclip(tone(sweep(220, 28, d), d) * np.minimum(1, T(d) * 20) * env_exp(d, 0.9, 0.005), 1.4))
d = 0.25
save(C, 'Claquement', svf(noise(d), 1800, 1.2, 'bp') * env_exp(d, 0.025, 0.0003))
d = 2.2
hit = softclip(tone(sweep(80, 40, d), d) * env_exp(d, 0.5) + svf(noise(d), 4000, 0.7, 'hp') * env_exp(d, 0.6) * 0.5 + onepole_lp(noise(d), 400) * env_exp(d, 0.1), 1.6)
save(C, 'Impact cinéma', hit)

# ---------------------------------------------------------------- Pops et clics
C = 'Pops et clics'
d = 0.12
save(C, 'Pop', tone(sweep(900, 260, d), d) * env_exp(d, 0.03, 0.001))
save(C, 'Pop bulle', tone(sweep(350, 1300, d), d) * env_exp(d, 0.035, 0.001))
d = 0.18
save(C, 'Pop doux', tone(sweep(600, 300, d), d) * env_exp(d, 0.05, 0.004) + 0.3 * tone(sweep(1200, 600, d), d) * env_exp(d, 0.02))
d = 0.05
save(C, 'Clic', svf(noise(d), 3000, 1.5) * env_exp(d, 0.003, 0.0002) + 0.5 * tone(3200, d) * env_exp(d, 0.006))
save(C, 'Clic souris', mix(svf(noise(d), 2200, 2) * env_exp(d, 0.002, 0.0001), at(svf(noise(d), 1800, 2) * env_exp(d, 0.002, 0.0001) * 0.6, 0.03, 0.09)))
d = 0.08
save(C, 'Tic', tone(4200, d) * env_exp(d, 0.008, 0.0003))
d = 0.15
save(C, 'Toc bois', (tone(820, d) + 0.6 * tone(1340, d) + 0.3 * tone(2210, d)) * env_exp(d, 0.025, 0.0005))

# ---------------------------------------------------------------- Appli et interface
C = 'Appli et interface'
def note(f, d, tau, harm=(1, 0.35, 0.12)):
    return sum(a * tone(f * (k + 1), d) for k, a in enumerate(harm)) * env_exp(d, tau, 0.003)
save(C, 'Notification', mix(note(880, 0.4, 0.12), at(note(1318.5, 0.6, 0.18), 0.11, 0.75)))
save(C, 'Ding', note(1318.5, 1.4, 0.45, (1, 0.5, 0.2, 0.08)) + 0.3 * tone(1318.5 * 2.76, 1.4) * env_exp(1.4, 0.15))
save(C, 'Succès', mix(*[at(note(f, 0.9, 0.3), i * 0.09, 1.3) for i, f in enumerate([523.3, 659.3, 784.0, 1046.5])]))
d = 0.22
buzz = np.sign(tone(150, d)) * 0.5 + tone(150, d) * 0.5
save(C, 'Erreur', mix(svf(buzz, 900, 0.7, 'lp') * bell(d, 0.1, 0.5), at(svf(buzz, 900, 0.7, 'lp') * bell(d, 0.1, 0.5), 0.27, 0.5)))
d = 0.16
save(C, 'Bip', tone(1000, d) * np.minimum(1, np.minimum(T(d), d - T(d)) * 200))
save(C, 'Message envoyé', mix(whoosh(0.22, 800, 4500, 2000, q=2), at(tone(sweep(700, 1400, 0.09), 0.09) * env_exp(0.09, 0.03), 0.17, 0.3)))
save(C, 'Pièce', mix(note(1975.5, 0.12, 0.05), at(note(2637, 0.7, 0.2), 0.08, 0.8)))
save(C, 'Compte à rebours', mix(*[at(tone(880, 0.12) * env_exp(0.12, 0.04), i, 3.6) for i in range(3)], at(note(1760, 0.6, 0.25), 3.0, 3.6)))
ticks = mix(*[at(svf(noise(0.03), 2500, 2) * env_exp(0.03, 0.004) * (0.5 + 0.5 * k / 15), k * 0.06, 1.0) for k in range(16)])
save(C, 'Défilement de chiffres', ticks)

# ---------------------------------------------------------------- Montées et tension
C = 'Montées et tension'
for d, nm in ((2.0, 'Montée courte'), (4.0, 'Montée longue')):
    x = np.linspace(0, 1, int(d * SR))
    r = svf(noise(d), sweep(200, 6500, d), 2.0) * x ** 2 + 0.35 * tone(sweep(110, 880, d), d) * x ** 3
    save(C, nm, r * (1 - np.clip((x - 0.985) / 0.015, 0, 1)))
lub = lambda: tone(sweep(70, 45, 0.18), 0.18) * env_exp(0.18, 0.05, 0.004)
hb = mix(*[at(lub(), s, 2.4) for s in (0.0, 0.22, 1.2, 1.42)])
save(C, 'Battement de cœur', onepole_lp(hb, 300))
tt = mix(*[at((tone(3000 if k % 2 == 0 else 2100, 0.05) + svf(noise(0.05), 2500, 2)) * env_exp(0.05, 0.006, 0.0003), k * 0.5, 4.0) for k in range(8)])
save(C, 'Tic-tac horloge', tt)
d = 5.0
dr = (tone(55, d) + 0.6 * tone(55.6, d) + 0.4 * tone(82.4, d) + 0.25 * np.sign(tone(110.3, d))) * (0.8 + 0.2 * tone(0.5, d))
save(C, 'Suspense', onepole_lp(dr, 500) * np.minimum(1, T(d) / 1.2) * np.minimum(1, (d - T(d)) / 1.0))
d = 1.0
x = np.linspace(0, 1, int(d * SR))
save(C, 'Tension qui monte (sifflement)', tone(sweep(400, 2400, d), d) * x ** 1.5 * 0.4 + svf(noise(d), sweep(800, 5000, d), 3) * x ** 2)

# ---------------------------------------------------------------- Effets
C = 'Effets'
g = []
for k in range(9):
    seg = 0.035 + rng.random() * 0.05
    kind = rng.integers(3)
    s = np.sign(tone(rng.uniform(80, 900), seg)) if kind == 0 else svf(noise(seg), rng.uniform(500, 5000), 1.5) if kind == 1 else np.zeros(int(seg * SR))
    g.append(np.round(s * 4) / 4)
save(C, 'Glitch', np.concatenate(g))
sh = lambda: svf(noise(0.05), 3500, 1.2) * env_exp(0.05, 0.006, 0.0002)
save(C, 'Appareil photo', mix(sh(), at(sh() * 0.8, 0.07, 0.25), at(svf(noise(0.12), 1500, 0.8) * env_exp(0.12, 0.03) * 0.3, 0.02, 0.25)))
tw = mix(*[at(svf(noise(0.04), rng.uniform(1800, 3200), 2) * env_exp(0.04, 0.005, 0.0002) * rng.uniform(0.6, 1), k * 0.11 + rng.uniform(0, 0.04), 1.8) for k in range(14)])
save(C, 'Machine à écrire', tw)
d = 0.7
f = 220 + 90 * np.sin(2 * np.pi * 14 * T(d)) * np.exp(-T(d) / 0.25)
save(C, 'Boing', tone(f, d) * env_exp(d, 0.22, 0.004))
d = 1.3
sp = mix(*[at(tone(rng.uniform(2500, 6000), 0.25) * env_exp(0.25, 0.05, 0.001) * rng.uniform(0.3, 1), rng.uniform(0, 0.9), d) for _ in range(22)])
save(C, 'Brillance', sp * np.minimum(1, (d - T(d)) / 0.3))
d = 0.6
save(C, 'Magie (montée scintillante)', mix(sp[:int(0.9 * SR)] * 0.7, tone(sweep(600, 2400, d), d) * bell(d, 0.7, 1.5) * 0.4))
d = 0.5
save(C, 'Vinyle (scratch)', svf(noise(d), 1200 + 900 * np.sin(2 * np.pi * 6 * T(d)), 2.5) * (0.5 + 0.5 * np.abs(np.sin(2 * np.pi * 6 * T(d)))) * bell(d, 0.2, 1))

# ---------------------------------------------------------------- Escalade
C = 'Escalade'
cl = lambda dt: svf(noise(0.06), 1600, 1.4) * env_exp(0.06, 0.012, 0.0003)
save(C, 'Claquement de mains (magnésie)', mix(cl(0), at(cl(0) * 0.8, 0.008, 0.6), at(cl(0) * 0.6, 0.017, 0.6), at(onepole_lp(noise(0.5), 2500) * env_exp(0.5, 0.15) * 0.25, 0.02, 0.6)))
d = 0.6
save(C, 'Chute sur le tapis', softclip(tone(sweep(70, 40, d), d) * env_exp(d, 0.12, 0.003) + onepole_lp(noise(d), 180) * env_exp(d, 0.09) * 1.5 + svf(noise(d), 900, 0.7) * env_exp(d, 0.03) * 0.3, 1.5))
d = 0.4
met = sum(a * tone(fq, d) * env_exp(d, tau, 0.0002) for fq, a, tau in ((2130, 1, 0.09), (3410, 0.7, 0.06), (5230, 0.5, 0.04), (7700, 0.3, 0.03)))
save(C, 'Mousqueton', mix(svf(noise(0.02), 4000, 1) * env_exp(0.02, 0.002) * 2, met))
save(C, 'Corde qui file', svf(noise(1.0), 900 + 400 * np.sin(2 * np.pi * 9 * T(1.0)), 1.1) * bell(1.0, 0.3, 1.2) * (0.7 + 0.3 * np.sin(2 * np.pi * 23 * T(1.0))))
d = 0.3
save(C, 'Prise attrapée (claque)', svf(noise(d), 1100, 1.0) * env_exp(d, 0.03, 0.0005) + 0.5 * tone(sweep(160, 90, d), d) * env_exp(d, 0.04))
print('ok')
