<script lang="ts">
	import { onMount } from "svelte";
	import { ExternalLink, X } from "@lucide/svelte";
	import { SUBJECTS } from "@coderius/shared/sites";
	import {
		EIGEN_KLEUR,
		type Kleur,
		type Niveau,
		cursusNiveaus,
		korteNaam,
		voorkennisVan,
	} from "$lib/niveaus";
	import { cn } from "$lib/utils";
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
	// De andere cursussen die in een balk voorkomen, één keer, voor de legenda.
	const andereInBalken = $derived(
		[...new Map(rijen.flatMap((r) => r.niveaus.flatMap((n) => n.anderen)).map((a) => [a.id, a])).values()],
	);
	// Wat de balk laat zien, in woorden: "20 in Fullstack · 2 ook in Python".
	const verdeling = (cursus: string, n: Niveau) =>
		[
			`${n.eigen} in ${korteNaam(cursus)}`,
			...n.anderen.flatMap((a) => [
				...(a.alleen > 0 ? [`${a.alleen} uit ${a.label}`] : []),
				...(a.ook > 0 ? [`${a.ook} ook in ${a.label}`] : []),
			]),
		].join(" · ");

	// Een deel van de balk heeft zijn kleur in licht en donker thema in twee
	// variabelen, zodat de klassen van Tailwind vast zijn.
	const kleur = (k: Kleur) => `--k: ${k.licht}; --kd: ${k.donker}`;
	// Vol: alleen in die cursus geleerd. Gestreept: de cursus zelf leert het
	// ook, met een les in die cursus erbij. De strepen zeggen het ook zonder kleur.
	const vlak = "bg-[var(--k)] dark:bg-[var(--kd)]";
	const streep =
		"bg-[image:repeating-linear-gradient(135deg,var(--k)_0_3px,transparent_3px_5px)] dark:bg-[image:repeating-linear-gradient(135deg,var(--kd)_0_3px,transparent_3px_5px)]";
	const leerdoelen = (n: number) => `${n} ${n === 1 ? "leerdoel" : "leerdoelen"}`;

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
	<!-- Past op één laptopscherm (1280×720 en 1366×768, met de footer): een
	     docent ziet alle cursussen en niveaus tegelijk. Wat daarvoor weg is:
	     de omschrijving van een cursus (staat bij Curriculum), Hoort ook bij,
	     de legenda bij elke balk (één legenda erboven) en de lijsten onder de
	     tabel (Python en Linux staan in de balken). Een regel die niet past,
	     eindigt op een beletselteken, met de hele tekst in de tooltip. -->
	<section class="pt-4 pb-2">
		<h1 class="text-2xl font-bold tracking-tight sm:text-3xl">Niveaus</h1>
		<p class="mt-0.5 max-w-4xl text-sm text-muted-foreground">
			Elk niveau linkt naar de leerdoelen waarop je beoordeelt. De balk laat zien welk deel je
			leerlingen in een andere cursus leren.
		</p>
	</section>

	<DocentTabs />

	{#if VAKKEN.length > 1}
		<section aria-label="Filters" class="mb-3 flex flex-wrap items-center gap-2">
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

	<!-- Eén legenda voor alle balken: grijs is de cursus zelf, een kleur is de
	     andere cursus, vol als je het alleen daar leert en gestreept als de
	     cursus het zelf ook leert. -->
	<section aria-label="Uitleg bij de balken" class="mb-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
		<span class="inline-flex items-center gap-1.5">
			<span class={cn("h-2 w-4 rounded-sm", vlak)} style={kleur(EIGEN_KLEUR)} aria-hidden="true"></span>
			in de cursus zelf
		</span>
		{#each andereInBalken as a (a.id)}
			<span class="inline-flex items-center gap-1.5">
				<span class={cn("h-2 w-4 rounded-sm", vlak)} style={kleur(a.kleur)} aria-hidden="true"></span>
				<span class="inline-flex items-center gap-1 text-foreground"><Merk id={a.id} class="size-3.5" />{a.label}</span>
			</span>
		{/each}
		<span class="inline-flex items-center gap-1.5">
			<span class="h-2 w-4 rounded-sm bg-[image:repeating-linear-gradient(135deg,var(--color-muted-foreground)_0_3px,transparent_3px_5px)]" aria-hidden="true"></span>
			gestreept: de cursus leert het zelf ook
		</span>
	</section>

	<section aria-label="Cursussen en hun niveaus" class="mb-4">
		<div class="overflow-x-auto rounded-xl border">
			<!-- Op de telefoon staan rij en cel als flex en blok; dan laat Safari de
			     betekenis van de tabel vallen voor een schermlezer. De rollen houden hem. -->
			<!-- svelte-ignore a11y_no_redundant_roles -->
			<table class="w-full text-sm" role="table">
				<thead class="sr-only">
					<tr>
						<th scope="col">Cursus</th>
						<th scope="col">Niveaus</th>
					</tr>
				</thead>
				<tbody>
					{#each rijen as r, i (r.cursus.id)}
						<!-- svelte-ignore a11y_no_redundant_roles -->
						<tr class={cn("align-top max-sm:flex max-sm:flex-col", i > 0 && "border-t")} role="row">
							<td class="px-3 py-2 sm:w-44 lg:w-52" role="cell">
								<div class="flex items-start gap-2">
									<Merk id={r.cursus.id} class="mt-0.5 size-5" />
									<div class="min-w-0">
										<a href={r.overzicht} target="_blank" rel="noopener noreferrer" class={cn(link, "font-medium")}>
											{r.cursus.label}
											<ExternalLink class="size-3 text-muted-foreground" aria-hidden="true" />
										</a>
										{#if r.vergelijken}
											<a href={r.vergelijken} target="_blank" rel="noopener noreferrer" class={cn(link, "text-xs text-muted-foreground hover:text-foreground")}>
												Niveaus vergelijken
												<ExternalLink class="size-3" aria-hidden="true" />
											</a>
										{/if}
									</div>
								</div>
							</td>
							<td class="px-3 py-2 max-sm:pt-0" role="cell">
								<ul class="grid gap-2 md:grid-cols-2 lg:grid-cols-3">
									{#each r.niveaus as n (n.id)}
										<li class="flex flex-col gap-1 rounded-md border bg-card px-2.5 py-1.5 text-card-foreground">
											<a href={n.url} target="_blank" rel="noopener noreferrer" class="group flex items-baseline justify-between gap-2 rounded-sm focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none">
												<span class="inline-flex items-center gap-1 font-semibold underline-offset-2 group-hover:underline">
													{n.label}
													<ExternalLink class="size-3 text-muted-foreground" aria-hidden="true" />
												</span>
												<span class="inline-flex items-baseline gap-1.5 text-xs text-muted-foreground">
													{leerdoelen(n.aantal)}
													{#if n.tentamen}
														<span class="rounded-full bg-muted px-1.5 font-medium text-foreground">tentamen</span>
													{/if}
												</span>
											</a>
											{#if n.anderen.length > 0}
												<!-- De balk is voor het oog; de aantallen staan eronder als tekst. -->
												<div class="flex h-1.5 w-full gap-0.5 overflow-hidden rounded-full" aria-hidden="true">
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
												<p class="truncate text-xs text-muted-foreground" title={verdeling(r.cursus.label, n)}>{verdeling(r.cursus.label, n)}</p>
											{/if}
											{#if voorkennisVan(r.cursus, n.id).length > 0}
												<p class="mt-auto truncate text-xs text-muted-foreground" title={`Voorkennis: ${voorkennisVan(r.cursus, n.id).map((v) => v.label).join(", ")}`}>
													Voorkennis:
													{#each voorkennisVan(r.cursus, n.id) as v, j (v.label)}{#if v.url}<a href={v.url} target="_blank" rel="noopener noreferrer" class="text-foreground underline-offset-2 hover:underline">{v.label}</a>{:else}<span class="text-foreground">{v.label}</span>{/if}{j < voorkennisVan(r.cursus, n.id).length - 1 ? ", " : ""}{/each}
												</p>
											{:else}
												<p class="mt-auto text-xs text-muted-foreground">Geen voorkennis nodig</p>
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
</main>
