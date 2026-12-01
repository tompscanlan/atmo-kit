---
'@atmo-dev/kit': minor
---

`EventEditor`: an adapter can now say why a save failed. Throw the new `EventSaveError` (from `@atmo-dev/kit/events-data`) from `putRecord` or `uploadBlob`, and the editor stops the save and shows its message beside the save button in place of "Failed to create event. Please try again.", or that line if the message is blank. That includes a new event's default cover, whose failed upload otherwise saves the event without it. Other errors are shown as before.
