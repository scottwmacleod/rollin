# Leave UI SDK's bottom sheets out of the build

Decided 27 Dec 2026, when the odds chart took the JavaScript 0.7 kB over its 210 kB limit.

- UI SDK can show a menu or dialog as a bottom sheet on phones, through `presentation="sheet"` or `"auto"`. rollin uses neither, so that code never ran. Its 13.3 kB still went into every build, and the offline copy downloaded it for everyone.
- `apps/web/scripts/leaveOutSheets.ts` swaps that one file for a stub. The build fails if UI SDK moves the file, so the stub can't quietly stop working.
- If a menu or dialog ever asks for a sheet, it opens as an ordinary popup. To use sheets, remove the plugin first.

Rejected: raising the limit, which would have kept code nobody uses.
