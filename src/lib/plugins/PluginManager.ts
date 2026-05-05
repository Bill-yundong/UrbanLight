import type {
	UrbanLightPlugin,
	PluginState,
	PluginConfig,
	PluginLoadOptions,
	PluginApi
} from './PluginTypes';
import type { Intersection, SignalPhase, TrafficFlow } from '$lib/models/SignalControl';
import { signalControlModel } from '$lib/models/SignalControl';
import { logHub } from '$lib/storage/IndexedDBHub';
import type { TimingLogEntry, LogQueryOptions } from '$lib/storage/IndexedDBHub';

type EventHandler = (data: unknown) => void;

class PluginManager {
	private plugins: Map<string, PluginState> = new Map();
	private eventHandlers: Map<string, Set<EventHandler>> = new Map();
	private isInitialized: boolean = false;

	private getPluginApi(): PluginApi {
		return {
			getIntersections: () => signalControlModel.getAllIntersections(),
			getIntersection: (id: string) => signalControlModel.getIntersection(id),
			getCurrentPhase: (intersectionId: string) => signalControlModel.getCurrentPhase(intersectionId),
			getTimingPlans: () => signalControlModel.getAllTimingPlans(),
			applyTimingPlan: (intersectionId: string, planId: string) =>
				signalControlModel.applyTimingPlan(intersectionId, planId),
			recordLog: async (entry: Omit<TimingLogEntry, 'id'>) => logHub.recordLog(entry),
			queryLogs: async (options?: LogQueryOptions) => logHub.queryLogs(options),
			emitEvent: (event: string, data: unknown) => this.emitEvent(event, data),
			onEvent: (event: string, handler: (data: unknown) => void) => this.onEvent(event, handler)
		};
	}

	async initialize(): Promise<boolean> {
		if (this.isInitialized) {
			return true;
		}

		try {
			await logHub.initialize();
			this.isInitialized = true;

			this.emitEvent('manager:initialized', {
				timestamp: Date.now(),
				pluginCount: this.plugins.size
			});

			console.log('Plugin Manager initialized');
			return true;
		} catch (error) {
			console.error('Failed to initialize Plugin Manager:', error);
			return false;
		}
	}

	async registerPlugin(
		plugin: UrbanLightPlugin,
		options: PluginLoadOptions = {}
	): Promise<boolean> {
		const pluginId = plugin.metadata.id;

		if (this.plugins.has(pluginId)) {
			console.warn(`Plugin ${pluginId} is already registered`);
			return false;
		}

		const state: PluginState = {
			plugin,
			manifest: {
				metadata: plugin.metadata,
				defaultConfig: plugin.config
			},
			status: 'loaded',
			config: options.config || {},
			enabled: options.enabled !== false
		};

		this.plugins.set(pluginId, state);

		this.emitEvent('plugin:registered', {
			pluginId,
			metadata: plugin.metadata,
			enabled: state.enabled
		});

		if (state.enabled) {
			return this.initializePlugin(pluginId);
		}

		return true;
	}

	async initializePlugin(pluginId: string): Promise<boolean> {
		const state = this.plugins.get(pluginId);

		if (!state || !state.plugin) {
			console.error(`Plugin ${pluginId} not found`);
			return false;
		}

		if (state.status === 'ready') {
			console.warn(`Plugin ${pluginId} is already initialized`);
			return true;
		}

		state.status = 'initializing';

		try {
			const api = this.getPluginApi();

			if (state.plugin.initialize) {
				const result = await state.plugin.initialize(api, state.config);
				if (!result) {
					throw new Error(`Plugin ${pluginId} initialization returned false`);
				}
			}

			if (state.plugin.hooks.onInit) {
				await state.plugin.hooks.onInit();
			}

			state.status = 'ready';
			state.initializedAt = Date.now();
			state.enabled = true;

			this.emitEvent('plugin:initialized', {
				pluginId,
				metadata: state.plugin.metadata
			});

			console.log(`Plugin ${pluginId} initialized successfully`);
			return true;
		} catch (error) {
			state.status = 'error';
			state.error = error instanceof Error ? error.message : 'Unknown error';

			this.emitEvent('plugin:error', {
				pluginId,
				error: state.error
			});

			console.error(`Failed to initialize plugin ${pluginId}:`, error);
			return false;
		}
	}

	async unregisterPlugin(pluginId: string): Promise<boolean> {
		const state = this.plugins.get(pluginId);

		if (!state) {
			console.warn(`Plugin ${pluginId} not found`);
			return false;
		}

		try {
			if (state.plugin) {
				if (state.plugin.hooks.onDestroy) {
					await state.plugin.hooks.onDestroy();
				}

				if (state.plugin.destroy) {
					await state.plugin.destroy();
				}
			}

			this.plugins.delete(pluginId);

			this.emitEvent('plugin:unregistered', {
				pluginId
			});

			console.log(`Plugin ${pluginId} unregistered`);
			return true;
		} catch (error) {
			console.error(`Failed to unregister plugin ${pluginId}:`, error);
			return false;
		}
	}

	enablePlugin(pluginId: string): Promise<boolean> {
		const state = this.plugins.get(pluginId);

		if (!state) {
			return Promise.resolve(false);
		}

		state.enabled = true;

		if (state.status === 'loaded' || state.status === 'disabled') {
			return this.initializePlugin(pluginId);
		}

		return Promise.resolve(true);
	}

	disablePlugin(pluginId: string): boolean {
		const state = this.plugins.get(pluginId);

		if (!state) {
			return false;
		}

		state.enabled = false;
		state.status = 'disabled';

		this.emitEvent('plugin:disabled', {
			pluginId
		});

		return true;
	}

	getPluginState(pluginId: string): PluginState | undefined {
		return this.plugins.get(pluginId);
	}

