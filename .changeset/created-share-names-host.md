---
'@atmo-dev/kit': patch
---

`EventView`: when someone other than the host opens an event they just created for that host (such as a group), the "Event created" share text names the host: `<host name> is hosting "<event>"!`. A host sharing their own event, or a host without a display name, still gets `I'm hosting "<event>"!`.
