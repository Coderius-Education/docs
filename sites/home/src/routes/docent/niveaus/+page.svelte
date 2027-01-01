<script lang="ts">
	import Deelplaatje from "$lib/components/Deelplaatje.svelte";
	import { onMount } from "svelte";
	import { ExternalLink, X } from "@lucide/svelte";
	import { SUBJECTS } from "@coderius/shared/sites";
	import {
		type Niveau,
		cursusNiveaus,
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
	// Wat elders geleerd wordt, in woorden: "10 uit Linux" als je het alleen daar
	// leert, "2 ook in Python" als de cursus het zelf ook leert.
	const elders = (n: Niveau) =>
		n.anderen
			.flatMap((a) => [
				...(a.alleen > 0 ? [`${a.alleen} uit ${a.label}`] : []),
				...(a.ook > 0 ? [`${a.ook} ook in ${a.label}`] : []),
			])
			.join(" · ");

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

<Deelplaatje />

<main class="mx-auto max-w-[100rem] px-4">
	<!-- Past op één laptopscherm (1280×720 en 1366×768, met de footer): een
	     docent ziet alle cursussen en niveaus tegelijk. Wat daarvoor weg is:
	     de omschrijving van een cursus (staat bij Curriculum), Hoort ook bij en
	     de lijsten onder de tabel (Python en Linux staan bij de niveaus). Een
	     balk per niveau is ook weg: hij zei niets wat de regel met aantallen
	     niet zegt, en zonder kon de tekst een derde groter. Een regel die niet
	     past, eindigt op een beletselteken, met de hele tekst in de tooltip. -->
	<section class="pt-4 pb-2">
		<h1 class="text-2xl font-bold tracking-tight sm:text-3xl">Niveaus</h1>
		<p class="mt-0.5 text-base text-muted-foreground">
			Per niveau de leerdoelen waarop je beoordeelt, wat je leerlingen daarvan in een andere cursus
			leren, en wat ze vooraf moeten kennen.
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

	<section aria-label="Cursussen en hun niveaus" class="mb-2">
		<div class="overflow-x-auto rounded-xl border">
			<!-- Op de telefoon staan rij en cel als flex en blok; dan laat Safari de
			     betekenis van de tabel vallen voor een schermlezer. De rollen houden hem. -->
			<!-- svelte-ignore a11y_no_redundant_roles -->
			<table class="w-full text-lg" role="table">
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
										<a href={r.overzicht} target="_blank" rel="noopener noreferrer" class="font-medium underline-offset-2 hover:underline">
											<!-- Het laatste woord en het pictogram blijven samen: anders stond
											     het pictogram van Fullstack (FastAPI) alleen op een regel. -->
											{r.cursus.label.split(" ").slice(0, -1).join(" ")}
											<span class="whitespace-nowrap">{r.cursus.label.split(" ").at(-1)}<ExternalLink class="ml-1 inline size-3 align-baseline text-muted-foreground" aria-hidden="true" /></span>
										</a>
										{#if r.vergelijken}
											<a href={r.vergelijken} target="_blank" rel="noopener noreferrer" class={cn(link, "flex w-fit", "text-base text-muted-foreground hover:text-foreground")}>
												Niveaus vergelijken
												<ExternalLink class="size-3" aria-hidden="true" />
											</a>
										{/if}
									</div>
								</div>
							</td>
							<td class="px-3 py-2 max-sm:pt-0" role="cell">
								<ul class="grid grid-cols-1 gap-2 md:grid-cols-2 lg:grid-cols-3">
									{#each r.niveaus as n (n.id)}
										<li class="flex min-w-0 flex-col gap-1 rounded-md border bg-card px-2.5 py-1.5 text-card-foreground">
											<a href={n.url} target="_blank" rel="noopener noreferrer" class="group flex items-baseline justify-between gap-2 rounded-sm focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none">
												<span class="inline-flex items-center gap-1 font-semibold underline-offset-2 group-hover:underline">
													{n.label}
													<ExternalLink class="size-3 text-muted-foreground" aria-hidden="true" />
												</span>
												<span class="inline-flex items-baseline gap-1.5 text-base text-muted-foreground">
													{leerdoelen(n.aantal)}
													{#if n.tentamen}
														<span class="rounded-full bg-muted px-1.5 font-medium text-foreground">tentamen</span>
													{/if}
												</span>
											</a>
											{#if n.anderen.length > 0}
												<p class="truncate text-base text-muted-foreground" title={elders(n)}>{elders(n)}</p>
											{/if}
											{#if voorkennisVan(r.cursus, n.id).length > 0}
												<p class="mt-auto truncate text-base text-muted-foreground" title={`Voorkennis: ${voorkennisVan(r.cursus, n.id).map((v) => v.label).join(", ")}`}>
													Voorkennis:
													{#each voorkennisVan(r.cursus, n.id) as v, j (v.label)}{#if v.url}<a href={v.url} target="_blank" rel="noopener noreferrer" class="text-foreground underline-offset-2 hover:underline">{v.label}</a>{:else}<span class="text-foreground">{v.label}</span>{/if}{j < voorkennisVan(r.cursus, n.id).length - 1 ? ", " : ""}{/each}
												</p>
											{:else}
												<p class="mt-auto text-base text-muted-foreground">Geen voorkennis nodig</p>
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
