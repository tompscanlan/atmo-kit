import { afterEach, describe, expect, it, vi } from 'vitest';
import { page } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import EventView from '../../lib/events/EventView.svelte';
import type { HostProfile } from '../../lib/events/contrail.js';
import type { EditorViewer } from '../../lib/events/editor/adapter.js';
import { createAdapter, event, viewer } from './fixtures.js';
import './theme.css';

const testPath = window.location.pathname + window.location.search;
afterEach(() => {
	vi.restoreAllMocks();
	history.replaceState({}, '', testPath);
});

const groupDid = 'did:plc:groupgroupgroupgroupgrou';
const groupEvent = {
	...event,
	did: groupDid,
	uri: `at://${groupDid}/community.lexicon.calendar.event/${event.rkey}`
};

/** Opens the page as it is right after the event was created. */
function createdPage(hostProfile: HostProfile | null, member: EditorViewer = viewer) {
	const did = hostProfile?.did ?? groupDid;
	history.replaceState({}, '', `${window.location.pathname}?created=1`);
	return render(EventView, {
		data: {
			eventData: did === groupDid ? groupEvent : event,
			actorDid: did,
			rkey: event.rkey,
			hostProfile,
			attendees: { going: [], interested: [], goingCount: 0, interestedCount: 0 }
		},
		adapter: createAdapter(),
		viewer: member,
		pageUrl: new URL('https://atmo.rsvp/test')
	});
}

async function intentText() {
	const link = page.getByRole('link', { name: 'Share to Bluesky' });
	await expect.element(link).toBeVisible();
	return new URL(link.element().getAttribute('href')!).searchParams.get('text')!;
}

const manualSharer = { ...viewer, canPostToBluesky: false };

describe('"Event created" share text', () => {
	it('names the host when someone else created the event for them', async () => {
		const writeText = vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValue();
		createdPage({ did: groupDid, handle: 'walks.example.com', displayName: 'Walking Club' });
		const expected = `Walking Club is hosting "${event.name}"!`;

		await page.getByRole('button', { name: 'Copy text' }).click();
		expect(writeText).toHaveBeenCalledWith(expect.stringMatching(new RegExp(`^${expected}`)));

		await page.getByRole('button', { name: 'Share to Bluesky' }).click();
		const draft = page.getByRole('combobox', { name: 'Post text' });
		await expect.element(draft).toHaveTextContent(expected);
		await expect.element(draft).not.toHaveTextContent("I'm hosting");
	});

	it('names the host in the Bluesky compose link', async () => {
		createdPage(
			{ did: groupDid, handle: 'walks.example.com', displayName: 'Walking Club' },
			manualSharer
		);
		expect(await intentText()).toMatch(/^Walking Club is hosting "Small web, big ideas"!\n\n/);
	});

	it('stays in the first person when the viewer is the host', async () => {
		createdPage({ did: event.did, handle: viewer.handle, displayName: 'Test Host' }, manualSharer);
		expect(await intentText()).toMatch(/^I'm hosting "Small web, big ideas"!\n\n/);
	});

	it('names the host by its handle when it has no display name', async () => {
		createdPage({ did: groupDid, handle: 'walks.example.com' }, manualSharer);
		expect(await intentText()).toMatch(
			/^walks\.example\.com is hosting "Small web, big ideas"!\n\n/
		);
	});

	it('names the host by its handle when its display name is only spaces', async () => {
		createdPage({ did: groupDid, handle: 'walks.example.com', displayName: ' \n ' }, manualSharer);
		expect(await intentText()).toMatch(
			/^walks\.example\.com is hosting "Small web, big ideas"!\n\n/
		);
	});

	it('puts a display name on one line and cuts a long one short', async () => {
		createdPage(
			{
				did: groupDid,
				handle: 'walks.example.com',
				displayName: `Walking\n  Club ${'x'.repeat(100)}`
			},
			manualSharer
		);
		const text = await intentText();
		const name = text.slice(0, text.indexOf(' is hosting'));
		expect(name).toMatch(/^Walking Club x+…$/);
		expect(name.length).toBe(64);
	});

	it("shares only the event's name when the host's handle is invalid", async () => {
		createdPage({ did: groupDid, handle: 'handle.invalid' }, manualSharer);
		expect(await intentText()).toMatch(/^Small web, big ideas\n\nhttp/);
	});

	it("shares only the event's name and link when there is no host profile", async () => {
		createdPage(null, manualSharer);
		expect(await intentText()).toMatch(/^Small web, big ideas\n\nhttp/);
	});
});
