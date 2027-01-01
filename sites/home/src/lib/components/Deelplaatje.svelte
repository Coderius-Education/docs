<script lang="ts">
	// Het plaatje dat WhatsApp of Teams toont als iemand deze pagina deelt. Met
	// een volledig adres: een relatief volgen die programma's niet. Elke vak-host
	// gebruikt het plaatje van coderius.nl.
	// scripts/genereer-deelplaatjes.mjs maakt static/img/deelplaatje.png.
	import { HOME } from "@coderius/shared/sites";

	let { afbeelding }: { afbeelding?: string } = $props();
</script>

<svelte:head>
	<meta property="og:image" content={afbeelding || `${HOME.url}/img/deelplaatje.png`} />
	<meta name="twitter:card" content="summary_large_image" />
</svelte:head>
