  function check(text) {
    const first = analyze(text);
    const firstErr = first.primaryErrors[0] || null;
    const fixedText = buildCorrectedText(first);
    let second = null;
    if (fixedText.trim() && fixedText.trim() !== first.cleanedText.trim()) {
      second = analyze(fixedText);
      if (second.primaryErrors.length > 0) {
        // se la correzione automatica non basta, mostro comunque i passi corretti riga per riga
        second = null;
      }
    }
    const source = second || first;
    const steps = [];
    source.lines.forEach(function (l) {
      if (l.empty) return;
      let textStep = l.correctedLine || l.text;
      let note = l.note || '';
      if (!second && l.status === 'error' && l.issues.length) {
        const iss = l.issues.filter(function (i) { return i.severity === 'error'; })[0];
        if (!note) note = iss.why || iss.message;
      }
      steps.push({ text: textStep, note: note, infos: l.infos || [], warnings: l.issues.filter(function (i) { return i.severity === 'warning'; }) });
    });

    // Verifica finale per le equazioni
    let verify = null, answer = null;
    const eq0 = first.lines.filter(function (l) { return l.kind === 'equation'; })[0];
    if (eq0 && eq0.freeVars && eq0.freeVars.length === 1) {
      const x = eq0.freeVars[0];
      const sol = solveEquation(eq0.segments[0].ast, eq0.segments[1].ast, x);
      if (sol.kind === 'values' && sol.values.length === 1) {
        const v = sol.values[0];
        answer = x + ' = ' + CE.Parser.formatNumber(v);
        const subs = {}; subs[x] = v;
        const ls = CE.Parser.astToStrWithSubs(eq0.segments[0].ast, subs), rs = CE.Parser.astToStrWithSubs(eq0.segments[1].ast, subs);
        let ok = false, lv = NaN, rv = NaN;
        try {
          const env = {}; env[x] = { value: v, dim: CE.Parser.ZERO_DIM };
          lv = CE.Parser.evaluate(eq0.segments[0].ast, env).value; rv = CE.Parser.evaluate(eq0.segments[1].ast, env).value;
          ok = CE.Parser.close(lv, rv, 1e-6);
        } catch (e) { ok = false; }
        verify = { text: ls + ' = ' + rs, ok: ok, note: ok ? 'Sostituendo ' + x + ' = ' + CE.Parser.formatNumber(v) + ' nell\'equazione di partenza i due lati valgono ' + CE.Parser.formatNumber(lv) + ': l\'uguaglianza è vera.' : 'Sostituendo ' + x + ' = ' + CE.Parser.formatNumber(v) + ' nell\'equazione di partenza i due lati non sono uguali.' };
      }
    }
    if (!answer) {
      const last = steps[steps.length - 1];
      if (last && last.text.indexOf('=') !== -1) {
        const parts = last.text.split('=');
        answer = (last.text.match(/^[A-Za-zΩ][A-Za-z0-9_Ω]*\s*=/)) ? last.text : parts[parts.length - 1].trim();
      }
    }

    return {
      ok: first.primaryErrors.length === 0,
      firstError: firstErr,
      primaryErrors: first.primaryErrors,
      consequences: first.consequences,
      warnings: first.warnings,
      lines: first.lines,
      steps: steps,
      answer: answer,
      verify: verify,
      checklist: buildChecklist(first),
      hasUnits: first.hasUnits,
      correctedText: fixedText,
      wasCorrected: !!second,
      types: CE.TYPE_LABELS
    };
  }

  CE.Engine = { check: check, analyze: analyze, parseLine: parseLine, TYPE_LABELS: CE.TYPE_LABELS, solveEquation: solveEquation, linearCoeffs: linearCoeffs };

