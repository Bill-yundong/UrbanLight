<script lang="ts">
	export let title: string;
	export let value: number | string;
	export let icon: string = '📊';
	export let colorClass: string = 'card-blue';
	export let unit: string | undefined = undefined;
</script>

<div class="dashboard-card {colorClass}">
	<div class="card-header">
		<span class="card-title">{title}</span>
		<span class="card-icon">{icon}</span>
	</div>
	<div class="card-value-container">
		<span class="card-value">{value}</span>
		{#if unit}
			<span class="card-unit">{unit}</span>
		{/if}
	</div>
</div>
