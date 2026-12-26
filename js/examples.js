/* examples.js — Esercizi pronti da provare: 6 di matematica e 6 di fisica, ognuno con un errore nascosto. */
(function (global) {
  'use strict';
  const CE = (global.CE = global.CE || {});

  CE.EXAMPLES = [
    // ===== MATEMATICA =====
    {
      id: 'm1', subject: 'Matematica', topic: 'Equazioni', title: 'Equazione lineare',
      text: ['2x + 3 = 11', '2x = 11 + 3', '2x = 14', 'x = 7'].join('\n')
    },
    {
      id: 'm2', subject: 'Matematica', topic: 'Equazioni', title: 'Equazione con parentesi',
      text: ['3(x - 2) = 12', '3x - 2 = 12', '3x = 14', 'x = 14/3'].join('\n')
    },
    {
      id: 'm3', subject: 'Matematica', topic: 'Frazioni', title: 'Somma di frazioni',
      text: ['1/2 + 1/3 = 2/5 = 0,4'].join('\n')
    },
    {
      id: 'm4', subject: 'Matematica', topic: 'Frazioni', title: 'Semplificazione di frazione',
      text: ['18/24 = 3/6'].join('\n')
    },
    {
      id: 'm5', subject: 'Matematica', topic: 'Potenze', title: 'Proprietà delle potenze',
      text: ['2^3 * 2^2 = 2^6'].join('\n')
    },
    {
      id: 'm6', subject: 'Matematica', topic: 'Proporzioni', title: 'Proporzione',
      text: ['x/4 = 9/6', '6x = 36', 'x = 5'].join('\n')
    },
    // ===== FISICA =====
    {
      id: 'f1', subject: 'Fisica', topic: 'Velocità', title: 'Velocità',
      text: ['v = s / t', 'v = 150 m / 3 s', 'v = 50 m/s²'].join('\n')
    },
    {
      id: 'f2', subject: 'Fisica', topic: 'Forza', title: 'Forza',
      text: ['F = m / a', 'F = 12 kg / 3 m/s²', 'F = 4 N'].join('\n')
    },
    {
      id: 'f3', subject: 'Fisica', topic: 'Energia', title: 'Energia cinetica',
      text: ['E_k = 1/2 * m * v', 'E_k = 1/2 * 2 kg * (3 m/s)^2', 'E_k = 3 J'].join('\n')
    },
    {
      id: 'f4', subject: 'Fisica', topic: 'Energia', title: 'Energia potenziale',
      text: ['E_p = m g h', 'E_p = 3 kg * 9.8 m/s² * 4 m', 'E_p = 58.8 J'].join('\n')
    },
    {
      id: 'f5', subject: 'Fisica', topic: 'Circuiti', title: 'Legge di Ohm',
      text: ['V = R * I', 'V = 220 Ω * 0.5 A', 'V = 110 Ω'].join('\n')
    },
    {
      id: 'f6', subject: 'Fisica', topic: 'Circuiti', title: 'Potenza elettrica',
      text: ['P = V * I', 'P = 12 V * 2.5 A', 'P = 25 W'].join('\n')
    }
  ];
})(typeof window !== 'undefined' ? window : globalThis);
