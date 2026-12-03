<script lang="ts">
	import { onMount } from "svelte";
	import { ExternalLink, X } from "@lucide/svelte";
	import { SITES_BY_ID, SUBJECTS } from "@coderius/shared/sites";
	import {
		EIGEN_KLEUR,
		type Kleur,
		bijNaam,
		cursusNiveaus,
		hoortBij,
		korteNaam,
		zonderLeerdoelen,
	} from "$lib/niveaus";
	import { cn } from "$lib/utils";
	import { type Activity, werktInVan } from "$lib/Curriculum";
	import DocentTabs from "$lib/components/DocentTabs.svelte";
	import FilterDropdown from "$lib/components/FilterDropdown.svelte";
	import Merk from "$lib/components/Merk.svelte";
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

	// Een deel van de balk heeft zijn kleur in licht en donker thema in twee
	// variabelen, zodat de klassen van Tailwind vast zijn.
	const kleur = (k: Kleur) => `--k: ${k.licht}; --kd: ${k.donker}`;
	// Vol: alleen in die cursus geleerd. Gestreept: de cursus zelf leert het
	// ook, met een les in die cursus erbij. De strepen zeggen het ook zonder kleur.
	const vlak = "bg-[var(--k)] dark:bg-[var(--kd)]";
	const streep =
		"bg-[image:repeating-linear-gradient(135deg,var(--k)_0_3px,transparent_3px_5px)] dark:bg-[image:repeating-linear-gradient(135deg,var(--kd)_0_3px,transparent_3px_5px)]";
	const leerdoelen = (n: number) => `${n} ${n === 1 ? "leerdoel" : "leerdoelen"}`;
	// De voorkennis: de cursussen uit de registry, en het deel van een cursus
	// waarin je werkt (VS Code voor Python), met een link naar dat deel.
	const voorkennis = (c: Activity) => [
		...c.requires.map((id) => ({ id, label: SITES_BY_ID[id]?.label ?? id, url: null })),
		...werktInVan(c).map((w) => ({ id: w.site, label: w.label, url: w.url })),
	];

	const link = "inline-flex items-center gap-1 underline-offset-2 hover:underline";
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
			<!-- Op de telefoon staan rij en cel als flex en blok; dan laat Safari de
			     betekenis van de tabel vallen voor een schermlezer. De rollen houden hem. -->
			<!-- svelte-ignore a11y_no_redundant_roles -->
			<table class="w-full text-sm" role="table">
				<thead class="bg-muted/50 max-sm:hidden text-left text-xs uppercase tracking-wide text-muted-foreground">
					<tr>
						<th scope="col" class="px-3 py-2">Cursus</th>
						<th scope="col" class="px-3 py-2">Niveaus</th>
					</tr>
				</thead>
				<tbody>
					{#each rijen as r (r.cursus.id)}
						<!-- svelte-ignore a11y_no_redundant_roles -->
						<tr class="border-t align-top max-sm:flex max-sm:flex-col" role="row">
							<td class="px-3 py-3 sm:w-64 lg:w-72" role="cell">
								<div class="flex items-start gap-2">
									<Merk id={r.cursus.id} class="mt-0.5 size-6" />
									<div>
										<a href={r.overzicht} target="_blank" rel="noopener noreferrer" class={cn(link, "font-medium")}>
											{r.cursus.label}
											<ExternalLink class="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
										</a>
										<p class="text-xs text-muted-foreground">{r.cursus.description}</p>
										{#if hoortBij[r.cursus.id]}
											<p class="mt-1 text-xs">
												Hoort ook bij
												{#each hoortBij[r.cursus.id] as h, i (h.cursus.id)}<span class="inline-flex items-baseline gap-1 whitespace-nowrap"><Merk id={h.cursus.id} class="size-3.5 self-center" />{bijNaam(h)}</span>{i < hoortBij[r.cursus.id].length - 1 ? ", " : ""}{/each}
											</p>
										{/if}
										{#if r.vergelijken}
											<a href={r.vergelijken} target="_blank" rel="noopener noreferrer" class={cn(link, "mt-2 text-xs font-medium")}>
												Niveaus vergelijken
												<ExternalLink class="size-3 text-muted-foreground" aria-hidden="true" />
											</a>
										{/if}
									</div>
								</div>
							</td>
							<td class="px-3 py-3 max-sm:pt-0" role="cell">
								<!-- Elk niveau is een kaart: bovenaan het niveau met zijn leerdoelen, dan
								     wat elders geleerd wordt, onderaan de voorkennis. In een raster staan de
								     kaarten van alle cursussen even breed onder elkaar. -->
								<ul class="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
									{#each r.niveaus as n (n.id)}
										<li class="flex flex-col gap-2.5 rounded-lg border bg-card p-3 text-card-foreground shadow-xs">
											<a href={n.url} target="_blank" rel="noopener noreferrer" class="group flex items-baseline justify-between gap-2 rounded-sm focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none">
												<span class="inline-flex items-center gap-1 font-semibold underline-offset-2 group-hover:underline">
													{n.label}
													<ExternalLink class="size-3.5 text-muted-foreground" aria-hidden="true" />
												</span>
												<span class="inline-flex items-baseline gap-1.5 text-xs text-muted-foreground">
													{leerdoelen(n.aantal)}
													{#if n.tentamen}
														<span class="rounded-full bg-muted px-1.5 py-0.5 font-medium text-foreground">tentamen</span>
													{/if}
												</span>
											</a>
											{#if n.anderen.length > 0}
												<!-- Welk deel van de leerdoelen in een andere cursus geleerd wordt:
												     grijs alleen in de cursus zelf, vol alleen in de andere cursus,
												     gestreept in allebei. De aantallen staan eronder als tekst; de
												     balk is voor het oog. -->
												<div class="flex flex-col gap-1.5">
													<div class="flex h-2 w-full gap-0.5 overflow-hidden rounded-full" aria-hidden="true">
														{#if n.eigen > 0}
															<span class={vlak} style={`flex: ${n.eigen} 1 0%; ${kleur(EIGEN_KLEUR)}`} title={`${leerdoelen(n.eigen)} alleen in ${korteNaam(r.cursus.label)}`}></span>
														{/if}
														{#each n.anderen as a (a.id)}
															{#if a.alleen > 0}
																<span class={vlak} style={`flex: ${a.alleen} 1 0%; ${kleur(a.kleur)}`} title={`${leerdoelen(a.alleen)} leer je in ${a.label}`}></span>
															{/if}
															{#if a.ook > 0}
																<span class={streep} style={`flex: ${a.ook} 1 0%; ${kleur(a.kleur)}`} title={`${leerdoelen(a.ook)} leer je ook in ${a.label}`}></span>
															{/if}
														{/each}
													</div>
													<ul class="flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-muted-foreground">
														<li class="inline-flex items-center gap-1">
															<span class={cn("size-2.5 shrink-0 rounded-sm", vlak)} style={kleur(EIGEN_KLEUR)} aria-hidden="true"></span>
															{n.eigen} in {korteNaam(r.cursus.label)}
														</li>
														{#each n.anderen as a (a.id)}
															{#each [{ n: a.alleen, ook: false }, { n: a.ook, ook: true }].filter((d) => d.n > 0) as d (d.ook)}
																<li class="inline-flex items-center gap-1">
																	<span class={cn("size-2.5 shrink-0 rounded-sm", d.ook ? streep : vlak)} style={kleur(a.kleur)} aria-hidden="true"></span>
																	{d.n} {d.ook ? "ook in" : "uit"}
																	<a href={a.url} target="_blank" rel="noopener noreferrer" class="inline-flex items-center gap-1 text-foreground underline-offset-2 hover:underline">
																		<Merk id={a.id} class="size-3.5" />{a.label}
																	</a>
																</li>
															{/each}
														{/each}
													</ul>
												</div>
											{/if}
											<!-- De voorkennis staat bij elk niveau, ook al is hij bij elk niveau van
											     een cursus gelijk: een docent kijkt naar één niveau tegelijk. -->
											{#if voorkennis(r.cursus).length > 0}
												<p class="mt-auto border-t pt-2 text-xs text-muted-foreground">
													Voorkennis:
													{#each voorkennis(r.cursus) as v, i (v.label)}<span class="inline-flex items-baseline gap-1 whitespace-nowrap text-foreground"><Merk id={v.id} class="size-3.5 self-center" />{#if v.url}<a href={v.url} target="_blank" rel="noopener noreferrer" class="underline-offset-2 hover:underline">{v.label}</a>{:else}{v.label}{/if}</span>{i < voorkennis(r.cursus).length - 1 ? ", " : ""}{/each}
												</p>
											{/if}
										</li>
									{/each}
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
					<li class="flex items-start gap-1.5">
						<Merk id={c.id} class="mt-0.5 size-4" />
						<span>
						<a href={c.link} target="_blank" rel="noopener noreferrer" class="font-medium text-foreground underline-offset-2 hover:underline">{c.label}</a>
						hoort bij {hoortBij[c.id].map(bijNaam).join(", ")}
						</span>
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
