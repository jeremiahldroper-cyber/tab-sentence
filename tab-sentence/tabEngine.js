// Pure, platform-independent Tab Sentence parser. No React Native or device APIs.
const PRESETS = {
  "Standard Guitar": { strings: ["e4", "B3", "G3", "D3", "A2", "E2"] },
  "Drop D": { strings: ["e4", "B3", "G3", "D3", "A2", "D2"] },
  "Open G": { strings: ["D4", "B3", "G3", "D3", "G2", "D2"] },
  DADGAD: { strings: ["D4", "A3", "G3", "D3", "A2", "D2"] },
  Bass: { strings: ["G2", "D2", "A1", "E1"] },
  "5-String Bass": { strings: ["G2", "D2", "A1", "E1", "B0"] },
  Ukulele: { strings: ["A4", "E4", "C4", "g4"] },
  "Baritone Ukulele": { strings: ["e4", "B3", "G3", "D3"] },
};

function getDifferentiatedLabels(strings) {
  const groups = new Map();
  strings.forEach(key => {
    const match = /^([A-Ga-g])(\d+)$/.exec(key);
    const name = match ? match[1] : key;
    const octave = match ? Number(match[2]) : 0;
    const group = groups.get(name.toLowerCase()) || [];
    group.push({ key, name, octave });
    groups.set(name.toLowerCase(), group);
  });
  const labels = {};
  for (const group of groups.values()) {
    group.sort((a, b) => b.octave - a.octave);
    group.forEach((item, i) => {
      labels[item.key] = group.length === 1 ? item.name :
        group.length === 2 ? (i === 0 ? item.name.toLowerCase() : item.name.toUpperCase()) :
        String(item.octave) + item.name.toLowerCase();
    });
  }
  return labels;
}

const PREFIX = new Set(["h", "p", "/", "\\"]);
const SUFFIX = new Set(["~", "^", "b"]);
const normalise = text => text.replace(/—/g, "--").replace(/[–−]/g, "-");

