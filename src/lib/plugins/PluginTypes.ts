import type { Intersection, SignalPhase, TrafficFlow, TimingPlan } from '$lib/models/SignalControl';
import type { TimingLogEntry, LogQueryOptions } from '$lib/storage/IndexedDBHub';

export type PluginType = 'renderer' | 'control' | 'storage' | 'analytics' | 'integration';

export interface PluginMetadata {
	id: string;
	name: string;
	version: string;
	description: string;
	type: PluginType;
	author?: string;
	license?: string;
	homepage?: string;
	dependencies?: string[];
}

export interface PluginConfig {
	[key: string]: unknown;
}

export interface PluginHooks {
	onInit?: () => void | Promise<void>;
	onDestroy?: () => void | Promise<void>;
	onPhaseChange?: (intersectionId: string, phase: SignalPhase) => void | Promise<void>;
	onFlowUpdate?: (intersectionId: string, flows: TrafficFlow[]) => void | Promise<void>;
	onLogRecord?: (entry: TimingLogEntry) => void | Promise<void>;
	onIntersectionUpdate?: (intersection: Intersection) => void | Promise<void>;
}

export interface PluginApi {
	getIntersections: () => Intersection[];
	getIntersection: (id: string) => Intersection | undefined;
	getCurrentPhase: (intersectionId: string) => SignalPhase | null;
	getTimingPlans: () => TimingPlan[];
	applyTimingPlan: (intersectionId: string, planId: string) => boolean;
	recordLog: (entry: Omit<TimingLogEntry, 'id'>) => Promise<number | null>;
	queryLogs: (options?: LogQueryOptions) => Promise<TimingLogEntry[]>;
	emitEvent: (event: string, data: unknown) => void;
	onEvent: (event: string, handler: (data: unknown) => void) => () => void;
}

export interface UrbanLightPlugin {
	metadata: PluginMetadata;
	hooks: PluginHooks;
	api?: Partial<PluginApi>;
	config?: PluginConfig;

	initialize?: (api: PluginApi, config?: PluginConfig) => boolean | Promise<boolean>;
	destroy?: () => void | Promise<void>;
	render?: (container: HTMLElement) => void;
	update?: (data?: unknown) => void;
}

export interface PluginLoadOptions {
	config?: PluginConfig;
	enabled?: boolean;
}

export interface PluginManifest {
	metadata: PluginMetadata;
	configSchema?: Record<string, unknown>;
	defaultConfig?: PluginConfig;
}

export type PluginStatus = 'unloaded' | 'loading' | 'loaded' | 'initializing' | 'ready' | 'error' | 'disabled';

export interface PluginState {
	plugin: UrbanLightPlugin | null;
	manifest: PluginManifest | null;
	status: PluginStatus;
	config: PluginConfig;
	enabled: boolean;
	error?: string;
	initializedAt?: number;
}

export interface PluginEvent {
	type: string;
	pluginId: string;
	timestamp: number;
	data?: unknown;
}
