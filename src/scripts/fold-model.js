const { sin, cos, exp, tanh, abs } = Math;
const interval = 12 * 60 * 1000;
const units = 13;
const features = x => Array.from({ length: units }, (_, i) => exp(-0.5 * ((x - i / 6 + 1) / 0.186) ** 2));
const samples = Array.from({ length: 201 }, (_, i) => features(i / 100 - 1));

function predict(weights, inputs) {
	return weights.reduce((sum, w, i) => sum + w * inputs[i], 0);
}

// Each time slot has its own reproducible data and mini-batches. No replay since launch.
function train(slot) {
	let seed = Math.imul(slot, 0x9e3779b1);
	const random = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 2 ** 32;
	const phase = () => 2 * Math.PI * random();
	const a = phase(), b = phase(), c = phase();
	const weights = Array.from({ length: units }, () => random() - 0.5);
	const velocity = new Float64Array(units);
	const gradient = new Float64Array(units);

	// Fit the output weights of a radial basis network with momentum.
	for (let step = 0; step < 28; step++) {
		gradient.fill(0);
		for (let j = 0; j < 3; j++) {
			const x = 2 * random() - 1;
			const inputs = features(x);
			const target = 0.95 * sin(4.5 * x + a) + 0.55 * cos(7 * x + b) + 0.24 * sin(10 * x + c);
			const error = predict(weights, inputs) - target;
			for (let i = 0; i < units; i++) gradient[i] += error * inputs[i] / 3;
		}
		for (let i = 0; i < units; i++) {
			velocity[i] = 0.63 * velocity[i] - 0.39 * gradient[i];
			weights[i] += velocity[i];
		}
	}
	return samples.map(inputs => tanh(predict(weights, inputs)));
}

export function createTimeline() {
	let slot;
	let states;
	return function frameAt(timestamp) {
		const current = Math.floor(timestamp / interval);
		if (slot !== current) {
			states = [current - 3, current - 2, current - 1, current].map(train);
			slot = current;
		}

		// Quadratic B-spline. Both value and speed agree across slot boundaries.
		const t = (timestamp - slot * interval) / interval;
		const left = (1 - t) ** 2 / 2;
		const right = t ** 2 / 2;
		const blend = (a, b, c) => left * a + (1 - left - right) * b + right * c;
		const [previous, a, b, c] = states;
		const height = a.map((v, i) => blend(v, b[i], c[i]));
		const change = a.map((v, i) => blend(abs(v - previous[i]), abs(b[i] - v), abs(c[i] - b[i])));
		return { height, change };
	};
}
