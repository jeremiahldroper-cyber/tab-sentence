// Keep the existing storage keys so installed users retain their work.
const KEYS = {
  input: "@tabsentence_input",
  tuningKey: "@tabsentence_tuning_key",
  savedTabs: "@tabsentence_saved",
  darkOverride: "@tabsentence_darkmode",
  wrapAt: "@tabsentence_wrap",
};

async function readSavedState(storage) {
  const names = Object.keys(KEYS);
  const values = await Promise.all(names.map(name => storage.getItem(KEYS[name])));
  const result = {};
  names.forEach((name, i) => {
    const raw = values[i];
    if (raw == null) return;
    result[name] = name === "input" || name === "tuningKey" ? raw : JSON.parse(raw);
  });
  if ("savedTabs" in result && (!Array.isArray(result.savedTabs) ||
      result.savedTabs.some(tab => !tab || typeof tab.id !== "string" ||
        typeof tab.input !== "string" || typeof tab.name !== "string"))) {
    throw new Error("Saved tab data could not be read safely.");
  }
  if ("darkOverride" in result && result.darkOverride !== null &&
      typeof result.darkOverride !== "boolean") throw new Error("Invalid display preference.");
  if ("wrapAt" in result && (!Number.isInteger(result.wrapAt) || result.wrapAt < 0))
    throw new Error("Invalid wrap preference.");
  return result;
}

async function writeSavedState(storage, ready, name, value) {
  if (!ready) return false;
  const raw = name === "input" || name === "tuningKey" ? value : JSON.stringify(value);
  await storage.setItem(KEYS[name], raw);
  return true;
}

module.exports = { KEYS, readSavedState, writeSavedState };
