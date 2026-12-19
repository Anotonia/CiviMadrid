# CiviMadrid – Madrid Río 3D

Run npm install then npm run dev from apps/web. Open / for the synthetic river campaign. /rio.html is a compatibility link. /classic.html retains both the previous hex campaign and official Madrid district explorer. No surveyed terrain, parcels or observed utility data are used for gameplay.

The camera projects a deterministic, stylized city. Drag to orbit, wheel or pinch to zoom, Shift-drag or use two fingers to pan. Click a numbered pad, press 1–9 or use left/right arrows. Home resets the view. Escape leaves the city tour. Reduced motion disables ambient animation at startup. City hall offers replay and restart. Existing Río saves are read with their previous seed, synthetic keys, command protocol and checksum. Locations are schematic and have moved in the new scene.

SimCore determines all budgets, supply, construction, defeat and victory. The optional two-bank medal additionally checks completed facilities on both banks, 120 serviced dwellings and €200k remaining at victory. It does not change SimCore. The map shows a mint proposal before confirmation. The construction register lists pending and commissioned works.

Run npm install, npx playwright install chromium and npm test from tests/e2e after installing the web dependencies. The Río tests capture desktop, narrow viewport, close, night and tour views under test-results, plus actual browser video. CI software rendering timing does not measure phone or GPU performance. Test a hardware browser before release. Human review, official GIS rights and topology checks remain open.
