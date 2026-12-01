import { describe, expect, it } from 'vitest';
import { page } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import EventEditor from '../../lib/events/EventEditor.svelte';
import { EventSaveError } from '../../lib/events-data.js';
import { createAdapter, event, viewer } from './fixtures.js';
import './theme.css';

const save = () => page.getByRole('button', { name: 'Save Changes', exact: true });
const publish = () => page.getByRole('button', { name: 'Publish Event', exact: true });
const reason = 'You can no longer post here. Ask an admin for a role that can post events.';

/** A new event, filled in enough to publish, with the cover image its host chose if given. */
function renderNew(adapter: ReturnType<typeof createAdapter>, thumbnailFile?: File) {
	render(EventEditor, {
		eventData: null,
		actorDid: event.did,
		rkey: event.rkey,
		adapter,
		viewer,
		prefill: { name: 'A quiet dinner', startsAt: '2099-10-24T18:30:00.000Z', thumbnailFile }
	});
}

describe('a failed save in the editor', () => {
	it('shows the words of an EventSaveError beside the button, and keeps the form', async () => {
		const adapter = createAdapter();
		adapter.putRecord.mockRejectedValueOnce(new EventSaveError(reason));
		render(EventEditor, {
			eventData: event,
			actorDid: event.did,
			rkey: event.rkey,
			adapter,
			viewer
		});
		await save().click();
		await expect.element(page.getByText(reason)).toBeVisible();
		expect(page.getByText('Failed to save event. Please try again.').query()).toBeNull();
		expect(adapter.onSaved).not.toHaveBeenCalled();
		await expect
			.element(page.getByRole('textbox', { name: 'Event name' }))
			.toHaveTextContent(event.name);
		await expect.element(save()).toBeEnabled();
	});

	it('words any other failure its own way', async () => {
		const adapter = createAdapter();
		adapter.putRecord.mockRejectedValueOnce(new Error('HTTP 500 from somewhere'));
		render(EventEditor, {
			eventData: event,
			actorDid: event.did,
			rkey: event.rkey,
			adapter,
			viewer
		});
		await save().click();
		await expect.element(page.getByText('Failed to save event. Please try again.')).toBeVisible();
		expect(page.getByText('HTTP 500 from somewhere').query()).toBeNull();
	});

	it('words an EventSaveError with a blank message its own way', async () => {
		const adapter = createAdapter();
		adapter.putRecord.mockRejectedValueOnce(new EventSaveError(' \n '));
		render(EventEditor, {
			eventData: event,
			actorDid: event.did,
			rkey: event.rkey,
			adapter,
			viewer
		});
		await save().click();
		await expect.element(page.getByText('Failed to save event. Please try again.')).toBeVisible();
		expect(adapter.onSaved).not.toHaveBeenCalled();
	});

	it('shows an EventSaveError on one line, cut short when it is long', async () => {
		const adapter = createAdapter();
		adapter.putRecord.mockRejectedValueOnce(
			new EventSaveError(`  You can no longer\n\n post here.   ${'x'.repeat(400)}`)
		);
		render(EventEditor, {
			eventData: event,
			actorDid: event.did,
			rkey: event.rkey,
			adapter,
			viewer
		});
		await save().click();
		const alert = page.getByRole('alert');
		await expect.element(alert).toBeVisible();
		const text = alert.element().textContent!.trim();
		expect(text.startsWith('You can no longer post here. x')).toBe(true);
		expect(text.endsWith('…')).toBe(true);
		expect(text.length).toBe(300);
	});

	it('does not create the event when the adapter refuses its default cover', async () => {
		const adapter = createAdapter();
		adapter.uploadBlob.mockRejectedValueOnce(new EventSaveError(reason));
		renderNew(adapter);
		await publish().click();
		await expect.element(page.getByText(reason)).toBeVisible();
		expect(adapter.putRecord).not.toHaveBeenCalled();
	});

	it('shows why the image its host chose was refused, and keeps what was typed', async () => {
		const adapter = createAdapter();
		adapter.uploadBlob.mockRejectedValueOnce(new EventSaveError(reason));
		const cover = new File(
			[
				'<svg xmlns="http://www.w3.org/2000/svg" width="10" height="20"><rect width="10" height="20" /></svg>'
			],
			'cover.svg',
			{ type: 'image/svg+xml' }
		);
		renderNew(adapter, cover);
		const title = page.getByRole('textbox', { name: 'Event name', exact: true });
		await title.click();
		await title.fill('A quiet dinner upstairs');
		await publish().click();
		await expect.element(page.getByText(reason)).toBeVisible();
		expect(adapter.putRecord).not.toHaveBeenCalled();
		await expect.element(title).toHaveTextContent('A quiet dinner upstairs');
	});

	it('knows an EventSaveError from another copy of the kit', async () => {
		// The same class loaded twice, as a bundler can do; `instanceof` tells the two apart.
		class OtherCopyEventSaveError extends Error {
			name = 'EventSaveError';
		}
		const adapter = createAdapter();
		adapter.putRecord.mockRejectedValueOnce(new OtherCopyEventSaveError(reason));
		renderNew(adapter);
		await publish().click();
		await expect.element(page.getByText(reason)).toBeVisible();
	});
});
