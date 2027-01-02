// PROTOTYPE — /prototype/cover. All dates and anchors come from published posts.
// Simulated notes resample sections, never enter the collection and have no URL.
import { VariantD } from './square-clusters-prototype.js';
const $ = id => document.getElementById(id);
const root = $('prototype');
const real = JSON.parse(root.dataset.notes);
const limit = Math.max(1000, real.length);
const names = { A: '切片', B: '年轮', C: '互引', D: '簇' };
const flags = ['小节', '含公式', '下级标题', '含代码输入', '标题带问号'];
const svg = body => `<svg viewBox="0 0 100 100" fill="none" aria-hidden="true">${body}</svg>`;
const esc = s => String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const number = (x, initial, min, max) => /^\d+$/.test(x) ? Math.min(max, Math.max(min, Number(x))) : initial;
const query = new URLSearchParams(location.search);
let count = number(query.get('n'), real.length, 1, limit);
let seed = number(query.get('seed'), 17, 1, 9999);
let jitter = number(query.get('jitter'), 18, 0, 100);
let variant, pinned, notes, zoom = [];
let horizon = Math.max(real.length, count, number(query.get('end'),0,0,limit));
const scrub = $('timeline').querySelector('input');
for (const note of real) note.day = Date.parse(note.date)/86400000;

function random(key) {
	let a = 2166136261;
	for (const c of key) a = Math.imul(a ^ c.charCodeAt(0), 16777619);
	return () => {
		a = (Math.imul(a,1664525) + 1013904223) >>> 0;
		return a / 4294967296;
	};
}

const corpus = sample(limit);
function sample(n) {
	const all = real.slice(0, n);
	const gaps = random('dates');
	const rng = random('sample'); // Changing the drawing seed must not change the corpus.
	const pick = list => list[Math.floor(rng() * list.length)];
	while (all.length < n) {
		const i = all.length + 1;
		const sections = Array.from({length: 2 + Math.floor(rng() * 13)}, () => pick(pick(real).sections));
		const links = Array.from({length: Math.floor(rng() * 4)}, () => {
			const target = rng() < .6 ? pick(all.slice(-8)) : pick(all);
			return { target: target.id, label: '模拟引用' };
		});
		const day = all.at(-1).day + (gaps() < .04 ? 45 : Math.floor(gaps()*3));
		all.push({day, id: 'sample-' + i, title: '模拟笔记 ' + i, date: '模拟', sections, links, fake: true});
	}
	return all;
}

// A pen follows nearly straight sides. A fixed seed keeps each outline steady on replay.
function ring(key, size, {x=50, y=50, opacity=1, open=false, width=1.2, references} = {}) {
	const rng = random(seed + '/' + key);
	const wiggle = () => (rng() - .5) * jitter / 100;
	x += wiggle() * 11;
	y += wiggle() * 11;
	const corners = [[-1,-1],[1,-1],[1,1],[-1,1]].map(([u,v]) =>
		[x + u*size/2 + wiggle()*9, y + v*size/2 + wiggle()*9]);
	const xy = p => p.map(t => t.toFixed(2)).join(' ');
	let d = 'M' + xy(corners[0]);
	for (let i=0; i<(open ? 3 : 4); i++) {
		const p = corners[i], q = corners[(i+1)%4];
		d += 'Q' + xy(p.map((v,j) => (v+q[j])/2 + wiggle()*2.8)) + ' ' + xy(q);
	}
	return `<path ${references ? 'data-ref="'+esc(references.join(' '))+'" ' : ''}d="${d + (open ? '' : 'Z')}" opacity="${opacity}" stroke="currentColor" stroke-width="${width}" vector-effect="non-scaling-stroke"/>`;
}

