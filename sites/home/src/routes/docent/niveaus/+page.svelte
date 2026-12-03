<script lang="ts">
	import { onMount } from "svelte";
	import { ExternalLink, X } from "@lucide/svelte";
	import { SUBJECTS } from "@coderius/shared/sites";
	import { bijNaam, cursusNiveaus, hoortBij, zonderLeerdoelen } from "$lib/niveaus";
	import { cn } from "$lib/utils";
	import DocentTabs from "$lib/components/DocentTabs.svelte";
	import FilterDropdown from "$lib/components/FilterDropdown.svelte";
	import { vakVanHost } from "$lib/vakken";

	// Vakfilter zoals op het curriculum, maar alleen als er cursussen met
	// leerdoelen in meer dan één vak zijn.
	const VAKKEN = SUBJECTS.filter((v) => cursusNiveaus.some((r) => r.cursus.subject === v.id));
	let vakken = $state<string[]>([]);
	onMount(() => {
		const vak = vakVanHost(location.hostname);
		if (vak && VAKKEN.some((v) => v.id === vak)) vakken = [vak];
	});

	const vanVak = (subject: string) => vakken.length === 0 || vakken.includes(subject);
	const rijen = $derived(cursusNiveaus.filter((r) => vanVak(r.cursus.subject)));
	// Zonder eigen leerdoelen: eerst wat wel bij een niveau van een andere
	// cursus hoort (Linux bij Fullstack niveau 3), dan de rest.
	const onderdeel = $derived(zonderLeerdoelen.filter((c) => vanVak(c.subject) && hoortBij[c.id]));
	const zonder = $derived(zonderLeerdoelen.filter((c) => vanVak(c.subject) && !hoortBij[c.id]));

	const link = "inline-flex items-center gap-1 underline-offset-2 hover:underline";
	const niveauLink =
		"inline-flex items-baseline gap-1.5 rounded-full border px-3 py-1 text-sm transition-colors hover:border-primary hover:bg-primary/10 focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none";
</script>

<svelte:head>
	<title>Voor docenten: niveaus</title>
	<meta
		name="description"
		content="Welke niveaus elke cursus heeft, met per niveau een link naar de leerdoelen waarop je beoordeelt."
	/>
</svelte:head>

<main class="mx-auto max-w-[100rem] px-4">
	<section class="pt-6 pb-4">
		<h1 class="text-2xl font-bold tracking-tight sm:text-3xl">Niveaus</h1>
		<p class="mt-1 max-w-3xl text-muted-foreground">
			Welke niveaus elke cursus heeft. Een niveau hoort bij zijn cursus: Niveau 2 van de ene cursus
			vraagt iets anders dan Niveau 2 van een andere. Per niveau staan op de cursussite de leerdoelen
			waarop je beoordeelt, met de les waar je leerlingen ze leren. Leren ze een deel daarvan in een
			andere cursus, dan staat die erbij.
		</p>
	</section>

	<DocentTabs />

	{#if VAKKEN.length > 1}
		<section aria-label="Filters" class="mb-6 flex flex-wrap items-center gap-2">
			<FilterDropdown label="Vak" opties={VAKKEN.map((v) => ({ waarde: v.id, label: v.label }))} bind:gekozen={vakken} />
			{#each vakken as v (v)}
				<button
					type="button"
					class="inline-flex items-center gap-1 rounded-full border border-primary bg-primary py-1 pr-2 pl-3 text-sm text-primary-foreground transition-colors hover:bg-primary/90 focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none"
					aria-label={`Vak ${SUBJECTS.find((s) => s.id === v)?.label ?? v} weghalen`}
					onclick={() => (vakken = vakken.filter((x) => x !== v))}
				>
					{SUBJECTS.find((s) => s.id === v)?.label ?? v}
					<X class="size-3.5" aria-hidden="true" />
				</button>
			{/each}
		</section>
	{/if}

	<section aria-label="Cursussen en hun niveaus" class="mb-8">
		<div class="overflow-x-auto rounded-xl border">
			<table class="w-full text-sm">
				<thead class="bg-muted/50 text-left text-xs uppercase tracking-wide text-muted-foreground">
					<tr>
						<th scope="col" class="px-3 py-2">Cursus</th>
						<th scope="col" class="px-3 py-2">Niveaus</th>
					</tr>
				</thead>
				<tbody>
					{#each rijen as r (r.cursus.id)}
						<tr class="border-t align-top">
							<td class="px-3 py-3">
								<a href={r.overzicht} target="_blank" rel="noopener noreferrer" class={cn(link, "font-medium")}>
									{r.cursus.label}
									<ExternalLink class="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
								</a>
								<p class="text-xs text-muted-foreground">{r.cursus.description}</p>
								{#if hoortBij[r.cursus.id]}
									<p class="mt-1 text-xs">Hoort ook bij {hoortBij[r.cursus.id].map(bijNaam).join(", ")}</p>
								{/if}
							</td>
							<td class="px-3 py-3">
								<ul class="flex flex-wrap items-start gap-2">
									{#each r.niveaus as n (n.id)}
										<li class="flex flex-col items-start gap-0.5">
											<a href={n.url} target="_blank" rel="noopener noreferrer" class={niveauLink}>
												<span class="font-medium">{n.label}</span>
												<span class="text-xs text-muted-foreground">
													{n.tentamen ? "tentamen" : `${n.aantal} leerdoelen`}
												</span>
											</a>
											{#each n.anderen as a (a.id)}
												<span class="px-3 text-xs text-muted-foreground">
													waarvan {a.aantal} uit
													<a href={a.url} target="_blank" rel="noopener noreferrer" class="text-foreground underline-offset-2 hover:underline">{a.label}</a>
												</span>
											{/each}
										</li>
									{/each}
									{#if r.vergelijken}
										<li>
											<a href={r.vergelijken} target="_blank" rel="noopener noreferrer" class={cn(link, "px-1 py-1 text-sm")}>
												Niveaus vergelijken
												<ExternalLink class="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
											</a>
										</li>
									{/if}
								</ul>
							</td>
						</tr>
					{/each}
				</tbody>
			</table>
		</div>
	</section>

	{#if onderdeel.length > 0}
		<section aria-label="Onderdeel van een andere cursus" class="mb-6">
			<h2 class="mb-1 text-base font-semibold">Zonder eigen leerdoelen, wel onderdeel van een andere cursus</h2>
			<ul class="space-y-1 text-sm text-muted-foreground">
				{#each onderdeel as c (c.id)}
					<li>
						<a href={c.link} target="_blank" rel="noopener noreferrer" class="font-medium text-foreground underline-offset-2 hover:underline">{c.label}</a>
						hoort bij {hoortBij[c.id].map(bijNaam).join(", ")}
					</li>
				{/each}
			</ul>
		</section>
	{/if}

	{#if zonder.length > 0}
		<section aria-label="Cursussen zonder leerdoelen" class="mb-10">
			<h2 class="mb-1 text-base font-semibold">Nog zonder leerdoelen</h2>
			<p class="text-sm text-muted-foreground">
				{#each zonder as c, i (c.id)}<a href={c.link} target="_blank" rel="noopener noreferrer" class="underline-offset-2 hover:underline">{c.label}</a>{i < zonder.length - 1 ? ", " : ""}{/each}
			</p>
		</section>
	{/if}
</main>
