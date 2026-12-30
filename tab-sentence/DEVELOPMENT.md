# Tab Sentence — parser reliability development

This change is based on main at bbb5fba9336a0fe7677bc2bd3edcb65a8f3f4e56 (2.2.0).
The existing Expo app shell, branding, library and saved-data keys are retained.

## Run regression tests
From the tab-sentence directory, use `npm test` with Node 20 or newer.
No mobile emulator, network request or third-party packages are needed for these tests.

## Notation decisions
- Plain adjacent notes or chords are separated by one dash. A space is one dash; a run of n explicitly typed dashes produces n+1 dashes. An em dash acts as two typed hyphens.
- Only parentheses form chords. Adjacent notes remain sequential. A partially typed chord is previewed live.
- Prefix h, p, / and backslash occupy their own columns on the next note's string. The same-string shorthand can omit repeated string labels. Spaces between a prefix and the target note are accepted.
- ~, ^ and b are suffix techniques. A leading ~ or ^ is supported for backward compatibility. A bend target may omit the string. If an actual lowercase b string exists, it takes precedence and ^ is the unambiguous bend.
- Each chord note starts in the same display column; duplicate notes on one string in a chord warn and keep the first.
- Numeric-prefixed string labels distinguish three octaves (e.g. 4d3, 3d2). The next label is not consumed as part of a fret.
- Wrapping counts visible body characters, excluding the string label and vertical bar. A fret/technique group is indivisible, so an exceptionally long single group can exceed a very small wrap limit.
- Three final padding dashes are retained per input line.

## Verification before merge
- Run npm test (51 tests at initial handoff).
- On Android: cold-start with existing saved tabs, confirm input/library restored; save/update/load; change tuning while picking a fret; press Android Back in all three modals.
- On web and Android: try the original examples, verify horizontal scrolling, check preview with multiple input lines, copy and paste exported text in a monospace editor.
- Compare old saved sentences with new preview. Reinstated dash and space rules may make older saved output wider without changing its source text.

## Not in this change
Custom tuning editor, dedicated file export, full Android/web build and deployment checks, CI workflow and app version bump. Keep these separate.

## Stage 3 — browser and Android bundle validation

The original project did not include the dependencies Expo needs to export a web app. Install the updated lockfile with `npm ci`; web support now includes React DOM, React Native Web and Expo Metro Runtime. Expo Font and Status Bar are aligned with the SDK 54 bundled versions; Expo System UI enables the existing automatic Android theme setting. The native version, package identifier and EAS project are unchanged.

Run:

```sh
npm ci
npm test
npx expo install --check
npm run build:web
npx playwright install chromium
npm run test:web
npx expo export --platform android
```

The browser tests exercise the actual exported app: 390×844 phone-sized and 1280×800 desktop views, a synthetic pre-existing library, live shorthand/cross-string/compound/chord conversion, multiline and multi-digit alignment, success and denial of clipboard access, all eight tuning presets, note/chord controls, clearing pending selection on tuning changes, horizontal scrolling and wrapping, glossary navigation, and save/update/reload/delete/cancel. `WEB_EXPORT_DIR` selects an alternate export directory; `CHROMIUM_BIN` selects an already installed compatible Chromium executable.

Stage 3 local verification: a clean `npm ci` succeeded; 51 Node tests and 3 browser integration scenarios passed; SDK dependency check reported no version mismatches; web and Android JavaScript exports succeeded. The two real web regressions found and repaired were a misleading clipboard-success notification on denied copies and a no-op delete confirmation in React Native Web. The original UI and native confirmation dialog are retained.

Android JavaScript bundle export is **not** a native APK build or a test on a physical Android device. Device validation still needs to cover safe-area/keyboard behaviour, native clipboard, hardware Back, horizontally scrolling long previews and the saved library. The build environment could not obtain the Android SDK manifest; no native APK was produced by the local test. Do not merge or release solely on the strength of bundle exports. If making a standalone preview, use an isolated application ID (`com.jerry.tabsentence.preview`), a distinct app name and test signing only; never overwrite the installed production app or use its Play signing credentials.

The initial hosted validation caught an Expo SDK 54 patch mismatch that the offline check could not see. The Expo dependency is now `~54.0.37` (lockfile resolves to 54.0.38), and the online `expo install --check` passed locally. This stays on SDK 54; production application identity is unchanged.
