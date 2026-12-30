// App.js — Tab Sentence v2
// Full rebuild: button-based input, bottom nav, improved preview, web-compatible

import React, { useState, useEffect, useRef, useMemo, useCallback } from "react";
import {
  View,
  Text,
  TextInput,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  Modal,
  Alert,
  Share,
  Linking,
  Platform,
  useColorScheme,
  useWindowDimensions,
  Image,
} from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import * as Clipboard from "expo-clipboard";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { PRESETS, getDifferentiatedLabels, buildTab } from "./tabEngine";
import { readSavedState, writeSavedState } from "./storage";

// ─────────────────────────────────────────────────────────────────────────────
// Constants
// ─────────────────────────────────────────────────────────────────────────────

const MONO = Platform.select({ android: "monospace", ios: "Courier New", default: "monospace" });
const BMAC_URL = "https://buymeacoffee.com/Bullfrog";

const PRESET_KEYS = Object.keys(PRESETS);

const STYLE_SYMBOLS = [
  { label: "(",   token: "(",   desc: "Chord open",                    suffix: false },
  { label: ")",   token: ")",   desc: "Chord close",                   suffix: false },
  { label: "-",   token: "-",   desc: "Blank beat / space",            suffix: false },
  { label: "/",   token: "/",   desc: "Slide Up",                      suffix: false },
  { label: "\\",  token: "\\",  desc: "Slide Down",                    suffix: false },
  { label: "h",   token: "h",   desc: "Hammer-on",                     suffix: false },
  { label: "p",   token: "p",   desc: "Pull-off",                      suffix: false },
  { label: "~",   token: "~",   desc: "Vibrato",                       suffix: true  },
  { label: "x",   token: "x",   desc: "Mute",                          suffix: true  },
  { label: "^",   token: "^",   desc: "Bend",                          suffix: true  },
];
const SUFFIX_SYMBOLS = ["~", "^"];
const MUTE_SYMBOL = "x";

const FRETS = ["0","1","2","3","4","5","6","7","8","9","10","11","12"];

const WRAP_OPTIONS = [
  { label: "No Limit", value: 0 },
  { label: "40 chars",  value: 40 },
  { label: "60 chars",  value: 60 },
  { label: "80 chars",  value: 80 },
];

// ─────────────────────────────────────────────────────────────────────────────
// Theme
// ─────────────────────────────────────────────────────────────────────────────

