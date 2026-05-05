<script lang="ts">
	import { onMount } from 'svelte';
	import { signalControlModel, type Intersection } from '$lib/models/SignalControl';
	import DashboardCard from '$lib/components/DashboardCard.svelte';

	let intersections: Intersection[] = $state([]);
	let selectedIntersection: Intersection | null = $state(null);

	let formData = $state({
		id: '',
		name: '',
		latitude: 0,
		longitude: 0,
		isAdaptive: false
	});

	let phaseForm = $state({
		id: '',
		name: '',
		duration: 30,
		direction: 'north-south' as 'north-south' | 'east-west' | 'all-red',
		state: 'green' as 'green' | 'yellow' | 'red' | 'flashing'
	});

	let showAddModal = $state(false);
	let showPhaseModal = $state(false);

	onMount(() => {
		loadIntersections();
	});

	function loadIntersections() {
		intersections = signalControlModel.getAllIntersections();

		if (intersections.length === 0) {
			signalControlModel.createIntersection(
				'int-001',
				'中心路口',
				{ latitude: 39.9042, longitude: 116.4074 }
			);

			const nsGreen = signalControlModel.createPhase('NS-Green', '南北直行绿灯', 30, 30, 'green', 'north-south');
			const allRed1 = signalControlModel.createPhase('All-Red-1', '全红', 2, 2, 'red', 'all-red');
			const ewGreen = signalControlModel.createPhase('EW-Green', '东西直行绿灯', 30, 30, 'green', 'east-west');
			const allRed2 = signalControlModel.createPhase('All-Red-2', '全红', 2, 2, 'red', 'all-red');

			signalControlModel.addPhaseToIntersection('int-001', nsGreen);
			signalControlModel.addPhaseToIntersection('int-001', allRed1);
			signalControlModel.addPhaseToIntersection('int-001', ewGreen);
			signalControlModel.addPhaseToIntersection('int-001', allRed2);

			signalControlModel.createIntersection(
				'int-002',
				'东门路口',
				{ latitude: 39.9142, longitude: 116.4174 }
			);

			const nsGreen2 = signalControlModel.createPhase('NS-Green-2', '南北直行绿灯', 25, 25, 'green', 'north-south');
			const ewGreen2 = signalControlModel.createPhase('EW-Green-2', '东西直行绿灯', 35, 35, 'green', 'east-west');

			signalControlModel.addPhaseToIntersection('int-002', nsGreen2);
			signalControlModel.addPhaseToIntersection('int-002', allRed1);
			signalControlModel.addPhaseToIntersection('int-002', ewGreen2);
			signalControlModel.addPhaseToIntersection('int-002', allRed2);

			intersections = signalControlModel.getAllIntersections();
		}
	}

	function selectIntersection(intersection: Intersection) {
		selectedIntersection = intersection;
	}

	function toggleAddModal() {
		showAddModal = !showAddModal;
		if (!showAddModal) {
			resetForm();
		}
	}

	function togglePhaseModal() {
		showPhaseModal = !showPhaseModal;
		if (!showPhaseModal) {
			resetPhaseForm();
		}
	}

	function resetForm() {
		formData = {
			id: `int-${String(intersections.length + 1).padStart(3, '0')}`,
			name: '',
			latitude: 39.9042,
			longitude: 116.4074,
			isAdaptive: false
		};
	}

	function resetPhaseForm() {
		phaseForm = {
			id: '',
			name: '',
			duration: 30,
			direction: 'north-south',
			state: 'green'
		};
	}

	function addIntersection() {
		if (!formData.name.trim()) {
			alert('请输入路口名称');
			return;
		}

		const newIntersection = signalControlModel.createIntersection(
			formData.id,
			formData.name,
			{ latitude: formData.latitude, longitude: formData.longitude }
		);

		signalControlModel.setAdaptiveMode(formData.id, formData.isAdaptive);

		intersections = signalControlModel.getAllIntersections();
		selectedIntersection = newIntersection;
		toggleAddModal();
	}

	function addPhase() {
		if (!selectedIntersection) {
			alert('请先选择一个路口');
			return;
		}

		if (!phaseForm.name.trim()) {
			alert('请输入相位名称');
			return;
		}

		const newPhase = signalControlModel.createPhase(
			phaseForm.id || `phase-${Date.now()}`,
			phaseForm.name,
			phaseForm.duration,
			phaseForm.duration,
			phaseForm.state,
			phaseForm.direction
		);

		signalControlModel.addPhaseToIntersection(selectedIntersection.id, newPhase);

		const updated = signalControlModel.getIntersection(selectedIntersection.id);
		if (updated) {
			selectedIntersection = updated;
		}

		togglePhaseModal();
	}

	function deleteIntersection(intersectionId: string) {
		if (!confirm('确定要删除这个路口吗？')) return;

		signalControlModel.deleteIntersection(intersectionId);
		intersections = signalControlModel.getAllIntersections();
		if (selectedIntersection?.id === intersectionId) {
			selectedIntersection = null;
		}
	}

	function setActivePhase(intersectionId: string, phaseId: string) {
		signalControlModel.setActivePhase(intersectionId, phaseId);
		const updated = signalControlModel.getIntersection(intersectionId);
		if (updated) {
			selectedIntersection = updated;
		}
	}

	function toggleAdaptiveMode(intersectionId: string) {
		const intersection = signalControlModel.getIntersection(intersectionId);
		if (intersection) {
			const newState = !intersection.isAdaptive;
			signalControlModel.setAdaptiveMode(intersectionId, newState);
			const updated = signalControlModel.getIntersection(intersectionId);
			if (updated) {
				selectedIntersection = updated;
			}
		}
	}
