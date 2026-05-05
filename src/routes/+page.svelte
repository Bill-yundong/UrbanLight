<script lang="ts">
	import { onMount } from 'svelte';
	import { signalControlModel } from '$lib/models/SignalControl';
	import { trafficRenderer, type RendererConfig } from '$lib/renderer/CanvasRenderer';
	import { logHub } from '$lib/storage/IndexedDBHub';
	import DashboardCard from '$lib/components/DashboardCard.svelte';

	let canvasRef: HTMLCanvasElement;
	let intersectionData = signalControlModel.createIntersection('int-001', '中心路口');
	let isSimulationRunning = $state(false);

	// 统计数据
	let stats = $state({
		totalIntersections: 1,
		activePhases: 0,
		logEntries: 0,
		averageFlow: 0
	});

	onMount(() => {
		// 初始化路口
		const northSouth = signalControlModel.createPhase('NS-Green', '南北直行绿灯', 30, 100, 'green');
		const eastWest = signalControlModel.createPhase('EW-Green', '东西直行绿灯', 30, 100, 'green');
		const allRed = signalControlModel.createPhase('All-Red', '全红', 2, 100, 'red');

		signalControlModel.addPhaseToIntersection('int-001', northSouth);
		signalControlModel.addPhaseToIntersection('int-001', allRed);
		signalControlModel.addPhaseToIntersection('int-001', eastWest);
		signalControlModel.addPhaseToIntersection('int-001', allRed);

		// 初始化 Canvas 渲染器
		const config: RendererConfig = {
			intersectionSize: 200,
			roadWidth: 60,
			laneWidth: 30,
			showLabels: true,
			showFlowIndicators: true
		};

		if (canvasRef) {
			trafficRenderer.init(canvasRef, config);
		}

		// 启动模拟
		startSimulation();
	});

	async function startSimulation() {
		isSimulationRunning = true;
		await logHub.initialize();

		// 获取日志数量
		const count = await logHub.getLogCount();
		stats.logEntries = count;

		// 渲染循环
		const renderLoop = () => {
			if (canvasRef) {
				trafficRenderer.renderIntersection(intersectionData);
			}
			if (isSimulationRunning) {
				requestAnimationFrame(renderLoop);
			}
		};
		renderLoop();

		// 相位切换模拟
		let currentPhaseIndex = 0;
		const phases = intersectionData.phases;

		async function switchPhase() {
			if (!isSimulationRunning) return;
			const phase = phases[currentPhaseIndex];
			signalControlModel.setActivePhase('int-001', phase.id);

			// 记录日志
			await logHub.recordLog({
				intersectionId: intersectionData.id,
				phaseId: phase.id,
				phaseName: phase.name,
				timestamp: Date.now(),
				duration: phase.duration,
				type: 'phase_change',
				metadata: {
					flowData: {
						north: Math.floor(Math.random() * 500),
						south: Math.floor(Math.random() * 500),
						east: Math.floor(Math.random() * 300),
						west: Math.floor(Math.random() * 300)
					}
				}
			});

			// 更新统计
			stats.activePhases = 1;
			stats.logEntries++;

			// 切换到下一相位
			currentPhaseIndex = (currentPhaseIndex + 1) % phases.length;

			setTimeout(switchPhase, phase.duration * 1000);
		}

		switchPhase();
	}

	function stopSimulation() {
		isSimulationRunning = false;
	}
</script>

<div class="dashboard">
	<header class="dashboard-header">
		<h1>交通信控系统仪表板</h1>
		<p class="header-subtitle">实时监控路口运行状态</p>
	</header>

	<div class="stats-grid">
		<DashboardCard
			title="路口总数"
			value={stats.totalIntersections}
			icon="📍"
			colorClass="card-blue"
		/>
		<DashboardCard
			title="活动相位"
			value={stats.activePhases}
			icon="🚦"
			colorClass="card-green"
		/>
		<DashboardCard
			title="日志条目"
			value={stats.logEntries}
			icon="📋"
			colorClass="card-orange"
		/>
		<DashboardCard
			title="平均流量"
			value={stats.averageFlow}
			icon="🚗"
			colorClass="card-purple"
			unit="veh/h"
		/>
	</div>

	<div class="main-grid">
		<div class="simulation-panel">
			<div class="panel-header">
				<h2>路口模拟</h2>
				<div class="controls">
					<button
						class={`btn ${isSimulationRunning ? 'btn-active' : ''}`}
						onclick={startSimulation}
						disabled={isSimulationRunning}
					>
						▶ 开始
					</button>
					<button
						class="btn"
						onclick={stopSimulation}
						disabled={!isSimulationRunning}
					>
						⏸ 暂停
					</button>
				</div>
			</div>
			<div class="canvas-container">
				<canvas bind:this={canvasRef} width={600} height={600}></canvas>
			</div>
		</div>

		<div class="info-panel">
			<div class="info-section">
				<h3>当前相位</h3>
				<div class="phase-info">
					{#if intersectionData.phases.length > 0}
						{#each intersectionData.phases as phase}
							<div class={`phase-item ${phase.isActive ? 'phase-active' : ''}`}>
								<span class="phase-name">{phase.name}</span>
								<span class="phase-duration">{phase.duration}s</span>
								{#if phase.isActive}
									<span class="phase-status">运行中</span>
								{/if}
							</div>
						{/each}
					{:else}
						<p class="no-data">暂无相位数据</p>
					{/if}
				</div>
			</div>

			<div class="info-section">
				<h3>实时流量</h3>
				<div class="flow-grid">
					<div class="flow-direction">
						<span class="dir-label">北向</span>
						<span class="dir-value">{Math.floor(Math.random() * 500)}</span>
					</div>
					<div class="flow-direction">
						<span class="dir-label">南向</span>
						<span class="dir-value">{Math.floor(Math.random() * 500)}</span>
					</div>
					<div class="flow-direction">
						<span class="dir-label">东向</span>
						<span class="dir-value">{Math.floor(Math.random() * 300)}</span>
					</div>
					<div class="flow-direction">
						<span class="dir-label">西向</span>
						<span class="dir-value">{Math.floor(Math.random() * 300)}</span>
					</div>
				</div>
			</div>
		</div>
	</div>
</div>