function makeTheme(dark) {
  if (dark) return {
    dark: true,
    bg:           "#1c1710",
    bgCard:       "#2e2619",
    bgInput:      "#2a2318",
    bgModal:      "#1c1710",
    border:       "#3d3426",
    borderAccent: "#c8922a",
    text:         "#f0e6d0",
    textSecond:   "#a8916e",
    textHint:     "#5c4e38",
    amber:        "#c8922a",
    amberDark:    "#9e7020",
    amberText:    "#1c1710",
    green:        "#2e6644",
    greenLight:   "#4a9e6a",
    greenText:    "#f0e6d0",
    red:          "#8b3a3a",
    tabBg:        "#140D07",
    tabBorder:    "#2E2217",
    tabText:      "#9acd9a",
    navBg:        "#231e14",
    navActive:    "#c8922a",
    navInactive:  "#5c4e38",
    btnPending:   "#4a3e31",
  };
  return {
    dark: false,
    bg:           "#faf6ee",
    bgCard:       "#f0e8d8",
    bgInput:      "#ffffff",
    bgModal:      "#faf6ee",
    border:       "#d4c4a8",
    borderAccent: "#b07d2a",
    text:         "#2a1f0e",
    textSecond:   "#7a5c38",
    textHint:     "#b09878",
    amber:        "#b07d2a",
    amberDark:    "#8a6020",
    amberText:    "#ffffff",
    green:        "#2d5c3a",
    greenLight:   "#3d8a55",
    greenText:    "#ffffff",
    red:          "#8b3a3a",
    tabBg:        "#f5edd8",
    tabBorder:    "#e9dec4",
    tabText:      "#2a4a2a",
    navBg:        "#f0e8d8",
    navActive:    "#b07d2a",
    navInactive:  "#b09878",
    btnPending:   "#e0d0b0",
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// Glossary data
// ─────────────────────────────────────────────────────────────────────────────

const GLOSSARY = [
  { sym: "E5",     desc: "Play string E on fret 5. Type the string label then the fret number." },
  { sym: "()",     desc: "Chord — wrap notes played together. e.g. (G2B3e2) strums all three strings simultaneously." },
  { sym: "-",      desc: "A space or adjacent plain notes adds one dash. A typed dash run adds one extra dash." },
  { sym: "/",      desc: "Slide Up — shift to a higher pitch. e.g. G2/5" },
  { sym: "\\",     desc: "Slide Down — shift to a lower pitch. e.g. G5\\2" },
  { sym: "h",      desc: "Hammer-on — fret note with a tap-down motion. e.g. E1h2" },
  { sym: "p",      desc: "Pull-off — fret note by pulling the finger away. e.g. E2p1" },
  { sym: "~",      desc: "Vibrato — shake string for pitch variation. Always displays after fret. e.g. E4~ or ~E4 both display as 4~" },
  { sym: "x",      desc: "Dead note — muted string, no fret needed. e.g. Ex displays as x on E string." },
  { sym: "^ / b",  desc: "Bend — attaches after the fret. E2b4 displays 2b4. Use ^ when b is a tuning string label." },
  { sym: "4d",    desc: "In tunings with three matching note names, the octave identifies the string (e.g. 4d3 means fret 3 on D4)." },
  { sym: "Prefix", desc: "Style symbols before a note apply to that note. e.g. hE2 = hammer onto E fret 2. The - clears any pending state." },
];

// ─────────────────────────────────────────────────────────────────────────────
// Main App
// ─────────────────────────────────────────────────────────────────────────────

// Web only. Set these public build variables only after site approval,
// privacy/consent setup and disabling Auto ads. No ad requests in preview.
function StudioBanner({ position }) {
  const { width } = useWindowDimensions();
  const wide = width >= 900;
  const mobile = !wide && position === "bottom";
  const key = mobile ? "mobile" : position;
  const size = mobile ? { width: 320, height: 50 } : { width: 728, height: 90 };
  const preview = new URLSearchParams(window.location.search).get("banners") === "preview";
  const client = process.env.EXPO_PUBLIC_ADSENSE_CLIENT;
  const slot = {
    top: process.env.EXPO_PUBLIC_ADSENSE_TOP,
    bottom: process.env.EXPO_PUBLIC_ADSENSE_BOTTOM,
    mobile: process.env.EXPO_PUBLIC_ADSENSE_MOBILE,
  }[key];
  const live = window.location.protocol === "https:" &&
    window.location.hostname === process.env.EXPO_PUBLIC_ADSENSE_HOST &&
    /^ca-pub-[0-9]{16}$/.test(client) && /^[0-9]+$/.test(slot);
  if ((!wide && !mobile) || width < size.width + 24 || (!preview && !live)) return null;
  return (
    <View testID={"banner-" + key} style={{ alignSelf: "center", marginVertical: 32, ...size }}>
      {preview ? (
        <View style={{ flex: 1, justifyContent: "center", alignItems: "center",
          backgroundColor: "#f6eddc", borderColor: "#a88557", borderWidth: 1, borderRadius: 6 }}>
          <Text style={{ color: "#553d23", fontSize: 13 }}>
            Banner preview · {size.width} × {size.height}
          </Text>
        </View>
      ) : <DisplayAd key={key} client={client} slot={slot} size={size} />}
    </View>
  );
}

function DisplayAd({ client, slot, size }) {
  const node = useRef(null);
  useEffect(() => {
    const el = node.current;
    if (!el || el.dataset.requested) return;
    el.dataset.requested = "true";
    if (!document.getElementById("studio-adsense")) {
      const script = document.createElement("script");
      script.id = "studio-adsense";
      script.async = true;
      script.crossOrigin = "anonymous";
      script.src = "https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=" + client;
      document.head.appendChild(script);
    }
    try {
      (window.adsbygoogle = window.adsbygoogle || []).push({});
    } catch {
      // Keep the editor usable if ads are blocked.
    }
  }, [client]);
  return <ins ref={node} className="adsbygoogle" style={{ display: "inline-block", ...size }}
    data-ad-client={client} data-ad-slot={slot} />;
}

export default function App() {
  const insets = useSafeAreaInsets();
  const systemScheme = useColorScheme();
  const [darkOverride, setDarkOverride] = useState(null);
  const isDark = darkOverride !== null ? darkOverride : systemScheme !== "light";
  const T = useMemo(() => makeTheme(isDark), [isDark]);
  const s = useMemo(() => makeStyles(T), [T]);

  // ── State ─────────────────────────────────────────────────────────────────
  const [input, setInput]               = useState("- (E2A2D0G0B0e3)--(ExAxD0G2B3e2)he3-/B5\\3---E2-E3-E5-A3-A5-/E7-E5p3p2");
  const [tuningKey, setTuningKey]       = useState("Standard Guitar");
  const [wrapAt, setWrapAt]             = useState(40);
  const [savedTabs, setSavedTabs]       = useState([]);
  const [copyMsg, setCopyMsg]           = useState("");
  const [storageStatus, setStorageStatus] = useState("loading");
  const [storageWarning, setStorageWarning] = useState("");

  // Input cursor tracking
  const inputRef = useRef(null);
  const [selection, setSelection]       = useState({ start: 0, end: 0 });

// Button input state
const [pendingStyle, setPendingStyle]   = useState("");      // prefix style
const [pendingSuffix, setPendingSuffix] = useState("");      // suffix style (~, ^)
const [pendingMute, setPendingMute]     = useState(false);   // x pending
const [pendingString, setPendingString] = useState(null);    // selected string
const [lastString, setLastString]       = useState(null);    // chain memory
const [chordMode, setChordMode]         = useState(false);
const [chordBuffer, setChordBuffer]     = useState("");

  // Navigation: 0=Studio, 1=Library, 2=Glossary
  const [activeTab, setActiveTab]       = useState(0);

  // Modal states
  const [showSaveModal, setShowSaveModal]       = useState(false);
  const [showTuningModal, setShowTuningModal]   = useState(false);
  const [showWrapModal, setShowWrapModal]       = useState(false);
  const [saveName, setSaveName]                 = useState("");
  const [saveNotes, setSaveNotes]               = useState("");
  const [loadedTabId, setLoadedTabId] = useState(null); // tracks which saved tab is currently open, if any

  // Preview expand
  const [previewExpanded, setPreviewExpanded]   = useState(false);

  // ── Derived ───────────────────────────────────────────────────────────────
  const currentStrings = useMemo(() => PRESETS[tuningKey]?.strings || PRESETS["Standard Guitar"].strings, [tuningKey]);
  const labelsMap = useMemo(() => getDifferentiatedLabels(currentStrings), [currentStrings]);
  const { lines: outputLines, warnings: parseWarnings } = useMemo(() => buildTab(input, currentStrings, labelsMap, wrapAt), [input, currentStrings, labelsMap, wrapAt]);
  const tabText = useMemo(() => outputLines.join("\n"), [outputLines]);

  // Restore saved data before allowing any writes.
  useEffect(() => {
    let cancelled = false;
    readSavedState(AsyncStorage).then(data => {
      if (cancelled) return;
      if (data.input !== undefined) setInput(data.input);
      if (PRESETS[data.tuningKey]) setTuningKey(data.tuningKey);
      if (data.savedTabs !== undefined) setSavedTabs(data.savedTabs);
      if (data.darkOverride !== undefined) setDarkOverride(data.darkOverride);
      if (data.wrapAt !== undefined) setWrapAt(data.wrapAt);
      setStorageStatus("ready");
    }).catch(() => {
      if (cancelled) return;
      setStorageWarning("Saved data could not be loaded. Changes will not be stored until you restart successfully.");
      setStorageStatus("error");
    });
    return () => { cancelled = true; };
  }, []);

  const persist = useCallback((name, value) => {
    writeSavedState(AsyncStorage, storageStatus === "ready", name, value)
      .catch(() => setStorageWarning("Could not save to device storage. Copy important work before closing."));
  }, [storageStatus]);

  useEffect(() => { persist("input", input); }, [input, persist]);
  useEffect(() => { persist("tuningKey", tuningKey); }, [tuningKey, persist]);
  useEffect(() => { persist("savedTabs", savedTabs); }, [savedTabs, persist]);
  useEffect(() => { persist("wrapAt", wrapAt); }, [wrapAt, persist]);
  useEffect(() => { persist("darkOverride", darkOverride); }, [darkOverride, persist]);

  const setDarkMode = useCallback(val => setDarkOverride(val), []);

  const resetButtonInput = useCallback(() => {
    setPendingStyle("");
    setPendingSuffix("");
    setPendingMute(false);
    setPendingString(null);
    setLastString(null);
    setChordMode(false);
    setChordBuffer("");
  }, []);

  // ── Insert token at cursor ─────────────────────────────────────────────────
  const insertToken = useCallback((token) => {
    const start = Math.max(0, Math.min(input.length, selection.start));
    const end = Math.max(start, Math.min(input.length, selection.end));
    const newText = input.substring(0, start) + token + input.substring(end);
    setInput(newText);
    const newPos = start + token.length;
    setSelection({ start: newPos, end: newPos });
  }, [input, selection]);

  // ── Button handlers ───────────────────────────────────────────────────────

  const handleStyleBtn = useCallback((token) => {
  if (chordMode && token !== MUTE_SYMBOL) return; // only mute is allowed inside chord mode

  if (token === "(") {
    setChordMode(true);
    setChordBuffer("");
    setPendingStyle("");
    setPendingSuffix("");
    setPendingMute(false);
    setPendingString(null);
    return;
  }
  if (token === ")") return;

  if (token === "-") {
    setPendingStyle("");
    setPendingSuffix("");
    setPendingMute(false);
    setPendingString(null);
    setLastString(null);
    insertToken("-");
    return;
  }

  if (token === MUTE_SYMBOL) {
  if (chordMode) {
    // In chord mode, mute requires a string already selected
    if (!pendingString) return;
    const label = labelsMap[pendingString] || pendingString[0];
    setChordBuffer(prev => prev + label + "x");
    setPendingString(null);
    return;
  }
  // If string already selected, insert immediately
  if (pendingString) {
    const label = labelsMap[pendingString] || pendingString[0];
    insertToken(label + "x");
    setPendingString(null);
    setPendingStyle("");
    setPendingSuffix("");
    setPendingMute(false);
    setLastString(pendingString);
    return;
  }
  // Otherwise store as pending mute
  setPendingMute(prev => !prev);
  setPendingSuffix("");
  setPendingStyle("");
  return;
}

  if (SUFFIX_SYMBOLS.includes(token)) {
  // If a string is already selected, we still need a fret first — store as pending suffix
  if (pendingString) {
    setPendingSuffix(prev => prev === token ? "" : token);
    return;
  }
  // If no string selected but there's a "last string" to attach to (chaining after a fret was just placed)
  if (lastString) {
    const label = labelsMap[lastString] || lastString[0];
    insertToken(token); // appends suffix directly to the end of the last note already in input
    return;
  }
  // Otherwise store as pending, waiting for string then fret
  setPendingSuffix(prev => prev === token ? "" : token);
  setPendingStyle("");
  setPendingMute(false);
  return;
}

  // Regular prefix style
  setPendingStyle(prev => prev === token ? "" : token);
  setPendingSuffix("");
  setPendingMute(false);
  setPendingString(null);
}, [chordMode, pendingString, lastString, labelsMap, insertToken]);

  const handleStringBtn = useCallback((stringKey) => {
  if (chordMode) {
    setPendingString(stringKey);
    return;
  }

  // Mute — insert immediately on string tap
  if (pendingMute) {
    const label = labelsMap[stringKey] || stringKey[0];
    insertToken(label + "x");
    setPendingMute(false);
    setPendingString(null);
    setLastString(stringKey);
    return;
  }

  if (pendingString === stringKey) {
    setPendingString(null);
  } else {
    setPendingString(stringKey);
  }
}, [chordMode, pendingMute, pendingString, labelsMap, insertToken]);

 const handleChordClose = useCallback(() => {
  if (!chordMode) return;
  const token = "(" + chordBuffer + ")";
  insertToken(token);
  setChordMode(false);
  setChordBuffer("");
  setPendingString(null);
}, [chordMode, chordBuffer, insertToken]);
  
const flashMsg = useCallback((msg) => { setCopyMsg(msg); setTimeout(() => setCopyMsg(""), 2000); }, []);

const handleFretBtn = useCallback((fret) => {
  if (chordMode) {
    if (!pendingString) return;
    const label = labelsMap[pendingString] || pendingString[0];
    setChordBuffer(prev => prev + label + fret);
    setPendingString(null);
    return;
  }

  const activeString = pendingString || lastString;
  if (!activeString) {
    flashMsg("Select a string first");
    return;
  }

  const label = labelsMap[activeString] || activeString[0];

  let token;
  if (pendingSuffix) {
    // Suffix symbols always go after fret
    token = label + fret + pendingSuffix;
  } else {
    // Prefix style goes before fret
    token = pendingStyle + label + fret;
  }

  insertToken(token);
  setPendingStyle("");
  setPendingSuffix("");
  setPendingMute(false);
  setPendingString(null);
  setLastString(activeString);
}, [chordMode, pendingString, lastString, pendingStyle, pendingSuffix, labelsMap, insertToken, flashMsg]);
  
  // ── Clipboard / Share ─────────────────────────────────────────────────────


  const copyToClipboard = useCallback(async () => {
    if (!tabText) return;
    try {
      let copied;
      if (Platform.OS === "web") {
        // Expo's web fallback may report success even when execCommand returns
        // false. Verify the browser result rather than claiming a failed copy.
        try {
          await navigator.clipboard.writeText(tabText);
          copied = true;
        } catch (_) {
          const previousFocus = document.activeElement;
          const field = document.createElement("textarea");
          field.value = tabText;
          field.setAttribute("readonly", "");
          field.style.cssText = "position:fixed;left:0;top:0;opacity:0;pointer-events:none";
          document.body.appendChild(field);
          try {
            field.select();
            copied = document.execCommand("copy") === true;
          } finally {
            field.remove();
            previousFocus?.focus?.({ preventScroll: true });
          }
        }
      } else {
        copied = await Clipboard.setStringAsync(tabText);
      }
      flashMsg(copied ? "✓ Copied!" : "Copy failed");
    }
    catch (_) { flashMsg("Copy failed"); }
  }, [tabText, flashMsg]);

  const shareTab = useCallback(async () => {
    if (!tabText) return;
    try { await Share.share({ message: tabText, title: "Guitar Tab — Tab Sentence" }); }
    catch (e) { if (e.message !== "The user did not share") Alert.alert("Share failed", e.message); }
  }, [tabText]);

  // ── Save / Load ───────────────────────────────────────────────────────────
  const saveCurrentTab = useCallback(() => {
  if (!saveName.trim()) return;
  const entry = {
    id: Date.now().toString(),
    name: saveName.trim(),
    notes: saveNotes.trim(),
    input,
    tuningKey,
    wrapAt,
  };
  setSavedTabs(prev => [entry, ...prev]);
  setLoadedTabId(entry.id); // newly saved tab becomes the "loaded" one
  setSaveName(""); setSaveNotes(""); setShowSaveModal(false);
  flashMsg("✓ Saved!");
}, [saveName, saveNotes, input, tuningKey, wrapAt]);

const updateLoadedTab = useCallback(() => {
  if (!loadedTabId) return;
  setSavedTabs(prev => prev.map(t =>
    t.id === loadedTabId
      ? { ...t, input, tuningKey, wrapAt, notes: saveNotes.trim() || t.notes }
      : t
  ));
  setShowSaveModal(false);
  flashMsg("✓ Updated!");
}, [loadedTabId, input, tuningKey, wrapAt, saveNotes]);

  const loadTab = useCallback((entry) => {
  resetButtonInput();
  setSelection({ start: entry.input.length, end: entry.input.length });
  setInput(entry.input);
  if (PRESETS[entry.tuningKey]) setTuningKey(entry.tuningKey);
  if (entry.wrapAt !== undefined) setWrapAt(entry.wrapAt);
  setLoadedTabId(entry.id);
  setActiveTab(0);
  flashMsg("✓ Loaded!");
}, [resetButtonInput, flashMsg]);

  const deleteTab = useCallback((id) => {
    const remove = () => {
      setSavedTabs(prev => prev.filter(t => t.id !== id));
      setLoadedTabId(current => current === id ? null : current);
    };
    // React Native Web's Alert.alert is a no-op. Use a real confirmation
    // in the browser while keeping the existing Android/iOS dialog.
    if (Platform.OS === "web") {
      if (window.confirm("Remove this saved tab?")) remove();
      return;
    }
    Alert.alert("Delete Tab", "Remove this saved tab?", [
      { text: "Cancel", style: "cancel" },
      { text: "Delete", style: "destructive", onPress: remove },
    ]);
  }, []);

  // ── Render helpers ────────────────────────────────────────────────────────

  const renderHeader = () => (
    <View style={s.header}>
      <View style={s.headerLeft}>
        <Text style={s.headerTitle}> Tab Sentence</Text>
        <Text style={s.headerSub}>by Jeremiah Bullfrog</Text>
      </View>
      <TouchableOpacity onPress={() => setDarkMode(!isDark)} style={s.darkBtn}>
        <Text style={s.darkBtnTxt}>{isDark ? "☀️" : "🌙"}</Text>
      </TouchableOpacity>
    </View>
  );

  // ── Tab Studio ────────────────────────────────────────────────────────────
  const renderStudio = () => (
    <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 12 }} keyboardShouldPersistTaps="handled">

      {Platform.OS === "web" && <StudioBanner position="top" />}
      {/* ── Input card ── */}
      <View style={s.card}>
        <View style={s.cardRow}>
          <Text style={[s.cardLabel, { color: T.amber }]}>Shorthand Input</Text>
          <TouchableOpacity onPress={() => { resetButtonInput(); setInput(""); setSelection({ start: 0, end: 0 }); setLoadedTabId(null); }} style={s.clearBtn}>
  <Text style={s.clearBtnTxt}>✕ Clear</Text>
</TouchableOpacity>
        </View>

        <TextInput
          ref={inputRef}
          testID="tab-input"
          accessibilityLabel="Tab sentence input"
          style={s.inputField}
          value={input}
          onChangeText={text => { resetButtonInput(); setInput(text); }}
          onSelectionChange={e => setSelection(e.nativeEvent.selection)}
          placeholder="e.g. D2G2B3E2 or (E2A2D0G0B0e3)..."
          placeholderTextColor={T.textHint}
          multiline
          autoCapitalize="none"
          autoCorrect={false}
          spellCheck={false}
        />

        {/* ── Style symbol row ── */}
       <Text style={s.rowLabel}>Style:</Text>
<ScrollView horizontal showsHorizontalScrollIndicator={false} style={s.btnRow}>
  {/* Chord open — always first */}
  <TouchableOpacity
    style={[s.chipBtn, chordMode && s.chipBtnActive]}
    onPress={() => handleStyleBtn("(")}
    disabled={chordMode}
  >
    <Text style={[s.chipTxt, chordMode && s.chipTxtActive]}>(</Text>
  </TouchableOpacity>

  {/* Chord close — only active in chord mode */}
  <TouchableOpacity
    style={[s.chipBtn, chordMode && s.chipBtnActive]}
    onPress={handleChordClose}
    disabled={!chordMode}
  >
    <Text style={[s.chipTxt, chordMode && s.chipTxtActive]}>)</Text>
  </TouchableOpacity>

  {/* Other style buttons — only x stays active in chord mode */}
{STYLE_SYMBOLS.filter(s2 => s2.token !== "(" && s2.token !== ")").map(({ label, token }) => {
  const isActive = pendingStyle === token;
  const isMute = token === MUTE_SYMBOL;
  const disabledInChord = chordMode && !isMute;
  return (
    <TouchableOpacity
      key={token + label}
      style={[s.chipBtn, isActive && s.chipBtnActive, disabledInChord && { opacity: 0.3 }]}
      onPress={() => handleStyleBtn(token)}
      disabled={disabledInChord}
    >
      <Text style={[s.chipTxt, isActive && s.chipTxtActive]}>{label}</Text>
    </TouchableOpacity>
  );
})}
</ScrollView>

        {/* ── String row ── */}
        <Text style={s.rowLabel}>Strings:</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={s.btnRow}>
          {[...currentStrings].reverse().map((str) => {
            const lbl = labelsMap[str] || str[0];
            const isActive = pendingString === str;
            return (
              <TouchableOpacity
                key={str}
                style={[s.chipBtn, s.chipBtnString, isActive && s.chipBtnStringActive]}
                onPress={() => handleStringBtn(str)}
              >
                <Text style={[s.chipTxt, isActive && s.chipTxtStringActive]}>{lbl}</Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        {/* ── Fret row ── */}
        <Text style={s.rowLabel}>Frets:</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={s.btnRow}>
          {FRETS.map(fret => (
            <TouchableOpacity
              key={fret}
              style={[s.chipBtn, pendingString && s.chipBtnFretReady]}
              onPress={() => handleFretBtn(fret)}
            >
              <Text style={[s.chipTxt, pendingString && s.chipTxtFretReady]}>{fret}</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>

        {/* Pending indicator */}
      {chordMode ? (
  <View style={s.pendingRow}>
    <Text style={[s.pendingTxt, { color: T.green }]}>
      🎵 Chord mode — building: ({chordBuffer})
      {pendingString
        ? `  → tap fret for "${labelsMap[pendingString] || pendingString}"`
        : "  → tap a string"}
    </Text>
    <TouchableOpacity onPress={() => { setChordMode(false); setChordBuffer(""); setPendingString(null); }}>
      <Text style={{ color: T.red, fontSize: 12, fontWeight: "700" }}>Cancel</Text>
    </TouchableOpacity>
  </View>
) : (pendingStyle || pendingSuffix || pendingMute || pendingString) ? (
  <View style={s.pendingRow}>
    <Text style={[s.pendingTxt, { color: T.amber }]}>
      {pendingStyle  ? `Prefix: "${pendingStyle}"  ` : ""}
      {pendingSuffix ? `Suffix: "${pendingSuffix}"  ` : ""}
      {pendingMute   ? `Mute (x)  ` : ""}
      {pendingString ? `String: "${labelsMap[pendingString] || pendingString}"  ` : ""}
      {pendingMute
        ? "→ tap a string"
        : pendingString
          ? "→ tap a fret"
          : "→ tap a string"}
    </Text>
    <TouchableOpacity onPress={() => {
      setPendingStyle(""); setPendingSuffix("");
      setPendingMute(false); setPendingString(null);
    }}>
      <Text style={{ color: T.red, fontSize: 12, fontWeight: "700" }}>Cancel</Text>
    </TouchableOpacity>
  </View>
) : null}
      </View>

      {/* ── Tab Preview card ── */}
      <View style={s.card}>
        <View style={s.cardRow}>
          <Text style={[s.cardLabel, { color: T.text }]}>👁 Tab Preview</Text>
         <View style={{ flexDirection: "row", gap: 6 }}>
            <TouchableOpacity onPress={() => setPreviewExpanded(e => !e)} style={s.iconActionBtn}>
              <Text style={[s.iconActionTxt, { color: T.textSecond }]}>{previewExpanded ? "⬆" : "⬇"}</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={() => { setSaveName(""); setSaveNotes(""); setShowSaveModal(true); }} style={[s.iconActionBtn, { borderWidth: 1, borderColor: T.border, borderRadius: 6, paddingHorizontal: 8 }]}>
              <Text style={[s.iconActionTxt, { color: T.amber, fontSize: 11, fontWeight: "700" }]}>SAVE</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={copyToClipboard} style={[s.iconActionBtn, { borderWidth: 1, borderColor: T.border, borderRadius: 6, paddingHorizontal: 8 }]}>
              <Text style={[s.iconActionTxt, { color: T.amber, fontSize: 11, fontWeight: "700" }]}>{copyMsg || "COPY"}</Text>
            </TouchableOpacity>
          </View>
        </View>

        <ScrollView
          style={[s.previewBox, previewExpanded && s.previewBoxExpanded]}
          horizontal={false}
          nestedScrollEnabled
        >
          <ScrollView testID="tab-preview-scroll" horizontal showsHorizontalScrollIndicator>
            {outputLines.length === 0 ? (
              <Text style={[s.tabPlaceholder, { color: T.textHint }]}>
                {"Tab preview will appear here.\nEnter notation above to start."}
              </Text>
            ) : (
              <View>
                <Text testID="tab-preview-text" selectable allowFontScaling={false} style={[s.tabLine, { color: T.tabText }]}>{tabText}</Text>
              </View>
            )}
          </ScrollView>
        </ScrollView>
        {parseWarnings.length > 0 && (
          <Text style={[s.settingDetail, { color: T.textSecond, marginTop: 8 }]} accessibilityLiveRegion="polite">
            {parseWarnings.slice(0, 3).join("\n")}
            {parseWarnings.length > 3 ? "\n+" + (parseWarnings.length - 3) + " more" : ""}
          </Text>
        )}
      </View>

      {/* ── Settings card ── */}
      <View style={s.card}>
        {/* Tuning */}
        <Text style={[s.settingLabel, { color: T.amber }]}>Tuning</Text>
        <TouchableOpacity style={s.dropdownBtn} onPress={() => setShowTuningModal(true)}>
          <Text style={[s.dropdownBtnTxt, { color: T.text }]}>{tuningKey}</Text>
          <Text style={[s.dropdownArrow, { color: T.textSecond }]}>▼</Text>
        </TouchableOpacity>
        <Text style={[s.settingDetail, { color: T.textSecond }]}>
          Strings: {currentStrings.map(s2 => labelsMap[s2] || s2[0]).join("  ")}
        </Text>

        <View style={s.divider} />

        {/* Line Wrap */}
        <Text style={[s.settingLabel, { color: T.amber }]}>Line Wrapping</Text>
        <TouchableOpacity style={s.dropdownBtn} onPress={() => setShowWrapModal(true)}>
          <Text style={[s.dropdownBtnTxt, { color: T.text }]}>
            {wrapAt === 0 ? "No Limit" : `${wrapAt} characters`}
          </Text>
          <Text style={[s.dropdownArrow, { color: T.textSecond }]}>▼</Text>
        </TouchableOpacity>
      </View>

      {/* ── Buy Me a Coffee ── */}
      <TouchableOpacity
        style={s.coffeeBtn}
        onPress={() => Linking.openURL(BMAC_URL).catch(() => Alert.alert("Could not open link"))}
      >
        <Text style={s.coffeeTxt}>☕  Love Tab Sentence? Buy me a coffee!</Text>
      </TouchableOpacity>

      {Platform.OS === "web" && <StudioBanner position="bottom" />}
      <View style={{ height: 20 }} />
    </ScrollView>
  );

  // ── My Library ────────────────────────────────────────────────────────────
  const renderLibrary = () => (
    <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 12 }}>
      <Text style={[s.sectionTitle, { color: T.amber }]}>My Saved Guitar Tabs ({savedTabs.length})</Text>

      {savedTabs.length === 0 ? (
        <View style={[s.card, { alignItems: "center", padding: 24 }]}>
          <Text style={{ fontSize: 36 }}>📁</Text>
          <Text style={[s.cardLabel, { color: T.text, marginTop: 10 }]}>No saved tabs yet</Text>
          <Text style={[s.settingDetail, { color: T.textSecond, textAlign: "center", marginTop: 6 }]}>
            Write tab notation in the Studio, then tap 💾 in the preview to save.
          </Text>
        </View>
      ) : (
        savedTabs.map(tab => (
          <View key={tab.id} style={s.card}>
            <View style={s.cardRow}>
              <Text style={[s.cardLabel, { color: T.text, flex: 1 }]}>{tab.name}</Text>
              <TouchableOpacity accessibilityRole="button" accessibilityLabel={`Delete ${tab.name}`} onPress={() => deleteTab(tab.id)}>
                <Text style={{ color: T.red, fontWeight: "700" }}>✕</Text>
              </TouchableOpacity>
            </View>
            <Text style={[s.settingDetail, { color: T.amber, marginBottom: 4 }]}>
              {tab.tuningKey} — wrap: {tab.wrapAt === 0 ? "none" : `${tab.wrapAt}`}
            </Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
              <Text style={[s.tabLine, { color: T.tabText, fontSize: 11 }]} numberOfLines={1}>
                {tab.input}
              </Text>
            </ScrollView>
            {tab.notes ? <Text style={[s.settingDetail, { color: T.textSecond, marginTop: 4 }]}>Notes: {tab.notes}</Text> : null}
            <TouchableOpacity style={[s.loadBtn, { backgroundColor: T.amber }]} onPress={() => loadTab(tab)}>
              <Text style={[s.loadBtnTxt, { color: T.amberText }]}>↑ Load into Studio</Text>
            </TouchableOpacity>
          </View>
        ))
      )}
      <View style={{ height: 20 }} />
    </ScrollView>
  );

  // ── Glossary ──────────────────────────────────────────────────────────────
  const renderGlossary = () => (
    <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 12 }}>
      <View style={[s.card, { backgroundColor: T.green }]}>
        <Text style={[s.cardLabel, { color: T.greenText }]}>How to Write a Tab Sentence</Text>
        <Text style={[s.settingDetail, { color: T.greenText, marginTop: 4 }]}>
          A Tab Sentence is inline shorthand for guitar tablature. Type left to right using string
          names and fret numbers. Use the buttons above the input to build notation without typing.
        </Text>
      </View>

      <View style={s.card}>
        <Text style={[s.cardLabel, { color: T.amber }]}>Notation Guide</Text>
        {GLOSSARY.map(({ sym, desc }) => (
          <View key={sym} style={s.glossaryRow}>
            <View style={[s.glossarySymBox, { backgroundColor: T.btnPending }]}>
              <Text style={[s.glossarySym, { color: T.amber }]}>{sym}</Text>
            </View>
            <Text style={[s.glossaryDesc, { color: T.text }]}>{desc}</Text>
          </View>
        ))}
      </View>

      <View style={s.card}>
        <Text style={[s.cardLabel, { color: T.amber }]}>Monospace Export</Text>
        <Text style={[s.settingDetail, { color: T.text }]}>
          For correct alignment when sharing tabs in forums or messages, always use{" "}
          <Text style={{ fontFamily: MONO, fontWeight: "700" }}>Courier New</Text>{" "}
          — it ensures every character occupies identical width.
        </Text>
      </View>
      <View style={{ height: 20 }} />
    </ScrollView>
  );

  // ── Modals ────────────────────────────────────────────────────────────────

  const renderSaveModal = () => {
  const loadedTab = savedTabs.find(t => t.id === loadedTabId);
  return (
    <Modal visible={showSaveModal} transparent animationType="fade" onRequestClose={() => setShowSaveModal(false)}>
      <View style={s.modalOverlay}>
        <View style={[s.modalBox, { backgroundColor: T.bgModal, borderColor: T.borderAccent }]}>
          <Text style={[s.modalTitle, { color: T.text }]}>
            {loadedTab ? `Update "${loadedTab.name}"?` : "Save Tab to Library"}
          </Text>

          {loadedTab ? (
            <>
              <Text style={[s.settingDetail, { color: T.textSecond, marginTop: 4, marginBottom: 8 }]}>
                This tab was loaded from your library. Update it, or save your changes as a brand new tab.
              </Text>
              <TextInput
                style={[s.inputField, { minHeight: 50 }]}
                value={saveNotes}
                onChangeText={setSaveNotes}
                placeholder="Notes (optional — leave blank to keep existing)"
                placeholderTextColor={T.textHint}
              />
              <View style={[s.cardRow, { marginTop: 12, gap: 8 }]}>
                <TouchableOpacity style={[s.modalBtn, { backgroundColor: T.bgCard, borderWidth: 1, borderColor: T.border, flex: 1 }]}
                  onPress={() => { setShowSaveModal(false); setSaveNotes(""); }}>
                  <Text style={[s.modalBtnTxt, { color: T.textSecond }]}>Cancel</Text>
                </TouchableOpacity>
                <TouchableOpacity style={[s.modalBtn, { backgroundColor: T.amber, flex: 1 }]} onPress={updateLoadedTab}>
                  <Text style={[s.modalBtnTxt, { color: T.amberText }]}>Update</Text>
                </TouchableOpacity>
              </View>
              <TouchableOpacity
                style={[s.modalBtn, { backgroundColor: T.green, marginTop: 8 }]}
                onPress={() => { setSaveName(""); setLoadedTabId(null); }}
              >
                <Text style={[s.modalBtnTxt, { color: T.greenText }]}>Save as New Tab Instead</Text>
              </TouchableOpacity>
            </>
          ) : (
            <>
              <TextInput
                style={[s.inputField, { marginTop: 8 }]}
                value={saveName}
                onChangeText={setSaveName}
                placeholder="Tab title / song name"
                placeholderTextColor={T.textHint}
                autoFocus
              />
              <TextInput
                style={[s.inputField, { marginTop: 8, minHeight: 50 }]}
                value={saveNotes}
                onChangeText={setSaveNotes}
                placeholder="Notes (optional, e.g. played with overdrive)"
                placeholderTextColor={T.textHint}
                multiline
              />
              <View style={[s.cardRow, { marginTop: 12, gap: 8 }]}>
                <TouchableOpacity style={[s.modalBtn, { backgroundColor: T.bgCard, borderWidth: 1, borderColor: T.border, flex: 1 }]}
                  onPress={() => { setShowSaveModal(false); setSaveName(""); setSaveNotes(""); }}>
                  <Text style={[s.modalBtnTxt, { color: T.textSecond }]}>Cancel</Text>
                </TouchableOpacity>
                <TouchableOpacity style={[s.modalBtn, { backgroundColor: T.amber, flex: 1 }]} onPress={saveCurrentTab}>
                  <Text style={[s.modalBtnTxt, { color: T.amberText }]}>Save Tab</Text>
                </TouchableOpacity>
              </View>
            </>
          )}
        </View>
      </View>
    </Modal>
  );
};

  const renderTuningModal = () => (
    <Modal visible={showTuningModal} animationType="slide" onRequestClose={() => setShowTuningModal(false)}>
      <SafeAreaView style={[s.modalFull, { backgroundColor: T.bgModal }]}>
        <Text style={[s.modalTitle, { color: T.text, padding: 16 }]}>Select Tuning</Text>
        <ScrollView>
          {PRESET_KEYS.map(key => (
            <TouchableOpacity
              key={key}
              style={[s.tuningRow, { borderColor: T.border }, key === tuningKey && { backgroundColor: T.btnPending }]}
              onPress={() => { resetButtonInput(); setTuningKey(key); setShowTuningModal(false); }}
            >
              <View style={{ flex: 1 }}>
                <Text style={[s.tuningName, { color: T.text }]}>{key}</Text>
                <Text style={[s.tuningStrings, { color: T.amber }]}>
                  {PRESETS[key].strings.map(str => getDifferentiatedLabels(PRESETS[key].strings)[str] || str[0]).join("  ")}
                </Text>
              </View>
              {key === tuningKey && <Text style={{ color: T.amber, fontSize: 18 }}>✓</Text>}
            </TouchableOpacity>
          ))}
        </ScrollView>
        <TouchableOpacity style={[s.modalBtn, { margin: 16, backgroundColor: T.bgCard, borderWidth: 1, borderColor: T.border }]}
          onPress={() => setShowTuningModal(false)}>
          <Text style={[s.modalBtnTxt, { color: T.textSecond }]}>Close</Text>
        </TouchableOpacity>
      </SafeAreaView>
    </Modal>
  );

  const renderWrapModal = () => (
    <Modal visible={showWrapModal} transparent animationType="fade" onRequestClose={() => setShowWrapModal(false)}>
      <View style={s.modalOverlay}>
        <View style={[s.modalBox, { backgroundColor: T.bgModal, borderColor: T.borderAccent }]}>
          <Text style={[s.modalTitle, { color: T.text }]}>Line Wrapping</Text>
          {WRAP_OPTIONS.map(opt => (
            <TouchableOpacity
              key={opt.value}
              style={[s.wrapOption, { borderColor: T.border }, wrapAt === opt.value && { backgroundColor: T.btnPending, borderColor: T.amber }]}
              onPress={() => { setWrapAt(opt.value); setShowWrapModal(false); }}
            >
              <Text style={[s.wrapOptionTxt, { color: T.text }]}>{opt.label}</Text>
              {wrapAt === opt.value && <Text style={{ color: T.amber }}>✓</Text>}
            </TouchableOpacity>
          ))}
          <TouchableOpacity style={[s.modalBtn, { marginTop: 8, backgroundColor: T.bgCard, borderWidth: 1, borderColor: T.border }]}
            onPress={() => setShowWrapModal(false)}>
            <Text style={[s.modalBtnTxt, { color: T.textSecond }]}>Close</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );

  // ── Bottom Navigation ─────────────────────────────────────────────────────
  const renderNav = () => (
  <View style={[s.navBar, { backgroundColor: T.navBg, borderTopColor: T.border, paddingBottom: insets.bottom || 8 }]}>
    {[
      { icon: "🎸", label: "Tab Studio", idx: 0 },
      { icon: "📚", label: "My Library", idx: 1 },
      { icon: "📖", label: "Glossary",   idx: 2 },
    ].map(({ icon, label, idx }) => (
      <TouchableOpacity key={idx} style={s.navItem} onPress={() => setActiveTab(idx)}>
        <Text style={[s.navIcon, { opacity: activeTab === idx ? 1 : 0.45 }]}>{icon}</Text>
        <Text style={[s.navLabel, { color: activeTab === idx ? T.navActive : T.navInactive, fontWeight: activeTab === idx ? "700" : "400" }]}>
          {label}
        </Text>
      </TouchableOpacity>
    ))}
  </View>
);

  // ── Final render ──────────────────────────────────────────────────────────
  return (
  <SafeAreaView style={[s.safe, { backgroundColor: T.bg }]} edges={["top", "left", "right"]}>
    {renderHeader()}
    <View style={{ flex: 1 }}>
      {storageWarning ? <Text style={[s.settingDetail, { padding: 12, color: T.text }]}>{storageWarning}</Text> : null}
      {storageStatus === "loading" ? (
        <Text style={[s.settingDetail, { padding: 16, color: T.text }]}>Loading saved tabs…</Text>
      ) : (
        <>
          {activeTab === 0 && renderStudio()}
          {activeTab === 1 && renderLibrary()}
          {activeTab === 2 && renderGlossary()}
        </>
      )}
    </View>
    {renderNav()}
    {renderSaveModal()}
    {renderTuningModal()}
    {renderWrapModal()}
  </SafeAreaView>
);
}

// ─────────────────────────────────────────────────────────────────────────────
// Styles
// ─────────────────────────────────────────────────────────────────────────────

function makeStyles(T) {
  return StyleSheet.create({
    safe: { flex: 1 },

    // Header
    header: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
      paddingHorizontal: 14,
      paddingVertical: 10,
      borderBottomWidth: 1,
      borderBottomColor: T.border,
      backgroundColor: T.bgCard,
    },
    headerLeft:  { flex: 1 },
    headerTitle: { fontSize: 20, fontWeight: "800", color: T.text, letterSpacing: 0.3 },
    headerSub:   { fontSize: 10, color: T.textSecond, marginTop: 1, letterSpacing: 0.8 },
    darkBtn:     { padding: 8 },
    darkBtnTxt:  { fontSize: 20 },

    // Cards
    card: {
      borderRadius: 10,
      borderWidth: 1,
      borderColor: T.border,
      backgroundColor: T.bgCard,
      padding: 12,
      marginBottom: 10,
    },
    cardRow: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
      marginBottom: 6,
    },
    cardLabel: { fontSize: 13, fontWeight: "700" },

    // Input
    inputField: {
      minHeight: 64,
      borderWidth: 1,
      borderColor: T.border,
      borderRadius: 8,
      padding: 10,
      fontFamily: MONO,
      fontSize: 12,
      color: T.text,
      backgroundColor: T.bgInput,
      textAlignVertical: "top",
      marginBottom: 8,
    },

    clearBtn:    { padding: 4 },
    clearBtnTxt: { fontSize: 11, color: T.red, fontWeight: "600" },

    // Button rows
    rowLabel: { fontSize: 11, fontWeight: "700", color: T.textSecond, marginBottom: 4, marginTop: 4 },
    btnRow:   { marginBottom: 4 },

    // Chip buttons
    chipBtn: {
      paddingHorizontal: 14,
      paddingVertical: 8,
      borderRadius: 8,
      backgroundColor: T.bgInput,
      borderWidth: 1,
      borderColor: T.border,
      marginRight: 6,
      marginBottom: 4,
    },
    chipBtnActive: {
      backgroundColor: T.amber,
      borderColor: T.amberDark,
    },
    chipTxt:    { fontFamily: MONO, fontSize: 13, fontWeight: "700", color: T.textSecond },
    chipTxtActive: { color: T.amberText },

    chipBtnString: { borderColor: T.green },
    chipBtnStringActive: { backgroundColor: T.green, borderColor: T.green },
    chipTxtStringActive: { color: T.greenText },

    chipBtnFretReady: { borderColor: T.amber, backgroundColor: T.btnPending },
    chipTxtFretReady: { color: T.amber },

    // Pending indicator
    pendingRow: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      backgroundColor: T.btnPending,
      borderRadius: 6,
      padding: 6,
      marginTop: 4,
    },
    pendingTxt: { fontSize: 11, fontWeight: "600" },

    // Preview
    previewBox: {
      backgroundColor: T.tabBg,
      borderRadius: 8,
      borderWidth: 1,
      borderColor: T.tabBorder,
      minHeight: 120,
      maxHeight: 200,
      padding: 8,
    },
    previewBoxExpanded: { maxHeight: 400 },

    tabLine: {
      fontFamily: MONO,
      fontSize: 12,
      lineHeight: 18,
      letterSpacing: 0,
    },
    tabPlaceholder: {
      fontFamily: MONO,
      fontSize: 11,
      padding: 10,
    },

    iconActionBtn:  { paddingHorizontal: 6, paddingVertical: 2 },
    iconActionTxt:  { fontSize: 16, color: T.amber },

    // Settings / dropdowns
    settingLabel:  { fontSize: 12, fontWeight: "700", marginBottom: 4 },
    settingDetail: { fontSize: 11, color: T.textSecond, marginTop: 2 },
    dropdownBtn: {
      flexDirection: "row",
      alignItems: "center",
      backgroundColor: T.bgInput,
      borderRadius: 8,
      borderWidth: 1,
      borderColor: T.border,
      paddingHorizontal: 12,
      paddingVertical: 10,
      marginBottom: 4,
    },
    dropdownBtnTxt: { flex: 1, fontSize: 13, fontWeight: "600" },
    dropdownArrow:  { fontSize: 12 },
    divider: { height: 1, backgroundColor: T.border, marginVertical: 12 },

    // Coffee
    coffeeBtn: {
      borderRadius: 8,
      backgroundColor: T.amber,
      paddingVertical: 12,
      alignItems: "center",
      marginBottom: 8,
    },
    coffeeTxt: { fontWeight: "800", fontSize: 13, color: T.amberText, letterSpacing: 0.5 },

    // Library
    sectionTitle: { fontSize: 15, fontWeight: "700", marginBottom: 10 },
    loadBtn:      { alignSelf: "flex-end", paddingHorizontal: 12, paddingVertical: 6, borderRadius: 6, marginTop: 8 },
    loadBtnTxt:   { fontSize: 12, fontWeight: "700" },

    // Glossary
    glossaryRow:    { flexDirection: "row", alignItems: "flex-start", paddingVertical: 6, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: T.border },
    glossarySymBox: { width: 54, borderRadius: 4, padding: 4, alignItems: "center", marginRight: 10, flexShrink: 0 },
    glossarySym:    { fontFamily: MONO, fontWeight: "700", fontSize: 13 },
    glossaryDesc:   { flex: 1, fontSize: 12, lineHeight: 16 },

    // Modals
    modalOverlay: {
      flex: 1,
      backgroundColor: "rgba(0,0,0,0.65)",
      justifyContent: "center",
      padding: 20,
    },
    modalBox: {
      borderRadius: 12,
      padding: 18,
      borderWidth: 1,
    },
    modalFull:  { flex: 1 },
    modalTitle: { fontSize: 17, fontWeight: "700", marginBottom: 4 },
    modalBtn:   { paddingVertical: 11, borderRadius: 8, alignItems: "center" },
    modalBtnTxt:{ fontWeight: "700", fontSize: 13 },

    tuningRow: {
      flexDirection: "row",
      alignItems: "center",
      paddingVertical: 12,
      paddingHorizontal: 16,
      borderBottomWidth: StyleSheet.hairlineWidth,
    },
    tuningName:    { fontSize: 14, fontWeight: "700" },
    tuningStrings: { fontSize: 11, fontFamily: MONO, marginTop: 2, letterSpacing: 0.5 },

    wrapOption: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      padding: 12,
      borderRadius: 8,
      borderWidth: 1,
      marginBottom: 6,
    },
    wrapOptionTxt: { fontSize: 14, fontWeight: "600" },

    // Nav
    navBar: {
  flexDirection: "row",
  borderTopWidth: 1,
  paddingTop: 6,
},
    navItem:  { flex: 1, alignItems: "center", justifyContent: "center" },
    navIcon:  { fontSize: 20 },
    navLabel: { fontSize: 10, marginTop: 2, letterSpacing: 0.3 },
  });
}
