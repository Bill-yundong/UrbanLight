import type { Intersection, SignalPhase, SignalPhaseState } from '$lib/models/SignalControl';

export interface RendererConfig {
	intersectionSize: number;
	roadWidth: number;
	laneWidth: number;
	showLabels: boolean;
	showFlowIndicators: boolean;
}

export interface TrafficLightColors {
	red: string;
	yellow: string;
	green: string;
}

const DEFAULT_CONFIG: RendererConfig = {
	intersectionSize: 200,
	roadWidth: 60,
	laneWidth: 30,
	showLabels: true,
	showFlowIndicators: true
};

const LIGHT_COLORS: TrafficLightColors = {
	red: '#ef4444',
	yellow: '#f59e0b',
	green: '#22c55e'
};

const LIGHT_COLORS_DIM: TrafficLightColors = {
	red: '#991b1b',
	yellow: '#78350f',
	green: '#14532d'
};

class CanvasRenderer {
	private canvas: HTMLCanvasElement | null = null;
	private context: CanvasRenderingContext2D | null = null;
	private config: RendererConfig = { ...DEFAULT_CONFIG };
	private animationId: number | null = null;
	private isAnimating: boolean = false;

	init(canvas: HTMLCanvasElement, config?: Partial<RendererConfig>): boolean {
		this.canvas = canvas;
		this.context = canvas.getContext('2d');

		if (!this.context) {
			console.error('Failed to get 2D context');
			return false;
		}

		if (config) {
			this.config = { ...DEFAULT_CONFIG, ...config };
		}

		return true;
	}

	setConfig(config: Partial<RendererConfig>): void {
		this.config = { ...this.config, ...config };
	}

	getConfig(): RendererConfig {
		return { ...this.config };
	}

	renderIntersection(intersection: Intersection): void {
		if (!this.context || !this.canvas) return;

		const ctx = this.context;
		const canvas = this.canvas;
		const centerX = canvas.width / 2;
		const centerY = canvas.height / 2;

		ctx.clearRect(0, 0, canvas.width, canvas.height);

		this.drawRoads(ctx, centerX, centerY);
		this.drawIntersectionBox(ctx, centerX, centerY);
		this.drawLaneMarkings(ctx, centerX, centerY);
		this.drawCrosswalks(ctx, centerX, centerY);

		const activePhase = intersection.phases.find((p) => p.isActive);
		this.drawTrafficLights(ctx, centerX, centerY, activePhase);

		if (this.config.showLabels) {
			this.drawDirectionLabels(ctx, centerX, centerY);
		}

		if (this.config.showFlowIndicators && activePhase) {
			this.drawFlowIndicators(ctx, centerX, centerY, activePhase);
		}

		if (activePhase) {
			this.drawPhaseIndicator(ctx, canvas.width - 100, 30, activePhase);
		}
	}

	private drawRoads(ctx: CanvasRenderingContext2D, centerX: number, centerY: number): void {
		const roadWidth = this.config.roadWidth;
		const halfRoad = roadWidth / 2;
		const canvasWidth = ctx.canvas.width;
		const canvasHeight = ctx.canvas.height;

		ctx.fillStyle = '#64748b';
		ctx.fillRect(0, centerY - halfRoad, canvasWidth, roadWidth);
		ctx.fillRect(centerX - halfRoad, 0, roadWidth, canvasHeight);

		ctx.fillStyle = '#94a3b8';
		ctx.fillRect(0, centerY - halfRoad - 2, canvasWidth, 2);
		ctx.fillRect(0, centerY + halfRoad, canvasWidth, 2);
		ctx.fillRect(centerX - halfRoad - 2, 0, 2, canvasHeight);
		ctx.fillRect(centerX + halfRoad, 0, 2, canvasHeight);
	}

	private drawIntersectionBox(
		ctx: CanvasRenderingContext2D,
		centerX: number,
		centerY: number
	): void {
		const roadWidth = this.config.roadWidth;
		const halfRoad = roadWidth / 2;

		ctx.fillStyle = '#94a3b8';
		ctx.fillRect(centerX - halfRoad, centerY - halfRoad, roadWidth, roadWidth);

		ctx.strokeStyle = '#ffffff';
		ctx.lineWidth = 2;
		ctx.setLineDash([8, 8]);

		ctx.beginPath();
		ctx.moveTo(centerX - halfRoad, centerY);
		ctx.lineTo(centerX + halfRoad, centerY);
		ctx.moveTo(centerX, centerY - halfRoad);
		ctx.lineTo(centerX, centerY + halfRoad);
		ctx.stroke();

		ctx.setLineDash([]);
	}

