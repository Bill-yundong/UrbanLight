import type { UrbanLightPlugin, PluginMetadata, PluginHooks, PluginApi, PluginConfig } from '../PluginTypes';
import type { SignalPhase, TrafficFlow } from '$lib/models/SignalControl';
import type { TimingLogEntry } from '$lib/storage/IndexedDBHub';

interface AnalyticsPluginConfig extends PluginConfig {
	enableFlowTracking: boolean;
	enablePhaseTracking: boolean;
	enableLogTracking: boolean;
	reportInterval: number;
}

interface AnalyticsData {
	phaseChanges: number;
	flowUpdates: number;
	logEntries: number;
	phaseDurations: Map<string, number[]>;
	averageFlow: Record<string, number[]>;
	startTime: number;
}

class ExampleAnalyticsPlugin implements UrbanLightPlugin {
	metadata: PluginMetadata;
	hooks: PluginHooks;
	config: AnalyticsPluginConfig;

	private analyticsData: AnalyticsData | null = null;
	private reportTimer: number | null = null;

	constructor() {
		this.metadata = {
			id: 'example-analytics',
			name: 'Example Analytics Plugin',
			version: '1.0.0',
			description: 'A sample analytics plugin that tracks traffic signal statistics',
			type: 'analytics',
			author: 'UrbanLight Team',
			license: 'MIT'
		};

		this.config = {
			enableFlowTracking: true,
			enablePhaseTracking: true,
			enableLogTracking: true,
			reportInterval: 60000
		};

		this.hooks = {
			onInit: () => this.onInit(),
			onDestroy: () => this.onDestroy(),
			onPhaseChange: (intersectionId, phase) => this.onPhaseChange(intersectionId, phase),
			onFlowUpdate: (intersectionId, flows) => this.onFlowUpdate(intersectionId, flows),
			onLogRecord: (entry) => this.onLogRecord(entry)
		};
	}

	initialize(_api: PluginApi, config?: Partial<AnalyticsPluginConfig>): boolean {
		if (config) {
			this.config = { ...this.config, ...config };
		}

		console.log('Example Analytics Plugin initialized with config:', this.config);
		return true;
	}

	private onInit(): void {
		this.analyticsData = {
			phaseChanges: 0,
			flowUpdates: 0,
			logEntries: 0,
			phaseDurations: new Map(),
			averageFlow: {},
			startTime: Date.now()
		};

		if (this.config.reportInterval > 0) {
			this.reportTimer = window.setInterval(() => {
				this.reportStatistics();
			}, this.config.reportInterval);
		}
	}

	private onDestroy(): void {
		if (this.reportTimer !== null) {
			clearInterval(this.reportTimer);
			this.reportTimer = null;
		}

		this.reportStatistics();
		console.log('Example Analytics Plugin destroyed');
	}

	private onPhaseChange(intersectionId: string, phase: SignalPhase): void {
		if (!this.config.enablePhaseTracking || !this.analyticsData) return;

		this.analyticsData.phaseChanges++;

		if (!this.analyticsData.phaseDurations.has(phase.id)) {
			this.analyticsData.phaseDurations.set(phase.id, []);
		}

		const durations = this.analyticsData.phaseDurations.get(phase.id)!;
		durations.push(phase.duration);

		console.log(`[Analytics] Phase change: ${intersectionId} -> ${phase.name}`);
	}

	private onFlowUpdate(_intersectionId: string, flows: TrafficFlow[]): void {
		if (!this.config.enableFlowTracking || !this.analyticsData) return;

		this.analyticsData.flowUpdates++;

		flows.forEach((flow) => {
			if (!this.analyticsData!.averageFlow[flow.direction]) {
				this.analyticsData!.averageFlow[flow.direction] = [];
			}
			this.analyticsData!.averageFlow[flow.direction].push(flow.volume);
		});
	}

	private onLogRecord(_entry: TimingLogEntry): void {
		if (!this.config.enableLogTracking || !this.analyticsData) return;

		this.analyticsData.logEntries++;
	}

	private reportStatistics(): void {
		if (!this.analyticsData) return;

		const uptime = (Date.now() - this.analyticsData.startTime) / 1000;

		console.group('Analytics Report');
		console.log('Uptime:', uptime.toFixed(2), 'seconds');
		console.log('Phase changes:', this.analyticsData.phaseChanges);
		console.log('Flow updates:', this.analyticsData.flowUpdates);
		console.log('Log entries:', this.analyticsData.logEntries);

		this.analyticsData.phaseDurations.forEach((durations, phaseId) => {
			const avgDuration = durations.reduce((a, b) => a + b, 0) / durations.length;
			console.log(`Phase ${phaseId} - Count: ${durations.length}, Avg Duration: ${avgDuration.toFixed(1)}s`);
		});

		console.groupEnd();
	}

	render(container: HTMLElement): void {
		if (!this.analyticsData) return;

		container.innerHTML = `
      <div style="padding: 1rem; background: #f8fafc; border-radius: 0.5rem;">
        <h3 style="margin: 0 0 1rem 0; font-size: 1rem; color: #1e293b;">
          Analytics Dashboard
        </h3>
        <div style="display: grid; grid-template-columns: repeat(2, 1fr); gap: 1rem;">
          <div style="background: white; padding: 1rem; border-radius: 0.5rem; border-left: 4px solid #2563eb;">
            <div style="font-size: 0.75rem; color: #64748b; margin-bottom: 0.25rem;">Phase Changes</div>
            <div style="font-size: 1.5rem; font-weight: bold; color: #2563eb;">
              ${this.analyticsData.phaseChanges}
            </div>
          </div>
          <div style="background: white; padding: 1rem; border-radius: 0.5rem; border-left: 4px solid #22c55e;">
            <div style="font-size: 0.75rem; color: #64748b; margin-bottom: 0.25rem;">Flow Updates</div>
            <div style="font-size: 1.5rem; font-weight: bold; color: #22c55e;">
              ${this.analyticsData.flowUpdates}
            </div>
          </div>
          <div style="background: white; padding: 1rem; border-radius: 0.5rem; border-left: 4px solid #f59e0b;">
            <div style="font-size: 0.75rem; color: #64748b; margin-bottom: 0.25rem;">Log Entries</div>
            <div style="font-size: 1.5rem; font-weight: bold; color: #f59e0b;">
              ${this.analyticsData.logEntries}
            </div>
          </div>
          <div style="background: white; padding: 1rem; border-radius: 0.5rem; border-left: 4px solid #8b5cf6;">
            <div style="font-size: 0.75rem; color: #64748b; margin-bottom: 0.25rem;">Uptime</div>
            <div style="font-size: 1.5rem; font-weight: bold; color: #8b5cf6;">
              ${((Date.now() - this.analyticsData.startTime) / 1000).toFixed(0)}s
            </div>
          </div>
        </div>
      </div>
    `;
	}

	update(data?: unknown): void {
		console.log('Example Analytics Plugin updated with data:', data);
	}
}

export const exampleAnalyticsPlugin = new ExampleAnalyticsPlugin();
