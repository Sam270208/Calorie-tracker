# The "Sync to Ember" Shortcut

`public/sync-to-ember.shortcut` is what the Devices page offers for download. It reads recent Apple Health samples on the iPhone and posts their raw details to `/api/ingest/health`; all the maths lives in `src/lib/wearables/ingest.ts`, so a misread can be fixed on the server without anyone reinstalling the Shortcut.

- `gen.py` writes the unsigned Shortcut as XML (`python3 gen.py`). It contains no link or token: the Shortcut asks for the sync link when it is added.
- iPhones only import Shortcuts signed by Apple. On a Mac: `shortcuts sign --mode anyone --input sync-to-ember-full.xml --output sync-to-ember.shortcut`. Without a Mac, the files here were signed through the Cherri Playground (playground.cherrilang.org), which signs with RoutineHub's HubSign.
- `sync-to-ember-basic.shortcut` only reads steps, sleep and active energy, whose Health type names are confirmed. The full one also reads resting heart rate, weight, HRV and blood oxygen, sent separately after the core data so a wrong type name cannot block the rest.
