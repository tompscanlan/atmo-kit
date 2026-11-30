---
'@atmo-dev/kit': patch
---

`EventEditor`: copies made with "Add recurring events" get the event's discovery setting (`preferences.showInDiscovery`), so a copy of an Unlisted event is Unlisted too. They were written without one, so they were read back as Public.
