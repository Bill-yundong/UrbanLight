export type SignalPhaseState = 'green' | 'yellow' | 'red' | 'flashing';

export interface SignalPhase {
	id: string;
	name: string;
	duration: number;
	remainingTime: number;
	state: SignalPhaseState;
	isActive: boolean;
	direction: 'north-south' | 'east-west' | 'all-red';
	pedestrian: boolean;
}

export interface TrafficFlow {
	direction: 'north' | 'south' | 'east' | 'west';
	volume: number;
	speed: number;
	queueLength: number;
}

export interface Intersection {
	id: string;
	name: string;
	location: {
		latitude: number;
		longitude: number;
	};
	phases: SignalPhase[];
	currentPhaseIndex: number;
	cycleLength: number;
	isAdaptive: boolean;
	status: 'online' | 'offline' | 'maintenance';
}

export interface TimingPlan {
	id: string;
	name: string;
	description: string;
	phases: SignalPhase[];
	cycleLength: number;
	offset: number;
	effectiveFrom: Date;
	effectiveTo: Date | null;
	isActive: boolean;
}

export interface AdaptiveControlConfig {
	minimumGreen: number;
	maximumGreen: number;
	yellowDuration: number;
	allRedDuration: number;
	flowThreshold: number;
	queueThreshold: number;
}

class SignalControlModel {
	private intersections: Map<string, Intersection> = new Map();
	private timingPlans: Map<string, TimingPlan> = new Map();
	private adaptiveConfig: AdaptiveControlConfig = {
		minimumGreen: 10,
		maximumGreen: 60,
		yellowDuration: 3,
		allRedDuration: 2,
		flowThreshold: 100,
		queueThreshold: 50
	};

	constructor() {
		this.initializeDefaultPlans();
	}

	private initializeDefaultPlans(): void {
		const peakPlan: TimingPlan = {
			id: 'plan-peak',
			name: '高峰时段方案',
			description: '早晚高峰时段使用的配时方案',
			phases: [
				this.createPhase('NS-Green', '南北直行绿灯', 45, 45, 'green'),
				this.createPhase('All-Red-1', '全红', 2, 2, 'red'),
				this.createPhase('EW-Green', '东西直行绿灯', 30, 30, 'green'),
				this.createPhase('All-Red-2', '全红', 2, 2, 'red')
			],
			cycleLength: 79,
			offset: 0,
			effectiveFrom: new Date(),
			effectiveTo: null,
			isActive: false
		};

		const offPeakPlan: TimingPlan = {
			id: 'plan-offpeak',
			name: '平峰时段方案',
			description: '非高峰时段使用的配时方案',
			phases: [
				this.createPhase('NS-Green', '南北直行绿灯', 30, 30, 'green'),
				this.createPhase('All-Red-1', '全红', 2, 2, 'red'),
				this.createPhase('EW-Green', '东西直行绿灯', 30, 30, 'green'),
				this.createPhase('All-Red-2', '全红', 2, 2, 'red')
			],
			cycleLength: 64,
			offset: 0,
			effectiveFrom: new Date(),
			effectiveTo: null,
			isActive: false
		};

		this.timingPlans.set(peakPlan.id, peakPlan);
		this.timingPlans.set(offPeakPlan.id, offPeakPlan);
	}

	createPhase(
		id: string,
		name: string,
		duration: number,
		remainingTime: number,
		state: SignalPhaseState,
		direction: 'north-south' | 'east-west' | 'all-red' = 'north-south',
		pedestrian: boolean = false
	): SignalPhase {
		return {
			id,
			name,
			duration,
			remainingTime,
			state,
			isActive: false,
			direction,
			pedestrian
		};
	}

	createIntersection(
		id: string,
		name: string,
		location: { latitude: number; longitude: number } = { latitude: 0, longitude: 0 }
	): Intersection {
		const intersection: Intersection = {
			id,
			name,
			location,
			phases: [],
			currentPhaseIndex: 0,
			cycleLength: 0,
			isAdaptive: false,
			status: 'online'
		};

		this.intersections.set(id, intersection);
		return intersection;
	}

	getIntersection(id: string): Intersection | undefined {
		return this.intersections.get(id);
	}

	getAllIntersections(): Intersection[] {
		return Array.from(this.intersections.values());
	}

	addPhaseToIntersection(intersectionId: string, phase: SignalPhase): boolean {
		const intersection = this.intersections.get(intersectionId);
		if (!intersection) return false;

		intersection.phases.push(phase);
		intersection.cycleLength = intersection.phases.reduce((sum, p) => sum + p.duration, 0);
		return true;
	}

