---
'@atmo-dev/kit': patch
---

`EventEditor`: for an existing event, the editor keeps a `visibility` of `'private'` instead of setting it to `'public'` or `'unlisted'` from the record, which can't tell Private from Unlisted. A page editing a private event sets `visibility` to `'private'`, before or after the editor mounts.
