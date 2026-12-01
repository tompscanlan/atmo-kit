/**
 * Adapter contract for `EventEditor`, `EventView` and their child components.
 *
 * The package never reaches into atproto/session/navigation directly. Consumers
 * implement this interface (typically with their own atcute client + router)
 * and pass it in as a prop. The atmo app provides `createInAppAdapter`; other
 * hosts (e.g. blento) provide their own.
 */

import type { PreferredSocialClient } from '../../social.js';
import type { LinkedRecordsClient } from '../linked-records.js';
import type { EventUrls } from '../urls.js';

export type EditorBlobRef = {
	$type: 'blob';
	ref: { $link: string };
	mimeType: string;
	size: number;
};

export type EditorViewer = {
	isLoggedIn: boolean;
	/** Explicit capability from the host's token grant; absent means denied. */
	canPostToBluesky?: boolean;
	/** The viewer's public social-client selection; absent defaults to Bluesky. */
	preferredSocialClient?: PreferredSocialClient | null;
	did: string | null;
	handle?: string;
	displayName?: string;
	avatar?: string;
};

/**
 * Thrown by an adapter's `putRecord` or `uploadBlob` to have the editor show `message` beside its
 * save button, such as a refusal the host app can explain. Any other error, or a blank `message`,
 * shows the editor's own generic line. What was typed stays in the form either way.
 */
export class EventSaveError extends Error {
	constructor(message: string, options?: ErrorOptions) {
		super(message, options);
		this.name = 'EventSaveError';
	}
}

/**
 * Also true for an `EventSaveError` from another copy of the kit, such as one a bundler gave the
 * app's own imports, which `instanceof` doesn't recognise.
 */
export function isEventSaveError(e: unknown): e is EventSaveError {
	return (
		(e instanceof EventSaveError || (e instanceof Error && e.name === 'EventSaveError')) &&
		typeof e.message === 'string'
	);
}

export type EditorAdapter = {
	/** The host's routes for profiles, events and editing; see `EventUrls` for the defaults. */
	urls?: EventUrls;
	/** Optional public read transport, supplied by the host (also used in embeds). */
	linkedRecords?: LinkedRecordsClient;
	features: {
		delete: boolean;
		recurring: boolean;
		/**
		 * False to offer and upload no cover image in the editor, for an event whose page can't
		 * show one, such as one that isn't public. EventView doesn't read it: it shows whatever
		 * `eventData.media` holds.
		 */
		images?: boolean;
		/**
		 * False for an event with no public listing to appear in: no visibility switch, and the
		 * record's discovery preference is left as it is.
		 */
		visibility?: boolean;
	};
	/** Throw an `EventSaveError` to show its message beside the save button. */
	putRecord(opts: {
		collection: string;
		rkey: string;
		record: Record<string, unknown>;
	}): Promise<{ uri: string }>;
	createRecord(opts: {
		collection: string;
		rkey?: string;
		record: Record<string, unknown>;
	}): Promise<{ uri: string; cid?: string }>;
	deleteRecord(opts: { collection: string; rkey: string }): Promise<void>;
	/** Throw an `EventSaveError` to show its message beside the save button. */
	uploadBlob(blob: Blob): Promise<EditorBlobRef>;
	getRecord(opts: {
		did: string;
		collection: string;
		rkey: string;
	}): Promise<{ value: Record<string, unknown> }>;
	resolveHandle(handle: string): Promise<string>;
	onSaved(result: { uri: string; rkey: string; isNew: boolean }): void;
	onDeleted?(): void;
	requestLogin(): void;
	notifyUpdate?(uri: string): Promise<void>;
};
