const { sin, cos, PI } = Math;
const epoch = Date.UTC(2026, 0, 1);
const curveCount = 75;
const segments = 450;

function draw(ctx: CanvasRenderingContext2D, timestamp: number) {
	// Evaluate the same continuous waveform on every visit, independent of frame rate.
	const t = ((timestamp - epoch) / 1000) * 0.017;
	const drift = 0.7 * t + 0.6;
	const bend = 0.36 * sin(1.33 * t + 4);
	const tilt = 0.32 * cos(t + 0.1);

	ctx.clearRect(0, 0, 928, 216);
	for (let i = 0; i < curveCount; i++) {
		// Adjacent loops differ slightly in phase, forming a woven surface.
		const offset = i / (curveCount - 1) - 0.5;
		ctx.globalAlpha = 0.74 + 0.22 * cos(offset * 5);
		ctx.beginPath();
		for (let j = 0; j < segments; j++) {
			const u = 2 * PI * j / segments;
			const v = u + offset * 0.95;
			const x = 464 + 360 * cos(u) + 65 * cos(3 * v + 0.9 + drift) + 24 * sin(2 * v + 0.5);
			const y = 108
				+ 53 * sin(2 * u + 3.6 * offset + bend)
				+ 33 * sin(3 * v + 1.5 + offset * 1.7 + tilt)
				+ 12 * cos(5 * u + drift + offset);
			ctx.lineTo(x, y);
		}
		ctx.closePath();
		ctx.stroke();
	}
}

function mount(canvas: HTMLCanvasElement) {
	const ctx = canvas.getContext('2d');
	if (!ctx) {
		canvas.remove();
		return;
	}

	ctx.scale(2, 2);
	ctx.lineWidth = 1.18;
	const reduced = matchMedia('(prefers-reduced-motion: reduce)');
	const dark = matchMedia('(prefers-color-scheme: dark)');
	let visible = false;
	let timer: number | undefined;
	let stillTime = Date.now();

	const paint = () => {
		clearTimeout(timer);
		if (document.hidden || !visible) return;
		ctx.strokeStyle = getComputedStyle(canvas).color;
		draw(ctx, reduced.matches ? stillTime : Date.now());
		if (!reduced.matches) timer = window.setTimeout(paint, 105);
	};

	const resume = () => {
		stillTime = Date.now();
		paint();
	};

	new IntersectionObserver(([entry]) => {
		visible = entry.isIntersecting;
		resume();
	}).observe(canvas);
	document.addEventListener('visibilitychange', resume);
	reduced.addEventListener('change', resume);
	dark.addEventListener('change', paint);
}

const canvas = document.querySelector<HTMLCanvasElement>('#phase-curves');
if (canvas) mount(canvas);
