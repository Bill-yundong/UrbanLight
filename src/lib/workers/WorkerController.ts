import type {
	WorkerMessage,
	WorkerMessageType,
	FlowData,
	AdaptiveConfig,
	PhaseDecision
} from './AdaptiveControlWorker';

type MessageHandler = (message: WorkerMessage) => void;

class WorkerController {
	private worker: Worker | null = null;
	private isInitialized: boolean = false;
	private isRunning: boolean = false;
	private handlers: Map<WorkerMessageType, Set<MessageHandler>> = new Map();

	constructor() {
		this.setupMessageHandlers();
	}

	private setupMessageHandlers(): void {
		const types: WorkerMessageType[] = [
			'INIT',
			'START',
			'STOP',
			'UPDATE_FLOW',
			'CALCULATE_PHASE',
			'PHASE_CHANGE',
			'FLOW_UPDATE',
			'ADAPTIVE_DECISION',
			'ERROR',
			'LOG'
		];

		types.forEach((type) => {
			this.handlers.set(type, new Set());
		});
	}

	async initialize(
		intersectionId: string,
		phases: { id: string; direction: 'north-south' | 'east-west' | 'all-red' }[],
		config?: Partial<AdaptiveConfig>
	): Promise<boolean> {
		if (this.isInitialized) {
			console.warn('Worker already initialized');
			return false;
		}

		try {
			const workerModule = await import('./AdaptiveControlWorker?worker');
			this.worker = new workerModule.default();

			this.worker.onmessage = (event: MessageEvent<WorkerMessage>) => {
				this.handleMessage(event.data);
			};

			this.worker.onerror = (error: ErrorEvent) => {
				console.error('Worker error:', error);
				this.emit({
					type: 'ERROR',
					payload: { message: error.message, filename: error.filename },
					timestamp: Date.now()
				});
			};

			this.send({
				type: 'INIT',
				payload: {
					config,
					intersectionId,
					phases
				},
				timestamp: Date.now()
			});

			this.isInitialized = true;
			return true;
		} catch (error) {
			console.error('Failed to initialize worker:', error);
			return false;
		}
	}

	start(): boolean {
		if (!this.isInitialized || !this.worker || this.isRunning) {
			return false;
		}

		this.send({
			type: 'START',
			timestamp: Date.now()
		});

		this.isRunning = true;
		return true;
	}

	stop(): boolean {
		if (!this.isInitialized || !this.worker || !this.isRunning) {
			return false;
		}

		this.send({
			type: 'STOP',
			timestamp: Date.now()
		});

		this.isRunning = false;
		return true;
	}

	updateFlow(flowData: FlowData[]): void {
		if (!this.isInitialized || !this.worker) {
			return;
		}

		this.send({
			type: 'UPDATE_FLOW',
			payload: flowData,
			timestamp: Date.now()
		});
	}

	simulateTrafficFlow(): FlowData[] {
		const directions: ('north' | 'south' | 'east' | 'west')[] = ['north', 'south', 'east', 'west'];
		const flows: FlowData[] = [];

		directions.forEach((direction) => {
			const baseVolume =
				direction === 'north' || direction === 'south'
					? 200 + Math.random() * 300
					: 100 + Math.random() * 200;

			flows.push({
				direction,
				volume: Math.floor(baseVolume),
				speed: Math.floor(20 + Math.random() * 40),
				queueLength: Math.floor(Math.random() * 30),
				timestamp: Date.now()
			});
		});

		return flows;
	}

	private send(message: WorkerMessage): void {
		if (this.worker) {
			this.worker.postMessage(message);
		}
	}

	private handleMessage(message: WorkerMessage): void {
		this.emit(message);
	}

	on(type: WorkerMessageType, handler: MessageHandler): () => void {
		const handlers = this.handlers.get(type);
		if (handlers) {
			handlers.add(handler);
		}

		return () => {
			this.off(type, handler);
		};
	}

	off(type: WorkerMessageType, handler: MessageHandler): void {
		const handlers = this.handlers.get(type);
		if (handlers) {
			handlers.delete(handler);
		}
	}

	once(type: WorkerMessageType, handler: MessageHandler): () => void {
		const wrappedHandler = (message: WorkerMessage) => {
			handler(message);
			this.off(type, wrappedHandler);
		};

		return this.on(type, wrappedHandler);
	}

	private emit(message: WorkerMessage): void {
		const handlers = this.handlers.get(message.type);
		if (handlers) {
			handlers.forEach((handler) => {
				try {
					handler(message);
				} catch (error) {
					console.error(`Error in handler for ${message.type}:`, error);
				}
			});
		}
	}

	terminate(): void {
		this.stop();

		if (this.worker) {
			this.worker.terminate();
			this.worker = null;
		}

		this.isInitialized = false;
		this.handlers.forEach((set) => set.clear());

		console.log('Worker terminated');
	}

	getStatus(): { initialized: boolean; running: boolean } {
		return {
			initialized: this.isInitialized,
			running: this.isRunning
		};
	}
}

export const workerController = new WorkerController();
export type { WorkerMessage, FlowData, AdaptiveConfig, PhaseDecision, MessageHandler };
