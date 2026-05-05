export type WorkerMessageType =
	| 'INIT'
	| 'START'
	| 'STOP'
	| 'UPDATE_FLOW'
	| 'CALCULATE_PHASE'
	| 'PHASE_CHANGE'
	| 'FLOW_UPDATE'
	| 'ADAPTIVE_DECISION'
	| 'ERROR'
	| 'LOG';

export interface WorkerMessage {
	type: WorkerMessageType;
	payload?: unknown;
	timestamp: number;
}

export interface FlowData {
	direction: 'north' | 'south' | 'east' | 'west';
	volume: number;
	speed: number;
	queueLength: number;
	timestamp: number;
}

export interface AdaptiveConfig {
	minimumGreen: number;
	maximumGreen: number;
	yellowDuration: number;
	allRedDuration: number;
	flowThreshold: number;
	queueThreshold: number;
	adaptiveEnabled: boolean;
}

export interface PhaseDecision {
	intersectionId: string;
	currentPhaseId: string;
	nextPhaseId: string | null;
	recommendedDuration: number;
	reason: string;
	confidence: number;
	isAdaptive: boolean;
}

const DEFAULT_CONFIG: AdaptiveConfig = {
	minimumGreen: 10,
	maximumGreen: 60,
	yellowDuration: 3,
	allRedDuration: 2,
	flowThreshold: 100,
	queueThreshold: 50,
	adaptiveEnabled: true
};

class AdaptiveControlWorkerLogic {
	private config: AdaptiveConfig = { ...DEFAULT_CONFIG };
	private isRunning: boolean = false;
	private flowHistory: Map<string, FlowData[]> = new Map();
	private currentPhaseId: string = '';
	private currentPhaseDuration: number = 0;
	private phaseStartTime: number = 0;
	private intersectionId: string = '';
	private phases: { id: string; direction: 'north-south' | 'east-west' | 'all-red' }[] = [];
	private phaseIndex: number = 0;
	private tickInterval: number | null = null;

	init(payload: unknown): void {
		const data = payload as {
			config?: Partial<AdaptiveConfig>;
			intersectionId: string;
			phases: { id: string; direction: 'north-south' | 'east-west' | 'all-red' }[];
		};

		if (data.config) {
			this.config = { ...DEFAULT_CONFIG, ...data.config };
		}

		this.intersectionId = data.intersectionId;
		this.phases = data.phases;
		this.phaseIndex = 0;

		['north', 'south', 'east', 'west'].forEach((dir) => {
			this.flowHistory.set(dir, []);
		});

		this.postMessage({
			type: 'LOG',
			payload: { message: 'Adaptive control worker initialized' },
			timestamp: Date.now()
		});
	}

	start(): void {
		if (this.isRunning) return;

		this.isRunning = true;
		this.phaseStartTime = Date.now();

		if (this.phases.length > 0) {
			this.currentPhaseId = this.phases[this.phaseIndex].id;
			this.currentPhaseDuration = this.getPhaseBaseDuration(this.currentPhaseId);
		}

		this.tickInterval = setInterval(() => this.tick(), 1000);

		this.postMessage({
			type: 'LOG',
			payload: { message: 'Adaptive control started' },
			timestamp: Date.now()
		});
	}

	stop(): void {
		this.isRunning = false;

		if (this.tickInterval !== null) {
			clearInterval(this.tickInterval);
			this.tickInterval = null;
		}

		this.postMessage({
			type: 'LOG',
			payload: { message: 'Adaptive control stopped' },
			timestamp: Date.now()
		});
	}

	updateFlow(payload: unknown): void {
		const flowData = payload as FlowData[];

		flowData.forEach((data) => {
			const history = this.flowHistory.get(data.direction);
			if (history) {
				history.push(data);
				if (history.length > 60) {
					history.shift();
				}
			}
		});

		this.postMessage({
			type: 'FLOW_UPDATE',
			payload: flowData,
			timestamp: Date.now()
		});
	}

	private tick(): void {
		if (!this.isRunning) return;

		const currentTime = Date.now();
		const elapsed = (currentTime - this.phaseStartTime) / 1000;

		const decision = this.makeAdaptiveDecision(elapsed);

		this.postMessage({
			type: 'ADAPTIVE_DECISION',
			payload: decision,
			timestamp: Date.now()
		});

		if (elapsed >= this.currentPhaseDuration) {
			this.switchPhase();
		}
	}

