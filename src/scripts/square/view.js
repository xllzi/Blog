import { clusterNotes } from './hierarchy.js';
import { chooseCut, bands, side, logFrames } from './cut.js';
import { ring, esc } from './pen.js';

const svg = body => `<svg viewBox="0 0 100 100" fill="none" aria-hidden="true">${body}</svg>`;

function link(note, anchor='') {
	if (note.fake) return esc(note.title);
	return `<a href="/posts/${esc(note.id)}/${anchor ? '#' + encodeURIComponent(anchor) : ''}">${esc(note.title)}</a>`;
}

// 对角格保留较大的中心留白。圈数越多，内框越小，圈间等距。
function diagonalSide(count,i) {
	return count===1 ? 78 : 78-i*(78-108/count)/(count-1);
}

// 中央和外围使用同一格距。中央边框伸出约 6%，再留半格空隙。
function rimSlots(count,k) {
	const inner=k+(k?Math.ceil(.12*k+1):0);
	let layers=1;
	while (4*layers*(inner+layers)<count) layers++;
	const side=inner+2*layers;
	const slots=[];
	for (let d=0;d<layers;d++) {
		const hi=side-1-d;
		for (let i=d;i<hi;i++) slots.push([i,d]);
		for (let i=d;i<hi;i++) slots.push([hi,i]);
		for (let i=hi;i>d;i--) slots.push([i,hi]);
		for (let i=hi;i>d;i--) slots.push([d,i]);
	}
	const points=Array.from({length:count},(_,i)=>slots[Math.floor((i+.5)*slots.length/count)]);
	return {points,side,layers};
}

function diagonal(note, group, missing, px) {
	const key = group ? 'group'+note.i+':'+note.i : note.id+':'+note.id;
	const count = group ? bands(note.members.length)
		: Math.min(5, 1+Math.floor(Math.log2(Math.max(1,note.sections.length))));
	const width = Math.max(.45, Math.min(1.2,px*.05));
	let drawing = '';
	for (let i=0; i<count; i++) {
		drawing += ring(key+i, diagonalSide(count,i), {open:missing && i===0, width});
	}
	return drawing;
}

function references(entries, px) {
	const count = logFrames(entries.length);
	const step = (side(count)-16)/Math.max(1,count-1);
	const width = Math.max(.4,Math.min(1.2,px*.065,step*px*.0035));
	let drawing = '';
	for (let i=0; i<count; i++) {
		// 每圈保留第 1、2–3、4–7… 条引用的原始标识。
		const ids = entries.slice(2**i-1, 2**(i+1)-1)
			.map(({from,ref}) => from.id+'/'+from.links.indexOf(ref));
		drawing += ring(ids[0], side(count)-i*step, {width, references:ids});
	}
	return drawing;
}

function square(parent, row, col, label, drawing) {
	const button = document.createElement('button');
	button.style.gridArea = (row+1)+' / '+(col+1);
	button.setAttribute('aria-label', label);
	button.innerHTML = svg(drawing);
	parent.append(button);
	return button;
}