</script>

<div class="intersections-page">
	<div class="page-header">
		<h1>路口管理</h1>
		<button class="btn btn-primary" onclick={toggleAddModal}>
			+ 添加路口
		</button>
	</div>

	<div class="stats-grid">
		<DashboardCard
			title="在线路口"
			value={intersections.filter((i) => i.status === 'online').length}
			icon="🟢"
			colorClass="card-green"
		/>
		<DashboardCard
			title="自适应模式"
			value={intersections.filter((i) => i.isAdaptive).length}
			icon="⚡"
			colorClass="card-purple"
		/>
		<DashboardCard
			title="总相位数量"
			value={intersections.reduce((sum, i) => sum + i.phases.length, 0)}
			icon="🔄"
			colorClass="card-blue"
		/>
	</div>

	<div class="content-grid">
		<div class="intersection-list">
			<h2>路口列表</h2>
			{#if intersections.length === 0}
				<div class="empty-state">
					<p>暂无路口数据</p>
					<p class="hint">点击上方按钮添加新路口</p>
				</div>
			{:else}
				<div class="list-container">
					{#each intersections as intersection}
						<div
							class={`intersection-item ${selectedIntersection?.id === intersection.id ? 'selected' : ''}`}
							onclick={() => selectIntersection(intersection)}
						>
							<div class="item-header">
								<span class="status-dot {intersection.status}"></span>
								<span class="intersection-name">{intersection.name}</span>
							</div>
							<div class="item-meta">
								<span class="meta-item">ID: {intersection.id}</span>
								<span class="meta-item">相位: {intersection.phases.length}</span>
								<span class="meta-item">周期: {intersection.cycleLength}s</span>
							</div>
							<div class="item-tags">
								{#if intersection.isAdaptive}
									<span class="tag tag-adaptive">自适应</span>
								{/if}
								{#if intersection.status === 'online'}
									<span class="tag tag-online">在线</span>
								{:else if intersection.status === 'offline'}
									<span class="tag tag-offline">离线</span>
								{:else}
									<span class="tag tag-maintenance">维护中</span>
								{/if}
							</div>
						</div>
					{/each}
				</div>
			{/if}
		</div>

		<div class="intersection-detail">
			{#if selectedIntersection}
				<div class="detail-header">
					<h2>{selectedIntersection.name}</h2>
					<div class="detail-actions">
						<button
							class={`btn ${selectedIntersection!.isAdaptive ? 'btn-success' : 'btn-secondary'}`}
							onclick={() => toggleAdaptiveMode(selectedIntersection!.id)}
						>
							{selectedIntersection!.isAdaptive ? '✅ 自适应' : '⏹ 固定配时'}
						</button>
						<button class="btn btn-danger" onclick={() => deleteIntersection(selectedIntersection!.id)}>
							🗑️ 删除
						</button>
					</div>
				</div>

				<div class="detail-info">
					<div class="info-row">
						<span class="info-label">路口ID:</span>
						<span class="info-value">{selectedIntersection.id}</span>
					</div>
					<div class="info-row">
						<span class="info-label">坐标:</span>
						<span class="info-value">{selectedIntersection.location.latitude.toFixed(4)}, {selectedIntersection.location.longitude.toFixed(4)}</span>
					</div>
					<div class="info-row">
						<span class="info-label">周期长度:</span>
						<span class="info-value">{selectedIntersection.cycleLength} 秒</span>
					</div>
					<div class="info-row">
						<span class="info-label">当前相位:</span>
						<span class="info-value">
							{selectedIntersection.phases.find((p) => p.isActive)?.name || '未设置'}
						</span>
					</div>
				</div>

				<div class="phases-section">
					<div class="section-header">
						<h3>相位配置</h3>
						<button class="btn btn-primary btn-small" onclick={togglePhaseModal}>
							+ 添加相位
						</button>
					</div>

					{#if selectedIntersection.phases.length === 0}
						<div class="empty-state small">
							<p>暂无相位配置</p>
						</div>
					{:else}
						<div class="phases-table">
							<table>
								<thead>
									<tr>
										<th>ID</th>
										<th>相位名称</th>
										<th>方向</th>
										<th>时长</th>
										<th>状态</th>
										<th>操作</th>
									</tr>
								</thead>
								<tbody>
									{#each selectedIntersection.phases as phase}
										<tr class={phase.isActive ? 'active-phase' : ''}>
											<td>{phase.id}</td>
											<td>{phase.name}</td>
											<td>
												<span class={`direction-badge ${phase.direction}`}>
													{phase.direction === 'north-south' ? '南北' : phase.direction === 'east-west' ? '东西' : '全红'}
												</span>
											</td>
											<td>{phase.duration}s</td>
											<td>
												<span class={`state-badge ${phase.state}`}>
													{phase.state === 'green' ? '绿' : phase.state === 'yellow' ? '黄' : phase.state === 'red' ? '红' : '闪'}
												</span>
											</td>
											<td>
												{#if !phase.isActive}
													<button
														class="btn btn-small btn-secondary"
														onclick={() => setActivePhase(selectedIntersection!.id, phase.id)}
													>
														设为当前
													</button>
												{:else}
													<span class="current-indicator">当前相位</span>
												{/if}
											</td>
										</tr>
									{/each}
								</tbody>
							</table>
						</div>
					{/if}
				</div>
			{:else}
				<div class="no-selection">
					<div class="icon">📍</div>
					<h3>请选择一个路口</h3>
					<p>点击左侧列表中的路口查看详情</p>
				</div>
			{/if}
		</div>
	</div>

	{#if showAddModal}
		<div class="modal-overlay" onclick={(e) => e.target === e.currentTarget && toggleAddModal()}>
			<div class="modal">
				<div class="modal-header">
					<h3>添加新路口</h3>
					<button class="btn-close" onclick={toggleAddModal}>×</button>
				</div>
				<div class="modal-body">
					<div class="form-group">
						<label>路口ID</label>
						<input type="text" bind:value={formData.id} placeholder="例如: int-001" />
					</div>
					<div class="form-group">
						<label>路口名称 *</label>
						<input type="text" bind:value={formData.name} placeholder="例如: 中心路口" />
					</div>
					<div class="form-row">
						<div class="form-group">
							<label>纬度</label>
							<input type="number" bind:value={formData.latitude} step="0.0001" />
						</div>
						<div class="form-group">
							<label>经度</label>
							<input type="number" bind:value={formData.longitude} step="0.0001" />
						</div>
					</div>
					<div class="form-group checkbox">
						<label>
							<input type="checkbox" bind:checked={formData.isAdaptive} />
							启用自适应控制
						</label>
					</div>
				</div>
				<div class="modal-footer">
					<button class="btn btn-secondary" onclick={toggleAddModal}>取消</button>
					<button class="btn btn-primary" onclick={addIntersection}>确认添加</button>
				</div>
			</div>
		</div>
	{/if}

	{#if showPhaseModal && selectedIntersection}
		<div class="modal-overlay" onclick={(e) => e.target === e.currentTarget && togglePhaseModal()}>
			<div class="modal">
				<div class="modal-header">
					<h3>添加相位</h3>
					<button class="btn-close" onclick={togglePhaseModal}>×</button>
				</div>
				<div class="modal-body">
					<div class="form-group">
						<label>相位ID (可选)</label>
						<input type="text" bind:value={phaseForm.id} placeholder="留空将自动生成" />
					</div>
					<div class="form-group">
						<label>相位名称 *</label>
						<input type="text" bind:value={phaseForm.name} placeholder="例如: 南北直行绿灯" />
					</div>
					<div class="form-row">
						<div class="form-group">
							<label>方向</label>
							<select bind:value={phaseForm.direction}>
								<option value="north-south">南北方向</option>
								<option value="east-west">东西方向</option>
								<option value="all-red">全红</option>
							</select>
						</div>
						<div class="form-group">
							<label>时长 (秒)</label>
							<input type="number" bind:value={phaseForm.duration} min="1" max="120" />
						</div>
					</div>
					<div class="form-group">
						<label>初始状态</label>
						<select bind:value={phaseForm.state}>
							<option value="green">绿灯</option>
							<option value="yellow">黄灯</option>
							<option value="red">红灯</option>
							<option value="flashing">闪烁</option>
						</select>
					</div>
				</div>
				<div class="modal-footer">
					<button class="btn btn-secondary" onclick={togglePhaseModal}>取消</button>
					<button class="btn btn-primary" onclick={addPhase}>确认添加</button>
				</div>
			</div>
		</div>
	{/if}
</div>

<style>
	.intersections-page {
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

	.intersection-list h2,
	.intersection-detail h2 {
		font-size: 1.25rem;
		font-weight: 600;
		margin-bottom: 1rem;
	}

	.intersection-list {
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

	.intersection-item {
		padding: 1rem;
		border: 2px solid #e2e8f0;
		border-radius: 0.75rem;
		cursor: pointer;
		transition: all 0.2s ease;
	}

	.intersection-item:hover {
		border-color: #2563eb;
		background: #eff6ff;
	}

	.intersection-item.selected {
		border-color: #2563eb;
		background: linear-gradient(135deg, #eff6ff 0%, #dbeafe 100%);
	}

	.item-header {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		margin-bottom: 0.5rem;
	}

	.status-dot {
		width: 10px;
		height: 10px;
		border-radius: 50%;
	}

	.status-dot.online {
		background: #22c55e;
	}

	.status-dot.offline {
		background: #ef4444;
	}

	.status-dot.maintenance {
		background: #f59e0b;
	}

	.intersection-name {
		font-weight: 600;
		font-size: 1rem;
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

	.item-tags {
		display: flex;
		gap: 0.5rem;
	}

	.tag {
		font-size: 0.7rem;
		padding: 0.125rem 0.5rem;
		border-radius: 0.25rem;
		font-weight: 500;
	}

	.tag-adaptive {
		background: #ede9fe;
		color: #7c3aed;
	}

	.tag-online {
		background: #dcfce7;
		color: #16a34a;
	}

	.tag-offline {
		background: #fee2e2;
		color: #dc2626;
	}

	.tag-maintenance {
		background: #fef3c7;
		color: #d97706;
	}

	.intersection-detail {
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
		gap: 0.5rem;
	}

	.detail-info {
		display: grid;
		grid-template-columns: repeat(2, 1fr);
		gap: 1rem;
		margin-bottom: 1.5rem;
		padding: 1rem;
		background: #f8fafc;
		border-radius: 0.75rem;
	}

	.info-row {
		display: flex;
		flex-direction: column;
	}

	.info-label {
		font-size: 0.75rem;
		color: #64748b;
		margin-bottom: 0.25rem;
	}

	.info-value {
		font-weight: 600;
		color: #1e293b;
	}

	.section-header {
		display: flex;
		justify-content: space-between;
		align-items: center;
		margin-bottom: 1rem;
	}

	.section-header h3 {
		font-size: 1rem;
		font-weight: 600;
		margin: 0;
	}

	.phases-table {
		overflow-x: auto;
	}

	.phases-table table {
		width: 100%;
		border-collapse: collapse;
	}

	.phases-table th,
	.phases-table td {
		padding: 0.75rem;
		text-align: left;
		border-bottom: 1px solid #e2e8f0;
	}

	.phases-table th {
		background: #f8fafc;
		font-weight: 600;
		font-size: 0.875rem;
		color: #64748b;
	}

	.active-phase {
		background: #f0fdf4;
	}

	.direction-badge,
	.state-badge {
		font-size: 0.75rem;
		padding: 0.25rem 0.5rem;
		border-radius: 0.25rem;
		font-weight: 600;
	}

	.direction-badge.north-south {
		background: #dbeafe;
		color: #1d4ed8;
	}

	.direction-badge.east-west {
		background: #fce7f3;
		color: #db2777;
	}

	.direction-badge.all-red {
		background: #fee2e2;
		color: #dc2626;
	}

	.state-badge.green {
		background: #dcfce7;
		color: #16a34a;
	}

	.state-badge.yellow {
		background: #fef3c7;
		color: #d97706;
	}

	.state-badge.red {
		background: #fee2e2;
		color: #dc2626;
	}

	.state-badge.flashing {
		background: #fef3c7;
		color: #92400e;
	}

	.current-indicator {
		font-size: 0.75rem;
		color: #16a34a;
		font-weight: 600;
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

	.btn-small {
		padding: 0.375rem 0.75rem;
		font-size: 0.8125rem;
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

	.btn-danger {
		background: #ef4444;
		color: white;
	}

	.btn-danger:hover {
		background: #dc2626;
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
		max-height: 90vh;
		overflow-y: auto;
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
	.form-group select {
		width: 100%;
		padding: 0.625rem 0.875rem;
		border: 1px solid #d1d5db;
		border-radius: 0.5rem;
		font-size: 0.875rem;
		transition: border-color 0.2s ease, box-shadow 0.2s ease;
	}

	.form-group input:focus,
	.form-group select:focus {
		outline: none;
		border-color: #2563eb;
		box-shadow: 0 0 0 3px rgba(37, 99, 235, 0.1);
	}

	.form-row {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: 1rem;
	}

	.form-group.checkbox label {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		cursor: pointer;
	}

	.form-group.checkbox input {
		width: auto;
	}
</style>
