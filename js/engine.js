const CE = (typeof window !== 'undefined' ? window : global).CE || ((typeof window !== 'undefined' ? window : global).CE = {});
  CE.TYPE_LABELS = {
    calcolo: 'Errore di calcolo',
    segno: 'Errore di segno',
    semplificazione: 'Errore di semplificazione',
    unità: 'Errore di unità di misura',
    formula: 'Formula usata male',
    procedimento: 'Errore di procedimento',
    plausibilità: 'Risultato non plausibile'
  };

  // ============================================================
  // 1. Lettura di una riga
  // ============================================================
  function evalSeg(seg) {
    try {
      const r = CE.Parser.evaluate(seg.ast, {});
      return { ok: true, value: r.value, dim: r.dim };
    } catch (e) {
      return { ok: false, error: e.message || 'errore di calcolo', value: NaN, dim: CE.Parser.ZERO_DIM };
    }
  }

  function parseLine(raw, lineNo) {
    const out = { raw: String(raw == null ? '' : raw), lineNo: lineNo, text: '', empty: false, syntaxError: null,
      approx: false, proportion: false, segments: [], kind: 'none', issues: [], infos: [], checks: [], note: '',
      correctedLine: null, status: 'ok' };
    let text = out.raw.replace(/\r/g, '').trim();
    if (!text) { out.empty = true; return out; }
    if (text.charAt(0) === '#' || text.slice(0, 2) === '//') { out.empty = true; return out; }
    out.originalText = text;
    text = text.replace(/[.;]+$/, '').trim();
    if (!text) { out.empty = true; return out; }
    out.text = text;
    let norm = CE.Parser.normalize(text);
    if (/[≈~]/.test(norm)) { out.approx = true; norm = norm.replace(/[≈~]/g, '='); }
    if (norm.indexOf(':') !== -1) { out.proportion = true; norm = norm.replace(/:/g, '/'); }
    out.norm = norm;
    const rawSegs = norm.split('=').map(function (s) { return s.trim(); });
    if (rawSegs.some(function (s) { return s === ''; })) {
      out.syntaxError = 'manca un termine accanto al segno «=»';
      return out;
    }
    try {
      for (let i = 0; i < rawSegs.length; i++) {
        const ps = CE.Parser.parseSegment(rawSegs[i]);
        const seg = { text: rawSegs[i], ast: ps.ast, mode: ps.mode, isBareVar: ps.ast.type === 'var' && !ps.ast.unit, vars: CE.Parser.astVars(ps.ast) };
        if (ps.mode === 'numeric') seg.num = evalSeg(seg);
        out.segments.push(seg);
      }
    } catch (e) {
      out.syntaxError = (e && e.message) ? e.message : 'scrittura non valida';
      out.segments = [];
      return out;
    }
    const segs = out.segments;
    if (segs.length === 1) {
      out.kind = 'single';
      if (segs[0].mode === 'numeric' && segs[0].num && !segs[0].num.ok) out.kind = 'single-error';
    } else if (segs.every(function (s) { return s.mode === 'numeric'; })) {
      out.kind = 'numericChain';
    } else if (segs[0].isBareVar && segs[1].mode === 'symbolic') {
      out.kind = 'formula';
    } else if (segs[0].isBareVar) {
      out.kind = 'assignment';
    } else {
      const vars = [];
      segs.forEach(function (s) { if (s.mode === 'symbolic') s.vars.forEach(function (v) { if (vars.indexOf(v) === -1) vars.push(v); }); });
      out.freeVars = vars;
      out.kind = vars.length === 1 ? 'equation' : (vars.length > 1 ? 'multi' : 'numericChain');
    }
    return out;
  }

  // ============================================================
  // 2. Strumenti algebrici
  // ============================================================
  function linearCoeffs(node, xName) {
    function rec(n) {
      if (n.type === 'num') return { a: 0, b: n.value };
      if (n.type === 'var') {
        if (n.unit) return null;
        if (n.name === 'pi' || n.name === 'π') return { a: 0, b: Math.PI };
        if (n.name === xName) return { a: 1, b: 0 };
        return null;
      }
      if (n.type === 'neg') { const r = rec(n.arg); return r && { a: -r.a, b: -r.b }; }
      if (n.type === 'call') {
        if (CE.Parser.isConstantAst(n.arg)) {
          try { const r = CE.Parser.evaluate(n, {}); if (CE.Parser.dimIsZero(r.dim)) return { a: 0, b: r.value }; } catch (e) { /* no */ }
        }
        return null;
      }
      if (n.type === 'bin') {
        if (n.op === '+' || n.op === '-') {
          const l = rec(n.left), r = rec(n.right);
          if (!l || !r) return null;
          return n.op === '+' ? { a: l.a + r.a, b: l.b + r.b } : { a: l.a - r.a, b: l.b - r.b };
        }
        if (n.op === '*') {
          const l = rec(n.left), r = rec(n.right);
          if (!l || !r) return null;
          if (Math.abs(l.a) < 1e-12) return { a: l.b * r.a, b: l.b * r.b };
          if (Math.abs(r.a) < 1e-12) return { a: r.b * l.a, b: r.b * l.b };
          return null;
        }
        if (n.op === '/') {
          const l = rec(n.left), r = rec(n.right);
          if (!l || !r || Math.abs(r.a) > 1e-12 || Math.abs(r.b) < 1e-300) return null;
          return { a: l.a / r.b, b: l.b / r.b };
        }
        if (n.op === '^') {
          if (!CE.Parser.isConstantAst(n.right)) return null;
          let e;
          try { e = CE.Parser.evalConst(n.right); } catch (err) { return null; }
          if (!CE.Parser.dimIsZero(e.dim)) return null;
          const l = rec(n.left);
          if (!l) return null;
          const exp = e.value;
          if (Math.abs(exp) < 1e-12) return { a: 0, b: 1 };
          if (Math.abs(exp - 1) < 1e-12) return l;
          if (Math.abs(l.a) < 1e-12) return { a: 0, b: Math.pow(l.b, exp) };
          return null;
        }
      }
      return null;
    }
    return rec(node);
  }

  function linToText(lin, x) {
    const a = Math.round(lin.a * 1e9) / 1e9, b = Math.round(lin.b * 1e9) / 1e9;
    if (Math.abs(a) < 1e-12) return CE.Parser.formatNumber(b);
    const coef = Math.abs(Math.abs(a) - 1) < 1e-12 ? '' : CE.Parser.formatNumber(Math.abs(a));
    const first = (a < 0 ? '-' : '') + coef + x;
    if (Math.abs(b) < 1e-12) return first;
    return first + (b > 0 ? ' + ' : ' - ') + CE.Parser.formatNumber(Math.abs(b));
  }

  // Valori di prova: f e g sono proporzionali (stesse soluzioni) se g/f è costante.
  function proportional(f, g) {
    const xs = [0.37, 0.74, 1.13, 1.61, 2.29, 2.83, 3.31, 4.17];
    let k = null, valid = 0;
    for (let i = 0; i < xs.length; i++) {
      let fv, gv;
      try { fv = f(xs[i]); gv = g(xs[i]); } catch (e) { continue; }
      if (typeof fv !== 'number' || typeof gv !== 'number' || !isFinite(fv) || !isFinite(gv)) continue;
      if (Math.abs(fv) < 1e-9) continue;
      const r = gv / fv;
      if (k === null) { k = r; valid = 1; }
      else {
        if (!CE.Parser.close(r, k, 1e-6, 1e-7)) return false;
        valid++;
      }
    }
    return valid >= 2;
  }

  function findRoots(f) {
    function safe(x) {
      try { const v = f(x); return (typeof v === 'number' && isFinite(v)) ? v : NaN; } catch (e) { return NaN; }
    }
    const probes = [-9.7, -5.3, -2.1, -0.37, 0.41, 1.23, 2.71, 4.9, 7.3, 12.5, 0.017];
    let nonZero = 0, valid = 0;
    for (let i = 0; i < probes.length; i++) {
      const v = safe(probes[i]);
      if (!isNaN(v)) { valid++; if (Math.abs(v) > 1e-7) nonZero++; }
    }
    if (valid >= 5 && nonZero === 0) return { kind: 'all', values: [] };
    const pts = [];
    for (let k = -1200; k <= 1200; k++) pts.push(k * 0.05);
    let step = 60;
    for (let i = 0; i < 36; i++) { step *= 1.25; pts.push(step); pts.push(-step); }
    pts.sort(function (a, b) { return a - b; });
    const roots = [];
    function addRoot(r) {
      if (!isFinite(r)) return;
      for (let i = 0; i < roots.length; i++) if (CE.Parser.close(roots[i], r, 1e-4, 1e-5)) return;
      if (roots.length < 12) roots.push(r);
    }
    let prevX = null, prevY = NaN;
    for (let i = 0; i < pts.length; i++) {
      const x = pts[i];
      const y = safe(x);
      if (isNaN(y)) { prevX = null; prevY = NaN; continue; }
      if (y === 0) { addRoot(x); prevX = x; prevY = y; continue; }
      if (prevX !== null && !isNaN(prevY) && prevY * y < 0) {
        let a = prevX, b = x, fa = prevY, fb = y;
        for (let it = 0; it < 80; it++) {
          const m = (a + b) / 2; const fm = safe(m);
          if (isNaN(fm)) break;
          if (fm === 0 || Math.abs(b - a) < 1e-12 * Math.max(1, Math.abs(m))) { a = m; b = m; break; }
          if (fa * fm < 0) { b = m; fb = fm; } else { a = m; fa = fm; }
        }
        addRoot((a + b) / 2);
      }
      if (prevX !== null && !isNaN(prevY) && Math.abs(y) < 1e-4 && y * prevY > 0) {
        let a = prevX, b = x;
        for (let it = 0; it < 60; it++) {
          const m1 = a + (b - a) / 3, m2 = b - (b - a) / 3;
          const f1 = Math.abs(safe(m1)), f2 = Math.abs(safe(m2));
          if (isNaN(f1) || isNaN(f2)) break;
          if (f1 < f2) b = m2; else a = m1;
        }
        const m = (a + b) / 2; const fm = safe(m);
        if (!isNaN(fm) && Math.abs(fm) < 1e-7) addRoot(m);
      }
      prevX = x; prevY = y;
    }
    roots.sort(function (a, b) { return a - b; });
    const values = roots.map(function (r) {
      if (Math.abs(r) < 1e-9) return 0;
      if (Math.abs(r - Math.round(r)) < 1e-9) return Math.round(r);
      return Math.round(r * 1e9) / 1e9;
    });
    return { kind: 'values', values: values };
  }

  function solveEquation(astL, astR, varName) {
    const linL = linearCoeffs(astL, varName), linR = linearCoeffs(astR, varName);
    if (linL && linR) {
      const A = linL.a - linR.a, B = linR.b - linL.b;
      if (Math.abs(A) < 1e-12) return { kind: Math.abs(B) < 1e-9 ? 'all' : 'values', values: [] };
      const v = B / A;
      const r = Math.abs(v - Math.round(v)) < 1e-9 ? Math.round(v) : Math.round(v * 1e9) / 1e9;
      return { kind: 'values', values: [r] };
    }
    const f = function (x) {
      const env = {}; env[varName] = { value: x, dim: CE.Parser.ZERO_DIM };
      try { return CE.Parser.evaluate(astL, env).value - CE.Parser.evaluate(astR, env).value; } catch (e) { return NaN; }
    };
    return findRoots(f);
  }

  function solutionsEqual(s1, s2) {
    if (s1.kind === 'all' || s2.kind === 'all') return s1.kind === s2.kind;
    const a = s1.values, b = s2.values;
    if (a.length !== b.length) return false;
    const sa = a.slice().sort(function (x, y) { return x - y; }), sb = b.slice().sort(function (x, y) { return x - y; });
    for (let i = 0; i < sa.length; i++) if (!CE.Parser.close(sa[i], sb[i], 1e-5, 1e-6)) return false;
    return true;
  }

  function flattenAdd(node, sign, out) {
    if (node.type === 'bin' && (node.op === '+' || node.op === '-')) {
      flattenAdd(node.left, sign, out);
      flattenAdd(node.right, node.op === '+' ? sign : -sign, out);
    } else out.push({ node: node, sign: sign });
  }
  function flattenMul(node, sign, out) {
    if (node.type === 'bin' && node.op === '*') {
      flattenMul(node.left, sign, out);
      flattenMul(node.right, sign, out);
    } else if (node.type === 'bin' && node.op === '/') {
      flattenMul(node.left, sign, out);
      out.push({ node: node.right, sign: -sign, denom: true });
    } else out.push({ node: node, sign: sign });
  }
  function gcd(a, b) { a = Math.abs(a); b = Math.abs(b); while (b) { const t = b; b = a % b; a = t; } return a; }
  function lcm(a, b) { return Math.abs(a * b) / gcd(a, b); }
  function constInt(node) {
    try {
      const r = CE.Parser.evaluate(node, {});
      if (!CE.Parser.dimIsZero(r.dim)) return null;
      if (Math.abs(r.value - Math.round(r.value)) > 1e-9) return null;
      return Math.round(r.value);
    } catch (e) { return null; }
  }
  function asRatio(node) {
    if (node.type === 'bin' && node.op === '/') {
      const n = constInt(node.left), d = constInt(node.right);
      if (n !== null && d !== null && d !== 0) {
        if (d < 0) return { n: -n, d: -d };
        return { n: n, d: d };
      }
      return null;
    }
    const v = constInt(node);
    if (v !== null) return { n: v, d: 1 };
    return null;
  }
  function powerInfo(node) {
    if (node.type === 'bin' && node.op === '^') {
      const base = constInt(node.left);
      const exp = constInt(node.right);
      if (base !== null && exp !== null) return { base: base, baseText: String(base), exp: exp };
    }
    return null;
  }
  function valStr(v) {
    const s = CE.Parser.formatNumber(v);
    if (s.indexOf('/') !== -1) return s + ' (≈ ' + CE.Parser.formatNumber(v, { noFraction: true }) + ')';
    return s;
  }

  // ============================================================
  // 3. Diagnosi di un'uguaglianza numerica sbagliata
  // ============================================================
