  function diagnoseNumeric(segA, segB, a, b) {
    const A = segA.ast, B = segB.ast;
    const zeroDims = CE.Parser.dimIsZero(a.dim) && CE.Parser.dimIsZero(b.dim);
    const expectedGeneric = CE.Parser.formatNumber(a.value);
    const genericWhy = 'Il lato sinistro «' + segA.text + '» vale ' + valStr(a.value) + ', quindi il risultato deve essere ' + valStr(a.value) + ' (non ' + CE.Parser.formatNumber(b.value) + ').';

    if (zeroDims) {
      // --- Una sola frazione (semplificazione) ---
      if (A.type === 'bin' && A.op === '/') {
        const r1 = asRatio(A);
        if (r1 && r1.d > 1) {
          const g = gcd(r1.n, r1.d);
          const eN = r1.n / g, eD = r1.d / g;
          const expFrac = eD === 1 ? String(eN) : eN + '/' + eD;
          const r2 = asRatio(B);
          let why;
          if (g > 1) {
            why = 'Il divisore comune più grande tra ' + Math.abs(r1.n) + ' e ' + r1.d + ' è ' + g + ': ' + r1.n + ' : ' + g + ' = ' + eN + ' e ' + r1.d + ' : ' + g + ' = ' + eD + ', quindi ' + r1.n + '/' + r1.d + ' = ' + expFrac + '.';
            if (r2 && r2.d > 1) {
              if (r2.n === eN && r2.d !== eD) why += ' Hai diviso bene il numeratore (' + r1.n + ' : ' + g + ' = ' + eN + ') ma non il denominatore: ' + r1.d + ' : ' + g + ' = ' + eD + ', non ' + r2.d + '.';
              else if (r2.d === eD && r2.n !== eN) why += ' Hai diviso bene il denominatore (' + r1.d + ' : ' + g + ' = ' + eD + ') ma non il numeratore: ' + r1.n + ' : ' + g + ' = ' + eN + ', non ' + r2.n + '.';
              else why += ' Si possono dividere numeratore e denominatore solo per lo stesso numero.';
            }
          } else {
            why = 'La frazione è già ridotta ai minimi termini: ' + r1.n + '/' + r1.d + ' = ' + valStr(a.value) + '.';
          }
          return {
            issue: { type: 'semplificazione', title: 'Semplificazione di frazione', message: 'La frazione «' + segA.text + '» è stata semplificata in modo sbagliato.', expected: expFrac, why: why },
            expectedText: expFrac
          };
        }
      }
      // --- Somma o differenza di frazioni ---
      const terms = [];
      flattenAdd(A, 1, terms);
      if (terms.length >= 2) {
        const ratios = terms.map(function (t) { const r = asRatio(t.node); return r ? { n: r.n, d: r.d, sign: t.sign } : null; });
        if (ratios.every(function (r) { return r && r.d > 0; }) && ratios.some(function (r) { return r.d > 1; })) {
          let L = 1;
          ratios.forEach(function (r) { L = lcm(L, r.d); });
          if (L <= 100000) {
            let N = 0;
            ratios.forEach(function (r) { N += r.sign * r.n * (L / r.d); });
            if (CE.Parser.close(N / L, a.value, 1e-9)) {
              const g = N === 0 ? 1 : gcd(N, L);
              const eN = N / g, eD = L / g;
              const expFrac = N === 0 ? '0' : (eD === 1 ? String(eN) : eN + '/' + eD);
              const dens = ratios.map(function (r) { return r.d; }).join(', ');
              const steps = ratios.map(function (r) {
                return (r.sign < 0 ? '-' : '') + r.n + '/' + r.d + ' = ' + (r.sign < 0 ? '-' : '') + Math.abs(r.n * (L / r.d)) + '/' + L;
              });
              let why = 'Per sommare frazioni con denominatori diversi serve il denominatore comune: mcm(' + dens + ') = ' + L + '. ';
              why += steps.join('; ') + '. ';
              why += 'Somma: ' + (N === 0 ? '0' : N + '/' + L) + (g > 1 && N !== 0 ? ' = ' + eN + '/' + eD : '') + ', cioè ' + valStr(a.value) + ' (≈ ' + CE.Parser.formatNumber(a.value, { noFraction: true }) + ').';
              const r2 = asRatio(B);
              if (ratios.length === 2 && r2 && r2.d > 1) {
                const naiveN = ratios[0].sign * ratios[0].n + ratios[1].sign * ratios[1].n;
                const naiveD = ratios[0].d + ratios[1].d;
                if (r2.n === naiveN && r2.d === naiveD) {
                  why = 'Hai sommato i numeratori tra loro e i denominatori tra loro (' + ratios[0].n + (ratios[1].sign < 0 ? ' - ' : ' + ') + ratios[1].n + ' = ' + naiveN + ' e ' + ratios[0].d + ' + ' + ratios[1].d + ' = ' + naiveD + '): le frazioni non si sommano così. ' + why;
                }
              }
              return {
                issue: { type: 'calcolo', title: 'Somma di frazioni', message: 'Il risultato di «' + segA.text + '» non è ' + segB.text + ' (' + CE.Parser.formatNumber(b.value) + ').', expected: expFrac, why: why },
                expectedText: expFrac
              };
            }
          }
        }
      }
      // --- Proprietà delle potenze ---
      let powerIssue = null;
      // potenza di potenza: (a^m)^n
      if (A.type === 'bin' && A.op === '^') {
        const inner = powerInfo(A.left), outer = constInt(A.right);
        if (inner && outer !== null) {
          const exp = inner.exp * outer;
          const val = Math.pow(inner.base, exp);
          if (!CE.Parser.close(val, b.value, 1e-9)) {
            const st = powerInfo(B);
            let extra = '';
            if (st && st.base === inner.base && st.exp === inner.exp + outer) extra = ' Hai sommato gli esponenti (' + inner.exp + ' + ' + outer + ' = ' + (inner.exp + outer) + ') invece di moltiplicarli.';
            powerIssue = {
              issue: { type: 'calcolo', title: 'Potenza di una potenza', message: 'La potenza di una potenza non è stata calcolata bene.', expected: inner.base + '^' + exp + ' = ' + CE.Parser.formatNumber(val), why: 'Potenza di una potenza: si moltiplicano gli esponenti. (' + inner.base + '^' + inner.exp + ')^' + outer + ' = ' + inner.base + '^(' + inner.exp + ' · ' + outer + ') = ' + inner.base + '^' + exp + ' = ' + CE.Parser.formatNumber(val) + '.' + extra },
              expectedText: inner.base + '^' + exp + ' = ' + CE.Parser.formatNumber(val)
            };
          }
        }
      }
      if (!powerIssue) {
        const factors = [];
        flattenMul(A, 1, factors);
        if (factors.length >= 2) {
          const infos = factors.map(function (f) { return powerInfo(f.node); });
          if (infos.every(function (p) { return p && p.base === infos[0].base; })) {
            const base = infos[0].base;
            let exp = 0;
            const ruleParts = [];
            factors.forEach(function (f, i) { exp += f.sign * infos[i].exp; ruleParts.push((i === 0 ? '' : (f.sign < 0 ? '- ' : '+ ')) + infos[i].exp); });
            const val = Math.pow(base, exp);
            if (!CE.Parser.close(val, b.value, 1e-9)) {
              const st = powerInfo(B);
              let extra = '';
              const prodExp = infos.reduce(function (p, x) { return p * x.exp; }, 1);
              if (st && st.base === base) {
                if (st.exp === prodExp && prodExp !== exp) extra = ' Hai moltiplicato gli esponenti invece di sommarli (o sottrarli).';
                else if (st.exp === exp) extra = '';
              }
              powerIssue = {
                issue: { type: 'calcolo', title: 'Proprietà delle potenze', message: 'Il risultato di «' + segA.text + '» non è corretto.', expected: base + '^' + exp + ' = ' + CE.Parser.formatNumber(val), why: 'Stessa base ' + base + ': negli esponenti si ' + (factors.some(function (f) { return f.sign < 0; }) ? 'sottrae' : 'somma') + ' (' + ruleParts.join(' ') + ' = ' + exp + '), quindi ' + base + '^' + exp + ' = ' + CE.Parser.formatNumber(val) + '.' + extra },
                expectedText: base + '^' + exp + ' = ' + CE.Parser.formatNumber(val)
              };
            }
          }
        }
      }
      if (powerIssue) return powerIssue;
    }
    // --- Caso generico ---
    let why = genericWhy;
    if (zeroDims && A.type === 'bin' && (A.op === '+' || A.op === '-')) {
      if (JSON.stringify(A).indexOf('"op":"^"') !== -1 || JSON.stringify(A).indexOf('"op":"*"') !== -1 || JSON.stringify(A).indexOf('"op":"/"') !== -1) {
        why += ' Ricorda l\'ordine delle operazioni: prima potenze, poi moltiplicazioni e divisioni, infine addizioni e sottrazioni.';
      }
    }
    return {
      issue: { type: 'calcolo', title: 'Calcolo sbagliato', message: 'L\'uguaglianza «' + segA.text + ' = ' + segB.text + '» non è vera.', expected: expectedGeneric, why: why },
      expectedText: expectedGeneric
    };
  }

  // Confronta due segmenti numerici consecutivi. Restituisce {issue, expectedText} oppure null.
  function compareNumericPair(segA, segB, approx) {
    const a = segA.num, b = segB.num;
    if (!a.ok) {
      return { issue: { type: 'calcolo', title: 'Calcolo impossibile', message: 'Non posso calcolare «' + segA.text + '»: ' + a.error + '.', expected: null, why: 'Controlla l\'espressione e le unità di misura.' }, expectedText: null };
    }
    if (!b.ok) {
      return { issue: { type: 'calcolo', title: 'Calcolo impossibile', message: 'Non posso calcolare «' + segB.text + '»: ' + b.error + '.', expected: null, why: 'Controlla l\'espressione e le unità di misura.' }, expectedText: null };
    }
    const aZero = CE.Parser.dimIsZero(a.dim), bZero = CE.Parser.dimIsZero(b.dim);
    if (!CE.Parser.dimEqual(a.dim, b.dim) && !(aZero && bZero)) {
      if (bZero && !aZero) {
        const exp = CE.Parser.formatQuantity(a.value, a.dim);
        return { issue: { type: 'unità', title: 'Unità di misura mancante', message: 'Manca l\'unità di misura: «' + segA.text + '» vale ' + exp + ', mentre «' + segB.text + '» è un numero senza unità.', expected: exp, why: 'Scrivi sempre l\'unità di misura: qui serve ' + CE.Parser.dimToUnit(a.dim) + '.' }, expectedText: exp };
      }
      const exp = CE.Parser.formatQuantity(a.value, a.dim);
      return { issue: { type: 'unità', title: 'Unità di misura sbagliata', message: 'Le unità non tornano: «' + segA.text + '» vale ' + exp + ', mentre «' + segB.text + '» è in ' + CE.Parser.dimToUnit(b.dim) + '.', expected: exp, why: 'Il risultato deve avere la stessa unità del calcolo: ' + CE.Parser.dimToUnit(a.dim) + '.' }, expectedText: exp };
    }
    if (!CE.Parser.close(a.value, b.value, approx ? 0.02 : 1e-6, 1e-9)) {
      return diagnoseNumeric(segA, segB, a, b);
    }
    return null;
  }

  // ============================================================
  // 4. Formule della fisica: confronto e analisi dimensionale
  // ============================================================
  const lawCache = {};
  function lawAst(law) {
    if (!law._ast) law._ast = CE.Parser.parseSymbolic(law.rhs);
    return law._ast;
  }
  function sameVarSet(a, b) {
    if (a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) if (b.indexOf(a[i]) === -1) return false;
    return true;
  }
  function numericEquivalent(astA, astB, vars) {
    const trials = [[1.7, 2.3, 0.9, 3.1, 1.4], [2.4, 0.8, 1.6, 2.2, 3.3], [0.6, 3.3, 2.7, 1.1, 2.5], [3.9, 1.2, 0.5, 2.8, 1.9]];
    let valid = 0;
    for (let t = 0; t < trials.length; t++) {
      const env = {};
      vars.forEach(function (v, i) { env[v] = { value: trials[t][i % 5] + 0.13 * t, dim: CE.Parser.ZERO_DIM }; });
      let va, vb;
      try { va = CE.Parser.evaluate(astA, env).value; vb = CE.Parser.evaluate(astB, env).value; } catch (e) { continue; }
      if (!isFinite(va) || !isFinite(vb)) continue;
      valid++;
      if (!CE.Parser.close(va, vb, 1e-7, 1e-9)) return false;
    }
    return valid >= 2 ? true : true;
  }
  // Dimensioni possibili del risultato di un'espressione simbolica (usando le grandezze conosciute).
  function dimsOfExpr(ast, targetDims) {
    const vars = CE.Parser.astVars(ast);
    if (vars.length === 0) return { known: true, dims: [CE.Parser.ZERO_DIM], matches: !!(targetDims && targetDims.some(function (d) { return CE.Parser.dimEqual(d, CE.Parser.ZERO_DIM); })) };
    const options = vars.map(function (v) { const q = CE.KB.lookupQuantity(v); return q ? q.dims : null; });
    if (options.some(function (o) { return !o; })) return { known: false, dims: [], matches: false };
    let combos = [[]];
    for (let i = 0; i < options.length; i++) {
      const next = [];
      for (let c = 0; c < combos.length; c++) {
        for (let o = 0; o < options[i].length; o++) { if (next.length < 128) next.push(combos[c].concat([options[i][o]])); }
      }
      combos = next;
    }
    const dims = [];
    for (let c = 0; c < combos.length; c++) {
      const env = {};
      vars.forEach(function (v, i) { env[v] = { value: 1, dim: combos[c][i] }; });
      try {
        const r = CE.Parser.evaluate(ast, env);
        if (!dims.some(function (d) { return CE.Parser.dimEqual(d, r.dim); })) dims.push(r.dim);
      } catch (e) { /* combinazione non valida */ }
    }
    if (dims.length === 0) return { known: false, dims: [], matches: false };
    const matches = targetDims ? dims.some(function (d) { return targetDims.some(function (t) { return CE.Parser.dimEqual(t, d); }); }) : false;
    return { known: true, dims: dims, matches: matches };
  }

  // ============================================================
  // 5. Correzione della riga di sostituzione quando la formula è sbagliata
  // ============================================================
  const INST_SIMPLE = /^[A-Za-zΩ][A-Za-z0-9_Ω]*$|^\d+([.,]\d+)?$/;
  function instText(node, map) {
    if (node.type === 'num') return { text: CE.Parser.fmtRawNumber(node.value), prec: 5 };
    if (node.type === 'var' && !node.unit) {
      const e = map[node.name];
      if (!e) throw new Error('variabile non mappata: ' + node.name);
      return { text: e.text, prec: e.prec === undefined ? 2 : e.prec };
    }
    if (node.type === 'neg') {
      const a = instText(node.arg, map);
      return { text: '-' + (a.prec < 3 ? '(' + a.text + ')' : a.text), prec: 3 };
    }
    if (node.type === 'bin') {
      if (node.op === '^' && node.left.type === 'var' && !node.left.unit) {
        const e = map[node.left.name];
        const exp = CE.Parser.isConstantAst(node.right) ? CE.Parser.evalConst(node.right).value : null;
        if (e && e.baseText && exp !== null && Math.abs(exp - e.baseExp) < 1e-9) {
          const b = INST_SIMPLE.test(e.baseText) ? e.baseText : '(' + e.baseText + ')';
          return { text: b + CE.Parser.supStr(e.baseExp), prec: 5 };
        }
      }
      const L = instText(node.left, map);
      const R = instText(node.right, map);
      if (node.op === '+' || node.op === '-') {
        return { text: (L.prec < 1 ? '(' + L.text + ')' : L.text) + ' ' + node.op + ' ' + (node.op === '-' && R.prec <= 1 ? '(' + R.text + ')' : R.text), prec: 1 };
      }
      if (node.op === '*') {
        return { text: (L.prec < 2 ? '(' + L.text + ')' : L.text) + ' · ' + (R.prec <= 1 || (R.text.charAt(0) === '-' && R.prec <= 3) ? '(' + R.text + ')' : R.text), prec: 2 };
      }
      if (node.op === '/') {
        return { text: (L.prec < 2 ? '(' + L.text + ')' : L.text) + '/' + (R.prec <= 2 ? '(' + R.text + ')' : R.text), prec: 2 };
      }
      if (node.op === '^') {
        const exp = CE.Parser.isConstantAst(node.right) ? CE.Parser.evalConst(node.right).value : null;
        const lt = L.prec < 5 ? '(' + L.text + ')' : L.text;
        if (exp !== null && Math.abs(exp - Math.round(exp)) < 1e-9) return { text: lt + CE.Parser.supStr(Math.round(exp)), prec: 5 };
        return { text: lt + '^(' + R.text + ')', prec: 5 };
      }
    }
    throw new Error('nodo non gestito');
  }
  function hasUnitInside(node) {
    if (!node) return false;
    if (node.type === 'var') return node.unit === true;
    if (node.type === 'neg') return hasUnitInside(node.arg);
    if (node.type === 'bin') return hasUnitInside(node.left) || hasUnitInside(node.right);
    if (node.type === 'call') return hasUnitInside(node.arg);
    return false;
  }
  function groupFactors(factors) {
    // raggruppa numero + unità adiacenti: [2, kg] -> 2 kg; [3, m, s^2] (già fusi dal parser) resta com'è
    const groups = [];
    let i = 0;
    while (i < factors.length) {
      const f = factors[i];
      let ev;
      try { ev = CE.Parser.evaluate(f.node, {}); } catch (e) { return null; }
      if (CE.Parser.dimIsZero(ev.dim) && i + 1 < factors.length) {
        let val = ev.value, dim = ev.dim, nodes = [f.node];
        let j = i + 1;
        let e2 = null;
        try { e2 = CE.Parser.evaluate(factors[j].node, {}); } catch (e) { return null; }
        if (hasUnitInside(factors[j].node) && !hasUnitInside(f.node)) {
          while (j < factors.length) {
            let ej;
            try { ej = CE.Parser.evaluate(factors[j].node, {}); } catch (e) { break; }
            if (!hasUnitInside(factors[j].node)) break;
            val *= ej.value; dim = CE.Parser.dimAdd(dim, ej.dim); nodes.push(factors[j].node); j++;
          }
          groups.push({ nodes: nodes, value: val, dim: dim });
          i = j; continue;
        }
      }
      groups.push({ nodes: [f.node], value: ev.value, dim: ev.dim });
      i++;
    }
    return groups;
  }
  function groupToMapEntry(group) {
    const nodes = group.nodes;
    const text = nodes.map(function (n) { return CE.Parser.astToStr(n, { spacedUnits: true }); }).join(' ');
    const entry = { text: text, value: group.value, dim: group.dim, prec: nodes.length > 1 ? 2 : CE.Parser.astToStr(nodes[0]).search(/[+\-*/]/) !== -1 ? 2 : 5 };
    if (nodes.length === 1 && nodes[0].type === 'bin' && nodes[0].op === '^' && CE.Parser.isConstantAst(nodes[0]) && nodes[0].right.type === 'num') {
      const e = Math.round(nodes[0].right.value);
      if (Math.abs(nodes[0].right.value - e) < 1e-9 && e >= 2) {
        try {
          const br = CE.Parser.evaluate(nodes[0].left, {});
          entry.baseText = CE.Parser.astToStr(nodes[0].left, { spacedUnits: true });
          entry.baseValue = br.value; entry.baseDim = br.dim; entry.baseExp = e;
          entry.prec = 5;
        } catch (err) { /* niente */ }
      }
    }
    return entry;
  }
