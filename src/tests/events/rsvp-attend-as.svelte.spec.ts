import { describe, expect, it } from 'vitest';
import { page } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import EventRsvp from '../../lib/events/EventRsvp.svelte';
import { createAdapter, viewer } from './fixtures.js';
import './theme.css';

const eventUri = `at://${viewer.did}/community.lexicon.calendar.event/test-event`;

describe('"Attend as" line', () => {
	it('names the viewer by display name when there is one', async () => {
		render(EventRsvp, { eventUri, eventCid: null, adapter: createAdapter(), viewer });
		await expect.element(page.getByText('Attend as', { exact: true })).toBeVisible();
		await expect.element(page.getByText('Test Host', { exact: true })).toBeVisible();
		await expect
			.element(page.getByText('host.example.com', { exact: true }))
			.not.toBeInTheDocument();
	});

	it.each([undefined, ''])('falls back to the handle when the display name is %j', async (name) => {
		render(EventRsvp, {
			eventUri,
			eventCid: null,
			adapter: createAdapter(),
			viewer: { ...viewer, displayName: name }
		});
		await expect.element(page.getByText('host.example.com', { exact: true })).toBeVisible();
	});

	it('falls back to the DID when there is no handle', async () => {
		render(EventRsvp, {
			eventUri,
			eventCid: null,
			adapter: createAdapter(),
			viewer: { ...viewer, displayName: undefined, handle: undefined }
		});
		await expect.element(page.getByText(viewer.did!, { exact: true })).toBeVisible();
	});

	it('names the picture "Account" when the viewer has no name, handle or DID', async () => {
		render(EventRsvp, {
			eventUri,
			eventCid: null,
			adapter: createAdapter(),
			viewer: { isLoggedIn: true, did: null }
		});
		await expect.element(page.getByRole('img', { name: 'Account', exact: true })).toBeVisible();
	});
});
