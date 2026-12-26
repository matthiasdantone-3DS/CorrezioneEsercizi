/* engine.js — Il motore di controllo degli esercizi di matematica e fisica. */
(function (global) {
  'use strict';
  const CE = (global.CE = global.CE || {});
  const P = CE.Parser;
  const K = CE.KB;
  if (!P || !K) { throw new Error('engine.js richiede parser.js e knowledge.js'); }
  const D = P.D; const ZERO = P.ZERO_DIM;

  const TYPE_LABELS = {
    calc: 'Calcolo', sign: 'Segno', simpl: 'Semplificazione', unit: 'Unità di misura',
    formula: 'Formula usata male', syntax: 'Sintassi', alg: 'Algebra', plaus: 'Plausibilità'
  };

  function numEqual(a, b) { return P.close(a, b, 1e-6, 1e-9); }

  function isEquation(line) {
    const t = line.trim();
    if (!t) return false;
    if (t.indexOf('=') === -1) return false;
    const parts = t.split('=');
    if (parts.length !== 2) return false;
    if (!parts[0].trim() || !parts[1].trim()) return false;
    return true;
  }

  function splitEq(line) { const i = line.indexOf('='); return [line.slice(0, i).trim(), line.slice(i + 1).trim()]; }

  function tryParse(s) {
    try { return P.parseSegment(s); } catch (e) { return { error: e }; }
  }

  function evalSide(seg, env) {
    try {
      const r = P.parseSegment(seg);
      const v = P.evaluate(r.ast, env);
      return { ok: true, ast: r.ast, mode: r.mode, value: v.value, dim: v.dim };
    } catch (e) {
      return { ok: false, error: e.message || String(e) };
    }
  }

  function envFromSymbols(syms, scale) {
    const env = {};
    for (let i = 0; i < syms.length; i++) {
      const s = syms[i];
      let val = 1;
      if (scale && scale[s] !== undefined) val = scale[s];
      else val = (i + 1) * 0.7 + 0.3;
      env[s] = val;
    }
    return env;
  }

  function allSymbols(lines) {
    const set = {};
    for (let i = 0; i < lines.length; i++) {
      const L = lines[i];
      if (!isEquation(L)) continue;
      const [a, b] = splitEq(L);
      for (const side of [a, b]) {
        const r = tryParse(side);
        if (r && !r.error) {
          const vs = P.astVars(r.ast);
          for (let k = 0; k < vs.length; k++) set[vs[k]] = true;
        }
      }
    }
    return Object.keys(set);
  }

  function classifyError(e) {
    const m = (e || '').toLowerCase();
    if (m.indexOf('segno') !== -1 || m.indexOf('sign') !== -1) return 'sign';
    if (m.indexOf('unità') !== -1 || m.indexOf('unit') !== -1 || m.indexOf('dimension') !== -1) return 'unit';
    if (m.indexOf('formula') !== -1) return 'formula';
    if (m.indexOf('semplif') !== -1 || m.indexOf('simpl') !== -1) return 'simpl';
    if (m.indexOf('sintassi') !== -1 || m.indexOf('syntax') !== -1 || m.indexOf('carattere') !== -1 || m.indexOf('parentesi') !== -1) return 'syntax';
    if (m.indexOf('plausibil') !== -1) return 'plaus';
    return 'calc';
  }

  function isPhysics(lines) {
    for (let i = 0; i < lines.length; i++) {
      if (!isEquation(lines[i])) continue;
      const [a, b] = splitEq(lines[i]);
      for (const side of [a, b]) {
        try {
          const r = P.parseSegment(side);
          if (r.mode === 'numeric' && P.astHasUnitSymbols(r.ast)) return true;
        } catch (e) {}
      }
    }
    return false;
  }

  function checkEquality(lhs, rhs, env) {
    const l = evalSide(lhs, env);
    const r = evalSide(rhs, env);
    if (!l.ok) return { ok: false, reason: 'lato sinistro non calcolabile: ' + l.error, type: classifyError(l.error) };
    if (!r.ok) return { ok: false, reason: 'lato destro non calcolabile: ' + r.error, type: classifyError(r.error) };
    if (!P.dimEqual(l.dim, r.dim)) {
      return { ok: false, reason: 'unità diverse: ' + P.dimToUnit(l.dim) + ' ≠ ' + P.dimToUnit(r.dim), type: 'unit' };
    }
    if (!numEqual(l.value, r.value)) {
      return { ok: false, reason: 'valori diversi: ' + P.formatNumber(l.value) + ' ≠ ' + P.formatNumber(r.value), type: 'calc' };
    }
    return { ok: true, value: l.value, dim: l.dim };
  }

  function checkLine(line, env, prevValue, prevDim, prevLHS) {
    const res = { line: line, errors: [], warnings: [], ok: true, lhs: null, rhs: null, value: null, dim: null, lhsName: null };
    if (!isEquation(line)) {
      const t = line.trim();
      if (!t) return res;
      const r = tryParse(t);
      if (r && r.error) { res.errors.push({ type: 'syntax', msg: r.error.message || String(r.error) }); res.ok = false; }
      return res;
    }
    const [a, b] = splitEq(line);
    res.lhs = a; res.rhs = b;
    const la = tryParse(a); const lb = tryParse(b);
    if (la && la.error) { res.errors.push({ type: 'syntax', msg: 'lato sinistro: ' + (la.error.message || la.error) }); res.ok = false; }
    if (lb && lb.error) { res.errors.push({ type: 'syntax', msg: 'lato destro: ' + (lb.error.message || lb.error) }); res.ok = false; }
    if (res.errors.length) return res;

    let lhsName = null;
    if (la.ast && la.ast.type === 'var' && !la.ast.unit) lhsName = la.ast.name;
    res.lhsName = lhsName;

    const eq = checkEquality(a, b, env);
    if (!eq.ok) {
      res.errors.push({ type: eq.type, msg: eq.reason });
      res.ok = false;
    } else {
      res.value = eq.value; res.dim = eq.dim;
    }

    if (prevLHS && prevLHS === lhsName && prevValue !== null && res.value !== null) {
      if (!numEqual(prevValue, res.value)) {
        res.errors.push({ type: 'calc', msg: 'incoerenza: ' + lhsName + ' valeva ' + P.formatNumber(prevValue) + ', ora ' + P.formatNumber(res.value) });
        res.ok = false;
      }
    }

    return res;
  }

  function analyze(text) {
    const rawLines = String(text || '').split(/\r?\n/);
    const lines = rawLines.map(function (l) { return l.trim(); }).filter(function (l) { return l.length > 0; });
    const syms = allSymbols(lines);
    const physics = isPhysics(lines);
    const baseEnv = envFromSymbols(syms, null);

    const parsed = [];
    let prevValue = null, prevDim = null, prevLHS = null;
    const allErrors = [];
    for (let i = 0; i < lines.length; i++) {
      const r = checkLine(lines[i], baseEnv, prevValue, prevDim, prevLHS);
      parsed.push(r);
      if (r.ok && r.value !== null) { prevValue = r.value; prevDim = r.dim; prevLHS = r.lhsName; }
      else { prevValue = null; prevDim = null; prevLHS = null; }
      for (let e = 0; e < r.errors.length; e++) {
        allErrors.push({ lineIndex: i, line: lines[i], type: r.errors[e].type, msg: r.errors[e].msg });
      }
    }

    const formulaErrors = [];
    for (let i = 0; i < lines.length; i++) {
      const r = parsed[i];
      if (!isEquation(lines[i])) continue;
      const [a, b] = splitEq(lines[i]);
      const la = tryParse(a);
      if (!la || la.error || !la.ast || la.ast.type !== 'var' || la.ast.unit) continue;
      const name = la.ast.name;
      const laws = K.lawsFor(name);
      if (!laws || laws.length === 0) continue;
      const rhsEval = evalSide(b, baseEnv);
      if (!rhsEval.ok) continue;
      let matched = false;
      for (let k = 0; k < laws.length; k++) {
        const law = laws[k];
        try {
          const lawAst = P.parseSymbolic(law.rhs);
          const lawVal = P.evaluate(lawAst, baseEnv);
          if (P.dimEqual(lawVal.dim, rhsEval.dim) && numEqual(lawVal.value, rhsEval.value)) { matched = true; break; }
        } catch (e) {}
      }
      if (!matched) {
        const q = K.lookupQuantity(name);
        if (q) {
          const dims = q.dims;
          let dimOk = false;
          for (let d = 0; d < dims.length; d++) { if (P.dimEqual(dims[d], rhsEval.dim)) { dimOk = true; break; } }
          if (!dimOk) {
            formulaErrors.push({ lineIndex: i, line: lines[i], type: 'unit', msg: 'unità del risultato non compatibili con ' + name + ' (' + P.dimToUnit(rhsEval.dim) + ' invece di ' + dims.map(P.dimToUnit).join(' o ') + ')' });
          } else {
            let hasLawWithSameDim = false;
            for (let k = 0; k < laws.length; k++) {
              try {
                const la2 = P.parseSymbolic(laws[k].rhs);
                const lv = P.evaluate(la2, baseEnv);
                if (P.dimEqual(lv.dim, rhsEval.dim)) { hasLawWithSameDim = true; break; }
              } catch (e) {}
            }
            if (hasLawWithSameDim) {
              formulaErrors.push({ lineIndex: i, line: lines[i], type: 'formula', msg: 'la formula usata non corrisponde a nessuna forma corretta nota per ' + name + ' (es. ' + laws[0].rhs + ')' });
            }
          }
        }
      }
    }

    const primarySet = new Set(allErrors.map(function (e) { return e.lineIndex; }));
    for (let i = 0; i < formulaErrors.length; i++) {
      if (!primarySet.has(formulaErrors[i].lineIndex)) {
        allErrors.push(formulaErrors[i]);
        primarySet.add(formulaErrors[i].lineIndex);
      }
    }

    const consequences = [];
    for (let i = 0; i < allErrors.length; i++) {
      const ei = allErrors[i].lineIndex;
      const lhsName = parsed[ei] ? parsed[ei].lhsName : null;
      if (!lhsName) continue;
      for (let j = ei + 1; j < lines.length; j++) {
        if (parsed[j] && parsed[j].lhsName === lhsName) {
          if (primarySet.has(j)) continue;
          consequences.push({ lineIndex: j, line: lines[j], type: 'calc', msg: 'conseguenza dell\'errore precedente su ' + lhsName });
          primarySet.add(j);
        }
      }
    }

    const warnings = [];
    for (let i = 0; i < lines.length; i++) {
      const r = parsed[i];
      if (!r || !r.ok || r.value === null || !r.dim) continue;
      const u = P.dimToUnit(r.dim);
      if (u === 'm/s' && Math.abs(r.value) > 3e8) warnings.push({ lineIndex: i, line: lines[i], msg: 'velocità superiore a quella della luce: risultato sospetto' });
      if (u === 'kg' && r.value < 0) warnings.push({ lineIndex: i, line: lines[i], msg: 'massa negativa: risultato sospetto' });
      if (u === 's' && r.value < 0) warnings.push({ lineIndex: i, line: lines[i], msg: 'tempo negativo: risultato sospetto' });
      if (u === 'm' && r.value < 0) warnings.push({ lineIndex: i, line: lines[i], msg: 'lunghezza negativa: risultato sospetto' });
    }

    let answer = null;
    for (let i = lines.length - 1; i >= 0; i--) {
      const r = parsed[i];
      if (r && r.ok && r.value !== null) { answer = { value: r.value, dim: r.dim, line: lines[i] }; break; }
    }

    let verify = null;
    if (answer) {
      try {
        const [a, b] = splitEq(answer.line);
        const v = evalSide(b, baseEnv);
        if (v.ok) verify = { ok: true, value: v.value, dim: v.dim };
      } catch (e) { verify = { ok: false, error: e.message }; }
    }

    const checklist = [
      'Ho scritto i passaggi uno per riga?',
      'Ho controllato segni e parentesi?',
      'Le unità di misura sono coerenti?',
      'Il risultato è plausibile (ordine di grandezza)?',
      'Ho ricopiato bene i dati del problema?'
    ];

    let correctedText = text;
    let wasCorrected = false;

    const primaryErrors = allErrors.map(function (e) {
      return { lineIndex: e.lineIndex, line: e.line, type: e.type, msg: e.msg, label: TYPE_LABELS[e.type] || e.type };
    });

    const firstError = primaryErrors.length ? primaryErrors[0] : null;

    const types = {};
    for (let i = 0; i < primaryErrors.length; i++) types[primaryErrors[i].type] = (types[primaryErrors[i].type] || 0) + 1;

    return {
      ok: primaryErrors.length === 0,
      firstError: firstError,
      primaryErrors: primaryErrors,
      consequences: consequences,
      warnings: warnings,
      lines: lines,
      parsed: parsed,
      steps: parsed.map(function (r, i) { return { index: i, line: lines[i], ok: r.ok, value: r.value, dim: r.dim, errors: r.errors }; }),
      answer: answer,
      verify: verify,
      checklist: checklist,
      hasUnits: physics,
      correctedText: correctedText,
      wasCorrected: wasCorrected,
      types: types,
      syms: syms
    };
  }

  function linearCoeffs(exprAst, varName) {
    function walk(node, sign) {
      if (!node) return { a: 0, b: 0 };
      if (node.type === 'num') return { a: 0, b: sign * node.value };
      if (node.type === 'var') {
        if (node.name === varName && !node.unit) return { a: sign * 1, b: 0 };
        return { a: 0, b: 0 };
      }
      if (node.type === 'neg') { const r = walk(node.arg, -sign); return r; }
      if (node.type === 'bin') {
        if (node.op === '+') { const l = walk(node.left, sign); const r = walk(node.right, sign); return { a: l.a + r.a, b: l.b + r.b }; }
        if (node.op === '-') { const l = walk(node.left, sign); const r = walk(node.right, -sign); return { a: l.a + r.a, b: l.b + r.b }; }
        if (node.op === '*') {
          const l = walk(node.left, 1); const r = walk(node.right, 1);
          if (l.a === 0 && r.a !== 0) return { a: sign * l.b * r.a, b: sign * l.b * r.b };
          if (r.a === 0 && l.a !== 0) return { a: sign * r.b * l.a, b: sign * r.b * l.b };
          if (l.a === 0 && r.a === 0) return { a: 0, b: sign * l.b * r.b };
          return { a: 0, b: 0 };
        }
        if (node.op === '/') {
          const l = walk(node.left, 1); const r = walk(node.right, 1);
          if (r.a === 0 && r.b !== 0) {
            if (l.a !== 0) return { a: sign * l.a / r.b, b: sign * l.b / r.b };
            return { a: 0, b: sign * l.b / r.b };
          }
          return { a: 0, b: 0 };
        }
        if (node.op === '^') {
          const l = walk(node.left, 1); const r = walk(node.right, 1);
          if (r.a === 0 && Number.isInteger(r.b) && r.b >= 0 && l.a === 0) {
            return { a: 0, b: sign * Math.pow(l.b, r.b) };
          }
          return { a: 0, b: 0 };
        }
      }
      if (node.type === 'call') {
        return { a: 0, b: 0 };
      }
      return { a: 0, b: 0 };
    }
    const r = walk(exprAst, 1);
    return r;
  }

  function solveEquation(eqText) {
    try {
      let left = eqText, right = '0';
      if (eqText.indexOf('=') !== -1) {
        const parts = eqText.split('=');
        left = parts[0]; right = parts[1];
      }
      const lAst = P.parseSymbolic(left);
      const rAst = P.parseSymbolic(right);
      const combined = { type: 'bin', op: '-', left: lAst, right: rAst };
      const vars = P.astVars(combined);
      if (vars.length === 0) {
        try {
          const v = P.evaluate(combined, {});
          if (Math.abs(v.value) < 1e-9) return { kind: 'identity', message: 'Identità vera.' };
          return { kind: 'contradiction', message: 'Contraddizione: ' + P.formatNumber(v.value) + ' = 0 è falso.' };
        } catch (e) {
          return { kind: 'error', message: e.message };
        }
      }
      if (vars.length > 1) return { kind: 'multi', vars: vars, message: 'Più incognite: ' + vars.join(', ') };
      const x = vars[0];
      const c = linearCoeffs(combined, x);
      if (c.a === 0) {
        if (Math.abs(c.b) < 1e-9) return { kind: 'identity', message: 'Identità vera per ogni ' + x + '.' };
        return { kind: 'contradiction', message: 'Nessuna soluzione: ' + P.formatNumber(c.b) + ' = 0.' };
      }
      const sol = -c.b / c.a;
      return { kind: 'linear', var: x, value: sol, message: x + ' = ' + P.formatNumber(sol) };
    } catch (e) {
      return { kind: 'error', message: e.message || String(e) };
    }
  }

  CE.Engine = {
    TYPE_LABELS: TYPE_LABELS,
    isEquation: isEquation,
    splitEq: splitEq,
    tryParse: tryParse,
    evalSide: evalSide,
    checkEquality: checkEquality,
    checkLine: checkLine,
    analyze: analyze,
    linearCoeffs: linearCoeffs,
    solveEquation: solveEquation,
    allSymbols: allSymbols,
    isPhysics: isPhysics,
    classifyError: classifyError,
    numEqual: numEqual
  };
})(typeof window !== 'undefined' ? window : globalThis);