export function mountSquare(art, notes) {
	const {roots, top, incoming} = clusterNotes(notes);
	const byId = new Map(notes.map(note => [note.id,note]));
	const field = art.querySelector('#field');
	const rim = art.querySelector('#outliers');
	const back = art.querySelector('#back');
	const info = document.getElementById('inspect');
	const history = [];
	let current = chooseCut(roots) ?? top;
	let selected;

	function highlight(cell) {
		field.classList.toggle('reading', !!cell);
		for (const button of field.querySelectorAll('button')) {
			const {row,col} = button.dataset;
			const active = button===cell;
			const related = cell && (cell.dataset.row===cell.dataset.col
				? row===cell.dataset.row || col===cell.dataset.row
				: row===col && (row===cell.dataset.row || row===cell.dataset.col));
			button.classList.toggle('active', active);
			button.classList.toggle('related', !active && !!related);
		}
	}

	function dismiss() {
		info.hidden = true;
		info.replaceChildren();
		selected = null;
		highlight(null);
	}

	function inspect(button, content) {
		selected = button;
		highlight(button);
		info.innerHTML = '<button id="dismiss" aria-label="关闭">×</button>'+content;
		info.hidden = false;
		info.scrollTop = 0;
		info.querySelector('#dismiss').onclick = () => {
			dismiss();
			button.focus({preventScroll:true});
		};
		if (button.matches(':focus-visible')) info.querySelector('#dismiss').focus();
	}

	function noteDetail(button, note) {
		const outgoing = note.links.map(ref => {
			const dest = byId.get(ref.target);
			return dest ? link(dest,ref.anchor) : esc(ref.label)+'（尚未发表）';
		});
		const sources = (incoming.get(note.id) ?? []).map(({n,ref}) => link(n,ref.from));
		const list = (title,items) => items.length
			? '<section><h3>'+title+'</h3>'+items.map(item=>'<p>'+item+'</p>').join('')+'</section>' : '';
		inspect(button, '<h2>'+link(note)+'</h2>'+list('引用',outgoing)+list('被引用',sources));
	}

	function referenceDetail(button, entries) {
		inspect(button, entries.map(({from,ref}) =>
			'<section>'+link(from,ref.from)+'<h3>引用了</h3>'+link(byId.get(ref.target),ref.anchor)+'</section>'
		).join(''));
	}

	function visit(group, button) {
		const keyboard = button.matches(':focus-visible');
		history.push({view:current, index:[...art.querySelectorAll('button')].indexOf(button)});
		current = group;
		render();
		if (keyboard) field.querySelector('button').focus();
	}

	function goBack() {
		const {view,index} = history.pop();
		current = view;
		render();
		art.querySelectorAll('button')[index].focus({preventScroll:true});
	}

	function render() {
		dismiss();
		back.hidden = history.length===0;
		field.replaceChildren();
		field.style.removeProperty('inset');
		rim.replaceChildren();
		const groups = current.children;
		const items = groups ?? current.members;
		const k = items.length;
		const peripheral = current.rim ?? [];
		rim.hidden = !peripheral.length;
		if (peripheral.length) {
			const {points,side} = rimSlots(peripheral.length,k);
			rim.style.setProperty('--side',side);
			field.style.inset = (50*(side-k)/side)+'%';
			peripheral.forEach((group,i) => {
				const [x,y] = points[i];
				const button = square(rim,y,x,'展开外围的 '+group.members.length+' 篇笔记',ring('rim'+group.i,72,{width:1.1}));
				button.onclick = () => visit(group,button);
			});
		}
		field.style.setProperty('--side',k);
		const border = document.createElement('div');
		border.className = 'frame-ink';
		border.innerHTML = svg(ring('border'+current.i,96,{width:1}));
		field.append(border);
		const px = field.clientWidth/k;
		for (const [r,source] of items.entries()) {
			const cols = groups ? [r,...Object.keys(current.refs[r]).map(Number).filter(c=>c!==r)].sort((a,b)=>a-b) : items.keys();
			for (const c of cols) {
				let button;
				if (r===c) {
					const missing = !groups && source.links.some(ref=>!byId.has(ref.target));
					const label = groups ? '展开第 '+(r+1)+' 组，'+source.members.length+' 篇笔记' : source.title;
					button = square(field,r,c,label,diagonal(source,groups,missing,px));
					button.onclick = groups ? () => visit(source,button) : () => noteDetail(button,source);
				} else {
					const entries = groups ? current.refs[r][c]
						: source.links.filter(ref=>ref.target===items[c].id).map(ref=>({from:source,ref}));
					if (!entries?.length) continue;
					const label = groups ? '第 '+(r+1)+' 组引用第 '+(c+1)+' 组' : source.title+'引用'+items[c].title;
					button = square(field,r,c,label,references(entries,px));
					button.onclick = () => referenceDetail(button,entries);
				}
				button.dataset.row = r;
				button.dataset.col = c;
				button.onpointerenter = e => { if (!selected && e.pointerType==='mouse') highlight(button); };
				button.onfocus = () => { if (!selected && button.matches(':focus-visible')) highlight(button); };
				button.onblur = button.onpointerleave = () => highlight(selected);
			}
		}
	}

	back.onclick = goBack;
	document.addEventListener('click', e => {
		if (!e.target.closest('button,aside')) dismiss();
	});
	document.addEventListener('keydown', e => {
		if (e.key!=='Escape') return;
		if (selected) info.querySelector('#dismiss').click();
		else if (history.length) goBack();
	});
	render();
}