function link(note, anchor='', label=note.title) {
	if (note.fake) return esc(label);
	return `<a href="/posts/${esc(note.id)}/${anchor ? '#' + encodeURIComponent(anchor) : ''}">${esc(label)} ↗</a>`;
}
function showGuide(show) {
	$('guide').hidden = !show;
	$('rules').setAttribute('aria-expanded', String(show));
	$('rules').querySelector('span').textContent = show ? '－' : '＋';
	if (show) clearSelection();
	else {
		for (const el of $('art').querySelectorAll('.lit,.dim')) el.classList.remove('lit','dim');
		$('legend').querySelector('[aria-pressed=true]')?.setAttribute('aria-pressed','false');
	}
}
function clearSelection() {
	pinned = null;
	$('atlas')?.clear();
	$('inspect').hidden = true;
	$('art').querySelectorAll('.active,.related').forEach(el => el.classList.remove('active','related'));
}
function cell(parent, drawing, label, details, related = () => {}) {
	const button = document.createElement('button');
	button.className = 'cell';
	button.innerHTML = svg(drawing);
	button.setAttribute('aria-label', label);
	parent.append(button);
	function select(pin) {
		if (root.classList.contains('pure')) return;
		if (!pin && (pinned || !$('guide').hidden)) return;
		clearSelection();
		showGuide(false);
		button.classList.add('active');
		related();
		if (pin) pinned = button;
		$('inspect').hidden = false;
		$('inspect').innerHTML = '<button id="dismiss" aria-label="取消选择">×</button>' + details();
		$('dismiss').onclick = clearSelection;
		$('inspect').scrollTop = 0;
	}
	button.onpointerenter = e => { if (e.pointerType === 'mouse' && matchMedia('(min-width:1051px) and (min-height:581px)').matches) select(false); };
	button.onpointerleave = () => { if (!pinned && button.classList.contains('active')) clearSelection(); };
	button.onfocus = () => { if (button.matches(':focus-visible')) select(false); };
	button.onblur = button.onpointerleave;
	button.onclick = () => pinned === button ? clearSelection() : select(true);
	return button;
}
function caption(title, hint, stat, method, legend) {
	$('title').textContent = title;
	$('hint').textContent = hint;
	$('stats').textContent = stat;
	$('guide').querySelector('h2').textContent = names[variant] + ' · 生成规则';
	$('method').textContent = method;
	$('legend').innerHTML = legend.map(([drawing,label]) => `<div>${svg(drawing)}${label}</div>`).join('');
}
function grid(size) {
	const el = document.createElement('div');
	el.className = 'matrix';
	el.style.setProperty('--n', size);
	$('art').append(el);
	return el;
}

function VariantA() {
	const slots = Array.from({length:25}, () => []);
	let order, total = 0;
	for (const note of notes) {
		for (const s of note.sections) {
			if (total % 25 === 0) {
				const rng = random(seed + '/page/' + total);
				order = slots.map((_,i) => [i,rng()]).sort((a,b) => a[1]-b[1]);
			}
			const layers = [true, s.math > 0, s.depth > 0, s.code > 0, /[？?]/.test(s.title)];
			slots[order[total++ % 25][0]].unshift({note, s, layers, id: note.id + '/' + s.anchor + '/' + total});
		}
	}
	const sheet = grid(5);
	for (const entries of slots) {
		if (!entries.length) {
			sheet.append(document.createElement('div'));
			continue;
		}
		const {s,layers,id,note: latest} = entries[0];
		let drawing = '';
		// Keep the foreground legible. Each older band contributes one outline.
		for (let i=1, band=0; i<entries.length; i*=4,band++) {
			const past = entries.slice(i,i*4);
			const mean = past.reduce((sum,item) => sum + item.layers.lastIndexOf(true),0) / past.length;
			drawing += ring(id + 'past' + i, 14+mean*16-band*1.8, {opacity:.36, x:46+band*1.5, y:54-band*1.8});
		}
		layers.forEach((on,i) => { if (on) drawing += ring(id+i, (i+1)*18).replace('<path', `<path data-layer="${i}"`); });
		cell(sheet, drawing, latest.fake ? '模拟 · '+s.title : s.title, () => `
			<small>第 ${slots.indexOf(entries)+1} 格 · ${entries.length} 节</small>
			<h2>${latest.fake ? '模拟取样 · ' : ''}${esc(s.title)}</h2>
			<p>${flags.filter((_,i) => layers[i]).join(' · ')}<br>${s.math} 个公式 · ${s.code} 个代码输入</p>
			${entries.map(({note,s},i) => `<div class="entry"><small>${i ? '旧层 · ' : ''}${note.fake ? '' : note.date+'　'}${esc(note.title)}</small>${note.fake ? esc(s.title) : link(note,s.anchor,s.title)}</div>`).join('')}`);
	}
	caption('一格，一小节', '点方格，读出每一圈的含义。', `${total} 节 · ${Math.ceil(total/25)} 层`,
		'点上方图例可单独看一圈。由内向外，满足一项就画一圈。按日期和文中顺序，每 25 节用种子打乱一次格位。新节覆盖旧节，旧层每 1–3、4–15、16–63… 节各留一条平均外框。点格子可翻查全部小节。',
		flags.map((label,i) => [ring('legend'+i,18*(i+1)),label]));
	Array.from($('legend').children).forEach((item,i) => {
		const toggle = document.createElement('button');
		toggle.append(...item.childNodes);
		item.replaceWith(toggle);
		toggle.onclick = () => {
			const active = toggle.getAttribute('aria-pressed') !== 'true';
			for (const other of $('legend').children) other.setAttribute('aria-pressed', String(active && other===toggle));
			for (const path of sheet.querySelectorAll('path')) {
				path.classList.toggle('dim', active && path.dataset.layer != i);
				path.classList.toggle('lit', active && path.dataset.layer == i);
			}
		};
	});
}