	private drawLaneMarkings(
		ctx: CanvasRenderingContext2D,
		centerX: number,
		centerY: number
	): void {
		const roadWidth = this.config.roadWidth;
		const halfRoad = roadWidth / 2;
		const canvasWidth = ctx.canvas.width;
		const canvasHeight = ctx.canvas.height;

		ctx.strokeStyle = '#ffffff';
		ctx.lineWidth = 2;
		ctx.setLineDash([10, 10]);

		const horizontalStart = centerX + halfRoad;
		const horizontalEnd = canvasWidth;
		ctx.beginPath();
		ctx.moveTo(horizontalStart, centerY);
		ctx.lineTo(horizontalEnd, centerY);
		ctx.stroke();

		const horizontalLeftEnd = centerX - halfRoad;
		ctx.beginPath();
		ctx.moveTo(horizontalLeftEnd, centerY);
		ctx.lineTo(0, centerY);
		ctx.stroke();

		const verticalTopEnd = centerY - halfRoad;
		ctx.beginPath();
		ctx.moveTo(centerX, verticalTopEnd);
		ctx.lineTo(centerX, 0);
		ctx.stroke();

		const verticalBottomStart = centerY + halfRoad;
		ctx.beginPath();
		ctx.moveTo(centerX, verticalBottomStart);
		ctx.lineTo(centerX, canvasHeight);
		ctx.stroke();

		ctx.setLineDash([]);
	}

	private drawCrosswalks(
		ctx: CanvasRenderingContext2D,
		centerX: number,
		centerY: number
	): void {
		const roadWidth = this.config.roadWidth;
		const halfRoad = roadWidth / 2;
		const crosswalkWidth = 40;
		const stripeWidth = 6;
		const stripeGap = 4;

		ctx.fillStyle = '#ffffff';

		const northY = centerY - halfRoad - crosswalkWidth - 5;
		for (
			let x = centerX - halfRoad + 5;
			x < centerX + halfRoad - 5;
			x += stripeWidth + stripeGap
		) {
			ctx.fillRect(x, northY, stripeWidth, crosswalkWidth);
		}

		const southY = centerY + halfRoad + 5;
		for (
			let x = centerX - halfRoad + 5;
			x < centerX + halfRoad - 5;
			x += stripeWidth + stripeGap
		) {
			ctx.fillRect(x, southY, stripeWidth, crosswalkWidth);
		}

		const eastX = centerX + halfRoad + 5;
		for (
			let y = centerY - halfRoad + 5;
			y < centerY + halfRoad - 5;
			y += stripeWidth + stripeGap
		) {
			ctx.fillRect(eastX, y, crosswalkWidth, stripeWidth);
		}

		const westX = centerX - halfRoad - crosswalkWidth - 5;
		for (
			let y = centerY - halfRoad + 5;
			y < centerY + halfRoad - 5;
			y += stripeWidth + stripeGap
		) {
			ctx.fillRect(westX, y, crosswalkWidth, stripeWidth);
		}
	}

	private drawTrafficLights(
		ctx: CanvasRenderingContext2D,
		centerX: number,
		centerY: number,
		activePhase: SignalPhase | undefined
	): void {
		const roadWidth = this.config.roadWidth;
		const halfRoad = roadWidth / 2;
		const lightOffset = 20;
		const lightSize = 15;
		const lightSpacing = 5;

		let northSouthState: SignalPhaseState = 'red';
		let eastWestState: SignalPhaseState = 'red';

		if (activePhase) {
			if (activePhase.direction === 'north-south') {
				northSouthState = activePhase.state;
			} else if (activePhase.direction === 'east-west') {
				eastWestState = activePhase.state;
			}
		}

		const northX = centerX;
		const northY = centerY - halfRoad - lightOffset - 40;
		this.drawTrafficLight(
			ctx,
			northX,
			northY,
			lightSize,
			lightSpacing,
			northSouthState,
			'vertical'
		);

		const southX = centerX;
		const southY = centerY + halfRoad + lightOffset;
		this.drawTrafficLight(
			ctx,
			southX,
			southY,
			lightSize,
			lightSpacing,
			northSouthState,
			'vertical'
		);

		const eastX = centerX + halfRoad + lightOffset;
		const eastY = centerY;
		this.drawTrafficLight(
			ctx,
			eastX,
			eastY,
			lightSize,
			lightSpacing,
			eastWestState,
			'horizontal'
		);

		const westX = centerX - halfRoad - lightOffset - 40;
		const westY = centerY;
		this.drawTrafficLight(
			ctx,
			westX,
			westY,
			lightSize,
			lightSpacing,
			eastWestState,
			'horizontal'
		);
	}

