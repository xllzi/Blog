export const esc = s => String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');

export function random(key) {
	let a = 2166136261;
	for (const c of key) a = Math.imul(a ^ c.charCodeAt(0), 16777619);
	return () => {
		a = (Math.imul(a,1664525) + 1013904223) >>> 0;
		return a / 4294967296;
	};
}

// A pen follows nearly straight sides. A fixed seed keeps each outline steady on replay.
export function ring(key, size, { open=false, width=1.2, references} = {}) {
	const seed=60, jitter=10;
	const rng = random(seed + '/' + key);
	const wiggle = () => (rng() - .5) * jitter / 100;
	const x = 50 + wiggle() * 11;
	const y = 50 + wiggle() * 11;
	const corners = [[-1,-1],[1,-1],[1,1],[-1,1]].map(([u,v]) =>
		[x + u*size/2 + wiggle()*9, y + v*size/2 + wiggle()*9]);
	const xy = p => p.map(t => t.toFixed(2)).join(' ');
	let d = 'M' + xy(corners[0]);
	for (let i=0; i<(open ? 3 : 4); i++) {
		const p = corners[i], q = corners[(i+1)%4];
		d += 'Q' + xy(p.map((v,j) => (v+q[j])/2 + wiggle()*2.8)) + ' ' + xy(q);
	}
	return `<path ${references ? 'data-ref="'+esc(references.join(' '))+'" ' : ''}d="${d + (open ? '' : 'Z')}" stroke="currentColor" stroke-width="${width}" vector-effect="non-scaling-stroke"/>`;
}
