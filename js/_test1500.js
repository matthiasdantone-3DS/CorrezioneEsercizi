/* engine.js test */
(function (global) {
  'use strict';
  const CE = (global.CE = global.CE || {});
  const P = CE.Parser;
  const KB = CE.KB;
  const fmt = P.formatNumber;
  const ZERO = P.ZERO_DIM;

  const TYPE_LABELS = {
    calcolo: 'Errore di calcolo',
    segno: 'Errore di segno',
    semplificazione: 'Errore di semplificazione',
    unita: 'Errore di unita di misura',
    formula: 'Formula usata male',
    procedimento: 'Errore di procedimento',
    plausibilita: 'Risultato non plausibile'
  };

  function evalSeg(seg) {
    try {
      const r = P.evaluate(seg.ast, {});
      return { ok: true, value: r.value, dim: r.dim };
    } catch (e) {
      return { ok: false, error: e.message || 'errore di calcolo', value: NaN, dim: ZERO };
    }
  }

  function parseLine(raw, lineNo) {
    const out = { raw: String(raw == null ? '' : raw), lineNo: lineNo, text: '', empty: false, syntaxError: null,
      approx: false, proportion: false, segments: [], kind: 'none', issues: [], infos: [], checks: [], note: '',
      correctedLine: null, status: 'ok' };
    let text = out.raw.replace(/\r/g, '').trim();
    if (!text) { out.empty = true; return out; }
  }