	private drawTrafficLight(
		ctx: CanvasRenderingContext2D,
		x: number,
		y: number,
		lightSize: number,
		spacing: number,
		activeState: SignalPhaseState,
		orientation: 'horizontal' | 'vertical'
	): void {
		const totalWidth =
			orientation === 'horizontal' ? lightSize * 3 + spacing * 2 + 8 : lightSize + 8;
		const totalHeight =
			orientation === 'vertical' ? lightSize * 3 + spacing * 2 + 8 : lightSize + 8;

		ctx.fillStyle = '#1e293b';
		ctx.fillRect(x - totalWidth / 2, y - totalHeight / 2, totalWidth, totalHeight);

		ctx.strokeStyle = '#475569';
		ctx.lineWidth = 2;
		ctx.strokeRect(x - totalWidth / 2, y - totalHeight / 2, totalWidth, totalHeight);

		const lightPositions =
			orientation === 'vertical'
				? [
						{ color: 'red' as const, offsetY: -(lightSize + spacing) },
						{ color: 'yellow' as const, offsetY: 0 },
						{ color: 'green' as const, offsetY: lightSize + spacing }
					]
				: [
						{ color: 'red' as const, offsetX: -(lightSize + spacing) },
						{ color: 'yellow' as const, offsetX: 0 },
						{ color: 'green' as const, offsetX: lightSize + spacing }
					];

		for (const light of lightPositions) {
			const isActive = light.color === activeState;
			const fillColor = isActive ? LIGHT_COLORS[light.color] : LIGHT_COLORS_DIM[light.color];

			const lightX = orientation === 'vertical' ? x : x + (light as { offsetX: number }).offsetX;
			const lightY = orientation === 'horizontal' ? y : y + (light as { offsetY: number }).offsetY;

			ctx.beginPath();
			ctx.arc(lightX, lightY, lightSize / 2, 0, Math.PI * 2);
			ctx.fillStyle = fillColor;
			ctx.fill();

			if (isActive) {
				ctx.beginPath();
				ctx.arc(lightX, lightY, lightSize / 2 + 3, 0, Math.PI * 2);
				ctx.strokeStyle = LIGHT_COLORS[light.color];
				ctx.lineWidth = 2;
				ctx.globalAlpha = 0.5;
				ctx.stroke();
				ctx.globalAlpha = 1;
			}
		}
	}

	private drawDirectionLabels(
		ctx: CanvasRenderingContext2D,
		centerX: number,
		centerY: number
	): void {
		const roadWidth = this.config.roadWidth;
		const halfRoad = roadWidth / 2;
		const labelOffset = 60;

		ctx.font = 'bold 14px sans-serif';
		ctx.textAlign = 'center';
		ctx.textBaseline = 'middle';

		ctx.fillStyle = '#1e293b';

		ctx.fillText('北', centerX, centerY - halfRoad - labelOffset);
		ctx.fillText('南', centerX, centerY + halfRoad + labelOffset);
		ctx.fillText('东', centerX + halfRoad + labelOffset, centerY);
		ctx.fillText('西', centerX - halfRoad - labelOffset, centerY);
	}

	private drawFlowIndicators(
		ctx: CanvasRenderingContext2D,
		centerX: number,
		centerY: number,
		activePhase: SignalPhase
	): void {
		const roadWidth = this.config.roadWidth;
		const halfRoad = roadWidth / 2;
		const indicatorOffset = 45;

		ctx.fillStyle = 'rgba(34, 197, 94, 0.3)';

		if (activePhase.direction === 'north-south') {
			ctx.fillRect(
				centerX - halfRoad / 4,
				centerY - halfRoad - indicatorOffset,
				halfRoad / 2,
				indicatorOffset - 10
			);
			ctx.fillRect(
				centerX - halfRoad / 4,
				centerY + halfRoad + 10,
				halfRoad / 2,
				indicatorOffset - 10
			);
		} else if (activePhase.direction === 'east-west') {
			ctx.fillRect(
				centerX + halfRoad + 10,
				centerY - halfRoad / 4,
				indicatorOffset - 10,
				halfRoad / 2
			);
			ctx.fillRect(
				centerX - halfRoad - indicatorOffset,
				centerY - halfRoad / 4,
				indicatorOffset - 10,
				halfRoad / 2
			);
		}
	}

	private drawPhaseIndicator(
		ctx: CanvasRenderingContext2D,
		x: number,
		y: number,
		phase: SignalPhase
	): void {
		const boxWidth = 150;
		const boxHeight = 60;

		ctx.fillStyle = 'rgba(30, 41, 59, 0.9)';
		ctx.fillRect(x - boxWidth / 2, y, boxWidth, boxHeight);

		ctx.strokeStyle = '#475569';
		ctx.lineWidth = 1;
		ctx.strokeRect(x - boxWidth / 2, y, boxWidth, boxHeight);

		ctx.font = 'bold 12px sans-serif';
		ctx.textAlign = 'center';
		ctx.fillStyle = '#ffffff';
		ctx.fillText('当前相位', x, y + 18);

		ctx.font = '14px sans-serif';
		ctx.fillStyle = '#94a3b8';
		ctx.fillText(phase.name, x, y + 40);

		ctx.font = 'bold 16px sans-serif';
		ctx.fillStyle = phase.state === 'green' ? '#22c55e' : phase.state === 'yellow' ? '#f59e0b' : '#ef4444';
		ctx.fillText(`${phase.remainingTime}s`, x, y + boxHeight - 8);
	}

	startAnimation(renderCallback: () => void): void {
		if (this.isAnimating) return;

		this.isAnimating = true;

		const animate = () => {
			if (!this.isAnimating) return;

			renderCallback();
			this.animationId = requestAnimationFrame(animate);
		};

		animate();
	}

	stopAnimation(): void {
		this.isAnimating = false;

		if (this.animationId !== null) {
			cancelAnimationFrame(this.animationId);
			this.animationId = null;
		}
	}

	destroy(): void {
		this.stopAnimation();
		this.canvas = null;
		this.context = null;
	}
}

export const trafficRenderer = new CanvasRenderer();
