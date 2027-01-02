import { clusterNotes } from './square-hierarchy-prototype.js';
export { clusterNotes };

export function VariantD({notes, caption, ring, svg, esc, link, showGuide, clearSelection}) {
	const {places,incoming,roots,top,levels} = clusterNotes(notes);
	const $ = id => document.getElementById(id);
	const atlas = document.createElement('div');
	atlas.id = 'atlas';
	atlas.innerHTML = '<div id="field"></div><div id="atlas-controls"></div>';
	$('art').append(atlas);
	const field = $('field'), tools = $('atlas-controls');
	const level = document.createElement('span');
	level.id='atlas-level';
	level.setAttribute('role','status');
	$('prototype').querySelector('h1').after(level);
	const history = [];
	const large=roots.length>5;
	let mode='weighted', start=0;
	const name=c=>c.children?'分组 '+c.i:'簇 '+c.i;
	let current=top, selected=null;
	caption('引用矩阵','', '',
		'每篇加入来往引用最多的簇。无引用或该簇已满时另起一簇。再按簇间双向引用数除以双方对外引用量的几何平均数，从高到低合并，每组最多五项。逐层重复，在下一次合并会消掉全部跨组引用前停下。顶层每组各占一行一列，默认把 75% 的宽度按篇数分配，其余平均分配。可切换等宽，或沿对角线放大五组。对角线可展开，行是出处，列是去处。开口表示有尚未发表的链接。',
		[[ring('a',78)+ring('b',60)+ring('c',42),'子簇'],[ring('d',26),'少量引用'],[ring('e',58)+ring('f',30),'较多引用']]);
	$('method').append(document.createElement('br'),'各轮簇数　'+levels.join(' → '));
	const button = (parent,text,title,fn) => {
		const b=document.createElement('button');
		b.textContent=text;
		b.title=title;
		b.setAttribute('aria-label',title);
		b.onclick=fn;
		parent.append(b);
		return b;
	};
	function save() {
		history.push({mode,start,current,selected});
	}
	function reset() {
		showGuide(false);
		clearSelection();
		selected=null;
	}
	function back() {
		reset();
		({mode,start,current,selected}=history.pop());
		render();
	}
	function visit(c,note=null) {
		save();
		reset();
		if (c===top && mode==='window') {
			let child=current;
			while (child.parent && child.parent!==top) child=child.parent;
			const i=roots.indexOf(child);
			if (i<start || i>=start+5) start=Math.max(0,Math.min(i-2,roots.length-5));
		}
		current=c;
		if (note) selected=[c.members.indexOf(note),c.members.indexOf(note)];
		render();
	}
	function locate() {
		reset();
		panel('<h2>找笔记</h2><input id="lookup" type="search" placeholder="标题或序号" aria-label="标题或序号"><div id="results"></div>');
		const input=$('lookup');
		input.oninput=()=>{
			const key=input.value.trim().toLowerCase();
			$('results').replaceChildren();
			for (const [i,n] of notes.entries()) {
				if (!n.title.toLowerCase().includes(key) && String(i+1)!==key) continue;
				const c=places.get(n.id);
				button($('results'),`${i+1}　${n.title} · 簇 ${c.i}`,n.title,()=>visit(c,n));
			}
			if (!$('results').childElementCount) $('results').textContent='当前篇目中没有匹配项';
		};
		input.oninput();
		input.focus();
	}
	function panel(html) {
		const info=$('inspect');
		info.hidden=false;
		info.innerHTML='<button id="dismiss" aria-label="取消选择">×</button>'+html;
		info.scrollTop=0;
		$('dismiss').onclick=()=>{ reset(); highlight(); };
	}
	function render() {
		field.replaceChildren();
		tools.replaceChildren();
		if (history.length) button(tools,'↖ 返回','返回上一视图',back);
		if (current!==top) {
			if (current.parent!==top) button(tools,'上层','查看父级矩阵',()=>visit(current.parent));
			button(tools,'全览','显示顶层矩阵',()=>visit(top));
		} else if (large) {
			for (const [id,label] of [['weighted','按篇数'],['equal','等宽'],['window','局部']]) {
				const b=button(tools,label,label,()=>{reset(); mode=id; render();});
				b.setAttribute('aria-pressed',mode===id);
			}
		}
		button(tools,'最新','定位最新一篇',()=>visit(places.get(notes.at(-1).id),notes.at(-1)));
		button(tools,'找笔记','查找并定位笔记',locate);
		field.className='inside';
		$('slice')?.remove();
		if (current===top && large && mode==='window') {
			const range=document.createElement('input');
			range.id='slice';
			range.type='range';
			range.setAttribute('aria-label','沿对角线移动');
			range.min=0;
			range.max=roots.length-5;
			range.value=start;
			range.oninput=()=>slide(Number(range.value));
			atlas.append(range);
		}
		matrix();
	}

	function slide(first) {
		const range=$('slice');
		if (!range) return;
		const next=Math.max(0,Math.min(first,roots.length-5));
		if (next===start) return;
		reset();
		start=next;
		range.value=start;
		field.replaceChildren();
		matrix();
	}
	field.onwheel=e=>{
		if (!$('slice') || e.ctrlKey) return;
		e.preventDefault();
		slide(start+Math.sign(e.deltaY));
	};
	let drag;
	field.onpointerdown=e=>{
		if ($('slice')) drag={x:e.clientX,y:e.clientY,start};
	};
	field.onpointermove=e=>{
		if (!drag) return;
		const x=drag.x-e.clientX,y=drag.y-e.clientY;
		const delta=Math.round((Math.abs(x)>Math.abs(y)?x:y)*5/field.clientWidth);
		if (delta || field.hasPointerCapture(e.pointerId)) {
			field.setPointerCapture(e.pointerId);
			slide(drag.start+delta);
		}
	};
	field.onpointerup=field.onpointercancel=field.onpointerleave=()=>{drag=null;};

	function matrix() {
		const branch=current.children;
		const items=branch??current.members;
		const outer=current===top && !!branch;
		const local=outer && large && mode==='window';
		const first=local?start:0, end=local?start+5:items.length;
		const weighted=outer && large && mode==='weighted';
		const weights=items.slice(first,end).map(c=>weighted ? .75*c.members.length/notes.length+.25/items.length : 1/(end-first));
		const tracks=weights.map(w=>w+'fr').join(' ');
		field.style.gridTemplateColumns=tracks;
		field.style.gridTemplateRows=tracks;
		field.classList.toggle('window',local);
		level.textContent=outer ? (local?'局部':'全览')+' · '+items.length+' × '+items.length : branch ? '簇间矩阵 · 第 '+current.depth+' 层' : '簇内矩阵 · 笔记';
		$('title').textContent=local ? '第 '+(first+1)+'–'+end+' 组，共 '+items.length+' 组' :
			(outer?'全部笔记':name(current))+' · '+current.members.length+' 篇';
		if (branch) {
			const rows=current.refs.slice(first,end);
			const count=rows.reduce((total,row)=>total+row.slice(first,end).reduce((n,refs)=>n+refs.length,0),0);
			$('stats').textContent=rows.length+' 组 · '+count+' 条跨组引用';
		} else {
			$('stats').textContent='簇 '+current.i+' · '+items.length+' 篇';
		}
		const border=document.createElement('div');
		border.className='frame-ink';
		border.innerHTML=svg(ring('border'+current.i,96,{width:1}));
		field.append(border);
		const px=field.clientWidth;
		for (let r=first;r<end;r++) {
			const source=items[r];
			// 完整大矩阵只绘制对角线和非空格，空白仍保留实际的行列位置。
			const columns=outer && large && !local ?
				[r,...Object.keys(current.refs[r]).map(Number)].sort((a,b)=>a-b) :
				Array.from({length:end-first},(_,i)=>i+first);
			for (const col of columns) {
				const dest=items[col];
				const cellPx=Math.min(weights[r-first],weights[col-first])*px;
				const self=r===col;
				const refs=refCount(r,col);
				const key=branch ? 'group'+source.i+':'+dest.i : source.id+':'+dest.id;
				const label=branch ? (self?'展开'+name(source)+'，'+source.members.length+' 篇':
					name(source)+' 引用 '+name(dest)+'，'+refs+' 条') :
					(self ? source.title : source.title+(refs?' 引用 ':' 未引用 ')+dest.title);
				let drawing='';
				if (self) {
					const gap=!branch && source.links.some(l=>!places.has(l.target));
					const bands=branch ? Math.min(5,2+Math.floor(Math.log10(source.members.length))) :
						Math.min(5,1+Math.floor(Math.log2(Math.max(1,source.sections.length))));
					for (let i=0;i<bands;i++) drawing+=ring(key+i,78-i*14,{open:gap && i===0});
				} else if (refs) {
					if (branch) {
						const size=24+10*Math.min(4,Math.floor(Math.log2(refs)));
						drawing=ring(key,size)+(refs>=4?ring(key+'r',size-24):'');
					} else drawing=ring(key,43)+(refCount(col,r)?ring(key+'r',22):'');
				}
				if (drawing && cellPx<14) drawing=ring(key,cellPx<6?48:70,{width:Math.min(1,cellPx*.45)});
				const b=button(field,'',label,()=>{
					if (self && outer && large && !local && cellPx<28) {
						save(); reset(); mode='window';
						start=Math.max(0,Math.min(r-2,items.length-5)); render();
						return;
					}
					if (branch && self) {
						const pos=(weights.slice(0,r-first).reduce((sum,v)=>sum+v,0)+weights[r-first]/2)*100;
						visit(source);
						if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
							field.animate([{transform:`translate(${pos-50}%,${pos-50}%) scale(${weights[r-first]})`,opacity:.3},
								{transform:'none',opacity:1}],{duration:260,easing:'ease-out'});
						}
						return;
					}
					reset();
					selected=[r,col];
					highlight();
					detail(r,col);
				});
				b.className='address';
				b.style.gridArea=(r-first+1)+' / '+(col-first+1);
				b.dataset.row=r;
				b.dataset.col=col;
				b.removeAttribute('title');
				b.innerHTML=svg(drawing)+`<span>${self && cellPx>=42?r+1:''}</span>`;
				b.onpointerenter=e=>{if (e.pointerType==='mouse' && !selected) highlight([r,col]);};
				b.onfocus=()=>{if (!selected) highlight([r,col]);};
				b.onpointerleave=b.onblur=()=>highlight();
			}
		}
		highlight();
		if (selected) detail(...selected);
	}
	function refCount(i,j) {
		if (current.children) return current.refs[i][j]?.length??0;
		return current.members[i].links.filter(l=>l.target===current.members[j].id).length;
	}
	function highlight(pair=selected) {
		if (!current) return;
		const branch=current.children;
		const m=branch??current.members;
		for (const b of field.querySelectorAll('.address')) b.classList.remove('active','related');
		field.classList.toggle('reading',!!pair);
		if (!pair) {
			if ($('slice')) $('hint').textContent='拖动滑杆或滚轮，沿对角线查看相邻五组。';
			else if (current===top && large) $('hint').textContent='点对角线进入分组。小格可点按放大。';
			else $('hint').textContent=branch?'点对角线进入子簇，点其余格追溯原文。':'点对角线看笔记，点其余格看谁引用了谁。';
			return;
		}
		const [r,c]=pair;
		const at=(i,j)=>field.querySelector(`[data-row="${i}"][data-col="${j}"]`);
		at(r,c).classList.add('active');
		if (r===c) {
			for (const b of field.querySelectorAll('.address')) {
				const i=+b.dataset.row, j=+b.dataset.col;
				if (i!==j && (i===r || j===r) && refCount(i,j)) b.classList.add('related');
			}
			$('hint').textContent=branch ? '第 '+(r+1)+' 组 · '+m[r].members.length+' 篇，点按展开' : (r+1)+'　'+m[r].title;
			return;
		}
		at(r,r).classList.add('related');
		at(c,c).classList.add('related');
		$('hint').textContent=branch ? `第 ${r+1} 组引用第 ${c+1} 组 · ${refCount(r,c)} 条` :
			`第 ${r+1} 篇${refCount(r,c)?'引用了':'没有引用'}第 ${c+1} 篇`;
	}
	function detail(r,c) {
		if (!current.children) return noteDetail(r,c);
		const refs=current.refs[r][c]??[];
		panel(`<small>${r+1} 行 · ${c+1} 列</small><h2>第 ${r+1} 组与第 ${c+1} 组</h2>
			<p>第 ${r+1} 组引用第 ${c+1} 组 ${refs.length} 次，反向 ${refCount(c,r)} 次</p>`);
		const info=$('inspect');
		if (current.joins) {
			const why=document.createElement('details');
			why.innerHTML='<summary>这层如何合并</summary><p>按联系强度依次合并，组号对应对角线。</p>'+
				current.joins.map(({row,col,weight,score})=>
					`<small>第 ${row+1}、${col+1} 组 · 来往 ${weight} 条 · 强度 ${score.toFixed(3)}</small>`).join('');
			info.append(why);
		} else {
			const sizes=document.createElement('small');
			sizes.textContent='两组分别包含 '+roots[r].members.length+' 篇和 '+roots[c].members.length+' 篇笔记。';
			info.append(sizes);
		}
		if (refCount(c,r)) button(info,'查看反向引用','查看反向引用',()=>{
			selected=[c,r]; highlight(); detail(c,r);
		});
		for (const {from,ref} of refs) {
			const dest=places.get(ref.target).members.find(n=>n.id===ref.target);
			const el=document.createElement('div');
			el.className='entry';
			el.innerHTML=link(from,ref.from)+'<small>引用了</small>'+link(dest,ref.anchor);
			info.append(el);
			for (const [n,action] of [[from,'定位出处'],[dest,'定位去处']]) {
				button(el,action+' · 簇 '+places.get(n.id).i,action+' '+n.title,()=>visit(places.get(n.id),n));
			}
		}
	}
	function noteDetail(r,c) {
		const m=current.members, a=m[r], b=m[c];
		const row=r===c, refs=a.links.filter(l=>l.target===b.id);
		panel(`<small>簇 ${current.i}　·　${row?'第 '+(r+1)+' 篇':(r+1)+' 行 · '+(c+1)+' 列'}</small>
			<h2>${r+1}　${link(a)}</h2>`+
			(row ? `<p>${a.date} · ${a.sections.length} 节 · ${a.links.length} 条引用</p>` :
			`<p>${refs.length?'引用了':'没有引用'}</p><h2>${c+1}　${link(b)}</h2>`));
		function route(n,action,ref) {
			const section=document.createElement('div');
			section.className='entry';
			$('inspect').append(section);
			if (!n) {
				section.innerHTML='<small>尚未发表</small>'+esc(ref.label);
				return;
			}
			const group=places.get(n.id);
			const title=action+' · '+(group===current?'本簇':'簇 '+group.i);
			section.innerHTML='<small>'+title+'</small>';
			button(section,n.title+' →',title+' '+n.title,()=>visit(group,n));
		}
		if (row) {
			for (const l of a.links) route(places.get(l.target)?.members.find(n=>n.id===l.target),'引用',l);
			for (const {n,ref} of incoming.get(a.id)??[]) route(n,'被引用',ref);
		} else {
			for (const l of refs) {
				const el=document.createElement('div');
				el.className='entry';
				el.innerHTML=link(a,l.from,l.label)+'<small>指向</small>'+link(b,l.anchor);
				$('inspect').append(el);
			}
			route(b,'定位笔记');
		}
	}
	atlas.addEventListener('click',e=>e.stopPropagation());
	atlas.clear=()=>{selected=null;highlight();};
	render();
}
