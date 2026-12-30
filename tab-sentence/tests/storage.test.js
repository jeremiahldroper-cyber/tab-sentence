const { test } = require("node:test");
const assert = require("node:assert/strict");
const { KEYS, readSavedState, writeSavedState } = require("../storage");
const entries = [{ id: "1", name: "My original tab", input: "E1h2", tuningKey: "Standard Guitar", wrapAt: 40 }];
function mockStorage(initial = {}) {
  const data = new Map(Object.entries(initial));
  const writes = [];
  return {
    data, writes,
    getItem: async key => data.get(key) ?? null,
    setItem: async (key, value) => { writes.push([key,value]); data.set(key,value); }
  };
}
test("default state cannot overwrite existing library during startup", async () => {
  const store = mockStorage({[KEYS.savedTabs]: JSON.stringify(entries)});
  assert.equal(await writeSavedState(store, false, "savedTabs", []), false);
  assert.equal(store.writes.length, 0);
  assert.deepEqual((await readSavedState(store)).savedTabs, entries);
});
test("existing storage keys are kept and preferences restore", async () => {
  const store = mockStorage({[KEYS.input]:"E2", [KEYS.savedTabs]:JSON.stringify(entries),
    [KEYS.tuningKey]:"Drop D", [KEYS.darkOverride]:"false", [KEYS.wrapAt]:"0"});
  assert.deepEqual(await readSavedState(store), {input:"E2", savedTabs:entries, tuningKey:"Drop D",darkOverride:false,wrapAt:0});
});
test("loaded library permits subsequent writes", async () => {
  const store = mockStorage();
  await readSavedState(store);
  assert.equal(await writeSavedState(store,true,"savedTabs",entries),true);
  assert.deepEqual((await readSavedState(store)).savedTabs,entries);
});
test("invalid saved data fails rather than being silently overwritten", async () => {
  const store = mockStorage({[KEYS.savedTabs]:"{bad JSON"});
  await assert.rejects(readSavedState(store));
  assert.equal(await writeSavedState(store,false,"savedTabs",[]),false);
  assert.equal(store.data.get(KEYS.savedTabs),"{bad JSON");
});
test("read failure rejects without writing defaults",async()=>{
  const store=mockStorage();
  store.getItem=async()=>{throw new Error("storage unavailable")};
  await assert.rejects(readSavedState(store));
  assert.equal(store.writes.length,0);
});
