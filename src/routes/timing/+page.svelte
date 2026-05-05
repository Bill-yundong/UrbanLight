<script lang="ts">
	import { onMount } from 'svelte';
	import { signalControlModel, type TimingPlan } from '$lib/models/SignalControl';
	import DashboardCard from '$lib/components/DashboardCard.svelte';

	let timingPlans: TimingPlan[] = $state([]);
	let selectedPlan: TimingPlan | null = $state(null);

	let formData = $state({
		name: '',
		description: '',
		cycleLength: 60,
		offset: 0
	});

	let showAddModal = $state(false);

	onMount(() => {
		loadPlans();
	});

	function loadPlans() {
		timingPlans = signalControlModel.getAllTimingPlans();
	}

	function selectPlan(plan: TimingPlan) {
		selectedPlan = plan;
	}

	function toggleAddModal() {
		showAddModal = !showAddModal;
		if (!showAddModal) {
			resetForm();
		}
	}

	function resetForm() {
		formData = {
			name: '',
			description: '',
			cycleLength: 60,
			offset: 0
		};
	}

	function addPlan() {
		if (!formData.name.trim()) {
			alert('请输入方案名称');
			return;
		}

		const newPlan: TimingPlan = {
			id: `plan-${Date.now()}`,
			name: formData.name,
			description: formData.description,
			phases: [],
			cycleLength: formData.cycleLength,
			offset: formData.offset,
			effectiveFrom: new Date(),
			effectiveTo: null,
			isActive: false
		};

		signalControlModel.addTimingPlan(newPlan);
		loadPlans();
		toggleAddModal();
	}

	function activatePlan(planId: string) {
		timingPlans.forEach((plan) => {
			plan.isActive = plan.id === planId;
		});

		if (selectedPlan?.id === planId) {
			selectedPlan.isActive = true;
		}
	}

	function formatDate(date: Date): string {
		return date.toLocaleDateString('zh-CN', {
			year: 'numeric',
			month: '2-digit',
			day: '2-digit',
			hour: '2-digit',
			minute: '2-digit'
		});
	}
</script>

