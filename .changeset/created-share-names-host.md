---
'@atmo-dev/kit': patch
---

`EventView`: when someone other than the host opens an event they just created for that host (such as a group), the "Event created" share text names the host, by its display name or else its handle: `<host name> is hosting "<event>"!`. With no name for the host, it is only the event's name and link. A host sharing their own event still gets `I'm hosting "<event>"!`.