function parseEvents(input, strings, labels, warn = () => {}) {
  const entries = strings.map(string => ({ string, label: labels[string] || string[0] }))
    .sort((a, b) => b.label.length - a.label.length);
  const events = [];
  let i = 0;
  let currentString = null;
  let pendingPrefix = "";
  let pendingSuffix = "";
  let previousNote = null;
  let bendTarget = false;

  function matchLabel(source, pos) {
    const exact = entries.find(e => source.startsWith(e.label, pos));
    if (exact) return exact;
    return entries.find(e => source.slice(pos, pos + e.label.length).toLowerCase() === e.label.toLowerCase());
  }
  function readFret(source, pos) {
    if (source[pos] === "x") return { fret: "x", end: pos + 1 };
    let end = pos;
    while (end < source.length && /[0-9]/.test(source[end])) {
      // Octave-prefixed labels (4d, 3d, etc.) must not be swallowed as fret digits.
      if (end > pos && entries.some(e => /^\d/.test(e.label) &&
        source.slice(end, end + e.label.length).toLowerCase() === e.label.toLowerCase())) break;
      end++;
    }
    return { fret: source.slice(pos, end), end };
  }
  function addNote(string, fret, prefix = "") {
    const event = { type: "note", string, fret, prefix, suffix: pendingSuffix };
    pendingSuffix = "";
    pendingPrefix = "";
    events.push(event);
    previousNote = event;
    currentString = string;
    bendTarget = false;
  }
  function addGap(count) {
    if (count > 0) events.push({ type: "gap", count });
    previousNote = null;
    bendTarget = false;
  }
  function clearPending() {
    if (pendingPrefix || pendingSuffix) warn("Technique has no target note.");
    pendingPrefix = "";
    pendingSuffix = "";
    bendTarget = false;
  }

  function readChord(body) {
    const notes = [];
    const seen = new Set();
    let pos = 0;
    while (pos < body.length) {
      if (/\s/.test(body[pos])) { pos++; continue; }
      const m = matchLabel(body, pos);
      if (!m) {
        warn("Unrecognised chord notation: " + body[pos]);
        pos++;
        continue;
      }
      pos += m.label.length;
      const { fret, end } = readFret(body, pos);
      pos = end;
      if (!fret) {
        warn("Chord string " + m.label + " has no fret.");
        continue;
      }
      let suffix = "";
      while (pos < body.length && SUFFIX.has(body[pos]) &&
        !(body[pos] === "b" && entries.some(e => e.label === "b"))) suffix += body[pos++];
      if (seen.has(m.string)) {
        warn("A chord cannot contain two frets on " + m.label + ".");
        continue;
      }
      seen.add(m.string);
      notes.push({ string: m.string, fret, suffix });
    }
    return notes;
  }

  while (i < input.length) {
    const ch = input[i];
    if (/\s/.test(ch)) {
      // A space after a technique is allowed: E3/ G5 still shows /5.
      if (!pendingPrefix && !pendingSuffix && !bendTarget) addGap(1);
      i++;
      continue;
    }
    if (ch === "-") {
      clearPending();
      let j = i + 1;
      while (input[j] === "-") j++;
      addGap(j - i + 1);
      i = j;
      continue;
    }
    if (ch === "(") {
      const end = input.indexOf(")", i + 1);
      const notes = readChord(input.slice(i + 1, end === -1 ? input.length : end));
      i = end === -1 ? input.length : end + 1;
      if (notes.length) {
        events.push({ type: "chord", notes, prefix: pendingPrefix, suffix: pendingSuffix });
        pendingPrefix = "";
        pendingSuffix = "";
      } else clearPending();
      // A chord has no unique string for a subsequent abbreviated fret.
      currentString = null;
      previousNote = null;
      bendTarget = false;
      continue;
    }
    if (PREFIX.has(ch)) {
      pendingPrefix += ch;
      bendTarget = false;
      i++;
      continue;
    }
    const exactLowerB = ch === "b" && entries.some(e => e.label === "b");
    if (SUFFIX.has(ch) && !exactLowerB &&
      (ch !== "b" || previousNote || events[events.length - 1]?.type === "chord" || matchLabel(input, i + 1))) {
      if (previousNote && !pendingPrefix) {
        previousNote.suffix += ch;
        bendTarget = ch === "b" || ch === "^";
      } else if (!pendingPrefix && events[events.length - 1]?.type === "chord") {
        // A chord does not identify a unique previous string. Put the
        // technique after the intended note inside the chord instead.
        warn("Place " + ch + " after the intended string/fret inside the chord.");
      } else {
        // A leading ~ or ^ is supported for backwards compatibility.
        pendingSuffix += ch;
      }
      i++;
      continue;
    }
    const match = matchLabel(input, i);
    if (match) {
      const { fret, end } = readFret(input, i + match.label.length);
      i = end;
      if (fret) addNote(match.string, fret, pendingPrefix);
      else {
        // Let the user finish an incomplete final token without a warning.
        if (i < input.length) warn("String " + match.label + " has no fret.");
        currentString = null;
        previousNote = null;
        clearPending();
      }
      continue;
    }
    if (/\d/.test(ch) || ch === "x") {
      const { fret, end } = readFret(input, i);
      i = end;
      if (currentString && (pendingPrefix || bendTarget)) {
        addNote(currentString, fret, pendingPrefix);
      } else if (ch === "x" && previousNote) {
        previousNote.suffix += "x";
      } else {
        warn("Fret " + fret + " needs a string or a technique.");
        clearPending();
        previousNote = null;
      }
      continue;
    }
    // Consume the entire unavailable string/fret, not just its letter.
    if (/[A-Ga-g]/.test(ch)) {
      const { fret, end } = readFret(input, i + 1);
      i = end;
      warn("String " + ch + " is not in this tuning" + (fret ? " (" + ch + fret + ")" : "") + ".");
      currentString = null;
    } else {
      warn("Unrecognised notation: " + ch);
      i++;
    }
    clearPending();
    previousNote = null;
  }
  return events;
}