function VariantB() {
	const range = zoom.at(-1) ?? notes;
	const plate = grid(range.length===1 ? 1 : 2);
	const start = notes.indexOf(range[0]);
	function branch(parent, list, level) {
		if (list.length > 1 && level < 3) {
			const quadrant = document.createElement('div');
			quadrant.className = 'matrix';
			parent.append(quadrant);
			divide(quadrant,list,level+1);
			return;
		}
		const note = list[0];
		const first = notes.indexOf(note)+1;
		const title = list.length === 1 ? note.title : `第 ${first}–${first+list.length-1} 篇`;
		let ink = '';
		if (list.length > 1) {
			// Aggregate by powers of two at overview scale.
			const bands = Math.min(8, 1+Math.floor(Math.log2(list.length)));
			for (let i=0; i<bands; i++) {
				ink += ring(note.id+i, 15+i*10.5);
			}
			const tile = cell(parent, ink, '放大' + title, () => `<small>点按展开</small><h2>${title}</h2><p>${list.length} 篇 · 每翻倍加一圈</p>`);
			tile.onclick = () => { zoom.push(list); draw(); };
			return;
		}
		const group = Math.ceil(note.sections.length / 14);
		for (let i=0; i<note.sections.length; i+=group) {
			const part = note.sections[i];
			const size = 87 - i/note.sections.length*81;
			ink += ring(note.id + i, size, {x:50+Math.min(3,part.depth)*1.75, y:50-part.depth*.8, width:1.25});
		}
		cell(parent, ink, title, () => `<small>第 ${first} 篇 · ${note.date}</small>
			<h2>${link(note)}</h2><p>${note.sections.length} 节 · 由外向内${group > 1 ? '，每圈最多 '+group+' 节' : ''}</p>
			${note.sections.map((s,i) => `<div class="line" style="padding-left:${s.depth*10}px"><small>${Math.floor(i/group)+1}</small> ${link(note,s.anchor,s.title)}</div>`).join('')}`);
	}
	function divide(parent,list,level) {
		const span = list.at(-1).day - list[0].day + 1;
		const windows = [[],[],[],[]];
		list.forEach((note,i) => {
			const slot = list.length <= 4 ? i : span === 1 ? Math.floor(i*4/list.length)
				: Math.floor((note.day-list[0].day)*4/span);
			windows[slot].push(note);
		});
		for (const group of windows) {
			if (group.length) branch(parent,group,level);
			else if (list.length>1) parent.append(document.createElement('div'));
		}
	}
	divide(plate,range,1);
	caption('一篇，一方', '拖动时间轴，点方格展开笔记。', `${range.length} 篇入画`,
		'从左上到右下，四篇以内依次排。更多时将首尾日期间的天数四等分，空窗留白。同日则按篇数平分。单篇由外向内依次画小节，标题每深入一级，中心向右上偏。超过 14 节时合圈。最多分三次。成组时篇数每翻倍加一圈，至多八圈，点按可放大。',
		[[ring('one',86)+ring('two',56)+ring('three',26),'一篇三节'],[ring('one',86)+ring('two',56,{x:55,y:46}),'下级标题']]);
	if (zoom.length) {
		$('hint').innerHTML = `<button id="back">↖ 返回上层</button>　正在看第 ${start+1}–${start+range.length} 篇`;
		$('back').onclick = () => { zoom.pop(); draw(); };
	}
	const last = notes.at(-1);
	$('timeline').hidden = false;
	$('timeline').lastElementChild.textContent = last.fake ? '模拟 · '+count : last.date.replaceAll('-','.');
	scrub.max = horizon;
	scrub.value = count;
}

