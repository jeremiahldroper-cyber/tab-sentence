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
