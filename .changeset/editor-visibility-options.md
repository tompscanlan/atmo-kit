---
'@atmo-dev/kit': minor
---

`EventEditor`: `visibilityOptions` also takes a page's own visibility options, `{ value, label, description, unavailable }`, so a page can put a choice of its own on the visibility switch, such as "Members only" for a group's events. `label` and `description` name the choice and the line under the switch, and default to the kit's words for `'public'`, `'unlisted'` and `'private'`. An option with `unavailable` is shown but can't be picked, with that reason under the switch. `visibility` and `confirmVisibility` carry the option's `value`, and any value but `'public'` is saved with `showInDiscovery: false`, as before. For an existing event, the editor keeps a page's own `visibility` value instead of setting `'public'` or `'unlisted'` from the record. `EventVisibilityOption` is exported from `events-data`. Plain strings and the default Public / Unlisted switch work as before.