<div class="timing-page">
	<div class="page-header">
		<h1>配时方案管理</h1>
		<button class="btn btn-primary" onclick={toggleAddModal}>
			+ 新建方案
		</button>
	</div>

	<div class="stats-grid">
		<DashboardCard
			title="总方案数"
			value={timingPlans.length}
			icon="📋"
			colorClass="card-blue"
		/>
		<DashboardCard
			title="激活方案"
			value={timingPlans.filter((p) => p.isActive).length}
			icon="✅"
			colorClass="card-green"
		/>
		<DashboardCard
			title="平均周期"
			value={timingPlans.length > 0 ? Math.round(timingPlans.reduce((s, p) => s + p.cycleLength, 0) / timingPlans.length) : 0}
			icon="⏱️"
			colorClass="card-orange"
			unit="s"
		/>
	</div>

	<div class="content-grid">
		<div class="plans-list">
			<h2>方案列表</h2>
			{#if timingPlans.length === 0}
				<div class="empty-state">
					<p>暂无配时方案</p>
					<p class="hint">点击上方按钮创建新方案</p>
				</div>
			{:else}
				<div class="list-container">
					{#each timingPlans as plan}
						<div
							class={`plan-item ${selectedPlan?.id === plan.id ? 'selected' : ''} ${plan.isActive ? 'active' : ''}`}
							onclick={() => selectPlan(plan)}
						>
							<div class="item-header">
								<span class="plan-name">{plan.name}</span>
								{#if plan.isActive}
									<span class="active-badge">激活</span>
								{/if}
							</div>
							<div class="item-meta">
								<span class="meta-item">周期: {plan.cycleLength}s</span>
								<span class="meta-item">相位: {plan.phases.length}</span>
								<span class="meta-item">偏移: {plan.offset}s</span>
							</div>
							<div class="item-description">
								{plan.description || '暂无描述'}
							</div>
						</div>
					{/each}
				</div>
			{/if}
		</div>

		<div class="plan-detail">
			{#if selectedPlan}
				<div class="detail-header">
					<h2>{selectedPlan.name}</h2>
					<div class="detail-actions">
						{#if !selectedPlan!.isActive}
							<button class="btn btn-success" onclick={() => activatePlan(selectedPlan!.id)}>
								✅ 激活方案
							</button>
						{:else}
							<span class="status-indicator active">当前激活方案</span>
						{/if}
					</div>
				</div>

				<div class="detail-info">
					<div class="info-card">
						<div class="info-label">方案ID</div>
						<div class="info-value">{selectedPlan.id}</div>
					</div>
					<div class="info-card">
						<div class="info-label">周期长度</div>
						<div class="info-value highlight">{selectedPlan.cycleLength} 秒</div>
					</div>
					<div class="info-card">
						<div class="info-label">相位数量</div>
						<div class="info-value">{selectedPlan.phases.length} 个</div>
					</div>
					<div class="info-card">
						<div class="info-label">偏移量</div>
						<div class="info-value">{selectedPlan.offset} 秒</div>
					</div>
				</div>

				{#if selectedPlan.description}
					<div class="description-section">
						<h3>方案描述</h3>
						<p>{selectedPlan.description}</p>
					</div>
				{/if}

				<div class="phases-section">
					<h3>相位配置</h3>
					{#if selectedPlan.phases.length === 0}
						<div class="empty-state small">
							<p>该方案暂无相位配置</p>
						</div>
					{:else}
						<div class="phases-timeline">
							<div class="timeline-header">
								<span>相位序列</span>
								<span>时长</span>
								<span>方向</span>
								<span>状态</span>
							</div>
							{#each selectedPlan.phases as phase, index}
								<div class="timeline-item">
									<div class="timeline-index">{index + 1}</div>
									<div class="timeline-content">
										<div class="phase-name">{phase.name}</div>
										<div class="phase-duration">{phase.duration}s</div>
										<div class={`phase-direction ${phase.direction}`}>
											{phase.direction === 'north-south' ? '南北' : phase.direction === 'east-west' ? '东西' : '全红'}
										</div>
										<div class={`phase-state ${phase.state}`}>
											{phase.state === 'green' ? '绿' : phase.state === 'yellow' ? '黄' : phase.state === 'red' ? '红' : '闪'}
										</div>
									</div>
								</div>
							{/each}
						</div>

						<div class="cycle-summary">
							<span>总周期时长: <strong>{selectedPlan.cycleLength} 秒</strong></span>
							<span>相位数量: <strong>{selectedPlan.phases.length} 个</strong></span>
						</div>
					{/if}
				</div>

				<div class="effective-section">
					<h3>生效时间</h3>
					<div class="effective-info">
						<div class="effective-item">
							<span class="label">开始时间:</span>
							<span class="value">{formatDate(selectedPlan.effectiveFrom)}</span>
						</div>
						<div class="effective-item">
							<span class="label">结束时间:</span>
							<span class="value">{selectedPlan.effectiveTo ? formatDate(selectedPlan.effectiveTo) : '永久有效'}</span>
						</div>
					</div>
				</div>
			{:else}
				<div class="no-selection">
					<div class="icon">📋</div>
					<h3>请选择一个方案</h3>
					<p>点击左侧列表中的配时方案查看详情</p>
				</div>
			{/if}
		</div>
	</div>

	{#if showAddModal}
		<div class="modal-overlay" onclick={(e) => e.target === e.currentTarget && toggleAddModal()}>
			<div class="modal">
				<div class="modal-header">
					<h3>新建配时方案</h3>
					<button class="btn-close" onclick={toggleAddModal}>×</button>
				</div>
				<div class="modal-body">
					<div class="form-group">
						<label>方案名称 *</label>
						<input type="text" bind:value={formData.name} placeholder="例如: 早高峰方案" />
					</div>
					<div class="form-group">
						<label>方案描述</label>
						<textarea
							bind:value={formData.description}
							placeholder="描述该方案的适用场景..."
							rows="3"
						></textarea>
					</div>
					<div class="form-row">
						<div class="form-group">
							<label>周期长度 (秒)</label>
							<input type="number" bind:value={formData.cycleLength} min="10" max="300" />
						</div>
						<div class="form-group">
							<label>偏移量 (秒)</label>
							<input type="number" bind:value={formData.offset} min="0" max="300" />
						</div>
					</div>
				</div>
				<div class="modal-footer">
					<button class="btn btn-secondary" onclick={toggleAddModal}>取消</button>
					<button class="btn btn-primary" onclick={addPlan}>创建方案</button>
				</div>
			</div>
		</div>
	{/if}
</div>

<style>
	.timing-page {
		max-width: 1400px;
	}

	.page-header {
		display: flex;
		justify-content: space-between;
		align-items: center;
		margin-bottom: 1.5rem;
	}

	.page-header h1 {
		font-size: 1.75rem;
		font-weight: 700;
		margin: 0;
	}

	.content-grid {
		display: grid;
		grid-template-columns: 1fr 2fr;
		gap: 1.5rem;
		margin-top: 1.5rem;
	}

	@media (max-width: 1024px) {
		.content-grid {
			grid-template-columns: 1fr;
		}
	}

	.plans-list h2,
	.plan-detail h2 {
		font-size: 1.25rem;
		font-weight: 600;
		margin-bottom: 1rem;
	}

	.plans-list {
		background: white;
		border-radius: 1rem;
		padding: 1.5rem;
		box-shadow: 0 4px 6px -1px rgb(0 0 0 / 0.1);
	}

	.list-container {
		display: flex;
		flex-direction: column;
		gap: 0.75rem;
	}

	.plan-item {
		padding: 1rem;
		border: 2px solid #e2e8f0;
		border-radius: 0.75rem;
		cursor: pointer;
		transition: all 0.2s ease;
	}

	.plan-item:hover {
		border-color: #2563eb;
		background: #eff6ff;
	}

	.plan-item.selected {
		border-color: #2563eb;
		background: linear-gradient(135deg, #eff6ff 0%, #dbeafe 100%);
	}

	.plan-item.active {
		border-left: 4px solid #22c55e;
	}

	.item-header {
		display: flex;
		justify-content: space-between;
		align-items: center;
		margin-bottom: 0.5rem;
	}

	.plan-name {
		font-weight: 600;
		font-size: 1rem;
	}

	.active-badge {
		font-size: 0.7rem;
		padding: 0.125rem 0.5rem;
		border-radius: 0.25rem;
		background: #dcfce7;
		color: #16a34a;
		font-weight: 600;
	}

	.item-meta {
		display: flex;
		gap: 1rem;
		margin-bottom: 0.5rem;
	}

	.meta-item {
		font-size: 0.75rem;
		color: #64748b;
	}

	.item-description {
		font-size: 0.8125rem;
		color: #475569;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}

	.plan-detail {
		background: white;
		border-radius: 1rem;
		padding: 1.5rem;
		box-shadow: 0 4px 6px -1px rgb(0 0 0 / 0.1);
	}

	.detail-header {
		display: flex;
		justify-content: space-between;
		align-items: center;
		margin-bottom: 1.5rem;
	}

	.detail-actions {
		display: flex;
		align-items: center;
		gap: 0.5rem;
	}

	.status-indicator {
		font-size: 0.875rem;
		padding: 0.5rem 1rem;
		border-radius: 0.5rem;
		font-weight: 600;
	}

	.status-indicator.active {
		background: #dcfce7;
		color: #16a34a;
	}

	.detail-info {
		display: grid;
		grid-template-columns: repeat(4, 1fr);
		gap: 1rem;
		margin-bottom: 1.5rem;
	}

	@media (max-width: 768px) {
		.detail-info {
			grid-template-columns: repeat(2, 1fr);
		}
	}

	.info-card {
		padding: 1rem;
		background: #f8fafc;
		border-radius: 0.75rem;
		text-align: center;
	}

	.info-card .info-label {
		font-size: 0.75rem;
		color: #64748b;
		margin-bottom: 0.25rem;
	}

	.info-card .info-value {
		font-weight: 700;
		font-size: 1.125rem;
		color: #1e293b;
	}

	.info-card .info-value.highlight {
		color: #2563eb;
	}

	.description-section,
	.phases-section,
	.effective-section {
		margin-bottom: 1.5rem;
		padding: 1rem;
		background: #f8fafc;
		border-radius: 0.75rem;
	}

	.description-section h3,
	.phases-section h3,
	.effective-section h3 {
		font-size: 1rem;
		font-weight: 600;
		margin-bottom: 0.75rem;
		color: #374151;
	}

	.description-section p {
		color: #475569;
		line-height: 1.6;
	}

	.phases-timeline {
		background: white;
		border-radius: 0.5rem;
		overflow: hidden;
	}

	.timeline-header {
		display: grid;
		grid-template-columns: auto 1fr 1fr 1fr 1fr;
		gap: 1rem;
		padding: 0.75rem 1rem;
		background: #f1f5f9;
		font-size: 0.75rem;
		font-weight: 600;
		color: #64748b;
	}

	.timeline-item {
		display: grid;
		grid-template-columns: auto 1fr;
		gap: 1rem;
		padding: 0.75rem 1rem;
		border-bottom: 1px solid #e2e8f0;
		align-items: center;
	}

	.timeline-item:last-child {
		border-bottom: none;
	}

	.timeline-index {
		width: 24px;
		height: 24px;
		border-radius: 50%;
		background: #2563eb;
		color: white;
		display: flex;
		align-items: center;
		justify-content: center;
		font-size: 0.75rem;
		font-weight: 700;
	}

	.timeline-content {
		display: grid;
		grid-template-columns: 1fr 1fr 1fr 1fr;
		gap: 1rem;
		align-items: center;
	}

	.phase-name {
		font-weight: 500;
	}

	.phase-duration {
		color: #64748b;
	}

	.phase-direction,
	.phase-state {
		font-size: 0.75rem;
		padding: 0.25rem 0.5rem;
		border-radius: 0.25rem;
		font-weight: 600;
		text-align: center;
	}

	.phase-direction.north-south {
		background: #dbeafe;
		color: #1d4ed8;
	}

	.phase-direction.east-west {
		background: #fce7f3;
		color: #db2777;
	}

	.phase-direction.all-red {
		background: #fee2e2;
		color: #dc2626;
	}

	.phase-state.green {
		background: #dcfce7;
		color: #16a34a;
	}

	.phase-state.yellow {
		background: #fef3c7;
		color: #d97706;
	}

	.phase-state.red {
		background: #fee2e2;
		color: #dc2626;
	}

	.phase-state.flashing {
		background: #fef3c7;
		color: #92400e;
	}

	.cycle-summary {
		display: flex;
		justify-content: space-between;
		align-items: center;
		margin-top: 1rem;
		padding-top: 1rem;
		border-top: 1px solid #e2e8f0;
		color: #475569;
	}

	.cycle-summary strong {
		color: #1e293b;
	}

	.effective-info {
		display: flex;
		flex-direction: column;
		gap: 0.5rem;
	}

	.effective-item {
		display: flex;
		gap: 0.5rem;
	}

	.effective-item .label {
		color: #64748b;
		font-size: 0.875rem;
	}

	.effective-item .value {
		color: #1e293b;
		font-weight: 500;
		font-size: 0.875rem;
	}

	.empty-state {
		text-align: center;
		padding: 2rem;
		color: #64748b;
	}

	.empty-state.small {
		padding: 1rem;
	}

	.empty-state .hint {
		font-size: 0.875rem;
		margin-top: 0.5rem;
	}

	.no-selection {
		text-align: center;
		padding: 4rem 2rem;
		color: #64748b;
	}

	.no-selection .icon {
		font-size: 3rem;
		margin-bottom: 1rem;
	}

	.no-selection h3 {
		margin-bottom: 0.5rem;
		color: #475569;
	}

	.btn-primary {
		background: #2563eb;
		color: white;
	}

	.btn-primary:hover {
		background: #1d4ed8;
	}

	.btn-secondary {
		background: #64748b;
		color: white;
	}

	.btn-secondary:hover {
		background: #475569;
	}

	.btn-success {
		background: #22c55e;
		color: white;
	}

	.btn-success:hover {
		background: #16a34a;
	}

	.modal-overlay {
		position: fixed;
		inset: 0;
		background: rgba(0, 0, 0, 0.5);
		display: flex;
		justify-content: center;
		align-items: center;
		z-index: 1000;
	}

	.modal {
		background: white;
		border-radius: 1rem;
		width: 100%;
		max-width: 500px;
		box-shadow: 0 25px 50px -12px rgb(0 0 0 / 0.25);
	}

	.modal-header {
		display: flex;
		justify-content: space-between;
		align-items: center;
		padding: 1.5rem;
		border-bottom: 1px solid #e2e8f0;
	}

	.modal-header h3 {
		margin: 0;
		font-size: 1.125rem;
		font-weight: 600;
	}

	.btn-close {
		background: none;
		border: none;
		font-size: 1.5rem;
		cursor: pointer;
		color: #64748b;
		padding: 0;
		line-height: 1;
	}

	.btn-close:hover {
		color: #1e293b;
	}

	.modal-body {
		padding: 1.5rem;
	}

	.modal-footer {
		display: flex;
		justify-content: flex-end;
		gap: 0.75rem;
		padding: 1rem 1.5rem;
		border-top: 1px solid #e2e8f0;
	}

	.form-group {
		margin-bottom: 1rem;
	}

	.form-group label {
		display: block;
		font-size: 0.875rem;
		font-weight: 500;
		color: #374151;
		margin-bottom: 0.5rem;
	}

	.form-group input,
	.form-group textarea {
		width: 100%;
		padding: 0.625rem 0.875rem;
		border: 1px solid #d1d5db;
		border-radius: 0.5rem;
		font-size: 0.875rem;
		font-family: inherit;
		transition: border-color 0.2s ease, box-shadow 0.2s ease;
	}

	.form-group input:focus,
	.form-group textarea:focus {
		outline: none;
		border-color: #2563eb;
		box-shadow: 0 0 0 3px rgba(37, 99, 235, 0.1);
	}

	.form-row {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: 1rem;
	}
</style>
