  function checkAssignmentLine(line, state) {
    const segs = line.segments;
    const name = segs[0].ast.name;
    const eq = state.prevEq; state.prevEq = null;
    const prevAssigned = state.prevAssigned;
    const seg1 = segs[1];
    if (!seg1.num || !seg1.num.ok) {
      addIssue(line, state, { type: 'calcolo', title: 'Calcolo impossibile', message: 'Non posso calcolare «' + seg1.text + '»: ' + (seg1.num ? seg1.num.error : 'errore') + '.', expected: null, why: 'Controlla l\'espressione e le unità di misura.' });
      state.prevAssigned = null;
      return;
    }
    let val = seg1.num.value, dim = seg1.num.dim;
    let hadIssue = false;
    let correctedEval = null;

    // Catena di uguaglianze nella stessa riga (es. v = 150 m / 3 s = 50 m/s)
    for (let i = 1; i < segs.length - 1; i++) {
      if (segs[i + 1].mode !== 'numeric') { continue; }
      const r = compareNumericPair(segs[i], segs[i + 1], line.approx);
      if (r) {
        if (r.expectedText != null) line.correctedLine = [segs[0].text].concat(segs.slice(1, i + 1).map(function (s) { return s.text; })).join(' = ') + ' = ' + r.expectedText;
        addIssue(line, state, r.issue);
        hadIssue = true;
      }
    }

    const form = state.formulas[name];
    let subCorr = null;
    if (form && form.hadError && form.law) subCorr = buildSubstitutionCorrection(name, form, seg1.ast);

    if (subCorr) {
      // la formula precedente era sbagliata: questa riga è una conseguenza
      const resText = CE.Parser.formatQuantity(subCorr.value, subCorr.dim);
      line.correctedLine = subCorr.text;
      correctedEval = { value: subCorr.value, dim: subCorr.dim };
      addIssue(line, state, {
        type: 'calcolo', consequence: true, title: 'Passaggio da correggere',
        message: 'Questo passaggio segue la formula sbagliata: con la formula corretta si ottiene ' + subCorr.text + ' = ' + resText + '.',
        expected: subCorr.text, why: 'Rifai la sostituzione con la formula giusta: ' + subCorr.text + ' = ' + resText + '.'
      });
      hadIssue = true;
      if (!eq) {
        state.prevAssigned = { name: name, value: val, dim: dim, text: seg1.text, lineNo: line.lineNo, hadError: true, corrected: correctedEval };
        line.note = 'Sostituzione corretta: ' + subCorr.text + '.';
        return;
      }
    }

    // a) è la soluzione di un'equazione precedente? (x = 4)
    if (eq && eq.varName === name && CE.Parser.dimIsZero(dim) && !subCorr) {
      const sol = eq.solution;
      if (sol.kind === 'values' && sol.values.length === 1) {
        const solV = sol.values[0];
        if (!CE.Parser.close(val, solV, 1e-6, 1e-7)) {
          let type = 'calcolo', title = 'Calcolo sbagliato';
          let why = 'Risolvendo «' + eq.text + '» si ottiene ' + name + ' = ' + CE.Parser.formatNumber(solV) + '.';
          if (eq.lin) {
            const A = eq.lin.L.a - eq.lin.R.a, B = eq.lin.R.b - eq.lin.L.b;
            if (Math.abs(A) > 1e-12 && Math.abs(eq.lin.L.b) < 1e-12 && Math.abs(eq.lin.R.a) < 1e-12) {
              why = 'Per isolare ' + name + ' dividi entrambi i lati per ' + CE.Parser.formatNumber(A) + ': ' + CE.Parser.formatNumber(B) + ' : ' + CE.Parser.formatNumber(A) + ' = ' + CE.Parser.formatNumber(solV) + '.';
              if (Math.abs(A) > 1 + 1e-9 && CE.Parser.close(val, B * A, 1e-6)) {
                type = 'procedimento'; title = 'Regola sbagliata';
                why = 'Hai moltiplicato per ' + CE.Parser.formatNumber(A) + ' invece di dividere: ' + CE.Parser.formatNumber(B) + ' : ' + CE.Parser.formatNumber(A) + ' = ' + CE.Parser.formatNumber(solV) + '.';
              } else if (Math.abs(A) > 1 + 1e-9 && CE.Parser.close(val, B - A, 1e-6)) {
                type = 'procedimento'; title = 'Regola sbagliata';
                why = 'Hai sottratto ' + CE.Parser.formatNumber(A) + ' invece di dividere: ' + CE.Parser.formatNumber(B) + ' : ' + CE.Parser.formatNumber(A) + ' = ' + CE.Parser.formatNumber(solV) + '.';
              } else if (Math.abs(A) > 1 + 1e-9 && CE.Parser.close(val, B + A, 1e-6)) {
                type = 'procedimento'; title = 'Regola sbagliata';
                why = 'Hai sommato ' + CE.Parser.formatNumber(A) + ' invece di dividere: ' + CE.Parser.formatNumber(B) + ' : ' + CE.Parser.formatNumber(A) + ' = ' + CE.Parser.formatNumber(solV) + '.';
              }
            }
          }
          addIssue(line, state, { type: type, title: title, message: 'L\'equazione precedente dà ' + name + ' = ' + CE.Parser.formatNumber(solV) + ', non ' + CE.Parser.formatNumber(val) + '.', expected: name + ' = ' + CE.Parser.formatNumber(solV), why: why });
          line.correctedLine = name + ' = ' + CE.Parser.formatNumber(solV);
          hadIssue = true;
        } else {
          addCheck(line, 'Coerenza con il passaggio precedente', true, name + ' = ' + CE.Parser.formatNumber(val) + ' risolve l\'equazione precedente.');
          if (eq.lin) {
            const A = eq.lin.L.a - eq.lin.R.a, B = eq.lin.R.b - eq.lin.L.b;
            if (Math.abs(A) > 1e-12 && Math.abs(eq.lin.L.b) < 1e-12 && Math.abs(eq.lin.R.a) < 1e-12) line.note = 'Dividiamo entrambi i lati per ' + CE.Parser.formatNumber(A) + ': ' + CE.Parser.formatNumber(B) + ' : ' + CE.Parser.formatNumber(A) + ' = ' + CE.Parser.formatNumber(solV) + '.';
            else line.note = 'Dall\'equazione «' + eq.text + '» si ricava ' + name + ' = ' + CE.Parser.formatNumber(solV) + '.';
          }
        }
      } else if (sol.kind === 'values' && sol.values.length > 1) {
        const found = sol.values.some(function (v) { return CE.Parser.close(val, v, 1e-6, 1e-7); });
        const solText = sol.values.map(function (v) { return name + ' = ' + CE.Parser.formatNumber(v); }).join(' oppure ');
        if (found) {
          const missing = sol.values.filter(function (v) { return !CE.Parser.close(val, v, 1e-6, 1e-7); }).map(function (v) { return name + ' = ' + CE.Parser.formatNumber(v); });
          addIssue(line, state, { type: 'semplificazione', severity: 'warning', title: 'Soluzione incompleta', message: 'Hai trovato una soluzione, ma l\'equazione precedente ne ha più di una: manca ' + missing.join(' e ') + '.', expected: solText, why: 'Quando l\'incognita è al quadrato (o a un esponente pari) le soluzioni possono essere due: «' + eq.text + '» ha soluzioni ' + solText + '.' });
          hadIssue = true;
        } else {
          addIssue(line, state, { type: 'calcolo', title: 'Calcolo sbagliato', message: CE.Parser.formatNumber(val) + ' non è una soluzione dell\'equazione precedente.', expected: solText, why: 'L\'equazione «' + eq.text + '» ha soluzioni: ' + solText + '.' });
          hadIssue = true;
        }
      } else if (sol.kind === 'none' || (sol.kind === 'values' && sol.values.length === 0)) {
        if (eq.lin && Math.abs(eq.lin.L.a - eq.lin.R.a) < 1e-12) {
          addIssue(line, state, { type: 'procedimento', title: 'Equazione senza soluzioni', message: 'L\'equazione precedente «' + eq.text + '» non ha soluzioni: non può esistere ' + name + ' = ' + CE.Parser.formatNumber(val) + '.', expected: null, why: 'I termini con l\'incognita si annullano e resta un\'uguaglianza falsa.' });
          hadIssue = true;
        }
      } else if (sol.kind === 'all') {
        addCheck(line, 'Coerenza con il passaggio precedente', true, 'L\'equazione precedente è un\'identità.');
      }
    }

    // b) unità di misura attese
    const exp = subCorr ? null : expectedFor(name, state);
    if (exp && seg1.mode === 'numeric') {
      const matches = exp.dims.some(function (d) { return CE.Parser.dimEqual(d, dim); });
      const pref = exp.dims[0];
      const unitTxt = CE.Parser.dimToUnit(pref);
      if (!matches) {
        if (CE.Parser.dimIsZero(dim)) {
          if (Math.abs(val) > 1e-12) {
            addIssue(line, state, { type: 'unità', severity: 'warning', title: 'Unità di misura mancante', message: 'Manca l\'unità di misura: ' + name + ' (' + exp.label + ') si misura in ' + unitTxt + '.', expected: name + ' = ' + CE.Parser.formatNumber(val) + ' ' + unitTxt, why: 'Un risultato di fisica va sempre scritto con la sua unità: ' + name + ' = ' + CE.Parser.formatNumber(val) + ' ' + unitTxt + '.' });
            if (line.correctedLine == null) line.correctedLine = name + ' = ' + CE.Parser.formatNumber(val) + ' ' + unitTxt;
            hadIssue = true;
            addCheck(line, 'Unità di misura', false, 'Manca l\'unità.');
          }
        } else {
          const found = CE.Parser.dimToUnit(dim);
          let why = 'Il risultato deve avere l\'unità della grandezza: ' + name + ' (' + exp.label + ') si misura in ' + unitTxt + ', non in ' + found + '.';
          const laws = CE.KB.lawsFor(name);
          if (laws.length) why += ' Controlla la formula: ' + name + ' = ' + laws[0].rhs + '.';
          const expLine = name + ' = ' + CE.Parser.formatNumber(val) + ' ' + unitTxt;
          addIssue(line, state, { type: 'unità', title: 'Unità di misura sbagliata', message: 'Le unità non tornano: ' + CE.Parser.formatNumber(val) + ' ' + found + ' non è un\'unità di ' + exp.label + '.', expected: expLine, why: why });
          line.correctedLine = expLine;
          hadIssue = true;
          addCheck(line, 'Unità di misura', false, 'Trovato ' + found + ', serve ' + unitTxt + '.');
        }
      } else {
        addCheck(line, 'Unità di misura', true, 'L\'unità (' + CE.Parser.dimToUnit(dim) + ') è quella giusta per ' + exp.label + '.');
      }
    }

    // c) plausibilità del risultato
    if (!subCorr && !CE.Parser.dimIsZero(dim)) {
      const pl = plausibility(name, val, dim);
      if (pl) {
        addIssue(line, state, { type: 'plausibilità', severity: 'warning', title: 'Risultato non plausibile', message: pl.msg, expected: null, why: pl.why });
        addCheck(line, 'Plausibilità', false, pl.msg);
      } else {
        addCheck(line, 'Plausibilità', true, 'Il valore è plausibile per ' + exp ? exp.label : name + '.');
      }
    }

    // d) coerenza con l'ultimo risultato numerico della stessa grandezza
    if (!subCorr && !hadIssue && prevAssigned && prevAssigned.name === name) {
      const ref = prevAssigned.corrected || { value: prevAssigned.value, dim: prevAssigned.dim };
      const sameDims = CE.Parser.dimEqual(dim, ref.dim) && CE.Parser.dimIsZero(dim) === CE.Parser.dimIsZero(ref.dim);
      if (sameDims) {
        if (CE.Parser.close(val, ref.value, 1e-6, 1e-9)) {
          addCheck(line, 'Coerenza con il passaggio precedente', true, 'Il valore coincide con il passaggio precedente.');
        } else {
          const showRef = CE.Parser.formatQuantity(ref.value, dim);
          if (prevAssigned.hadError) {
            addIssue(line, state, { type: 'calcolo', consequence: true, title: 'Valore da correggere', message: 'Questo risultato dipende dall\'errore precedente: con il passaggio corretto si ottiene ' + name + ' = ' + showRef + '.', expected: name + ' = ' + showRef, why: 'Rifai il calcolo con il passaggio corretto: ' + name + ' = ' + showRef + '.' });
          } else {
            addIssue(line, state, { type: 'calcolo', title: 'Calcolo sbagliato', message: 'Il risultato non torna con il passaggio precedente: ' + name + ' = ' + showRef + ', non ' + CE.Parser.formatQuantity(val, dim) + '.', expected: name + ' = ' + showRef, why: 'Rifai il calcolo: il passaggio precedente vale ' + showRef + '.' });
          }
          line.correctedLine = name + ' = ' + showRef;
          hadIssue = true;
          correctedEval = ref;
        }
      } else if (prevAssigned.hadError) {
        const useDim = (exp && exp.dims.some(function (d) { return CE.Parser.dimEqual(d, dim); })) ? dim : ref.dim;
        const showRef = CE.Parser.formatQuantity(ref.value, useDim);
        const expLine = name + ' = ' + showRef;
        addIssue(line, state, { type: 'calcolo', consequence: true, title: 'Valore da correggere', message: 'Questo risultato dipende dall\'errore precedente: con il passaggio corretto si ottiene ' + expLine + '.', expected: expLine, why: 'Rifai il calcolo con il passaggio corretto: ' + expLine + '.' });
        line.correctedLine = expLine;
        hadIssue = true;
        correctedEval = { value: ref.value, dim: useDim };
      } else {
        addIssue(line, state, { type: 'unità', title: 'Unità non coerenti', message: 'Il passaggio precedente dava un risultato in ' + CE.Parser.dimToUnit(ref.dim) + ', questo è in ' + CE.Parser.dimToUnit(dim) + '.', expected: name + ' = ' + CE.Parser.formatQuantity(ref.value, ref.dim), why: 'Mantieni la stessa unità di misura dal calcolo al risultato.' });
        line.correctedLine = name + ' = ' + CE.Parser.formatQuantity(ref.value, ref.dim);
        hadIssue = true;
        correctedEval = ref;
      }
    }

    if (!hadIssue) {
      if (!line.note) {
        if (form && form.hadError === false && prevAssigned && prevAssigned.name === name) line.note = 'Risultato finale: ' + name + ' = ' + CE.Parser.formatQuantity(val, dim) + '.';
        else if (form && form.hadError === false) line.note = 'Sostituisco i valori nella formula: ' + name + ' = ' + CE.Parser.formatQuantity(val, dim) + '.';
        else if (exp) line.note = 'Calcolo con l\'unità giusta: ' + name + ' = ' + CE.Parser.formatQuantity(val, dim) + '.';
        else line.note = 'Calcolo verificato: ' + name + ' = ' + CE.Parser.formatQuantity(val, dim) + '.';
      }
      if (!correctedEval && line.correctedLine) correctedEval = evalAssignmentText(line.correctedLine, name);
    }
    state.prevAssigned = { name: name, value: val, dim: dim, text: seg1.text, lineNo: line.lineNo,
      hadError: line.status === 'error' || line.status === 'consequence' || hadIssue, corrected: correctedEval };
  }

  function checkFormulaLine(line, state) {
    state.prevEq = null; state.prevAssigned = null;
    const segs = line.segments;
    const name = segs[0].ast.name;
    const sym = segs[1];
    const rhsAst = sym.ast;
    const rhsVars = CE.Parser.astVars(rhsAst);
    const q = CE.KB.lookupQuantity(name);
    const rawLaws = CE.KB.lawsFor(name);
    const laws = rawLaws.map(function (l) { return { rhs: l.rhs, name: l.name, why: l.why, _ast: lawAst(l), vars: CE.Parser.astVars(lawAst(l)) }; });
    let matched = null, sameVarsMismatch = null;
    for (let i = 0; i < laws.length; i++) {
      if (sameVarSet(laws[i].vars, rhsVars)) {
        if (numericEquivalent(rhsAst, laws[i]._ast, rhsVars)) { matched = laws[i]; break; }
        if (!sameVarsMismatch) sameVarsMismatch = laws[i];
      }
    }
    const dimCheck = dimsOfExpr(rhsAst, q ? q.dims : null);
    const label = q ? q.name : name;
    let ownDim = null;
    if (dimCheck.known) {
      if (q) ownDim = dimCheck.dims.filter(function (d) { return q.dims.some(function (t) { return CE.Parser.dimEqual(t, d); }); })[0] || dimCheck.dims[0];
      else ownDim = dimCheck.dims[0];
    }
    if (q) state.formulaDims[name] = { dims: q.dims, label: q.name };
    else if (ownDim) state.formulaDims[name] = { dims: [ownDim], label: name };

    // catena numerica dopo la formula (raro): "v = s/t = 150 m / 3 s = 50 m/s"
    let hadChain = false;
    for (let i = 2; i < segs.length - 1; i++) {
      if (segs[i].mode === 'numeric' && segs[i + 1].mode === 'numeric') {
        const r = compareNumericPair(segs[i], segs[i + 1], line.approx);
        if (r) { addIssue(line, state, r.issue); hadChain = true; }
      }
    }

    const unitExpected = q ? CE.Parser.dimToUnit(q.dims[0]) : (ownDim ? CE.Parser.dimToUnit(ownDim) : '');
    let issue = null, corrected = null, correctLaw = matched;
    if (matched) {
      addCheck(line, 'Formula', true, matched.name + ': ' + name + ' = ' + matched.rhs + '.');
      if (dimCheck.known && q && dimCheck.matches) addCheck(line, 'Unità coerenti', true, 'La formula dà l\'unità giusta (' + unitExpected + ').');
      line.note = 'Formula corretta (' + matched.name + '): ' + name + ' = ' + matched.rhs + '. ' + matched.why;
    } else if (sameVarsMismatch) {
      const law = sameVarsMismatch;
      correctLaw = law;
      let why = law.why;
      if (dimCheck.known && q && !dimCheck.matches) {
        why += ' Inoltre le unità non tornano: «' + sym.text + '» dà ' + CE.Parser.dimToUnit(dimCheck.dims[0]) + ', ma ' + label + ' si misura in ' + unitExpected + '.';
      }
      issue = { type: 'formula', title: 'Formula usata male', message: 'La formula «' + name + ' = ' + sym.text + '» non è corretta per ' + label + '.', expected: name + ' = ' + law.rhs, why: why };
      issue.message = 'La formula «' + name + ' = ' + sym.text + '» non è corretta per ' + label + '.';
      corrected = name + ' = ' + law.rhs;
      addCheck(line, 'Formula', false, 'La formula giusta è ' + name + ' = ' + law.rhs + '.');
    } else if (q && dimCheck.known && !dimCheck.matches) {
      const law = laws[0] || null;
      correctLaw = law;
      const got = CE.Parser.dimToUnit(dimCheck.dims[0]);
      let why = 'Con «' + sym.text + '» le unità non tornano: si ottiene ' + got + ', ma ' + label + ' si misura in ' + unitExpected + '.';
      if (law) why += ' Formula corretta: ' + name + ' = ' + law.rhs + ' (' + law.name + ').';
      issue = { type: 'formula', title: 'Formula usata male', message: 'La formula «' + name + ' = ' + sym.text + '» non dà l\'unità giusta per ' + label + '.', expected: law ? name + ' = ' + law.rhs : null, why: why };
      corrected = law ? name + ' = ' + law.rhs : null;
      addCheck(line, 'Formula', false, 'Le unità non tornano.');
    } else {
      correctLaw = null;
      addCheck(line, 'Formula', null, 'Non posso confrontarla con una legge conosciuta: controllo le unità nelle righe con i numeri.');
      line.note = 'Formula: ' + name + ' = ' + sym.text + '.';
    }
    if (issue) addIssue(line, state, issue);
    if (issue) line.correctedLine = corrected;
    state.formulas[name] = { rhsAst: rhsAst, vars: rhsVars, law: correctLaw, hadError: !!issue, rhsText: sym.text, lineNo: line.lineNo };
    if (issue) line.note = 'Formula corretta: ' + (corrected || name + ' = ' + (correctLaw ? correctLaw.rhs : '?'));
    void hadChain;
  }

  // ---------- Diagnosi di un passaggio di equazione ----------
  function describeTransition(prev, cur) {
    const x = cur.varName;
    const PL = prev.linL, PR = prev.linR, CL = cur.linL, CR = cur.linR;
    if (!PL || !PR || !CL || !CR) return null;
    function same(u, v) { return Math.abs(u.a - v.a) < 1e-9 && Math.abs(u.b - v.b) < 1e-9; }
    if (same(PL, CL) && same(PR, CR)) return 'Calcoliamo i due lati: l\'equazione non cambia.';
    if (same(PL, CL)) {
      const movedA = PL.a - CL.a, movedB = PL.b - CL.b;
      if (Math.abs(movedA) < 1e-9 && Math.abs(movedB) > 1e-9) {
        return 'Spostiamo il termine ' + (movedB > 0 ? '+' : '−') + CE.Parser.formatNumber(Math.abs(movedB)) + ' dall\'altro lato: cambia segno e diventa ' + (movedB > 0 ? '−' : '+') + ' ' + CE.Parser.formatNumber(Math.abs(movedB)) + '.';
      }
      return 'Semplifichiamo il lato destro.';
    }
    if (same(PR, CR)) {
      if (/\(/.test(prev.Ltext)) return 'Semplifichiamo il lato sinistro (togliamo le parentesi).';
      return 'Semplifichiamo il lato sinistro.';
    }
    const k = Math.abs(PL.a) > 1e-12 ? CL.a / PL.a : 0;
    if (Math.abs(k) > 1e-12 && Math.abs(CL.b - k * PL.b) < 1e-9 && Math.abs(CR.a - k * PR.a) < 1e-9 && Math.abs(CR.b - k * PR.b) < 1e-9) {
      if (Math.abs(k - 1) > 1e-9) {
        const c = 1 / k;
        if (c > 1 + 1e-9) return 'Dividiamo entrambi i lati per ' + CE.Parser.formatNumber(c) + '.';
        return 'Moltiplichiamo entrambi i lati per ' + CE.Parser.formatNumber(k) + '.';
      }
      return 'Stessa equazione.';
    }
    const fP = { a: PL.a - PR.a, b: PL.b - PR.b }, fC = { a: CL.a - CR.a, b: CL.b - CR.b };
    if (Math.abs(fP.a * fC.b - fP.b * fC.a) < 1e-9) return 'Portiamo i termini con la ' + x + ' a sinistra e i numeri a destra, cambiando segno quando cambiano lato.';
    return 'Passaggio equivalente.';
  }

