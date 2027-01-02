import { clusterNotes } from './square-hierarchy-prototype.js';
export { clusterNotes };

export function VariantD({notes, caption, ring, svg, esc, link, showGuide, clearSelection}) {
	const {places,incoming,clusters,roots,levels} = clusterNotes(notes);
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
	// 全览中只有互不连通的分支。坐标不参与任何一层的合并。
	const side=Math.ceil(Math.sqrt(roots.length));
	const full={x:0,y:0,span:side+.1};
	let camera={...full};
	const points=Array.from({length:side**2},(_,i)=>({
		x:i%side-(side-1)/2, y:Math.floor(i/side)-(side-1)/2,
	})).sort((a,b)=>a.x*a.x+a.y*a.y-b.x*b.x-b.y*b.y);
	const name=c=>c.children?'分组 '+c.i:'簇 '+c.i;
	let current=roots[0], selected=null;
	caption('引用矩阵','', '',
		'每篇加入来往引用最多的簇。无引用或该簇已满时另起一簇。再按簇间双向引用数除以双方对外引用量的几何平均数，从高到低合并，每组最多五项。逐层重复，互不连通的分支分开保留。默认进入最大分支。对角线可展开，行是出处，列是去处。开口表示有尚未发表的链接。',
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
		history.push({camera:{...camera},current,selected});
	}
	function reset() {
		showGuide(false);
		clearSelection();
		selected=null;
	}
	function back() {
		reset();
		({camera,current,selected}=history.pop());
		render();
	}
	function visit(c,note=null) {
		save();
		reset();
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
		if (current?.parent) button(tools,'上层','查看父级矩阵',()=>visit(current.parent));
		if (current) {
			button(tools,'全览 · '+roots.length,'显示全部簇',()=>{
				save(); reset(); current=null; camera={...full}; render();
			});
		} else {
			button(tools,'−','缩小画面',()=>scale(1.45));
			button(tools,'＋','放大画面',()=>scale(1/1.45));
		}
		button(tools,'最新','定位最新一篇',()=>visit(places.get(notes.at(-1).id),notes.at(-1)));
		button(tools,'找笔记','查找并定位笔记',locate);
		field.className=current?'inside':'outside';
		if (current) matrix();
		else landscape();
	}
	function scale(factor,dx=0,dy=0) {
		const span=Math.max(1, Math.min(full.span,camera.span*factor));
		camera.x+=dx*(camera.span-span);
		camera.y+=dy*(camera.span-span);
		camera.span=span;
		landscape();
	}
	function landscape() {
		const bound=(full.span-camera.span)/2;
		camera.x=Math.max(-bound,Math.min(bound,camera.x));
		camera.y=Math.max(-bound,Math.min(bound,camera.y));
		level.textContent='全览 · 独立分支';
		const overview=roots.length+' 个互不连通的分支';
		$('title').textContent=overview;
		$('hint').textContent='每格一条分支。点方框进入，拖动或滚轮缩放。';
		$('stats').textContent=clusters.length+' 簇 · '+Math.round(full.span/camera.span*100)+'%';
		field.replaceChildren();
		const size=100/camera.span;
		for (const [index,c] of roots.entries()) {
			const {x,y}=points[index];
			if (2*Math.max(Math.abs(x-camera.x),Math.abs(y-camera.y))>=camera.span+1) continue;
			const label='分支 '+(index+1)+' · '+c.members.length+' 篇';
			const b=button(field,'',label,()=>visit(c));
			b.className='island';
			const u=50+(x-camera.x)*size, v=50+(y-camera.y)*size;
			Object.assign(b.style,{left:u+'%',top:v+'%',width:size+'%',height:size+'%'});
			const rings=c.children ? [86,76,58,40,22] :
				c.members.length===1 ? [16+12*Math.min(5,Math.floor(c.members[0].sections.length/3))] :
				c.members.map((n,i)=>[44,72,16,58,30][i]);
			b.innerHTML=svg(rings.map((s,i)=>ring(c.i+'-root-'+i,s)).join(''));
			b.onfocus=b.onpointerenter=()=>{ if (!drag) $('title').textContent=label; };
			b.onblur=b.onpointerleave=()=>{ $('title').textContent=overview; };
		}
	}
	let drag, moved=false;
	field.onpointerdown=e=>{
		moved=false;
		if (!current) drag={x:e.clientX,y:e.clientY,cx:camera.x,cy:camera.y};
	};
	field.onpointermove=e=>{
		if (!drag) return;
		const x=e.clientX-drag.x,y=e.clientY-drag.y;
		if (!moved && Math.hypot(x,y)<5) return;
		moved=true;
		field.setPointerCapture(e.pointerId);
		camera.x=drag.cx-x*camera.span/field.clientWidth;
		camera.y=drag.cy-y*camera.span/field.clientWidth;
		landscape();
	};
	field.onpointerup=field.onpointercancel=field.onpointerleave=()=>{ drag=null; };
	field.onwheel=e=>{
		if (current || e.ctrlKey) return;
		e.preventDefault();
		const box=field.getBoundingClientRect();
		scale(Math.exp(Math.sign(e.deltaY)*.14),(e.clientX-box.left)/box.width-.5,(e.clientY-box.top)/box.height-.5);
	};

	function matrix() {
		const branch=current.children;
		const items=branch??current.members;
		const idx=roots.indexOf(current);
		field.style.setProperty('--order',items.length);
		level.textContent=branch ? '簇间矩阵 · 第 '+current.depth+' 层' : '簇内矩阵 · 笔记';
		$('title').textContent=(idx<0?name(current):'分支 '+(idx+1)+' / '+roots.length)+' · '+current.members.length+' 篇';
		$('stats').textContent=branch ? items.length+' 个子簇 · '+current.refs.flat().reduce((s,a)=>s+a.length,0)+' 条引用' : '簇 '+current.i+' · '+items.length+' 篇';
		const border=document.createElement('div');
		border.className='frame-ink';
		border.innerHTML=svg(ring('border'+current.i,96,{width:1}));
		field.append(border);
		for (const [r,source] of items.entries()) {
			for (const [col,dest] of items.entries()) {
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
				const b=button(field,'',label,()=>{
					if (branch && self) {
						const pos=(r+.5)/items.length*100;
						visit(source);
						if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
							field.animate([{transform:`translate(${pos-50}%,${pos-50}%) scale(${1/items.length})`,opacity:.3},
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
				b.dataset.row=r;
				b.dataset.col=col;
				b.removeAttribute('title');
				b.innerHTML=svg(drawing)+`<span>${self?r+1:''}</span>`;
				b.onpointerenter=e=>{if (e.pointerType==='mouse' && !selected) highlight([r,col]);};
				b.onfocus=()=>{if (!selected) highlight([r,col]);};
				b.onpointerleave=b.onblur=()=>highlight();
			}
		}
		highlight();
		if (selected) detail(...selected);
	}
	function refCount(i,j) {
		if (current.children) return current.refs[i][j].length;
		return current.members[i].links.filter(l=>l.target===current.members[j].id).length;
	}
	function highlight(pair=selected) {
		if (!current) return;
		const branch=current.children;
		const m=branch??current.members;
		for (const b of field.querySelectorAll('.address')) b.classList.remove('active','related');
		field.classList.toggle('reading',!!pair);
		if (!pair) {
			$('hint').textContent=branch?'点对角线进入子簇，点其余格追溯原文。':'点对角线看笔记，点其余格看谁引用了谁。';
			return;
		}
		const [r,c]=pair;
		const at=(i,j)=>field.querySelector(`[data-row="${i}"][data-col="${j}"]`);
		at(r,c).classList.add('active');
		if (r===c) {
			for (const i of m.keys()) {
				if (i===r) continue;
				if (refCount(r,i)) at(r,i).classList.add('related');
				if (refCount(i,r)) at(i,r).classList.add('related');
			}
			$('hint').textContent=branch ? name(m[r])+' · '+m[r].members.length+' 篇，点按展开' : (r+1)+'　'+m[r].title;
			return;
		}
		at(r,r).classList.add('related');
		at(c,c).classList.add('related');
		$('hint').textContent=branch ? `第 ${r+1} 组引用第 ${c+1} 组 · ${refCount(r,c)} 条` :
			`第 ${r+1} 篇${refCount(r,c)?'引用了':'没有引用'}第 ${c+1} 篇`;
	}
	function detail(r,c) {
		if (!current.children) return noteDetail(r,c);
		const refs=current.refs[r][c];
		panel(`<small>${r+1} 行 · ${c+1} 列</small><h2>第 ${r+1} 组与第 ${c+1} 组</h2>
			<p>第 ${r+1} 组引用第 ${c+1} 组 ${refs.length} 次，反向 ${refCount(c,r)} 次</p>`);
		const info=$('inspect');
		const why=document.createElement('details');
		why.innerHTML='<summary>这层如何合并</summary><p>按联系强度依次合并，组号对应对角线。</p>'+
			current.joins.map(({row,col,weight,score})=>
				`<small>第 ${row+1}、${col+1} 组 · 来往 ${weight} 条 · 强度 ${score.toFixed(3)}</small>`).join('');
		info.append(why);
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