	private makeAdaptiveDecision(elapsed: number): PhaseDecision {
		const currentPhase = this.phases.find((p) => p.id === this.currentPhaseId);

		if (!currentPhase) {
			return {
				intersectionId: this.intersectionId,
				currentPhaseId: this.currentPhaseId,
				nextPhaseId: null,
				recommendedDuration: this.currentPhaseDuration,
				reason: 'No phase found',
				confidence: 0,
				isAdaptive: false
			};
		}

		if (!this.config.adaptiveEnabled || currentPhase.direction === 'all-red') {
			const nextIndex = (this.phaseIndex + 1) % this.phases.length;
			return {
				intersectionId: this.intersectionId,
				currentPhaseId: this.currentPhaseId,
				nextPhaseId: this.phases[nextIndex].id,
				recommendedDuration: this.currentPhaseDuration,
				reason: 'Fixed timing (non-adaptive phase)',
				confidence: 1,
				isAdaptive: false
			};
		}

		const currentFlow = this.getCurrentDirectionFlow(currentPhase.direction);
		const oppositeFlow = this.getOppositeDirectionFlow(currentPhase.direction);

		let recommendedDuration = this.currentPhaseDuration;
		let reason = '';
		let confidence = 0.5;

		const avgCurrentFlow = this.calculateAverageFlow(currentFlow);
		const avgOppositeFlow = this.calculateAverageFlow(oppositeFlow);

		if (avgCurrentFlow > this.config.flowThreshold * 1.5 && elapsed < this.config.maximumGreen) {
			recommendedDuration = Math.min(
				this.config.maximumGreen,
				this.currentPhaseDuration + 5
			);
			reason = 'High traffic detected, extending green time';
			confidence = 0.85;
		} else if (
			avgCurrentFlow < this.config.flowThreshold * 0.3 &&
			elapsed > this.config.minimumGreen &&
			avgOppositeFlow > this.config.flowThreshold
		) {
			const nextIndex = (this.phaseIndex + 1) % this.phases.length;
			return {
				intersectionId: this.intersectionId,
				currentPhaseId: this.currentPhaseId,
				nextPhaseId: this.phases[nextIndex].id,
				recommendedDuration: elapsed,
				reason: 'Low traffic in current direction, high traffic waiting. Early switch.',
				confidence: 0.75,
				isAdaptive: true
			};
		} else {
			reason = 'Normal traffic conditions';
			confidence = 0.6;
		}

		const nextIndex = (this.phaseIndex + 1) % this.phases.length;
		return {
			intersectionId: this.intersectionId,
			currentPhaseId: this.currentPhaseId,
			nextPhaseId: this.phases[nextIndex].id,
			recommendedDuration,
			reason,
			confidence,
			isAdaptive: true
		};
	}

	private switchPhase(): void {
		this.phaseIndex = (this.phaseIndex + 1) % this.phases.length;
		const nextPhase = this.phases[this.phaseIndex];

		this.currentPhaseId = nextPhase.id;
		this.currentPhaseDuration = this.getPhaseBaseDuration(nextPhase.id);
		this.phaseStartTime = Date.now();

		this.postMessage({
			type: 'PHASE_CHANGE',
			payload: {
				fromPhase: this.phases[(this.phaseIndex - 1 + this.phases.length) % this.phases.length].id,
				toPhase: nextPhase.id,
				phaseIndex: this.phaseIndex,
				duration: this.currentPhaseDuration
			},
			timestamp: Date.now()
		});
	}

	private getCurrentDirectionFlow(direction: 'north-south' | 'east-west' | 'all-red'): FlowData[] {
		const flows: FlowData[] = [];

		if (direction === 'north-south') {
			flows.push(...(this.flowHistory.get('north') || []));
			flows.push(...(this.flowHistory.get('south') || []));
		} else if (direction === 'east-west') {
			flows.push(...(this.flowHistory.get('east') || []));
			flows.push(...(this.flowHistory.get('west') || []));
		}

		return flows;
	}

	private getOppositeDirectionFlow(
		direction: 'north-south' | 'east-west' | 'all-red'
	): FlowData[] {
		if (direction === 'north-south') {
			return this.getCurrentDirectionFlow('east-west');
		} else if (direction === 'east-west') {
			return this.getCurrentDirectionFlow('north-south');
		}
		return [];
	}

	private calculateAverageFlow(flows: FlowData[]): number {
		if (flows.length === 0) return 0;

		const recentFlows = flows.slice(-10);
		const sum = recentFlows.reduce((total, f) => total + f.volume, 0);
		return sum / recentFlows.length;
	}

	private getPhaseBaseDuration(phaseId: string): number {
		const phase = this.phases.find((p) => p.id === phaseId);
		if (!phase) return 10;

		if (phase.direction === 'all-red') {
			return this.config.allRedDuration;
		}

		return (this.config.minimumGreen + this.config.maximumGreen) / 2;
	}

	private postMessage(message: WorkerMessage): void {
		if (typeof self !== 'undefined' && 'postMessage' in self) {
			(self as unknown as { postMessage: (msg: unknown) => void }).postMessage(message);
		}
	}
}

const workerLogic = new AdaptiveControlWorkerLogic();

if (typeof self !== 'undefined') {
	const workerSelf = self as unknown as {
		addEventListener: (type: string, handler: (event: MessageEvent) => void) => void;
		postMessage: (msg: unknown) => void;
	};

	workerSelf.addEventListener('message', (event: MessageEvent) => {
		const message = event.data as WorkerMessage;

		try {
			switch (message.type) {
				case 'INIT':
					workerLogic.init(message.payload);
					break;
				case 'START':
					workerLogic.start();
					break;
				case 'STOP':
					workerLogic.stop();
					break;
				case 'UPDATE_FLOW':
					workerLogic.updateFlow(message.payload);
					break;
				default:
					console.warn(`Unknown message type: ${message.type}`);
			}
		} catch (error) {
			workerSelf.postMessage({
				type: 'ERROR',
				payload: {
					message: error instanceof Error ? error.message : 'Unknown error',
					stack: error instanceof Error ? error.stack : undefined
				},
				timestamp: Date.now()
			} as WorkerMessage);
		}
	});
}

export { AdaptiveControlWorkerLogic };
