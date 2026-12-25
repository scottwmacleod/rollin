# Saved data across tabs, and backups

Recorded on 2026-11-21 from the code comments they replace.

**One store, latest save wins.** The app saves through one small `Storage` interface (`apps/web/src/storage`), backed by IndexedDB. If IndexedDB is missing or blocked, as in some private modes, the app falls back to memory and says so. Each save is announced to other tabs over a BroadcastChannel carrying the new value, so the latest save wins everywhere.

**A closed connection opens again.** A browser can close the IndexedDB connection while the page is open. Safari has had bugs that do this (WebKit bug 277615, "Connection to Indexed Database server lost"). Every save after that used to fail until a reload, so later rolls were lost. The next read or save now connects again first (2026-12-25). If the database is gone, as when someone clears the site's data, connecting fails and leaves nothing behind. An empty database would read as "no characters", replace the ones on screen and pass for a good backup.

**Read before write.** Changing characters, presets or a backup Add reads what's saved just before writing, so a change another tab saved a moment ago is kept, not overwritten.

**Roll log.** The log is saved after a roll or the first load, from committed state, so rolls handled in one batch are all saved; a roll made before storage opens waits for it. Rolls made before the saved log loads are kept after the saved ones and renumbered to follow them. An entry's id is one past the largest in the log. Two tabs that roll at the same moment can give different rolls the same id, so when a log arrives from another tab, an entry on show is kept, and its row not redrawn, only if its whole content matches (2026-12-25). The save, and telling other tabs, wait until the roll is on screen, because copying 500 rolls held the roll up (2026-12-25). Leaving or hiding the page, a change from another tab or an import saves a waiting roll at once, and clearing the log drops the wait so an old log can't come back.

**Leaving the page.** Every write asks IndexedDB to commit straight away. Without that the browser throws away a write that is still open when the page closes, which lost most rolls made just before a reload on a slow phone with a full log.

**Backups.** A backup file carries a format version. `UPGRADES[n]` turns a version `n` file into version `n + 1`, and import walks the steps up to the current version, so a file from any past version still opens; bumping the version means adding a step. Replace saves everything in one IndexedDB transaction, so a failure part way changes neither the saved data nor the page. Add writes presets first and characters last, so a failure part way leaves the larger piece untouched; if it fails after saving one of the two, the page shows what's really saved. Names in a file go through the same rules as names typed into the app: lowercased, a name that can't be made valid is left out and counted, and a repeat after lowercasing is dropped. Two items are the same when their cleaned JSON is equal; key order doesn't matter and a missing key equals `undefined`.

**Backup reminder.** The state behind the "back up your data" nudge is kept on this device only and is never part of a backup.