function VariantC() {
	const ids = new Map(notes.map((n,i) => [n.id,i]));
	const size = Math.min(6, notes.length);
	const groups = Array.from({length:size},()=>[]);
	const bucket = i => Math.floor(i*size / notes.length);
	notes.forEach((n,i) => groups[bucket(i)].push(n));
	const edges = [];
	let missing = 0;
	for (const [i,note] of notes.entries()) {
		for (const l of note.links) {
			const target = ids.get(l.target);
			if (target == null) missing++;
			edges.push({note, l, to: notes[target], row: bucket(i), col: target == null ? size : bucket(target)});
		}
	}
	const side = size + Number(missing > 0);
	const sheet = grid(side);
	if (missing) sheet.style.transform = `translateY(${50/side}%)`;
	const label = i => {
		if (i === size) return '尚未出现';
		const g = groups[i];
		return g.length === 1 ? g[0].title : `第 ${ids.get(g[0].id)+1}–${ids.get(g.at(-1).id)+1} 篇`;
	};
	for (let row=0; row<side; row++) {
		for (let col=0; col<side; col++) {
			const refs = edges.filter(e => e.row===row && e.col===col);
			const self = row===col && row<size;
			const gap = col===size;
			let drawing = '';
			const key = row+'-'+col+'-';
			if (self) {
				const length = groups[row].reduce((sum,n) => sum+n.sections.length,0);
				const bands = Math.min(10,length);
				for(let i=0;i<bands;i++) drawing += ring(key+i, 90 - i*78/bands);
			}
			if (refs.length) {
				const bands = Math.min(6,1+Math.floor(Math.log2(refs.length)));
				for (let i=0;i<bands;i++) drawing += ring(key+'l'+i, 51+i*8, {open:gap});
				if (!self && !gap && edges.some(e => e.row===col && e.col===row)) drawing += ring(key+'r',25);
			}
			if (!drawing) {
				sheet.append(document.createElement('div'));
				continue;
			}
			const title = self ? label(row) : label(row)+' → '+label(col);
			const tile = cell(sheet,drawing,title, () => `
				<small>${row+1} 行 → ${col+1} 列 · ${self ? '笔记' : gap ? '待续' : '引用'}</small>
				<h2>${gap ? esc(refs[0].l.label) : esc(title)}</h2>
				${refs.length ? '<p>'+refs.length+' 条引用</p>' : ''}
				${refs.map(({note,l,to}) => `<div class="entry">${link(note,l.from)}${to ? '<small>'+esc(l.label)+'</small>'+link(to,l.anchor) : '<small>'+(refs.length>1 ? esc(l.label) : '当前篇目中还没有答案')+'</small>'}</div>`).join('')}
				${self ? groups[row].map(n => `<div class="entry"><small>${n.date} · ${n.sections.length} 节</small>${link(n)}</div>`).join('') : ''}`,
			() => {
				for (const t of sheet.querySelectorAll('button')) {
					if (self ? t.dataset.row==row || t.dataset.col==row : t.dataset.row===t.dataset.col && [row,col].includes(+t.dataset.row))
						t.classList.add('related');
				}
			});
			Object.assign(tile.dataset,{row,col});
		}
	}
	caption('从一篇，走到另一篇', missing ? '点对角线看关联，点开口处看未完的问题。' : '点对角线看关联，点其余方格看引用。', `${edges.length} 引用 · ${missing} 待续`,
		'行是出发点，列是去处。对角线按小节数画圈，最多十圈。其余格的引用数每翻倍添一圈，最多六圈。超过六篇时按时间分成六组，内圈表示两组互有引用。当前没有目标的链接另留一列。',
		[[ring('x',76)+ring('y',51)+ring('z',26),'笔记'],[ring('x',51),'单向'],[ring('x',51)+ring('z',25),'互引'],[ring('x',51,{open:true}),'待续']]);
}

