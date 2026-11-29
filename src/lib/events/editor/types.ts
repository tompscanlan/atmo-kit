export type EventMode = 'inperson' | 'virtual' | 'hybrid';
export type Visibility = 'public' | 'unlisted' | 'private';

/**
 * One choice on the editor's visibility switch. For `'public'`, `'unlisted'` and `'private'`,
 * `label` and `description` default to the kit's words. Any other value is the page's own and
 * needs a `label`; without a `description`, no line shows under the switch while it is picked. An
 * option with `unavailable` is shown but can't be picked, and that reason shows under the switch.
 * `V` checks the values in a page's list; the editor's `visibility` is a `string` whatever it is.
 */
export type VisibilityOption<V extends string = string> =
	| { value: V & Visibility; label?: string; description?: string; unavailable?: string }
	| { value: V; label: string; description?: string; unavailable?: string };

export interface EventLocation {
	street?: string;
	locality?: string;
	region?: string;
	country?: string;
}

/**
 * Optional autofill payload for a brand-new event. EventEditor populates its
 * fields from this on mount (only when there is no `eventData`), while leaving
 * `isNew` true so the save path still treats the result as a creation. Use
 * `additionalData` to carry atmo-specific extras (e.g. an external source link
 * + rsvp mode) into the saved record.
 */
export interface EventEditorPrefill {
	name?: string;
	description?: string;
	/** ISO 8601 string. */
	startsAt?: string;
	/** ISO 8601 string. */
	endsAt?: string;
	timezone?: string;
	mode?: EventMode;
	location?: EventLocation;
	links?: Array<{ uri: string; name: string }>;
	additionalData?: Record<string, unknown>;
	/**
	 * Pre-supplied cover image. When set, the editor uses this instead of
	 * auto-generating a preset thumbnail and the file is uploaded as a blob on
	 * save.
	 */
	thumbnailFile?: File;
}

export function stripModePrefix(modeStr: string): EventMode {
	const stripped = modeStr.replace('community.lexicon.calendar.event#', '');
	if (stripped === 'virtual' || stripped === 'hybrid' || stripped === 'inperson') return stripped;
	return 'inperson';
}

export function getLocationDisplayString(loc: EventLocation): string {
	return [loc.street, loc.locality, loc.region, loc.country].filter(Boolean).join(', ');
}
