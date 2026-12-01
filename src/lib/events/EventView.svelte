<script lang="ts">
	import { isEventOngoing, type AttendeeListLoader, type FlatEventRecord } from './contrail.js';
	import type { EventViewData } from './view-data.js';
	import { getCDNImageBlobUrl } from './atproto-helpers.js';
	import { getEventThumbnail, getEventExternalImage, type EventMediaUrl } from './event-media.js';
	import { Button, ToggleGroup, ToggleGroupItem } from '../index.js';
	import ShareModal from './ShareModal.svelte';
	import EventComments from './EventComments.svelte';
	import Avatar from 'svelte-boring-avatars';
	import EventRsvp from './EventRsvp.svelte';
	import EventCard from './EventCard.svelte';
	import EventAttendees, { type AttendeeCounts } from './EventAttendees.svelte';
	import VodPlayer, { type VodPlayerApi } from './VodPlayer.svelte';
	import StreamPlacePlayer from './event-view/StreamPlacePlayer.svelte';
	import { launchConfetti } from '../index.js';
	import ThemeBackground from './ThemeBackground.svelte';
	import ThemeApply from './ThemeApply.svelte';
	import { defaultTheme, type EventTheme } from './theme.js';
	import { onMount, type Snippet } from 'svelte';
	import type { EditorAdapter, EditorViewer } from './editor/adapter.js';
	import ConferenceTimetable from './schedule/ConferenceTimetable.svelte';
	import { isConferenceEvent, toScheduleEvents, getConferenceRooms } from './conference.js';

	import EventBadges from './event-view/EventBadges.svelte';
	import EventDateBlock from './event-view/EventDateBlock.svelte';
	import EventLocationBlock from './event-view/EventLocationBlock.svelte';
	import EventLocationMap from './event-view/EventLocationMap.svelte';
	import EventHostedBy from './event-view/EventHostedBy.svelte';
	import EventLinksList from './event-view/EventLinksList.svelte';
	import { GrainAlbumView, SembleCollectionView } from '../index.js';
	import { eventStreamLink, eventTabLink, parseSembleLink } from './linked-records.js';
	import AddToCalendarButton from './event-view/AddToCalendarButton.svelte';
	import ExternalRsvpNotice from './event-view/ExternalRsvpNotice.svelte';
	import RichText from '../components/RichText.svelte';
	import { linkEmbedOptions, selectLinkEmbeds } from '../embeds/context.js';
	import { eventLinkEmbed } from './event-link-embed.js';
	import { richTextToPlainText } from '../richtext/document.js';
	import { resolveEventUrls } from './urls.js';
	import { getLocations, resolveGeoLocation, type GeoLocation } from './event-view/locations.js';

	let {
		data,
		adapter,
		viewer,
		pageUrl,
		embedMode = false,
		shareUrlOverride,
		share = true,
		extraActions,
		attendeeActions,
		loadAttendees,
		embedData,
		mediaUrl = getCDNImageBlobUrl
	}: {
		data: EventViewData;
		adapter: EditorAdapter;
		viewer: EditorViewer;
		/** Current page URL — used for the OG image link and the calendar button. */
		pageUrl: URL;
		embedMode?: boolean;
		/** When set, the share modal / Bluesky post embed use this URL instead
		 *  of the canonical atmo.rsvp event URL. Useful for embedders that want
		 *  share links to point at their own event page. */
		shareUrlOverride?: string;
		/** False for an event with no public page to share, such as a private one: no share pop-up
		 *  after creating the event or answering Going. */
		share?: boolean;
		/** App-owned actions such as private reporting; omitted in embeds. */
		extraActions?: Snippet;
		/** App-owned actions below the attendee lists, with current RSVP counts. */
		attendeeActions?: Snippet<[AttendeeCounts]>;
		/** Fetches the complete attendee lists the first time one is opened, when
		 *  `data.attendees` holds only a sample of the counted RSVPs. */
		loadAttendees?: AttendeeListLoader;
		/** What `loadLinkEmbedData` loaded for the description's embeds, so that they are shown
		 *  with the page instead of appearing after it. */
		embedData?: Record<string, unknown>;
		/** Where the page loads the event's own images from; the public CDN by default. */
		mediaUrl?: EventMediaUrl;
	} = $props();

	let eventData: FlatEventRecord = $derived(data.eventData);
	let did: string = $derived(data.actorDid);
	let rkey: string = $derived(data.rkey);
	let hostProfile = $derived(data.hostProfile);
	let attendees = $derived(data.attendees);

	let theme: EventTheme = $derived(eventData.theme ?? defaultTheme);

	let urls = $derived(resolveEventUrls(adapter.urls));
	let hostActor = $derived(hostProfile?.handle || did);
	let hostUrl = $derived(urls.profile(hostActor));
	let eventPath = $derived(urls.event(hostActor, rkey));
	let editUrl = $derived(urls.edit(hostActor, rkey));
	let talksUrl = $derived(urls.talks(hostActor, rkey));
	let shareUrl = $derived(
		shareUrlOverride
			? shareUrlOverride
			: typeof window !== 'undefined'
				? `${window.location.origin}${eventPath}`
				: eventPath
	);

	// Times are always rendered in the viewer's local timezone — the stored UTC
	// instant is what the Date constructor parses, and toLocaleString/Time uses
	// the browser's zone by default.
	let startDate = $derived(new Date(eventData.startsAt));
	let endDate = $derived(eventData.endsAt ? new Date(eventData.endsAt) : null);

	let locations = $derived(getLocations(eventData.locations));
	let geoLocation: GeoLocation | null = $state(null);

	$effect(() => {
		let active = true;
		geoLocation = null;
		void resolveGeoLocation(locations).then((resolved) => {
			if (active) geoLocation = resolved;
		});
		return () => {
			active = false;
		};
	});

	let showShareModal = $state(false);
	let shareModalTitle = $state('Event created!');
	let shareModalText: string | undefined = $state(undefined);
	// True only when the share modal was opened via the post-creation flow by
	// the event's host. Drives the "show comments on event page" checkbox and
	// the bskyPostRef write — RSVP shares should never overwrite the comments
	// root, even when the RSVPer is the host.
	let canSetEventComments = $state(false);
	let isHost = $derived(!!viewer.did && viewer.did === did);
	let hasComments = $derived(!!eventData.bskyPostRef?.showComments && !!eventData.bskyPostRef?.uri);
	let hasDescription = $derived(!!eventData.description?.trim());
	let aboutCommentsTab = $state<string>('about');
	let photoLinks = $derived(eventData.uris?.filter((l) => eventTabLink(l.uri) === 'photos') ?? []);
	// Without a loader the collection stays an ordinary link.
	let showCollections = $derived(!!adapter.linkedRecords?.getSembleCollection);
	let collectionLinks = $derived(
		showCollections
			? (eventData.uris?.filter((l) => eventTabLink(l.uri) === 'collections') ?? [])
			: []
	);
	// Links without a tab of their own. A collection that can't be loaded stays a link, by its web
	// address: the list shows only HTTP(S) destinations, and the record may hold an AT URI.
	let sidebarLinks = $derived(
		eventData.uris?.flatMap((link) => {
			const tab = eventTabLink(link.uri);
			if (tab === 'photos' || (tab === 'collections' && showCollections)) return [];
			return [tab === 'collections' ? { ...link, uri: parseSembleLink(link.uri)!.url } : link];
		})
	);
	let contentTabs = $derived([
		...(hasDescription ? [{ value: 'about', label: 'About' }] : []),
		...(hasComments ? [{ value: 'comments', label: 'Comments' }] : []),
		...(photoLinks.length ? [{ value: 'photos', label: 'Photos' }] : []),
		...(collectionLinks.length ? [{ value: 'collections', label: 'Collections' }] : [])
	]);
	let activeTab = $derived(
		contentTabs.some((tab) => tab.value === aboutCommentsTab)
			? aboutCommentsTab
			: contentTabs[0]?.value
	);
	// Event links are recognized on the canonical site and on this page's own origin.
	let eventOrigins = $derived([...new Set(['https://atmo.rsvp', pageUrl.origin])]);
	let loadEvent = $derived(adapter.linkedRecords?.getEvent);
	const embedOptions = linkEmbedOptions();
	/** The app's embeds, plus cards for links to other events when the host can load them. */
	let descriptionEmbeds = $derived([
		...(loadEvent
			? [
					eventLinkEmbed({
						loadEvent,
						origins: eventOrigins,
						local: !embedMode,
						skip: (link) =>
							link.rkey === rkey && (link.actor === did || link.actor === hostProfile?.handle)
					})
				]
			: []),
		...selectLinkEmbeds(true, embedOptions())
	]);
	let photosOpened = $state(false);
	let collectionsOpened = $state(false);
	$effect(() => {
		if (activeTab === 'photos') photosOpened = true;
		if (activeTab === 'collections') collectionsOpened = true;
	});

	onMount(() => {
		const url = new URL(window.location.href);
		if (url.searchParams.has('created')) {
			url.searchParams.delete('created');
			history.replaceState({}, '', url.pathname);
			launchConfetti();
			if (!share) return;
			shareModalTitle = 'Event created!';
			// Someone posting for another account (such as a group) names that host,
			// by its handle when it has no display name, and says only the event's
			// name when there is no name for the host. The name is put on one line and cut short.
			const displayName = (hostProfile?.displayName ?? '').replace(/\s+/g, ' ').trim();
			const handle = (hostProfile?.handle ?? '').trim();
			const fullName = displayName || (handle === 'handle.invalid' ? '' : handle);
			const hostName = fullName.length > 64 ? `${fullName.slice(0, 63).trimEnd()}…` : fullName;
			const caption = isHost
				? `I'm hosting "${eventData.name}"!`
				: hostName
					? `${hostName} is hosting "${eventData.name}"!`
					: eventData.name;
			shareModalText = `${caption}\n\n${shareUrl}`;
			canSetEventComments = isHost;
			showShareModal = true;
		}
	});

	let thumbnailImage = $derived.by(() => {
		if (!eventData.media || eventData.media.length === 0) return null;
		const media = getEventThumbnail(eventData.media);
		if (!media?.content) return null;
		const url = mediaUrl({ did, blob: media.content });
		if (!url) return null;
		return { url, alt: media.alt || eventData.name, aspectRatio: media.aspect_ratio };
	});

	let bannerImage = $derived.by(() => {
		if (!eventData.media || eventData.media.length === 0) return null;
		const media = eventData.media.find((m) => m.role === 'header');
		if (!media?.content) return null;
		const url = mediaUrl({ did, blob: media.content });
		if (!url) return null;
		return { url, alt: media.alt || eventData.name, aspectRatio: media.aspect_ratio };
	});

	// Prefer native media, then external posters.
	let displayImage = $derived(thumbnailImage ?? bannerImage ?? getEventExternalImage(eventData));
	let imageAspectRatio = $derived.by(() => {
		const ratio = displayImage?.aspectRatio;
		if (!ratio || ratio.width <= 0 || ratio.height <= 0) return null;
		const value = ratio.width / ratio.height;
		return Number.isFinite(value) && value > 0 ? value : null;
	});
	let showBanner = $derived(
		(!thumbnailImage && !!bannerImage) || (imageAspectRatio !== null && imageAspectRatio >= 2)
	);
	let frameAspectRatio = $derived.by(() => {
		if (imageAspectRatio === null) return showBanner ? 3 : 1;
		// Keep natural proportions near each layout; crop extreme shapes to a capped frame.
		return showBanner
			? Math.min(4, Math.max(2, imageAspectRatio))
			: Math.min(1.5, Math.max(0.75, imageAspectRatio));
	});

	let isOngoing = $derived(isEventOngoing(eventData.startsAt, eventData.endsAt));
	let isPast = $derived(endDate ? endDate < new Date() : false);

	let streamPlaceHandle = $derived.by(() => {
		const uris = eventData.uris;
		if (!uris) return null;
		for (const { uri } of uris) {
			const stream = eventStreamLink(uri);
			if (stream) return stream.actor;
		}
		return null;
	});

	// The record's own address, which isn't in its creator's repo for every event (one in a space).
	let eventUri = $derived(eventData.uri || `at://${did}/community.lexicon.calendar.event/${rkey}`);

	let ogImageUrl = $derived(data.ogImage ?? `${pageUrl.origin}${pageUrl.pathname}/og.png`);

	let isOwner = $derived(!embedMode && viewer.isLoggedIn && viewer.did === did);

	let speakers = $derived(data.speakerProfiles ?? []);

	// Conference: when this event is a conference, render its talks as a timetable.
	let isConference = $derived(isConferenceEvent(eventData));
	// An app without an editor has nothing to offer the owner here.
	let ownerActions = $derived(isOwner && !!(editUrl || (isConference && talksUrl)));
	let eventActor = $derived(hostProfile?.handle || did);
	let conferenceRooms = $derived(getConferenceRooms(eventData));
	let scheduleEvents = $derived(
		isConference
			? toScheduleEvents(data.conferenceTalks ?? [], eventUri, data.conferenceTalkDescriptions).map(
					(talk) => (talk.did === did ? talk : { ...talk, actor: talk.did })
				)
			: []
	);

	// Imported events can opt out of atmo's own RSVPs (rsvpMode === 'external_only').
	// In that case we hide the RSVP controls and link out to the original event page.
	let externalSource = $derived(
		(eventData.additionalData as Record<string, unknown> | undefined)?.externalSource as
			{ url?: string; rsvpMode?: 'external_only' | 'atmo_too' } | undefined
	);
	let rsvpExternalOnly = $derived(
		externalSource?.rsvpMode === 'external_only' && !!externalSource?.url
	);

	let vodCurrentTime = $state(0);
	let vodApi: VodPlayerApi | undefined = $state();

	let attendeesRef: EventAttendees | undefined = $state();
	let viewerRsvpStatusOverride: 'going' | 'interested' | 'notgoing' | null | undefined =
		$state(undefined);
	let viewerRsvpStatus = $derived(
		viewerRsvpStatusOverride === undefined
			? (data.viewerRsvpStatus ?? null)
			: viewerRsvpStatusOverride
	);

	function handleRsvp(status: 'going' | 'interested') {
		if (!viewer.did) return;
		attendeesRef?.addAttendee(
			{
				did: viewer.did,
				status,
				avatar: viewer.avatar,
				name: viewer.displayName || viewer.handle || viewer.did,
				handle: viewer.handle,
				url: urls.profile(viewer.handle || viewer.did)
			},
			viewerRsvpStatus
		);
		viewerRsvpStatusOverride = status;
		if (status === 'interested' || !share) return;
		shareModalTitle = "You're going!";
		shareModalText = `I'm going to "${eventData.name}".\n\n${shareUrl}`;
		canSetEventComments = false;
		showShareModal = true;
	}

	function handleRsvpCancel() {
		if (!viewer.did) return;
		attendeesRef?.removeAttendee(viewer.did, viewerRsvpStatus);
		viewerRsvpStatusOverride = null;
	}
