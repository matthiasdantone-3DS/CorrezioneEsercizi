/* knowledge.js — Conoscenze di fisica: grandezze (unità attese) e leggi/Formule conosciute.
   Serve al motore per controllare le formule con l'analisi dimensionale e il confronto numerico. */
(function (global) {
  'use strict';
  const CE = (global.CE = global.CE || {});
  const P = CE.Parser;
  const D = P.D;

  const L = D({ L: 1 }), M = D({ M: 1 }), T = D({ T: 1 }), I = D({ I: 1 }), N = D({ N: 1 });
  const VEL = D({ L: 1, T: -1 });
  const ACC = D({ L: 1, T: -2 });
  const FORCE = D({ M: 1, L: 1, T: -2 });
  const ENERGY = D({ M: 1, L: 2, T: -2 });
  const POWER = D({ M: 1, L: 2, T: -3 });
  const VOLT = D({ M: 1, L: 2, T: -3, I: -1 });
  const RES = D({ M: 1, L: 2, T: -3, I: -2 });
  const PRESS = D({ M: 1, L: -1, T: -2 });
  const FREQ = D({ T: -1 });
  const CHARGE = D({ I: 1, T: 1 });
  const AREA = D({ L: 2 });
  const VOL = D({ L: 3 });
  const MOM = D({ M: 1, L: 1, T: -1 });

  // Grandezze: symbol -> { dims: [dimensioni possibili, la prima è quella preferita], name }
  const Q = {
    s: { dims: [L], name: 'spazio' }, d: { dims: [L], name: 'distanza' }, l: { dims: [L], name: 'lunghezza' },
    h: { dims: [L], name: 'altezza' }, b: { dims: [L], name: 'base' }, r: { dims: [L], name: 'raggio' },
    s_1: { dims: [L], name: 'spazio' }, s_2: { dims: [L], name: 'spazio' },
    t: { dims: [T], name: 'tempo' }, T: { dims: [T], name: 'periodo' },
    m: { dims: [M], name: 'massa' }, M: { dims: [M], name: 'massa' },
    a: { dims: [ACC], name: 'accelerazione' }, g: { dims: [ACC], name: 'accelerazione di gravità' },
    v: { dims: [VEL], name: 'velocità' }, v_0: { dims: [VEL], name: 'velocità iniziale' },
    v_i: { dims: [VEL], name: 'velocità iniziale' }, v_f: { dims: [VEL], name: 'velocità finale' },
    F: { dims: [FORCE], name: 'forza' },
    P: { dims: [POWER, FORCE], name: 'potenza' },
    W: { dims: [ENERGY], name: 'lavoro' },
    E: { dims: [ENERGY], name: 'energia' },
    E_k: { dims: [ENERGY], name: 'energia cinetica' }, E_c: { dims: [ENERGY], name: 'energia cinetica' },
    E_p: { dims: [ENERGY], name: 'energia potenziale' }, E_u: { dims: [ENERGY], name: 'energia potenziale' },
    U: { dims: [ENERGY], name: 'energia potenziale' },
    L: { dims: [ENERGY], name: 'lavoro' },
    Q: { dims: [ENERGY, CHARGE], name: 'calore' },
    V: { dims: [VOLT, VOL], name: 'tensione' },
    I: { dims: [I], name: 'corrente' }, i: { dims: [I], name: 'corrente' },
    R: { dims: [RES], name: 'resistenza' },
    R_1: { dims: [RES], name: 'resistenza' }, R_2: { dims: [RES], name: 'resistenza' },
    R_eq: { dims: [RES], name: 'resistenza equivalente' }, R_tot: { dims: [RES], name: 'resistenza totale' },
    A: { dims: [AREA], name: 'area' }, S: { dims: [AREA], name: 'superficie' },
    p: { dims: [MOM, PRESS], name: 'quantità di moto' },
    f: { dims: [FREQ], name: 'frequenza' },
    n: { dims: [N], name: 'quantità di sostanza' }
  };

  // Leggi conosciute: lhs -> elenco di formula corrette (rhs), con nome e spiegazione.
  const LAWS = {
    v: [
      { rhs: 's / t', name: 'velocità nel moto uniforme', why: 'La velocità è lo spazio percorso diviso per il tempo impiegato: v = s / t.' },
      { rhs: 'v_0 + a * t', name: 'velocità nel moto uniformemente accelerato', why: 'Nel moto uniformemente accelerato: v = v₀ + a·t.' }
    ],
    s: [
      { rhs: 'v * t', name: 'spazio nel moto uniform', why: 'Spazio = velocità × tempo: s = v · t.' }
    ],
    t: [
      { rhs: 's / v', name: 'tempo nel moto uniform', why: 'Tempo = spazio / velocità: t = s / v.' }
    ],
    F: [
      { rhs: 'm * a', name: 'secondo principio della dinamica', why: 'Secondo principio della dinamica: F Const m * a (forza = massa × accelerazione).'}
    ],
    m: [
      { rhs: 'F / a', name: 'massa dal secondo principio', why: 'Dal secondo principio della dinamica: m = F / a.' }
    ],
    a: [
      { rhs: 'F / m', name: 'accelerazione dal secondo principio', why: 'Dal secondo principio della dinamica: a = F / m.' },
      { rhs: 'v / t', name: 'accelerazione', why: 'L\'accelerazione è la variazione di velocità divisa per il tempo: a = v / t.' }
    ],
    P: [
      { rhs: 'V * I', name: 'potenza elettrica', why: 'La potenza elettrica è tensione per corrente: P = V · I.' },
      { rhs: 'V^2 / R', name: 'potenza elettrica (con la resistenza)', why: 'Dalla legge di Ohm: P = V² / R.' },
      { rhs: 'R * I^2', name: 'potenza elettrica (con la resistenza)', why: 'Dalla legge di Ohm: P = R · I².' },
      { rhs: 'W / t', name: 'potenza', why: 'La potenza è il lavoro diviso per il tempo: P = W / t.' },
      { rhs: 'F * v', name: 'potenza meccanica', why: 'La potenza meccanica è forza per velocità: P = F · v.' }
    ],
    W: [
      { rhs: 'F * s', name: 'lavoro', why: 'Il lavoro è forza per spostamento: W = F · s.' },
      { rhs: 'P * t', name: 'lavoro dall\'energia', why: 'Il lavoro è potenza per tempo: W = P · t.' }
    ],
    E_k: [
      { rhs: '1/2 * m * v^2', name: 'energia cinetica', why: 'L\'energia cinetica è E_k = ½ · m · v² (la velocità va elevata al quadrato).' }
    ],
    E_c: [
      { rhs: '1/2 * m * v^2', name: 'energia cinetica', why: 'L\'energia cinetica è E_c = ½ · m · v² (la velocità va elevata al quadrato).' }
    ],
    E_p: [
      { rhs: 'm * g * h', name: 'energia potenziale gravitazionale', why: 'L\'energia potenziale gravitazionale è E_p = m · g · h.' }
    ],
    E_u: [
      { rhs: 'm * g * h', name: 'energia potenziale gravitazionale', why: 'L\'energia potenziale gravitazionale è E_u = m · g · h.' }
    ],
    U: [
      { rhs: 'm * g * h', name: 'energia potenziale gravitazionale', why: 'L\'energia potenziale gravitazionale è U = m · g · h.' }
    ],
    V: [
      { rhs: 'R * I', name: 'prima legge di Ohm', why: 'Prima legge di Ohm: V = R · I (tensione = resistenza × corrente).' },
      { rhs: 'P / I', name: 'tensione dalla potenza', why: 'Dalla formula della potenza: V = P / I.' }
    ],
    I: [
      { rhs: 'V / R', name: 'prima legge di Ohm', why: 'Prima legge di Ohm: I = V / R (corrente = tensione / resistenza).' },
      { rhs: 'P / V', name: 'corrente dalla potenza', why: 'Dalla formula della potenza: I = P / V.' }
    ],
    R: [
      { rhs: 'V / I', name: 'prima legge di Ohm', why: 'Prima legge di Ohm: R = V / I.' }
    ],
    p: [
      { rhs: 'm * v', name: 'quantità di moto', why: 'La quantità di moto è massa per velocità: p = m · v.' },
      { rhs: 'F / A', name: 'pressione', why: 'La pressione è forza divisa per superficie: p = F / A.' }
    ],
    Q: [
      { rhs: 'I * t', name: 'carica elettrica', why: 'La carica elettrica è corrente per tempo: Q = I · t.' }
    ],
    f: [
      { rhs: '1 / T', name: 'frequenza', why: 'La frequenza è l\'inverso del periodo: f = 1 / T.' }
    ]
  };

  function baseSymbol(sym) {
    const m = /^([A-Za-z]+?)_?\d+$/.exec(sym);
    return m ? m[1] : sym;
  }
  function lookupQuantity(sym) {
    if (Q[sym]) return Q[sym];
    const b = baseSymbol(sym);
    if (Q[b]) return Q[b];
    return null;
  }
  function lawsFor(sym) {
    if (LAWS[sym]) return LAWS[sym];
    const b = baseSymbol(sym);
    if (LAWS[b]) return LAWS[b];
    return [];
  }

  CE.KB = { quantities: Q, laws: LAWS, lookupQuantity: lookupQuantity, lawsFor: lawsFor };
})(typeof window !== 'undefined' ? window : globalThis);
