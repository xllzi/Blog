// D · 簇。每篇文章只有一个地址（格位 + 簇内序号），增量加入时不搬动旧成员。
export function clusterNotes(notes) {
	const places = new Map(), incoming = new Map(), clusters = [], occupied = new Set();
	for (const n of notes) for (const ref of n.links) {
		if (!incoming.has(ref.target)) incoming.set(ref.target, []);
		incoming.get(ref.target).push({n,ref});
	}
	const positions = [];
	for (let r=0; positions.length<notes.length; r++) {
		for (let x=-r;x<=r;x++) for (let y=-r;y<=r;y++) {
			if (Math.max(Math.abs(x),Math.abs(y))===r) positions.push({x,y});
		}
	}
	for (const n of notes) {
		const votes = new Map();
		const vote = id => {
			const c = places.get(id);
			if (c) votes.set(c, (votes.get(c) ?? 0)+1);
		};
		for (const ref of n.links) vote(ref.target);
		for (const {n:source} of incoming.get(n.id) ?? []) vote(source.id);
		const [closest] = [...votes.keys()].sort((a,b) => votes.get(b)-votes.get(a) || a.i-b.i);
		let c = closest;
		if (!c || c.members.length===5) {
			// Keep the connected cluster close. Unconnected notes grow out from the centre.
			let best = Infinity, point;
			for (const p of positions) {
				if (occupied.has(p)) continue;
				let score = p.x**2+p.y**2;
				for (const [other,w] of votes) score += 6*w*((p.x-other.x)**2+(p.y-other.y)**2);
				if (score<best) { best=score; point=p; }
			}
			occupied.add(point);
			c = {...point,i:clusters.length+1,members:[]};
			clusters.push(c);
		}
		c.members.push(n);
		places.set(n.id,c);
	}
	return {places,incoming,clusters};
}