	setActivePhase(intersectionId: string, phaseId: string): boolean {
		const intersection = this.intersections.get(intersectionId);
		if (!intersection) return false;

		let foundIndex = -1;
		for (let i = 0; i < intersection.phases.length; i++) {
			const phase = intersection.phases[i];
			if (phase.id === phaseId) {
				phase.isActive = true;
				phase.remainingTime = phase.duration;
				foundIndex = i;
			} else {
				phase.isActive = false;
			}
		}

		if (foundIndex >= 0) {
			intersection.currentPhaseIndex = foundIndex;
			return true;
		}

		return false;
	}

	nextPhase(intersectionId: string): SignalPhase | null {
		const intersection = this.intersections.get(intersectionId);
		if (!intersection || intersection.phases.length === 0) return null;

		intersection.currentPhaseIndex =
			(intersection.currentPhaseIndex + 1) % intersection.phases.length;
		const nextPhase = intersection.phases[intersection.currentPhaseIndex];

		intersection.phases.forEach((p) => {
			p.isActive = p.id === nextPhase.id;
			if (p.isActive) {
				p.remainingTime = p.duration;
			}
		});

		return nextPhase;
	}

	getCurrentPhase(intersectionId: string): SignalPhase | null {
		const intersection = this.intersections.get(intersectionId);
		if (!intersection || intersection.phases.length === 0) return null;
		return intersection.phases[intersection.currentPhaseIndex];
	}

	getTimingPlan(planId: string): TimingPlan | undefined {
		return this.timingPlans.get(planId);
	}

	getAllTimingPlans(): TimingPlan[] {
		return Array.from(this.timingPlans.values());
	}

	addTimingPlan(plan: TimingPlan): boolean {
		if (this.timingPlans.has(plan.id)) {
			return false;
		}
		this.timingPlans.set(plan.id, plan);
		return true;
	}

	applyTimingPlan(intersectionId: string, planId: string): boolean {
		const intersection = this.intersections.get(intersectionId);
		const plan = this.timingPlans.get(planId);

		if (!intersection || !plan) return false;

		intersection.phases = plan.phases.map((phase) => ({ ...phase }));
		intersection.cycleLength = plan.cycleLength;
		intersection.currentPhaseIndex = 0;

		if (intersection.phases.length > 0) {
			intersection.phases[0].isActive = true;
			intersection.phases[0].remainingTime = intersection.phases[0].duration;
		}

		return true;
	}

	setAdaptiveMode(intersectionId: string, enabled: boolean): boolean {
		const intersection = this.intersections.get(intersectionId);
		if (!intersection) return false;

		intersection.isAdaptive = enabled;
		return true;
	}

	calculateAdaptivePhaseDuration(
		intersectionId: string,
		trafficFlows: TrafficFlow[]
	): number {
		const intersection = this.intersections.get(intersectionId);
		if (!intersection || !intersection.isAdaptive) {
			return 0;
		}

		const currentPhase = this.getCurrentPhase(intersectionId);
		if (!currentPhase) return 0;

		let totalVolume = 0;
		if (currentPhase.direction === 'north-south') {
			totalVolume = trafficFlows
				.filter((f) => f.direction === 'north' || f.direction === 'south')
				.reduce((sum, f) => sum + f.volume, 0);
		} else if (currentPhase.direction === 'east-west') {
			totalVolume = trafficFlows
				.filter((f) => f.direction === 'east' || f.direction === 'west')
				.reduce((sum, f) => sum + f.volume, 0);
		}

		const ratio = Math.min(totalVolume / this.adaptiveConfig.flowThreshold, 2);
		const adaptiveDuration =
			this.adaptiveConfig.minimumGreen +
			(this.adaptiveConfig.maximumGreen - this.adaptiveConfig.minimumGreen) * ratio;

		return Math.round(adaptiveDuration);
	}

	setIntersectionStatus(
		intersectionId: string,
		status: 'online' | 'offline' | 'maintenance'
	): boolean {
		const intersection = this.intersections.get(intersectionId);
		if (!intersection) return false;

		intersection.status = status;
		return true;
	}

	updatePhaseState(intersectionId: string, phaseId: string, state: SignalPhaseState): boolean {
		const intersection = this.intersections.get(intersectionId);
		if (!intersection) return false;

		const phase = intersection.phases.find((p) => p.id === phaseId);
		if (!phase) return false;

		phase.state = state;
		return true;
	}

	deleteIntersection(intersectionId: string): boolean {
		return this.intersections.delete(intersectionId);
	}

	getAdaptiveConfig(): AdaptiveControlConfig {
		return { ...this.adaptiveConfig };
	}

	updateAdaptiveConfig(config: Partial<AdaptiveControlConfig>): void {
		this.adaptiveConfig = { ...this.adaptiveConfig, ...config };
	}
}

export const signalControlModel = new SignalControlModel();