// Each group is indivisible when wrapping: a fret and its own technique
// columns stay together, as does a chord. Dashes fill every unused row.
function renderGroups(events, strings) {
  const groups = [];
  let lastMusical = false;
  let lastSuffix = false;
  const blanks = width => strings.map(() => "-".repeat(width));
  function column(writes) {
    const values = strings.map(s => writes[s] || "");
    const width = Math.max(1, ...values.map(v => v.length));
    return values.map(v => v.padEnd(width, "-"));
  }
  function append(rows, extra) { return rows.map((s, i) => s + extra[i]); }
  for (const event of events) {
    if (event.type === "gap") {
      groups.push({ gap: true, width: event.count });
      lastMusical = false;
      lastSuffix = false;
      continue;
    }
    const notes = event.type === "note" ? [event] : event.notes;
    if (!notes.length) continue;
    if (lastMusical && !lastSuffix && !event.prefix) groups.push({ gap: true, width: 1 });
    let rows = strings.map(() => "");
    // A leading technique on a chord applies to the first listed chord note.
    for (const sym of event.prefix || "") rows = append(rows, column({ [notes[0].string]: sym }));
    rows = append(rows, column(Object.fromEntries(notes.map(n => [n.string, n.fret]))));
    const suffixes = notes.map((n, i) => (n.suffix || "") +
      (event.type === "chord" && i === 0 ? (event.suffix || "") : ""));
    const width = Math.max(0, ...suffixes.map(s => s.length));
    for (let i = 0; i < width; i++) {
      rows = append(rows, column(Object.fromEntries(notes.map((n, j) => [n.string, suffixes[j][i] || ""]))));
    }
    groups.push({ rows, width: rows[0].length });
    lastMusical = true;
    lastSuffix = width > 0;
  }
  // Keep final padding with the last musical group where possible, rather
  // than producing an extra block consisting solely of the padding.
  const end = groups[groups.length - 1];
  if (end && !end.gap) {
    end.rows = append(end.rows, blanks(3));
    end.width += 3;
  } else if (end) end.width += 3;
  else groups.push({ gap: true, width: 3 });
  return groups;
}

function buildTab(text, strings, labels = getDifferentiatedLabels(strings), wrapAt = 0) {
  if (typeof text !== "string" || !text.trim() || !strings.length) return { lines: [], warnings: [] };
  const warnings = [];
  const lines = [];
  const parts = normalise(text).split(/\r?\n/).filter(p => p.trim());
  const labelWidth = Math.max(...strings.map(s => (labels[s] || s[0]).length));
  const prefixes = strings.map(s => (labels[s] || s[0]).padEnd(labelWidth) + "|");
  const limit = Number.isFinite(wrapAt) && wrapAt > 0 ? Math.max(1, Math.floor(wrapAt)) : Infinity;

  parts.forEach((part, partIndex) => {
    const events = parseEvents(part, strings, labels, message => warnings.push("Line " + (partIndex + 1) + ": " + message));
    const groups = renderGroups(events, strings);
    let rows = strings.map(() => "");
    let width = 0;
    function flush() {
      lines.push(...rows.map((row, i) => prefixes[i] + row), "");
      rows = strings.map(() => "");
      width = 0;
    }
    for (const group of groups) {
      if (group.gap) {
        let remaining = group.width;
        while (remaining) {
          if (width >= limit) flush();
          const size = Math.min(remaining, limit - width);
          rows = rows.map(row => row + "-".repeat(size));
          width += size;
          remaining -= size;
        }
      } else {
        if (width && width + group.width > limit) flush();
        rows = rows.map((row, i) => row + group.rows[i]);
        width += group.width;
      }
    }
    if (width) flush();
  });
  if (lines[lines.length - 1] === "") lines.pop();
  return { lines, warnings: [...new Set(warnings)] };
}

function buildTabLines(text, strings, labels, wrapAt) {
  return buildTab(text, strings, labels, wrapAt).lines;
}

module.exports = { PRESETS, getDifferentiatedLabels, parseEvents, buildTab, buildTabLines };