</script>

<ThemeApply accentColor={theme.accentColor} baseColor={theme.baseColor} />
<div class="motion-reduce:hidden">
	<ThemeBackground {theme} />
</div>

<div class="min-h-screen px-6 py-12 sm:py-12">
	<div class="mx-auto max-w-3xl">
		<!-- Full-width banner for headers and wide thumbnails -->
		{#if showBanner && displayImage}
			<img
				src={displayImage.url}
				alt={displayImage.alt}
				loading="eager"
				class="mb-8 block w-full rounded-panel border border-base-300 object-cover dark:border-[color-mix(in_srgb,var(--base-800)_80%,var(--base-950))]"
				style:aspect-ratio={frameAspectRatio}
			/>
		{/if}

		<!-- Two-column layout: image left, details right -->
		<div
			class="grid grid-cols-1 gap-8 md:grid-cols-[14rem_1fr] md:grid-rows-[auto_1fr] md:gap-x-10 md:gap-y-6 lg:grid-cols-[16rem_1fr]"
		>
			<!-- Thumbnail image and owner controls (left column) -->
			{#if !showBanner || ownerActions}
				<div class="order-1 max-w-sm md:order-0 md:col-start-1 md:max-w-none">
					{#if displayImage && !showBanner}
						<img
							src={displayImage.url}
							alt={displayImage.alt}
							loading="eager"
							class="block w-full rounded-panel border border-base-300 object-cover dark:border-[color-mix(in_srgb,var(--base-800)_80%,var(--base-950))]"
							style:aspect-ratio={frameAspectRatio}
						/>
					{:else if !showBanner}
						<div
							class="aspect-square w-full overflow-hidden rounded-panel border border-base-300 dark:border-[color-mix(in_srgb,var(--base-800)_80%,var(--base-950))] [&>svg]:h-full [&>svg]:w-full"
						>
							<Avatar
								size={256}
								name={data.rkey}
								variant="marble"
								colors={['#92A1C6', '#146A7C', '#F0AB3D', '#C271B4', '#C20D90']}
								square
							/>
						</div>
					{/if}
					{#if ownerActions}
						{#if editUrl}
							<Button href={editUrl} class={showBanner ? 'w-full' : 'mt-9 w-full'}>
								Edit Event
							</Button>
						{/if}
						{#if isConference && talksUrl}
							<Button href={talksUrl} variant="secondary" class="mt-2 w-full">Manage talks</Button>
						{/if}
					{/if}
				</div>
			{/if}

			<!-- Right column: event details -->
			<div class="order-2 min-w-0 md:order-0 md:col-start-2 md:row-span-2 md:row-start-1">
				<div class="mb-2">
					<h1
						class="text-3xl leading-tight font-semibold tracking-tight text-base-900 sm:text-4xl dark:text-base-50"
					>
						{eventData.name}
					</h1>
				</div>

				<EventBadges mode={eventData.mode} {isOngoing} />

				<EventDateBlock {startDate} {endDate} />

				<EventLocationBlock {locations} />

				<!-- Part of: link back to the parent conference -->
				{#if data.parentEvent}
					{@const parentActor = data.parentEventActor ?? data.parentEvent.did}
					<div
						class="mt-8 mb-2 justify-center rounded-2xl border border-base-200 bg-base-100 p-4 dark:border-base-800 dark:bg-base-950/50"
					>
						<p
							class="mb-3 text-xs font-semibold tracking-wider text-base-600 uppercase dark:text-base-400"
						>
							Part of
						</p>
						<EventCard
							event={data.parentEvent}
							actor={parentActor}
							href={urls.event(parentActor, data.parentEvent.rkey)}
						/>
						<Button
							href={data.parentScheduleUrl ?? urls.event(parentActor, data.parentEvent.rkey)}
							size="lg"
							class="mt-6 w-full"
						>
							See full schedule
						</Button>
					</div>
				{/if}

				{#if !isPast}
					{#if eventData.rsvpExpected !== false && rsvpExternalOnly && externalSource?.url}
						<ExternalRsvpNotice url={externalSource.url} />
					{:else}
						<EventRsvp
							{eventUri}
							eventCid={eventData.cid ?? null}
							rsvpExpected={eventData.rsvpExpected}
							initialRsvpStatus={data.viewerRsvpStatus}
							initialRsvpRkey={data.viewerRsvpRkey}
							{adapter}
							{viewer}
							onrsvp={handleRsvp}
							oncancel={handleRsvpCancel}
						/>
					{/if}
				{/if}

				<!-- Live stream -->
				{#if isOngoing && streamPlaceHandle}
					<div class="mt-8 mb-8">
						<p
							class="mb-3 text-xs font-semibold tracking-wider text-base-600 uppercase dark:text-base-400"
						>
							Live now
						</p>
						<StreamPlacePlayer handle={streamPlaceHandle} title={eventData.name} />
					</div>
				{/if}

				<!-- About, comments, linked photo albums and link collections -->
				{#if contentTabs.length}
					<div class="mt-8 mb-8">
						{#if contentTabs.length > 1}
							<ToggleGroup
								type="single"
								bind:value={
									() => activeTab ?? '',
									(value) => {
										if (contentTabs.some((tab) => tab.value === value)) aboutCommentsTab = value;
									}
								}
								class="mb-4 w-fit"
								size="xs"
								aria-label="Event content"
							>
								{#each contentTabs as tab (tab.value)}<ToggleGroupItem value={tab.value}
										>{tab.label}</ToggleGroupItem
									>{/each}
							</ToggleGroup>
						{:else}
							<p
								class="mb-3 text-xs font-semibold tracking-wider text-base-600 uppercase dark:text-base-400"
							>
								{contentTabs[0].label}
							</p>
						{/if}
						{#if activeTab === 'about'}
							<RichText
								content={data.description}
								text={eventData.description ?? ''}
								facets={eventData.facets}
								mentionUrl={urls.profile}
								socialClient={viewer.preferredSocialClient}
								detectLinks
								headingOffset={1}
								embeds={descriptionEmbeds}
								{embedData}
								class="text-base-700 dark:text-base-300"
							/>
						{:else if activeTab === 'comments' && eventData.bskyPostRef?.uri}
							<EventComments
								postUri={eventData.bskyPostRef.uri}
								socialClient={viewer.preferredSocialClient}
							/>
						{/if}
						{#if photosOpened && photoLinks.length}
							<div hidden={activeTab !== 'photos'} class="space-y-8">
								{#each photoLinks as link, i (`${link.uri}-${i}`)}<GrainAlbumView
										reference={link.uri}
										title={link.name}
										loadAlbum={adapter.linkedRecords?.getGrainGallery}
									/>{/each}
							</div>
						{/if}
						{#if collectionsOpened && collectionLinks.length}
							<div hidden={activeTab !== 'collections'} class="space-y-8">
								{#each collectionLinks as link, i (`${link.uri}-${i}`)}<SembleCollectionView
										reference={link.uri}
										title={link.name}
										loadCollection={adapter.linkedRecords?.getSembleCollection}
									/>{/each}
							</div>
						{/if}
					</div>
				{/if}

				<!-- Recording -->
				{#if data.vod}
					<div class="mt-8 mb-8">
						<p
							class="mb-3 text-xs font-semibold tracking-wider text-base-600 uppercase dark:text-base-400"
						>
							Recording
						</p>
						<VodPlayer
							playlistUrl={data.vod.playlistUrl}
							title={eventData.name}
							subtitlesUrl={data.vod.subtitlesUrl}
							bind:currentTime={vodCurrentTime}
							bind:api={vodApi}
						/>
					</div>
				{/if}

				<EventLocationMap {geoLocation} />
			</div>

			<!-- Left column: sidebar info -->
			<div class="order-3 space-y-6 md:order-0 md:col-start-1">
				<EventHostedBy {hostProfile} {hostUrl} {did} {speakers} />

				<EventLinksList uris={sidebarLinks} />

				<AddToCalendarButton {eventData} {eventUri} pageHref={pageUrl.href} />
				{@render extraActions?.()}

				<EventAttendees
					bind:this={attendeesRef}
					going={attendees.going}
					interested={attendees.interested}
					goingCount={attendees.goingCount}
					interestedCount={attendees.interestedCount}
					footer={embedMode ? undefined : attendeeActions}
					loadAll={loadAttendees}
				/>
			</div>
		</div>

		<!-- Conference timetable: talks belonging to this conference event -->
		{#if isConference && scheduleEvents.length > 0}
			<div class="mt-12">
				<ConferenceTimetable
					{scheduleEvents}
					tz={data.conferenceTimezone ?? eventData.timezone ?? 'UTC'}
					{eventActor}
					{adapter}
					{viewer}
					rooms={conferenceRooms}
					rsvpStatuses={data.conferenceRsvpStatuses}
					rsvpRkeys={data.conferenceRsvpRkeys}
					eventVods={data.conferenceVods}
					loggedIn={data.loggedIn}
				/>
			</div>
		{/if}
	</div>
</div>

<ShareModal
	bind:open={showShareModal}
	url={shareUrl}
	title={shareModalTitle}
	shareText={shareModalText}
	eventName={eventData.name}
	{ogImageUrl}
	{canSetEventComments}
	eventDid={did}
	eventRkey={rkey}
	eventDescription={data.description
		? richTextToPlainText(data.description)
		: eventData.description}
	{adapter}
	{viewer}
/>
