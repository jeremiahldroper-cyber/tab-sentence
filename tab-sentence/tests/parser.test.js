const { test } = require("node:test");
const assert = require("node:assert/strict");
const { PRESETS, buildTab, getDifferentiatedLabels } = require("../tabEngine");

const guitar = PRESETS["Standard Guitar"].strings;
const tab = (input, strings = guitar, width = 0) => buildTab(input, strings, getDifferentiatedLabels(strings), width);
const row = (lines, label) => lines.find(l => l.startsWith(label + "|")).split("|")[1];

test("standard tuning retains conventional tab order", () => {
  assert.deepEqual(tab("E2").lines.map(l => l.split("|")[0]), ["e", "B", "G", "D", "A", "E"]);
});
test("sequential notes are not chords", () => {
  assert.deepEqual(tab("G2B3e2").lines, [
    "e|----2---", "B|--3-----", "G|2-------", "D|--------", "A|--------", "E|--------"
  ]);
});
test("parentheses alone create simultaneous notes", () => {
  assert.deepEqual(tab("(G2B3e2)G5").lines, [
    "e|2-----", "B|3-----", "G|2-5---", "D|------", "A|------", "E|------"
  ]);
});
test("consecutive notes on one string cannot become a multi-digit fret", () => {
  assert.equal(row(tab("E2E3").lines, "E"), "2-3---");
});
test("space equals one separator", () => assert.equal(row(tab("E2 E3").lines, "E"), "2-3---"));
test("typed dash run expands by one", () => assert.equal(row(tab("E2---E3").lines, "E"), "2----3---"));
test("iPad em dash represents two typed dashes", () => assert.deepEqual(tab("E2—E3"), tab("E2--E3")));
test("en dash normalises to one typed dash", () => assert.deepEqual(tab("E2–E3"), tab("E2-E3")));
test("same string compound shorthand", () => assert.equal(row(tab("G2h4p2/5").lines, "G"), "2h4p2/5---"));
test("full string shorthand equivalent", () => assert.deepEqual(tab("G2hG4pG2/G5"), tab("G2h4p2/5")));
test("slide down shorthand", () => assert.equal(row(tab("G5\\2").lines, "G"), "5\\2---"));
test("cross-string hammer-on produces separate symbol column", () => {
  assert.deepEqual(tab("E4hA5").lines, ["e|------","B|------","G|------","D|------","A|-h5---","E|4-----"]);
});
test("cross-string techniques tolerate a space before target", () => {
  assert.deepEqual(tab("E3hA4pD7/ G5").lines, [
    "e|----------","B|----------","G|-----/5---","D|---p7-----","A|-h4-------","E|3---------"
  ]);
});
test("hammer pull-off followed by notes on any string", () => {
  for (const label of ["A", "D", "E"]) {
    const { lines } = tab("E1h2p1" + label + "3");
    assert.equal(row(lines, label)[6], "3");
  }
});
test("suffix vibrato belongs to previous note, not following string", () => {
  const lines = tab("E2~A3").lines;
  assert.equal(row(lines, "E"), "2~----");
  assert.equal(row(lines, "A"), "--3---");
});
test("legacy leading vibrato displays after note", () => assert.equal(row(tab("~E4").lines, "E"), "4~---"));
test("b bend belongs to previous string", () => assert.equal(row(tab("E2bA3").lines, "E"), "2b----"));
test("b and ^ may be followed by bend target fret", () => {
  assert.equal(row(tab("E2b4").lines, "E"), "2b4---");
  assert.equal(row(tab("E2^4").lines, "E"), "2^4---");
});
test("B string remains available", () => assert.equal(row(tab("E2B4").lines, "B"), "--4---"));
test("a lowercase b string takes precedence in a duplicate-B tuning", () => {
  const strings = ["b4", "B2", "E2"];
  assert.equal(row(tab("E2b4", strings).lines, "b"), "--4---");
  assert.equal(row(tab("E2^4", strings).lines, "E"), "2^4---");
});
test("multi-digit fret columns align with later notes", () => {
  const lines = tab("E12A3").lines;
  assert.equal(row(lines, "A"), "---3---");
  assert.equal(new Set(lines.map(l => l.length)).size, 1);
});
test("chord multi-digit fret columns align", () => {
  const lines = tab("(E12A3)G5").lines;
  assert.equal(row(lines, "E"), "12-----");
  assert.equal(row(lines, "A"), "3------");
  assert.equal(row(lines, "G"), "---5---");
});
test("muted string and muted chord notes", () => {
  assert.equal(row(tab("Ax").lines, "A"), "x---");
  assert.equal(row(tab("(ExAxD0)").lines, "E"), "x---");
});
test("multiline input has independently aligned blocks", () => {
  const lines = tab("E12h13\nG2B3e2").lines;
  assert.equal(lines.length, 13);
  assert.equal(lines[6], "");
  assert.equal(new Set(lines.slice(0, 6).map(l => l.length)).size, 1);
  assert.equal(new Set(lines.slice(7).map(l => l.length)).size, 1);
});
test("Drop D high and low independently addressed", () => {
  const strings = PRESETS["Drop D"].strings;
  const lines = tab("d3D2", strings).lines;
  assert.equal(row(lines, "d"), "3-----");
  assert.equal(row(lines, "D"), "--2---");
  assert.equal(lines[3][0], "d");
});
test("Open G numeric labels remain separate from fret digits", () => {
  const lines = tab("4d33d22d1", PRESETS["Open G"].strings).lines;
  assert.equal(row(lines, "4d"), "3-------");
  assert.equal(row(lines, "3d"), "--2-----");
  assert.equal(row(lines, "2d"), "----1---");
});
test("Open G numeric labels work after compound fret", () => {
  const lines = tab("4d3h53d2", PRESETS["Open G"].strings).lines;
  assert.equal(row(lines, "4d"), "3h5-----");
  assert.equal(row(lines, "3d"), "----2---");
});
test("ukulele and baritone octave/label corrections", () => {
  assert.deepEqual(PRESETS.Ukulele.strings, ["A4","E4","C4","g4"]);
  assert.deepEqual(PRESETS["Baritone Ukulele"].strings, ["e4","B3","G3","D3"]);
});
for (const [name, {strings}] of Object.entries(PRESETS)) {
  test(name + " - all strings available and aligned", () => {
    const labels = getDifferentiatedLabels(strings);
    const {lines, warnings} = tab(strings.map(s => labels[s] + "1").join(""), strings);
    assert.equal(lines.length, strings.length);
    assert.equal(new Set(lines.map(l => l.length)).size, 1);
    assert.equal(warnings.length, 0);
    assert.ok(lines.every(l => l.includes("1")));
  });
}
test("40-character wrap measures actual body text, not event count", () => {
  const lines = tab("E12".repeat(40), guitar, 40).lines;
  assert.ok(lines.filter(Boolean).every(l => l.split("|")[1].length <= 40));
  const frets = lines.filter(l => l.startsWith("E|")).join("").match(/12/g);
  assert.equal(frets.length, 40);
});
test("wrap never splits technique from associated fret", () => {
  const lines = tab("E5".repeat(19) + "E12h13", guitar, 40).lines;
  const low = lines.filter(l => l.startsWith("E|"));
  assert.ok(low.some(l => l.includes("h13")));
  assert.ok(low.every(l => l.length <= 42));
});
test("wrap does not create a final padding-only block", () => {
  const lines = tab("E5".repeat(21), guitar, 40).lines;
  assert.ok(lines.filter(l => l.startsWith("E|")).every(l => /[0-9]/.test(l)));
});
test("oversized indivisible group followed by a gap cannot hang", () => {
  const {lines} = tab("E123456789-A2", guitar, 5);
  assert.ok(lines.length);
});
test("unknown string clears pending technique, does not move it onto another string", () => {
  const {lines, warnings} = tab("E1hB2D3", PRESETS.Bass.strings);
  assert.ok(warnings.some(w => w.includes("B")));
  assert.ok(!lines.join("").includes("h"));
  assert.ok(lines.find(l => l.startsWith("D|")).includes("3"));
});
test("chord prefix stays with first listed string", () => {
  const lines = tab("E2h(G2B3e2)").lines;
  assert.equal(row(lines, "G"), "-h2---");
});
test("same string twice in a chord warns and retains first", () => {
  const {lines,warnings} = tab("(G2G5)");
  assert.equal(row(lines, "G"), "2---");
  assert.ok(warnings.length);
});
test("empty/partial inputs never crash", () => {
  for (const input of ["","(","(G","E","h","E2h",")","b","4","(G2B3e2", "E2zA4"]) {
    assert.doesNotThrow(() => tab(input));
  }
});
test("original complex example has aligned columns and expected techniques", () => {
  const result = tab("(G2B3e2)G2/G5----E1A2-D3A2~--E1h2p1-Ax");
  assert.equal(result.warnings.length, 0);
  assert.equal(new Set(result.lines.map(l => l.length)).size, 1);
  assert.match(row(result.lines, "E"), /1h2p1/);
  assert.match(row(result.lines, "G"), /2-2\/5/);
  assert.match(row(result.lines, "A"), /2~/);
});
test("suffix after a chord with no unique string warns rather than moving to next note", () => {
  const {lines,warnings} = tab("(G2B3e2)~A3");
  assert.ok(warnings.length);
  assert.ok(!row(lines,"A").includes("~"));
});
