// 仅供开发页按 ?n=100 预览。未指定篇数时只使用真实文章。
import { random } from './square/pen.js';

function sample(real, n) {
	const all = real.slice(0, n);
	const rng = random('sample');
	const pick = list => list[Math.floor(rng() * list.length)];
	while (all.length < n) {
		const i = all.length + 1;
		const sections = Array.from({length: 2 + Math.floor(rng() * 13)}, () => pick(pick(real).sections));
		const links = Array.from({length: Math.floor(rng() * 4)}, () => {
			const target = rng() < .6 ? pick(all.slice(-8)) : pick(all);
			return { target: target.id, label: '模拟引用' };
		});
		all.push({id: 'sample-' + i, title: '模拟笔记 ' + i, sections, links, fake: true});
	}
	return all;
}

export function previewNotes(real) {
	const n = Number(new URLSearchParams(location.search).get('n'));
	return Number.isInteger(n) && n > 0 && n <= 1000 ? sample(real, n) : real;
}
