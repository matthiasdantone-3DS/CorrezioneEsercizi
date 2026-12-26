  function expandExplanation(ast, lin, x) {
    if (!(ast.type === 'bin' && ast.op === '*' && ast.left.type === 'num')) return null;
    const a = ast.left.value;
    const terms = [];
    flattenAdd(ast.right, 1, terms);
    if (terms.length < 2) return null;
    const pieces = [];
    for (let i = 0; i < terms.length; i++) {
      const t = terms[i];
      if (!CE.Parser.isConstantAst(t.node) && CE.Parser.astVars(t.node).some(function (v) { return v !== x; })) return null;
      const c = linearCoeffs(t.node, x);
      if (!c) return null;
      const tc = linToText({ a: t.sign * a * c.a, b: t.sign * a * c.b }, x);
      pieces.push(CE.Parser.formatNumber(a) + ' · ' + (t.sign < 0 ? '(−' + CE.Parser.astToStr(t.node) + ')' : CE.Parser.astToStr(t.node)) + ' = ' + tc);
    }
    return 'Il ' + CE.Parser.formatNumber(a) + ' moltiplica ogni termine dentro la parentesi: ' + pieces.join(', ') + '; quindi ' + CE.Parser.astToStr(ast) + ' = ' + linToText(lin, x) + '. Un errore comune è moltiplicare solo la ' + x + ' e dimenticare il secondo termine.';
  }

  function diagnoseEquationStep(pv, cv) {
    const x = cv.varName;
    const Ltext = cv.Ltext, Rtext = cv.Rtext;
    const PL = pv.linL, PR = pv.linR, CL = cv.linL, CR = cv.linR;
    function fallback() {
      const sol = pv.solution;
      let why = 'Questo passaggio non è equivalente a «' + pv.text + '»: le due equazioni non hanno le stesse soluzioni.';
      let expected = null, corrected = null;
      if (sol.kind === 'values' && sol.values.length) {
        expected = sol.values.map(function (v) { return x + ' = ' + CE.Parser.formatNumber(v); }).join(' oppure ');
        why += ' L\'equazione di partenza ha soluzione ' + expected + '.';
        corrected = sol.values.length === 1 ? x + ' = ' + CE.Parser.formatNumber(sol.values[0]) : null;
      }
      return { issue: { type: 'procedimento', title: 'Passaggio non equivalente', message: 'Il passaggio «' + cv.text + '» non è equivalente a «' + pv.text + '».', expected: expected, why: why }, correctedLine: corrected };
    }
    if (!PL || !PR || !CL || !CR) return fallback();
    function same(u, v) { return Math.abs(u.a - v.a) < 1e-9 && Math.abs(u.b - v.b) < 1e-9; }
    const fP = { a: PL.a - PR.a, b: PL.b - PR.b };
    const sameL = same(PL, CL), sameR = same(PR, CR);

    if (sameL && !sameR) {
      let k = Math.abs(fP.a) > 1e-12 ? CL.a / fP.a : 1;
      if (!isFinite(k) || Math.abs(k) < 1e-12) k = 1;
      const expR = CL.b - k * fP.b;
      const movedA = PL.a - CL.a, movedB = PL.b - CL.b;
      const sgnExp = movedB > 0 ? '-' : '+';
      const signWrong = Math.abs(CR.a - PR.a) < 1e-9 && Math.abs(CR.b - (PR.b + movedB)) < 1e-9 && Math.abs(movedB) > 1e-9;
      if (signWrong && Math.abs(PR.a) < 1e-9 && Math.abs(PL.a) > 1e-9 && Math.abs(movedA) < 1e-9) {
        const expText = CE.Parser.formatNumber(PR.b) + ' ' + sgnExp + ' ' + CE.Parser.formatNumber(Math.abs(movedB));
        return {
          issue: {
            type: 'segno', title: 'Errore di segno',
            message: 'Il termine ' + (movedB > 0 ? '+' : '−') + CE.Parser.formatNumber(Math.abs(movedB)) + ' è stato spostato dall\'altro lato senza cambiare segno.',
            expected: Ltext + ' = ' + expText,
            why: 'Spostando ' + (movedB > 0 ? '+' : '−') + CE.Parser.formatNumber(Math.abs(movedB)) + ' dall\'altro lato dell\'uguale il segno cambia: diventa ' + (sgnExp === '-' ? '−' : '+') + CE.Parser.formatNumber(Math.abs(movedB)) + '. Quindi ' + CE.Parser.formatNumber(PR.b) + ' ' + sgnExp + ' ' + CE.Parser.formatNumber(Math.abs(movedB)) + ' = ' + CE.Parser.formatNumber(expR) + '.'
          },
          correctedLine: Ltext + ' = ' + expText
        };
      }
      let why;
      if (Math.abs(movedA) < 1e-9 && Math.abs(movedB) > 1e-9) why = 'Spostando il termine ' + (movedB > 0 ? '+' : '−') + CE.Parser.formatNumber(Math.abs(movedB)) + ' a destra si ottiene ' + CE.Parser.formatNumber(PR.b) + ' ' + sgnExp + ' ' + CE.Parser.formatNumber(Math.abs(movedB)) + ' = ' + CE.Parser.formatNumber(expR) + ' (cambiare lato vuol dire cambiare segno).';
      else why = 'Il lato sinistro è cambiato: perché l\'equazione resti equivalente, il lato destro deve valere ' + CE.Parser.formatNumber(expR) + '.';
      return { issue: { type: 'calcolo', title: 'Calcolo sbagliato', message: 'Il lato destro non è corretto: così l\'equazione non ha più la stessa soluzione.', expected: Ltext + ' = ' + CE.Parser.formatNumber(expR), why: why }, correctedLine: Ltext + ' = ' + CE.Parser.formatNumber(expR) };
    }

    if (!sameL && sameR) {
      const k = Math.abs(PL.a) > 1e-12 ? CL.a / PL.a : null;
      // lo studente ha moltiplicato o diviso solo il lato sinistro
      if (k !== null && Math.abs(k) > 1e-12 && Math.abs(k - 1) > 1e-9 && Math.abs(CL.b - k * PL.b) < 1e-9 && Math.abs(PR.a) < 1e-9 && Math.abs(CR.a) < 1e-9) {
        const expR = k * PR.b;
        let type = 'procedimento', title = 'Regola sbagliata', why;
        if (k > 1 + 1e-9) why = 'Hai moltiplicato per ' + CE.Parser.formatNumber(k) + ' solo il lato sinistro. Se moltiplichi (o dividi) un lato, devi farlo anche con l\'altro: ' + CE.Parser.formatNumber(PR.b) + ' · ' + CE.Parser.formatNumber(k) + ' = ' + CE.Parser.formatNumber(expR) + '.';
        else why = 'Hai diviso per ' + CE.Parser.formatNumber(1 / k) + ' solo il lato sinistro. Se moltiplichi (o dividi) un lato, devi farlo anche con l\'altro: ' + CE.Parser.formatNumber(PR.b) + ' : ' + CE.Parser.formatNumber(1 / k) + ' = ' + CE.Parser.formatNumber(expR) + '.';
        const expLine = Ltext + ' = ' + CE.Parser.formatNumber(expR);
        return { issue: { type: type, title: title, message: 'L\'operazione è stata fatta solo su un lato dell\'equazione.', expected: expLine, why: why }, correctedLine: expLine };
      }
      const expL = linToText(PL, x);
      const hasParens = /\(/.test(pv.Ltext);
      const hasLikeTerms = pv.astL.type === 'bin' && (pv.astL.op === '+' || pv.astL.op === '-');
      let type = 'calcolo', title = 'Calcolo sbagliato', why;
      if (hasParens) {
        type = 'semplificazione'; title = 'Errore nelle parentesi';
        why = expandExplanation(pv.astL, PL, x) || ('Togliendo le parentesi da «' + pv.Ltext + '» si ottiene ' + expL + ', non «' + CL.text + '».');
      } else if (hasLikeTerms) {
        type = 'semplificazione'; title = 'Errore di semplificazione';
        why = 'I termini simili si sommano: «' + pv.Ltext + '» = ' + expL + ', non ' + CL.text + '. Controlla i coefficienti.';
      } else {
        why = 'Semplificando «' + pv.Ltext + '» si ottiene ' + expL + ', non «' + CL.text + '».';
      }
      const expLine = expL + ' = ' + Rtext;
      return { issue: { type: type, title: title, message: 'Il lato sinistro non è la semplificazione corretta di «' + pv.Ltext + '».', expected: expLine, why: why }, correctedLine: expLine };
    }

    if (!sameL && !sameR) {
      const k = Math.abs(PL.a) > 1e-12 ? CL.a / PL.a : null;
      if (k !== null && Math.abs(k) > 1e-12 && Math.abs(CL.b - k * PL.b) < 1e-9 && Math.abs(PR.a) < 1e-9 && Math.abs(CR.a) < 1e-9) {
        const expR = k * PR.b;
        const expLine = Ltext + ' = ' + CE.Parser.formatNumber(expR);
        let type = 'calcolo', title = 'Calcolo sbagliato', why;
        if (k < 1 - 1e-9) {
          const c = 1 / k;
          why = 'Per isolare ' + x + ' devi dividere entrambi i lati per ' + CE.Parser.formatNumber(c) + ': ' + CE.Parser.formatNumber(PR.b) + ' : ' + CE.Parser.formatNumber(c) + ' = ' + CE.Parser.formatNumber(expR) + '.';
          if (CE.Parser.close(CR.b, PR.b * c, 1e-6)) { type = 'procedimento'; title = 'Regola sbagliata'; why = 'Hai moltiplicato ' + CE.Parser.formatNumber(PR.b) + ' per ' + CE.Parser.formatNumber(c) + ' invece di dividere: ' + CE.Parser.formatNumber(PR.b) + ' : ' + CE.Parser.formatNumber(c) + ' = ' + CE.Parser.formatNumber(expR) + '.'; }
          else if (CE.Parser.close(CR.b, PR.b + c, 1e-6)) { type = 'procedimento'; title = 'Regola sbagliata'; why = 'Hai sommato ' + CE.Parser.formatNumber(c) + ' invece di dividere: ' + CE.Parser.formatNumber(PR.b) + ' : ' + CE.Parser.formatNumber(c) + ' = ' + CE.Parser.formatNumber(expR) + '.'; }
          else if (CE.Parser.close(CR.b, PR.b - c, 1e-6)) { type = 'procedimento'; title = 'Regola sbagliata'; why = 'Hai sottratto ' + CE.Parser.formatNumber(c) + ' invece di dividere: ' + CE.Parser.formatNumber(PR.b) + ' : ' + CE.Parser.formatNumber(c) + ' = ' + CE.Parser.formatNumber(expR) + '.'; }
        } else {
          why = 'Per isolare ' + x + ' devi moltiplicare entrambi i lati per ' + CE.Parser.formatNumber(k) + ': ' + CE.Parser.formatNumber(PR.b) + ' · ' + CE.Parser.formatNumber(k) + ' = ' + CE.Parser.formatNumber(expR) + '.';
          if (CE.Parser.close(CR.b, PR.b / k, 1e-6)) { type = 'procedimento'; title = 'Regola sbagliata'; why = 'Hai diviso ' + CE.Parser.formatNumber(PR.b) + ' per ' + CE.Parser.formatNumber(k) + ' invece di moltiplicare: ' + CE.Parser.formatNumber(PR.b) + ' · ' + CE.Parser.formatNumber(k) + ' = ' + CE.Parser.formatNumber(expR) + '.'; }
        }
        return { issue: { type: type, title: title, message: 'Il lato destro non è stato aggiornato come il sinistro.', expected: expLine, why: why }, correctedLine: expLine };
      }
    }
    return fallback();
  }

  function checkEquationLine(line, state) {
    state.prevAssigned = null;
    const segs = line.segments;
    const segL = segs[0], segR = segs[1];
    const varName = line.freeVars[0];
    const L = segL.ast, R = segR.ast;
    const f = function (x) {
      const env = {}; env[varName] = { value: x, dim: CE.Parser.ZERO_DIM };
      try { return CE.Parser.evaluate(L, env).value - CE.Parser.evaluate(R, env).value; } catch (e) { return NaN; }
    };
    const linL = linearCoeffs(L, varName), linR = linearCoeffs(R, varName);
    const cur = {
      text: segL.text + ' = ' + segR.text, Ltext: segL.text, Rtext: segR.text, lineNo: line.lineNo, varName: varName,
      astL: L, astR: R, linL: linL, linR: linR, lin: (linL && linR) ? { L: linL, R: linR } : null, f: f,
      solution: solveEquation(L, R, varName)
    };
    const prev = state.prevEq;
    let broken = false;
    if (prev && prev.varName === varName) {
      const eqSol = solutionsEqual(prev.solution, cur.solution);
      const eqProp = eqSol ? true : (prev.solution.kind === 'values' && prev.solution.values.length === 0 && cur.solution.kind === 'values' && cur.solution.values.length === 0) || proportional(prev.f, cur.f);
      // se entrambe hanno soluzioni (anche vuote) uguali -> equivalente; altrimenti prova i valori di prova
      const equivalent = eqSol || (prev.solution.kind === 'values' && cur.solution.kind === 'values' && proportional(prev.f, cur.f));
      if (!equivalent) {
        const diag = diagnoseEquationStep(prev, cur);
        addIssue(line, state, diag.issue);
        line.correctedLine = diag.correctedLine;
        broken = true;
        addCheck(line, 'Coerenza con il passaggio precedente', false, 'Le due equazioni non sono equivalenti.');
      } else {
        addCheck(line, 'Coerenza con il passaggio precedente', true, 'Le due equazioni hanno le stesse soluzioni.');
        line.note = describeTransition(prev, cur) || 'Passaggio equivalente.';
        void eqProp;
      }
    } else {
      line.note = 'Equazione di partenza.';
      addCheck(line, 'Lettura', true, 'Equazione letta correttamente.');
    }
    if (!broken) {
      const sol = cur.solution;
      if (sol.kind === 'all') line.infos.push('Questa è un\'identità: è vera per ogni valore dell\'incognita.');
      else if (sol.values.length === 0) line.infos.push('Questa equazione non ha soluzioni.');
      else line.infos.push('Soluzione: ' + sol.values.map(function (v) { return varName + ' = ' + CE.Parser.formatNumber(v); }).join(' oppure ') + '.');
    }
    state.prevEq = cur;
  }

  // ============================================================
  // 7. Analisi completa e correzione
  // ============================================================
  function checkLine(line, state) {
    if (line.empty) return;
    if (line.syntaxError) {
      addIssue(line, state, { type: 'procedimento', severity: 'warning', title: 'Riga non letta', message: 'Non riesco a leggere questa riga: ' + line.syntaxError + '.', expected: null, why: 'Scrivi solo numeri, lettere, operatori (+, -, *, /, ^), parentesi e unità di misura. Un passaggio per riga, per esempio «2x + 3 = 11».' });
      state.prevEq = null; state.prevAssigned = null;
      return;
    }
    if (line.kind === 'single' || line.kind === 'single-error') {
      if (line.kind === 'single-error') {
        addIssue(line, state, { type: 'calcolo', severity: 'warning', title: 'Espressione non calcolabile', message: 'Non posso calcolare «' + line.segments[0].text + '»: ' + line.segments[0].num.error + '.', expected: null, why: 'Controlla l\'espressione.' });
      } else {
        addIssue(line, state, { type: 'procedimento', severity: 'warning', title: 'Riga senza risultato', message: 'Questa riga non contiene un\'uguaglianza: manca «= risultato».', expected: null, why: 'Scrivi un passaggio completo, per esempio «1/2 + 1/3 = 5/6».' });
      }
      state.prevEq = null; state.prevAssigned = null;
      return;
    }
    if (line.kind === 'numericChain') checkNumericChainLine(line, state);
    else if (line.kind === 'assignment') checkAssignmentLine(line, state);
    else if (line.kind === 'formula') checkFormulaLine(line, state);
    else if (line.kind === 'equation') checkEquationLine(line, state);
    else if (line.kind === 'multi') {
      addIssue(line, state, { type: 'procedimento', severity: 'warning', title: 'Più incognite', message: 'Questa riga ha più di una lettera incognita: non posso seguirla passo per passo.', expected: null, why: 'Scrivi un\'equazione con una sola incognita, per esempio «2x + 3 = 11».' });
      state.prevEq = null; state.prevAssigned = null;
    }
  }

  function analyze(text) {
    const rawLines = String(text == null ? '' : text).split(/\r?\n/);
    const lines = rawLines.map(function (raw, i) { return parseLine(raw, i + 1); });
    const state = { vars: {}, formulaDims: {}, formulas: {}, prevEq: null, prevAssigned: null, hasError: false };
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      checkLine(line, state);
      if (!line.empty && state.hasError && line.status === 'ok') line.afterError = true;
    }
    let hasUnits = false;
    lines.forEach(function (l) {
      l.segments.forEach(function (s) { if (s.mode === 'numeric' && s.num && s.num.ok && !CE.Parser.dimIsZero(s.num.dim)) hasUnits = true; });
      if (l.kind === 'formula') hasUnits = true;
    });
    const primaryErrors = [], consequences = [], warnings = [];
    lines.forEach(function (l) {
      l.issues.forEach(function (iss) {
        const rec = { lineNo: l.lineNo, line: l, issue: iss };
        if (iss.severity === 'warning') warnings.push(rec);
        else if (iss.consequence) consequences.push(rec);
        else primaryErrors.push(rec);
      });
    });
    return {
      lines: lines, hasUnits: hasUnits, primaryErrors: primaryErrors, consequences: consequences, warnings: warnings,
      cleanedText: lines.filter(function (l) { return !l.empty; }).map(function (l) { return l.text; }).join('\n')
    };
  }

  function buildCorrectedText(first) {
    const out = [];
    first.lines.forEach(function (line) {
      if (line.empty) return;
      if (line.syntaxError || line.kind === 'single' || line.kind === 'single-error' || line.kind === 'multi') return;
      if (line.correctedLine) { out.push(line.correctedLine); return; }
      out.push(line.text);
    });
    return out.join('\n');
  }

  function buildChecklist(first) {
    const types = {};
    first.lines.forEach(function (l) { l.issues.forEach(function (i) { types[i.type] = true; }); });
    const fis = first.hasUnits;
    const items = [
      { key: 'lettura', text: 'Rileggi ogni riga: un passaggio per riga, con «=» tra due espressioni uguali (nella stessa riga puoi scrivere «… = … = …»).', pertinente: false },
      { key: 'segno', text: 'Segno: quando sposti un termine dall\'altra parte dell\'uguale, cambia segno (+ diventa −, − diventa +).', pertinente: !!types.segno },
      { key: 'semp', text: 'Semplificazione: moltiplica il numero per tutti i termini dentro la parentesi; nelle frazioni dividi numeratore e denominatore per lo stesso numero; nelle potenze con la stessa base somma (non moltiplicare) gli esponenti.', pertinente: !!types.semplificazione },
      { key: 'calcolo', text: 'Calcolo: rifai le operazioni una alla volta (m.c.m. per le frazioni, divisioni, prodotti) e confronta il risultato.', pertinente: !!types.calcolo },
      { key: 'regola', text: 'Regole: se moltiplichi o dividi, fallo su entrambi i lati dell\'equazione; per isolare l\'incognita dividi per il suo coefficiente.', pertinente: !!types.procedimento },
      { key: 'formula', text: 'Formula: riscrivi la formula giusta prima di sostituire i numeri (F = m·a, v = s/t, E_k = ½·m·v², V = R·I, P = V·I, …).', pertinente: !!types.formula || (!!types.unita && fis) },
      { key: 'unita', text: 'Unità di misura: scrivi l\'unità in ogni risultato e controlla che sia quella della grandezza (forza in N, energia in J, tensione in V, corrente in A, …).', pertinente: !!types.unita },
      { key: 'plausibilita', text: 'Plausibilità: il risultato ha senso? Controlla segno e ordine di grandezza (una massa non è negativa, una velocità non supera 3·10⁸ m/s, l\'energia cinetica non è negativa).', pertinente: !!types.plausibilita },
      { key: 'verifica', text: 'Verifica: sostituisci la soluzione nell\'equazione di partenza (o rifai il calcolo con la formula) e controlla di ottenere un\'uguaglianza vera.', pertinente: false }
    ];
    return items;
  }

