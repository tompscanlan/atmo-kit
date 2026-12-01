---
'@atmo-dev/kit': minor
---

`EventEditor`: a page can now reword the visibility switch and show a choice as unavailable. `visibilityOptions` also takes options, `{ value, label, description, unavailable }`, for the kit's three choices: `label` and `description` replace a choice's name and the line under the switch, for example "Members only" for a private event that a group's members can see, and choices left without them keep the kit's words. A choice with `unavailable` is shown but can't be picked, with that reason under the switch. The choices and how they save are unchanged. `EventVisibilityOption` is exported from `events-data`. Plain strings and the default Public / Unlisted switch work as before.
