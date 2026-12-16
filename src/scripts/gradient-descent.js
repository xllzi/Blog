import { createTimeline } from './fold-model.js';

const { sin, cos, PI, min, max } = Math;
const ring = Array.from({ length: 480 }, (_, i) => {
	const angle = 2 * PI * i / 480;
	const u = cos(angle);
	const sample = (u + 1) * 100;
	const index = min(199, Math.floor(sample));
	return { u, v: sin(angle), index, fraction: sample - index };
});

function draw(ctx, { height, change }, width) {
	const style = getComputedStyle(ctx.canvas);
	const blue = style.color;
	const cyan = style.getPropertyValue('--cyan');
	const gradient = ctx.createLinearGradient(62, 0, 866, 0);
	for (let i = 0; i <= 200; i += 5) {
		const tint = min(100, 245 * change[i]);
		gradient.addColorStop(i / 200, `color-mix(in srgb, ${blue}, ${cyan} ${tint}%)`);
	}

	// All loops share the same bends. Offset each one across the local twist.
	const points = ring.map(({ u, v, index, fraction }) => {
		const z = height[index] + fraction * (height[index + 1] - height[index]);
		const twist = 3.2 * u + 1.35 * z + 0.32;
		return {
			x: 464 + 383 * u + 26 * v * sin(twist),
			y: 130 - 65 * z,
			dx: 54 + 10 * z,
			dy: 26 * sin(twist),
			p: 47 * v * cos(twist),
			q: 33 * v * sin(twist),
		};
	});

	ctx.clearRect(0, 0, 928, 260);
	ctx.strokeStyle = gradient;
	ctx.globalAlpha = 0.84;
	ctx.lineWidth = max(1.14, 460 / width);
	ctx.lineJoin = 'round';
	const count = max(2, Math.round(42 * min(1, width / 430)));
	for (let i = 0; i < count; i++) {
		const s = 2 * i / (count - 1) - 1;
		const a = cos(s * 1.32), b = sin(s * 1.32);
		ctx.beginPath();
		for (const { x, y, dx, dy, p, q } of points) {
			ctx.lineTo(x + s * dx, y + s * dy + p * a - q * b);
		}
		ctx.closePath();
		ctx.stroke();
	}
}

const canvas = document.querySelector('#gradient-descent');
const ctx = canvas.getContext('2d');
const frameAt = createTimeline();
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
let visible = false;
let timer;
let stillTime = Date.now();

function paint() {
	clearTimeout(timer);
	const width = canvas.clientWidth;
	if (!visible || document.hidden || !width) return;
	const pixels = Math.round(width * max(2, devicePixelRatio));
	if (canvas.width !== pixels) {
		canvas.width = pixels;
		canvas.height = Math.round(pixels * 260 / 928);
	}
	ctx.setTransform(canvas.width / 928, 0, 0, canvas.height / 260, 0, 0);
	draw(ctx, frameAt(reduced.matches ? stillTime : Date.now()), width);
	if (!reduced.matches) timer = setTimeout(paint, 250);
}

function resume() {
	stillTime = Date.now();
	paint();
}

new ResizeObserver(paint).observe(canvas);
new IntersectionObserver(([entry]) => {
	visible = entry.isIntersecting;
	resume();
}).observe(canvas);
document.addEventListener('visibilitychange', resume);
reduced.addEventListener('change', resume);
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', paint);