function draw() {
	clearSelection();
	const key = new URLSearchParams(location.search).get('variant');
	variant = Object.hasOwn(names,key) ? key : 'A';
	root.dataset.variant = variant;
	notes = corpus.slice(0,count);
	$('timeline').hidden = true;
	$('art').querySelector('.matrix')?.remove();
	$('atlas')?.remove();
	$('atlas-level')?.remove();
	$('cut-report')?.remove();
	$('minus').disabled = count === 1;
	$('plus').disabled = count === limit;
	$('current').textContent = variant + '　' + names[variant];
	$('count').textContent = count <= real.length ? count+' 篇实录' : count+' 篇含模拟';
	$('source').textContent = count <= real.length ? '数据来自博客已发表的笔记，按发表日期排列。' :
		`${real.length} 篇实录，另有 ${count-real.length} 篇模拟。模拟小节从原文抽样，引用偏向近期，模拟日期随机插入停笔期，仅供观察构图。`;
	$('presets').replaceChildren();
	for (const n of new Set([1,real.length,25,100,300,limit])) {
		const button = document.createElement('button');
		button.textContent = n===real.length ? '实录' : n;
		button.setAttribute('aria-pressed',String(n===count));
		button.title = n>real.length ? '模拟至 '+n+' 篇' : '前 '+n+' 篇笔记';
		button.onclick = () => { horizon = Math.max(real.length,n); resize(n); };
		$('presets').append(button);
	}
	$('seed').value = seed;
	$('jitter').value = jitter;
	$('offset').textContent = jitter+'%';
	if (variant==='D') VariantD({notes,caption,ring,svg,esc,link,showGuide,clearSelection});
	else ({A:VariantA,B:VariantB,C:VariantC})[variant]();
	const url = new URL(location.href);
	for (const [key,value] of Object.entries({variant,n:count,seed,jitter})) url.searchParams.set(key,value);
	if (horizon>Math.max(real.length,count)) url.searchParams.set('end',horizon);
	else url.searchParams.delete('end');
	history.replaceState(null,'',url);
}
function resize(n) {
	count = n;
	horizon = Math.max(n,horizon);
	zoom = [];
	draw();
}
scrub.oninput = () => resize(+scrub.value);
$('minus').onclick = () => resize(count-1);
$('plus').onclick = () => resize(count+1);
$('seed').onchange = e => { seed = number(e.target.value,17,1,9999); draw(); };
$('shuffle').onclick = () => { seed = seed%9999+1; draw(); };
$('jitter').oninput = e => { jitter = Number(e.target.value); draw(); };
$('rules').onclick = () => showGuide($('guide').hidden);
function toggle() {
	clearSelection();
	showGuide(false);
	root.classList.toggle('pure');
}
$('hide').onclick = toggle;
root.addEventListener('click', e => {
	if (e.target.closest('button,a,input,label,aside')) return;
	if (root.classList.contains('pure')) toggle();
	else { clearSelection(); showGuide(false); }
});
document.addEventListener('keydown', e => {
	if (e.key==='Escape') {
		if (root.classList.contains('pure')) toggle();
		else { clearSelection(); showGuide(false); }
	}
	if (e.key==='f' && !e.ctrlKey && !e.metaKey && !e.target.matches('input,textarea')) toggle();
});
window.addEventListener('prototypechange', () => {zoom=[]; draw();});
draw();