	getAllPlugins(): Map<string, PluginState> {
		return new Map(this.plugins);
	}

	getPluginsByType(type: string): PluginState[] {
		const result: PluginState[] = [];

		this.plugins.forEach((state) => {
			if (state.plugin && state.plugin.metadata.type === type) {
				result.push(state);
			}
		});

		return result;
	}

	async notifyPhaseChange(intersectionId: string, phase: SignalPhase): Promise<void> {
		for (const [pluginId, state] of this.plugins) {
			if (state.status !== 'ready' || !state.plugin) continue;

			try {
				if (state.plugin.hooks.onPhaseChange) {
					await state.plugin.hooks.onPhaseChange(intersectionId, phase);
				}
			} catch (error) {
				console.error(`Plugin ${pluginId} error in onPhaseChange:`, error);
			}
		}

		this.emitEvent('system:phaseChange', {
			intersectionId,
			phase
		});
	}

	async notifyFlowUpdate(intersectionId: string, flows: TrafficFlow[]): Promise<void> {
		for (const [pluginId, state] of this.plugins) {
			if (state.status !== 'ready' || !state.plugin) continue;

			try {
				if (state.plugin.hooks.onFlowUpdate) {
					await state.plugin.hooks.onFlowUpdate(intersectionId, flows);
				}
			} catch (error) {
				console.error(`Plugin ${pluginId} error in onFlowUpdate:`, error);
			}
		}

		this.emitEvent('system:flowUpdate', {
			intersectionId,
			flows
		});
	}

	async notifyLogRecord(entry: TimingLogEntry): Promise<void> {
		for (const [pluginId, state] of this.plugins) {
			if (state.status !== 'ready' || !state.plugin) continue;

			try {
				if (state.plugin.hooks.onLogRecord) {
					await state.plugin.hooks.onLogRecord(entry);
				}
			} catch (error) {
				console.error(`Plugin ${pluginId} error in onLogRecord:`, error);
			}
		}

		this.emitEvent('system:logRecord', {
			entry
		});
	}

	async notifyIntersectionUpdate(intersection: Intersection): Promise<void> {
		for (const [pluginId, state] of this.plugins) {
			if (state.status !== 'ready' || !state.plugin) continue;

			try {
				if (state.plugin.hooks.onIntersectionUpdate) {
					await state.plugin.hooks.onIntersectionUpdate(intersection);
				}
			} catch (error) {
				console.error(`Plugin ${pluginId} error in onIntersectionUpdate:`, error);
			}
		}

		this.emitEvent('system:intersectionUpdate', {
			intersection
		});
	}

	updatePluginConfig(pluginId: string, config: PluginConfig): boolean {
		const state = this.plugins.get(pluginId);

		if (!state) {
			return false;
		}

		state.config = { ...state.config, ...config };

		if (state.plugin && state.status === 'ready') {
			if (state.plugin.update) {
				state.plugin.update({ config: state.config });
			}
		}

		this.emitEvent('plugin:configUpdated', {
			pluginId,
			config: state.config
		});

		return true;
	}

	renderPlugin(pluginId: string, container: HTMLElement): boolean {
		const state = this.plugins.get(pluginId);

		if (!state || !state.plugin || state.status !== 'ready') {
			return false;
		}

		try {
			if (state.plugin.render) {
				state.plugin.render(container);
				return true;
			}
		} catch (error) {
			console.error(`Plugin ${pluginId} render error:`, error);
		}

		return false;
	}

	updatePlugin(pluginId: string, data?: unknown): boolean {
		const state = this.plugins.get(pluginId);

		if (!state || !state.plugin || state.status !== 'ready') {
			return false;
		}

		try {
			if (state.plugin.update) {
				state.plugin.update(data);
				return true;
			}
		} catch (error) {
			console.error(`Plugin ${pluginId} update error:`, error);
		}

		return false;
	}

	private emitEvent(event: string, data: unknown): void {
		const handlers = this.eventHandlers.get(event);
		if (handlers) {
			handlers.forEach((handler) => {
				try {
					handler(data);
				} catch (error) {
					console.error(`Event handler error for ${event}:`, error);
				}
			});
		}

		const allHandlers = this.eventHandlers.get('*');
		if (allHandlers) {
			allHandlers.forEach((handler) => {
				try {
					handler({ event, data });
				} catch (error) {
					console.error(`Global event handler error:`, error);
				}
			});
		}
	}

	private onEvent(event: string, handler: EventHandler): () => void {
		if (!this.eventHandlers.has(event)) {
			this.eventHandlers.set(event, new Set());
		}

		const handlers = this.eventHandlers.get(event)!;
		handlers.add(handler);

		return () => {
			handlers.delete(handler);
		};
	}

	on(event: string, handler: (data: unknown) => void): () => void {
		return this.onEvent(event, handler);
	}

	async shutdown(): Promise<void> {
		const pluginIds = Array.from(this.plugins.keys());

		for (const pluginId of pluginIds) {
			await this.unregisterPlugin(pluginId);
		}

		this.plugins.clear();
		this.eventHandlers.clear();
		this.isInitialized = false;

		console.log('Plugin Manager shutdown complete');
	}

	getStatus(): {
		initialized: boolean;
		totalPlugins: number;
		readyPlugins: number;
		enabledPlugins: number;
	} {
		let readyPlugins = 0;
		let enabledPlugins = 0;

		this.plugins.forEach((state) => {
			if (state.status === 'ready') readyPlugins++;
			if (state.enabled) enabledPlugins++;
		});

		return {
			initialized: this.isInitialized,
			totalPlugins: this.plugins.size,
			readyPlugins,
			enabledPlugins
		};
	}
}

export const pluginManager = new PluginManager();
