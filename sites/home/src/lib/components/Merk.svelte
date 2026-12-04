<script lang="ts">
	import { cn } from "$lib/utils";

	// Het huisstijl-merk van een cursus, in licht en donker thema
	// (gegenereerd door scripts/genereer-huisstijl.mjs). Versiering naast de
	// naam van de cursus, dus zonder alt-tekst.
	let { id, class: klasse = "size-5" }: { id: string; class?: string } = $props();

	const merken = import.meta.glob<string>("$lib/assets/merk/*.svg", {
		eager: true,
		query: "?url",
		import: "default",
	});
	const merk = (donker: boolean) =>
		merken[`/src/lib/assets/merk/${id}${donker ? "-donker" : ""}.svg`];
</script>

{#if merk(false)}
	<img src={merk(false)} alt="" class={cn("shrink-0 dark:hidden", klasse)} />
	<img src={merk(true)} alt="" class={cn("hidden shrink-0 dark:block", klasse)} />
{/if}
