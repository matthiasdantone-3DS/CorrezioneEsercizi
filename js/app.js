(function () {
  'use strict';
  const CE = window.CE;
  const Engine = CE.Engine;
  const Examples = CE.EXAMPLES || [];

  const $ = function (id) { return document.getElementById(id); };

  function escapeHtml(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  // Popola il select degli esempi
  const sel = $('exSelect');
  Examples.forEach(function (e) {
    const o = document.createElement('option');
    o.value = e.id;
    o.textContent = e.subject + ' — ' + e.topic + ': ' + e.title;
    sel.appendChild(o);
  });

  $('btnLoadEx').addEventListener('click', function () {
    const e = Examples.find(function (x) { return x.id === sel.value; });
    if (e) $('input').value = e.text;
  });

  $('btnClear').addEventListener('click', function () {
    $('input').value = '';
    $('result').innerHTML = '<p class="muted">Inserisci un esercizio e premi <strong>Controlla</strong>.</p>';
    $('result').className = 'result empty';
  });

  $('photo').addEventListener('change', function (ev) {
    const f = ev.target.files && ev.target.files[0];
    const img = $('photoPreview');
    if (!f) { img.hidden = true; return; }
    const url = URL.createObjectURL(f);
    img.src = url;
    img.hidden = false;
  });

  function typeLabel(t) { return (Engine.TYPE_LABELS && Engine.TYPE_LABELS[t]) || t; }

  function renderLine(l) {
    const status = l.status;
    let cls = 'cardline';
    if (status === 'error' || status === 'consequence') cls += ' err';
    else if (status === 'warning') cls += ' warn';
    else cls += ' ok';
    let html = '<div class="' + cls + '">';
    html += '<div><span class="ln">Riga ' + l.lineNo + '</span><code>' + escapeHtml(l.text || l.raw) + '</code></div>';
    if (l.note) html += '<div class="msg">' + escapeHtml(l.note) + '</div>';
    if (l.infos && l.infos.length) html += '<div class="msg">' + l.infos.map(escapeHtml).join(' ') + '</div>';
    l.issues.forEach(function (iss) {
      html += '<div class="msg"><span class="badge ' + (iss.severity === 'warning' ? 'warn' : 'err') + '">' + escapeHtml(typeLabel(iss.type)) + '</span> ' + escapeHtml(iss.message) + '</div>';
      if (iss.expected) html += '<div class="exp">Doveva venire: <strong>' + escapeHtml(iss.expected) + '</strong></div>';
      if (iss.why) html += '<div class="why">' + escapeHtml(iss.why) + '</div>';
    });
    if (l.correctedLine && l.correctedLine !== l.text) {
      html += '<div class="exp">Correzione suggerita: <code>' + escapeHtml(l.correctedLine) + '</code></div>';
    }
    html += '</div>';
    return html;
  }

  function render(res) {
    const box = $('result');
    box.className = 'result';
    let html = '';

    if (res.ok) {
      html += '<div class="banner ok">Nessun errore trovato: l\'esercizio sembra corretto.</div>';
    } else {
      html += '<div class="banner err">Trovato almeno un errore. Controlla i dettagli sotto.</div>';
    }

    // Primo errore in evidenza
    if (res.firstError) {
      const fe = res.firstError;
      html += '<div class="issue-box">';
      html += '<div class="title">' + escapeHtml(typeLabel(fe.issue.type)) + '</div>';
      html += '<div class="meta">Riga ' + fe.lineNo + ' — ' + escapeHtml(fe.line.text || fe.line.raw) + '</div>';
      html += '<div>' + escapeHtml(fe.issue.message) + '</div>';
      if (fe.issue.expected) html += '<div style="margin-top:6px;">Cosa doveva venire: <strong>' + escapeHtml(fe.issue.expected) + '</strong></div>';
      if (fe.issue.why) html += '<div class="why">' + escapeHtml(fe.issue.why) + '</div>';
      if (fe.line.correctedLine) html += '<div style="margin-top:6px;">Correzione suggerita: <code>' + escapeHtml(fe.line.correctedLine) + '</code></div>';
      html += '</div>';
    }

    // Righe analizzate
    html += '<div class="section"><h3>Righe analizzate</h3>';
    res.lines.forEach(function (l) {
      if (l.empty) return;
      html += renderLine(l);
    });
    html += '</div>';

    // Avvisi
    if (res.warnings && res.warnings.length) {
      html += '<div class="section"><h3>Avvisi</h3>';
      res.warnings.forEach(function (w) {
        html += '<div class="cardline warn"><span class="ln">Riga ' + w.lineNo + '</span>' + escapeHtml(w.issue.message) + (w.issue.why ? '<div class="why">' + escapeHtml(w.issue.why) + '</div>' : '') + '</div>';
      });
      html += '</div>';
    }

    // Spiegazione passo per passo
    if (res.steps && res.steps.length) {
      html += '<div class="section steps"><h3>Spiegazione passo per passo</h3><ol>';
      res.steps.forEach(function (s) {
        html += '<li><code>' + escapeHtml(s.text) + '</code>';
        if (s.note) html += '<div class="note">' + escapeHtml(s.note) + '</div>';
        if (s.infos && s.infos.length) html += '<div class="note">' + s.infos.map(escapeHtml).join(' ') + '</div>';
        if (s.warnings && s.warnings.length) html += '<div class="note">' + s.warnings.map(function (w) { return escapeHtml(w.message); }).join(' ') + '</div>';
        html += '</li>';
      });
      html += '</ol></div>';
    }

    // Risposta e verifica
    if (res.answer) {
      html += '<div class="section"><h3>Risposta</h3><div class="answer">' + escapeHtml(res.answer) + '</div></div>';
    }
    if (res.verify) {
      html += '<div class="verify"><strong>Verifica:</strong> ' + escapeHtml(res.verify.text) + ' — ' + (res.verify.ok ? 'uguaglianza vera.' : 'uguaglianza NON vera.') + '<div class="note">' + escapeHtml(res.verify.note) + '</div></div>';
    }

    // Checklist
    if (res.checklist && res.checklist.length) {
      html += '<div class="section"><h3>Cosa controllare prima di consegnare</h3><ul class="checklist">';
      res.checklist.forEach(function (c) {
        html += '<li class="' + (c.pertinente ? 'pert' : '') + '">' + escapeHtml(c.text) + '</li>';
      });
      html += '</ul></div>';
    }

    if (res.correctedText && res.correctedText.trim() && res.correctedText.trim() !== (document.getElementById('input').value || '').trim()) {
      html += '<div class="section"><h3>Versione corretta suggerita</h3><pre style="white-space:pre-wrap;background:#f9fafb;padding:10px;border-radius:8px;border:1px solid var(--border);">' + escapeHtml(res.correctedText) + '</pre></div>';
    }

    box.innerHTML = html;
  }

  $('btnCheck').addEventListener('click', function () {
    const text = $('input').value;
    if (!text.trim()) {
      $('result').innerHTML = '<p class="muted">Inserisci almeno un passaggio.</p>';
      return;
    }
    try {
      const res = Engine.check(text);
      render(res);
    } catch (e) {
      $('result').innerHTML = '<div class="issue-box"><div class="title">Errore interno</div><div>' + escapeHtml(e && e.message ? e.message : e) + '</div></div>';
    }
  });
})();
