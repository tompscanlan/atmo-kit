import { describe, expect, it } from 'vitest';
import { page } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import EventEditor from '../../lib/events/EventEditor.svelte';
import type { EditorAdapter } from '../../lib/events/editor/adapter.js';
import { createAdapter, event, viewer } from './fixtures.js';
import './theme.css';

/** Opens the editor on an event saved as listed in discovery or not, or saved without the setting. */
function editor(
	adapter: ReturnType<typeof createAdapter>,
	showInDiscovery: boolean | undefined,
	features: Partial<EditorAdapter['features']> = {}
) {
	render(EventEditor, {
		eventData:
			showInDiscovery === undefined ? event : { ...event, preferences: { showInDiscovery } },
		actorDid: event.did,
		rkey: event.rkey,
		adapter: { ...adapter, features: { ...adapter.features, ...features } },
		viewer
	});
}

/** Repeats the event twice and returns the discovery preference of each copy. */
async function repeatTwice(adapter: ReturnType<typeof createAdapter>) {
	await page.getByRole('button', { name: 'Add recurring events', exact: true }).click();
	await page.getByRole('spinbutton', { name: 'Number of events to create' }).fill('2');
	await page.getByRole('button', { name: 'Create 2 events', exact: true }).click();
	await expect.poll(() => adapter.putRecord.mock.calls.length).toBe(2);
	return adapter.putRecord.mock.calls.map(([{ record }]) => record.preferences);
}

describe('recurring copies of an event', () => {
	it('are Unlisted when the event is', async () => {
		const adapter = createAdapter();
		editor(adapter, false);
		expect(await repeatTwice(adapter)).toEqual([
			{ showInDiscovery: false },
			{ showInDiscovery: false }
		]);
	});

	it('follow the visibility picked in the editor', async () => {
		const adapter = createAdapter();
		editor(adapter, false);
		await page.getByRole('radio', { name: 'Public', exact: true }).click();
		expect(await repeatTwice(adapter)).toEqual([
			{ showInDiscovery: true },
			{ showInDiscovery: true }
		]);
	});

	it("keep the event's own setting when the editor offers no visibility choice", async () => {
		const adapter = createAdapter();
		editor(adapter, false, { visibility: false });
		expect(await repeatTwice(adapter)).toEqual([
			{ showInDiscovery: false },
			{ showInDiscovery: false }
		]);
	});

	it('leave the setting out when the event has none and the editor offers no visibility choice', async () => {
		const adapter = createAdapter();
		editor(adapter, undefined, { visibility: false });
		expect(await repeatTwice(adapter)).toEqual([undefined, undefined]);
	});
});
