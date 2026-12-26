  function mapFormulaToSub(studentAst, subAst) {
    const map = {};
    function side(studentFactors, subFactors) {
      if (!studentFactors.length) return true;
      const groups = groupFactors(subFactors);
      if (!groups) return false;
      if (groups.length !== studentFactors.length) return false;
      for (let i = 0; i < studentFactors.length; i++) {
        const sf = studentFactors[i].node;
        if (sf.type === 'var' && !sf.unit) {
          map[sf.name] = groupToMapEntry(groups[i]);
        } else {
          // costante nella formula (es. 1/2): deve corrispondere a un gruppo senza unità con lo stesso valore
          if (!CE.Parser.isConstantAst(sf)) return false;
          let sv;
          try { sv = CE.Parser.evaluate(sf, {}); } catch (e) { return false; }
          if (!CE.Parser.dimIsZero(groups[i].dim) || !CE.Parser.close(sv.value, groups[i].value, 1e-9)) return false;
        }
      }
      return true;
    }
    const sF = [], bF = [];
    flattenMul(studentAst, 1, sF);
    flattenMul(subAst, 1, bF);
    const sNum = sF.filter(function (f) { return f.sign > 0; }), sDen = sF.filter(function (f) { return f.sign < 0; });
    const bNum = bF.filter(function (f) { return f.sign > 0; }), bDen = bF.filter(function (f) { return f.sign < 0; });
    if (sNum.length === 1 && sNum[0].denom) return null;
    if (!side(sNum, bNum)) return null;
    if (sDen.length !== bDen.length) return null;
    if (sDen.length) {
      // i denominatori non si raggruppano: ogni fattore al denominatore è una grandezza
      if (bDen.length !== sDen.length) return null;
      for (let i = 0; i < sDen.length; i++) {
        const sf = sDen[i].node;
        let ev;
        try { ev = CE.Parser.evaluate(bDen[i].node, {}); } catch (e) { return null; }
        if (sf.type === 'var' && !sf.unit) {
          map[sf.name] = groupToMapEntry({ nodes: [bDen[i].node], value: ev.value, dim: ev.dim });
        } else {
          if (!CE.Parser.isConstantAst(sf)) return null;
          let sv;
          try { sv = CE.Parser.evaluate(sf, {}); } catch (e) { return null; }
          if (!CE.Parser.close(sv.value, ev.value, 1e-9) || !CE.Parser.dimEqual(sv.dim, ev.dim)) return null;
        }
      }
    }
    return map;
  }
  // form: { rhsAst (dello studente), law (con _ast) }; subAst: AST della sostituzione dello studente
  function buildSubstitutionCorrection(name, form, subAst) {
    try {
      const map = mapFormulaToSub(form.rhsAst, subAst);
      if (!map || !form.law) return null;
      const lawAst = lawAst(form.law);
      const text = instText(lawAst, map);
      const env = {};
      Object.keys(map).forEach(function (k) { env[k] = { value: map[k].value, dim: map[k].dim }; });
      const res = CE.Parser.evaluate(lawAst, env);
      if (!isFinite(res.value)) return null;
      return { text: name + ' = ' + text.text, value: res.value, dim: res.dim };
    } catch (e) { return null; }
  }

  // ============================================================
  // 6. Controlli per tipo di riga
  // ============================================================
  function addIssue(line, state, issue) {
    issue.severity = issue.severity || 'error';
    line.issues.push(issue);
    if (issue.severity === 'error') {
      if (issue.consequence) { if (line.status === 'ok') line.status = 'consequence'; }
      else { line.status = 'error'; state.hasError = true; }
    } else if (issue.severity === 'warning') {
      if (line.status === 'ok' || line.status === 'consequence') line.status = 'warning';
    }
  }
  function addCheck(line, label, ok, note) { line.checks.push({ label: label, ok: ok, note: note || '' }); }
  function expectedFor(name, state) {
    if (state.formulaDims[name]) {
      const f = state.formulaDims[name];
      return { dims: f.dims, label: f.label || name, source: 'formula' };
    }
    const q = CE.KB.lookupQuantity(name);
    if (q) return { dims: q.dims, label: q.name, source: 'kb' };
    return null;
  }
  function evalAssignmentText(text, name) {
    try {
      const l = parseLine(text, 0);
      if (l.kind !== 'assignment') return null;
      const v = l.segments[1].num;
      if (!v || !v.ok) return null;
      return { value: v.value, dim: v.dim };
    } catch (e) { return null; }
  }

  function checkNumericChainLine(line, state) {
    state.prevEq = null; state.prevAssigned = null;
    const segs = line.segments;
    let firstIdx = -1;
    for (let i = 0; i < segs.length - 1; i++) {
      const r = compareNumericPair(segs[i], segs[i + 1], line.approx);
      if (r) {
        if (firstIdx === -1) {
          firstIdx = i;
          line.correctedLine = r.expectedText != null ? segs.slice(0, i + 1).map(function (s) { return s.text; }).join(' = ') + ' = ' + r.expectedText : null;
        }
        addIssue(line, state, r.issue);
      }
    }
    if (firstIdx === -1) {
      addCheck(line, 'Calcolo', true, 'I due lati hanno lo stesso valore.');
      line.note = line.proportion ? 'I prodotti in croce sono uguali: la proporzione è vera.' : 'Uguaglianza verificata: i due lati hanno lo stesso valore.';
    }
  }

  function plausibility(name, val, dim) {
    if (CE.Parser.dimIsZero(dim)) return null;
    const q = CE.KB.lookupQuantity(name);
    const label = q ? q.name : name;
    const D = CE.Parser;
    if (CE.Parser.dimEqual(dim, D.D_M) && val < 0) return { msg: 'Una massa non può essere negativa.', why: 'La massa è una quantità sempre positiva.' };
    if (CE.Parser.dimEqual(dim, D.D_VEL)) {
      if (Math.abs(val) > 299792458) return { msg: 'La velocità supera quella della luce (3·10⁸ m/s): è impossibile.', why: 'Nessun corpo può viaggiare più veloce della luce: c\'è un errore di calcolo o di unità.' };
      if (val < 0) return { msg: 'La velocità è negativa: va bene solo se hai scelto un verso di riferimento e lo dichiari.', why: 'Se stai calcolando un modulo (una distanza percorsa, per esempio), il risultato deve essere positivo.' };
    }
    if ((name === 'E_k' || name === 'E_c' || label === 'energia cinetica') && val < 0) return { msg: 'L\'energia cinetica non può essere negativa.', why: 'E_k = ½ m v²: massa e quadrato della velocità sono sempre positivi.' };
    if (CE.Parser.dimEqual(dim, D.D_RES) && val <= 0) return { msg: 'Una resistenza non può essere nulla o negativa.', why: 'La resistenza di un conduttore è sempre positiva.' };
    if (CE.Parser.dimEqual(dim, D.D_FREQ) && val <= 0) return { msg: 'La frequenza deve essere positiva.', why: 'f = 1/T: il periodo T è positivo.' };
    if ((CE.Parser.dimEqual(dim, D.D_AREA) || CE.Parser.dimEqual(dim, D.D_VOL)) && val < 0) return { msg: 'Un\'area o un volume non possono essere negativi.', why: 'Le misure geometriche sono sempre positive.' };
    if (label === 'tempo' && val < 0) return { msg: 'Il tempo è negativo: controlla il segno.', why: 'Un intervallo di tempo, se è un modulo, deve essere positivo.' };
    return null;
  }