export function VariantD({notes, caption, ring, svg, esc, link, showGuide, clearSelection}) {
	const {places,incoming,clusters} = clusterNotes(notes);
	const $ = id => document.getElementById(id);
	const atlas = document.createElement('div');
	atlas.id = 'atlas';
	atlas.innerHTML = '<div id="field"></div><div id="atlas-controls"></div>';
	$('art').append(atlas);
	const field = $('field'), tools = $('atlas-controls');
	const history = [];
	const neighbors = new Map(clusters.map(c=>[c,new Set()]));
	for (const n of notes) for (const l of n.links) {
		const a=places.get(n.id), b=places.get(l.target);
		if (!b || a===b) continue;
		neighbors.get(a).add(b);
		neighbors.get(b).add(a);
	}
	const xs = clusters.map(c=>c.x), ys = clusters.map(c=>c.y);
	const left=Math.min(...xs), top=Math.min(...ys), right=Math.max(...xs), bottom=Math.max(...ys);
	// Fit the outer bounds of the displayed tiles, including the partial outer groups.
	const stepAt = span => {
		let step=1;
		while (span/step>7.5) step*=3;
		return step;
	};
	let step=1, full;
	do {
		const [x1,y1,x2,y2]=[left,top,right,bottom].map(v=>Math.round(v/step)*step);
		full={x:(x1+x2)/2,y:(y1+y2)/2,span:Math.max(x2-x1,y2-y1)+step*1.15};
		if (stepAt(full.span)===step) break;
		step*=3;
	} while (true);
	let camera=full.span<=5.2 ? {...full} : {x:0,y:0,span:5};
	// An address never changes when a cluster acquires another member.
	const symbols=new Map();
	for (const c of clusters) {
		const available=[14,26,38,50,62,74,86], sizes=[];
		for (const n of c.members) {
			const ideal=14+12*Math.min(6,Math.floor(n.sections.length/2)-1);
			available.sort((a,b)=>Math.abs(a-ideal)-Math.abs(b-ideal) || a-b);
			sizes.push(available.shift());
		}
		symbols.set(c,sizes);
	}
	let current = clusters.length===1 ? clusters[0] : null;
	let selected = null;
	const status = () => `${clusters.length} 簇 · ${current?.members.length??notes.length} 篇入画`;
	caption('一个方框，一簇笔记','拖动画面，点方框进入引用矩阵。', status(),
		'按发表顺序加入。每条来往引用算一票，票最多的簇优先。无票另起一簇，满五篇就在附近另起一簇。每圈一篇，小节越多越靠外，重叠时取最近空位。悬停看跨簇引用，拖动平移，滚轮缩放。远看时每 3 × 3 格合成一个方框，放大后逐层展开。进入簇后，对角线是笔记，行是出处，列是去处。开口表示有未发表的链接。',
		[[ring('a',48),'一篇'],[ring('b',80)+ring('a',48)+ring('c',16),'三篇'],[ring('d',84)+ring('e',76),'多簇']]);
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
		if (clusters.length>1) button(tools,'全览','显示全部簇',()=>{
			save(); reset(); current=null; camera={...full}; render();
		});
		if (!current) {
			button(tools,'−','缩小画面',()=>scale(1.45));
			button(tools,'＋','放大画面',()=>scale(1/1.45));
		}
		if (!current) button(tools,'最新','定位最新一篇',()=>visit(places.get(notes.at(-1).id),notes.at(-1)));
		button(tools,'找笔记','查找并定位笔记',locate);
		field.className=current?'inside':'outside';
		if (current) matrix();
		else landscape();
	}
	function scale(factor,dx=0,dy=0) {
		if (current) return;
		const span=Math.max(1.3, Math.min(full.span*1.4,camera.span*factor));
		camera.x+=dx*(camera.span-span);
		camera.y+=dy*(camera.span-span);
		camera.span=span;
		landscape();
	}
	function landscape() {
		camera.x=Math.max(left,Math.min(right,camera.x));
		camera.y=Math.max(top,Math.min(bottom,camera.y));
		const step=stepAt(camera.span);
		const groups=new Map();
		for (const c of clusters) {
			const x=Math.round(c.x/step)*step, y=Math.round(c.y/step)*step;
			const id=x+','+y;
			if (!groups.has(id)) groups.set(id,{x,y,list:[]});
			groups.get(id).list.push(c);
		}
		const unit=100/camera.span;
		const visible=new Map();
		field.replaceChildren();
		for (const {x,y,list} of groups.values()) {
			const u=50+(x-camera.x)*unit, v=50+(y-camera.y)*unit;
			const size=unit*step;
			if (u < -size/2 || u>100+size/2 || v < -size/2 || v>100+size/2) continue;
			const c=list[0], multi=list.length>1;
			const count=list.reduce((sum,item)=>sum+item.members.length,0);
			const label=multi ? `${list.length} 簇 · ${count} 篇` : `簇 ${c.i} · ${count} 篇`;
			const b=button(field,'',label,()=>{
				if (!multi) visit(c);
				else {
					save(); reset();
					camera={x,y,span:step};
					render();
				}
				if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
					field.animate([
						{transform:`translate(${u-50}%,${v-50}%) scale(${Math.min(size/100,1)})`, opacity:.35},
						{transform:'none',opacity:1}
					],{duration:285,easing:'cubic-bezier(.2,.65,.3,1)'});
				}
			});
			b.className='island';
			Object.assign(b.style,{left:u+'%',top:v+'%',width:size+'%',height:size+'%'});
			const density=Math.min(1,count/(2*step*step));
			const outer=42+44*density;
			const rings=multi ? [outer,outer-8,...[16,32,48].filter(s=>s<outer-16)] : symbols.get(c);
			b.innerHTML=svg(rings.map((s,i)=>ring(c.i+'-cluster-'+i,s)).join(''));
			for (const item of list) visible.set(item,b);
			b.onfocus=b.onpointerenter=()=>{
				if (drag) return;
				const related=new Set(list.flatMap(item=>[...neighbors.get(item)]));
				for (const item of list) related.delete(item);
				for (const other of related) visible.get(other)?.classList.add('connected');
				$('title').textContent=label+' · 关联 '+related.size+' 簇';
			};
			b.onblur=b.onpointerleave=()=>{
				field.querySelectorAll('.connected').forEach(el=>el.classList.remove('connected'));
				$('title').textContent=overview;
			};
		}
		const overview=step>1 ? '远景 · 每格最多 '+step**2+' 簇' : '一组方框，一簇笔记';
		$('title').textContent=overview;
		$('hint').textContent=step>1 ? '点双框逐层展开，或滚轮放大。' : '拖动画面，点方框进入引用矩阵。';
		$('stats').textContent=`${clusters.length} 簇 · ${Math.round(full.span/camera.span*100)}%`;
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

	// A directed edge is read by starting on the diagonal, moving along the
	// source row, then following the target column back to the diagonal.
	function matrix() {
		const m=current.members;
		field.style.setProperty('--order',m.length);
		$('title').textContent=`簇 ${current.i} · ${m.length} 篇`;
		$('stats').textContent=status();
		const border=document.createElement('div');
		border.className='frame-ink';
		border.innerHTML=svg(ring('border'+current.i,96,{width:1}));
		field.append(border);
		for (const [r,source] of m.entries()) {
			for (const [col,dest] of m.entries()) {
				const self=r===col;
				const refs=source.links.filter(l=>l.target===dest.id);
				const reverse=dest.links.some(l=>l.target===source.id);
				const gap=self && source.links.some(l=>!places.has(l.target));
				const key=source.id+':'+dest.id;
				const label=self ? source.title : source.title+(refs.length?' 引用 ':' 未引用 ')+dest.title;
				let drawing='';
				if (self) {
					const bands=Math.min(5,1+Math.floor(Math.log2(Math.max(1,source.sections.length))));
					for (let i=0;i<bands;i++) drawing+=ring(key+i,78-i*14,{open:gap && i===0});
				} else if (refs.length) {
					drawing=ring(key,43)+(reverse?ring(key+'r',22):'');
				}
				const b=button(field,'',label,()=>{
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
		const trace=document.createElement('div');
		trace.id='trace';
		field.append(trace);
		highlight();
		if (selected) detail(...selected);
	}
	function highlight(pair=selected) {
		if (!current) return;
		const m=current.members;
		for (const b of field.querySelectorAll('.address')) b.classList.remove('active','related');
		const trace=$('trace');
		trace.replaceChildren();
		if (!pair) {
			$('hint').textContent='点对角线看笔记，点其余格看谁引用了谁。';
			return;
		}
		const [r,c]=pair, a=m[r], b=m[c];
		const at=(i,j)=>field.querySelector(`[data-row="${i}"][data-col="${j}"]`);
		at(r,c).classList.add('active');
		if (r===c) {
			for (const [i,n] of m.entries()) {
				if (i===r) continue;
				if (a.links.some(l=>l.target===n.id)) at(r,i).classList.add('related');
				if (n.links.some(l=>l.target===a.id)) at(i,r).classList.add('related');
			}
			$('hint').textContent=(r+1)+'　'+a.title;
			return;
		}
		const has=a.links.some(l=>l.target===b.id);
		at(r,r).classList.add('related');
		at(c,c).classList.add('related');
		const pos=i=>(i+.5)*100/m.length;
		const x=pos(r),y=pos(c),dir=Math.sign(y-x);
		const end=y-dir*42/m.length;
		trace.innerHTML=svg(`<path d="M${x+dir*42/m.length} ${x} H${y} V${end}" stroke="currentColor" stroke-dasharray="3 4" vector-effect="non-scaling-stroke"/><path d="M${y-1} ${end-2*dir}l1 ${dir*2}l1 ${-dir*2}" stroke="currentColor" vector-effect="non-scaling-stroke"/>`);
		$('hint').textContent=`${r+1} ${has?'引用了':'没有引用'} ${c+1}　·　行是出处，列是去处`;
	}
	function detail(r,c) {
		const m=current.members, a=m[r], b=m[c];
		const row=r===c, refs=a.links.filter(l=>l.target===b.id);
		panel(`<small>簇 ${current.i}　·　${row?'第 '+(r+1)+' 篇':(r+1)+' 行 → '+(c+1)+' 列'}</small>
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
