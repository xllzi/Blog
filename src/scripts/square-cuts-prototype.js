// D · 在同一棵树上比较不同深度的切法。只改变展示层，不改聚类和 parent。
export const bands = n => Math.min(5,2+Math.floor(Math.log10(n)));
export const side = count => 84-32/count;
export const logFrames = n => n ? 1+Math.floor(Math.log2(n)) : 0;

// 只有同一连通分量内的两条不同轴才可能有引用。编号 0 是虚拟根。
function eligibleCells(axes) {
	const sizes=new Map();
	for (let root of axes) {
		while (root.parent && root.parent.i!==0) root=root.parent;
		sizes.set(root,(sizes.get(root)??0)+1);
	}
	let cells=0;
	for (const n of sizes.values()) cells+=n*(n-1);
	return cells;
}

// 墨量用各圈边长之和估算，忽略统一线宽、抖动和外围。四象限按格子实际覆盖面积分摊。
function evaluate(axes,counts,compressed) {
	const k=axes.length, quadrants=[0,0,0,0], ink=[];
	let total=0, x=0, y=0, occupied=0, peak=0, crowded=0, links=0, frames=0;
	for (let i=0;i<k;i++) for (let j=0;j<k;j++) {
		const count=counts[i*k+j];
		const n=compressed?logFrames(count):count;
		let weight=0;
		if (i===j) {
			const b=bands(axes[i].members.length);
				// 对角格按原圈距估计视觉重量，微调绘制间距时保持切法与排列稳定。
			weight=b*(78-7*(b-1));
		} else if (n) {
			occupied++;
			links+=count;
			frames+=n;
			peak=Math.max(peak,n);
			// 引用框从 side(n) 均匀缩至 16。以边长 340px 的中央画面为基准。
			if (n>1) {
				const gap=1.7*(side(n)-16)/(k*(n-1));
				crowded+=n*Math.max(0,1-gap/1.6)**2;
			}
			weight=n===1?side(n):n*(side(n)+16)/2;
		}
		ink.push(weight);
		total+=weight;
		x+=weight*((j+.5)/k-.5);
		y+=weight*((i+.5)/k-.5);
		const l=Math.min(1,Math.max(0,k/2-j)), t=Math.min(1,Math.max(0,k/2-i));
		quadrants[0]+=weight*l*t;
		quadrants[1]+=weight*(1-l)*t;
		quadrants[2]+=weight*l*(1-t);
		quadrants[3]+=weight*(1-l)*(1-t);
	}
	const eligible=eligibleCells(axes);
	const density=occupied/eligible, offset=Math.hypot(x,y)/total;
	const imbalance=Math.sqrt(quadrants.reduce((s,q)=>s+(q*4/total-1)**2,0)/4);
	// 相邻格墨量差除以相邻格墨量和，空白也参与。给疏密起伏留一个区间。
	let delta=0, mass=0;
	for (let i=0;i<ink.length;i++) {
		for (const j of [i%k ? i-1 : -1,i-k]) if (j>=0) {
			delta+=Math.abs(ink[i]-ink[j]);
			mass+=ink[i]+ink[j];
		}
	}
	const contrast=delta/mass;
	const pressure=2*crowded/frames + .075*Math.max(0,peak-5);
	const loss=5*(density-.55)**2 + pressure
		+ 8*offset**2 + 1.8*imbalance**2 + 3*Math.max(0,Math.abs(contrast-.55)-.12)**2;
	return {axes,loss,density,occupied,eligible,offset,imbalance,contrast,links,peak,frames,pressure};
}

// 同一个切法固定行列顺序，单独替换圈数规则，便于比较。
export function scoreCut({children,refs},compressed) {
	const k=children.length, counts=new Uint32Array(k*k);
	refs.forEach((row,i)=>row.forEach((list,j)=>{counts[i*k+j]=list.length;}));
	return evaluate(children,counts,compressed);
}

// 未展开的分量不占中央的行列。展开后，同一分量的全部子树始终连续。
export function chooseCut(roots,compressed=false) {
	const expandable=roots.filter(c=>c.children);
	if (!expandable.length) return;
	const component=new Map(), edges=[];
	function index(c,root) {
		component.set(c,root);
		c.children?.forEach(child=>index(child,root));
	}
	for (const root of expandable) {
		index(root,root);
		for (const from of root.members) for (const ref of from.links) edges.push({from,ref});
	}
	const owner=new Map();
	function project(axes,refs) {
		const k=axes.length;
		const counts=new Uint32Array(k*k);
		owner.clear();
		axes.forEach((a,i)=>{for (const note of a.members) owner.set(note.id,i);});
		for (const edge of edges) {
			const i=owner.get(edge.from.id),j=owner.get(edge.ref.target);
			if (i===undefined || j===undefined || i===j) continue;
			counts[i*k+j]++;
			if (refs) (refs[i][j]??=[]).push(edge);
		}
		return evaluate(axes,counts,compressed);
	}
	// 初态是全部独立分量。每步打开一个尚在外围的分量，或继续细分中央的一条轴。
	const seen=new Set();
	let best, beam=[{axes:[]}];
	while (beam.length) {
		const next=[];
		for (const {axes} of beam) {
			const opened=new Set(axes.map(a=>component.get(a)));
			const frontier=[...axes,...expandable.filter(r=>!opened.has(r))];
			for (const a of frontier) {
				if (!a.children) continue;
				const root=component.get(a);
				const cut=a===root ? [...axes,...a.children].sort((x,y)=>component.get(x).i-component.get(y).i)
					: axes.flatMap(c=>c===a?a.children:[c]);
				if (cut.length>26) continue;
				const key=cut.map(c=>c.i).join(',');
				if (seen.has(key)) continue;
				seen.add(key);
				const candidate=project(cut);
				if (!best || candidate.loss<best.loss) best=candidate;
				next.push(candidate);
			}
		}
		beam=next.sort((a,b)=>a.loss-b.loss).slice(0,3);
	}
	const opened=new Set(best.axes.map(a=>component.get(a)));
	const rim=roots.filter(root=>!opened.has(root));
	// 同父分支整块交换，同时置换行和列。已选中的节点、各格引用与簇内顺序不变。
	const frontier=new Set(best.axes), siblings=[];
	function block(nodes) {
		const row=nodes.map(a=>frontier.has(a)?a:block(a.children));
		siblings.push(row);
		return row;
	}
	const tree=block([...opened]);
	let swaps=0;
	for (;swaps<4;swaps++) {
		let move;
		for (const row of siblings) for (let i=0;i<row.length;i++) for (let j=0;j<i;j++) {
			const swap=()=>{ [row[i],row[j]]=[row[j],row[i]]; };
			swap();
			const candidate=project(tree.flat(Infinity));
			swap();
			if (candidate.loss<best.loss-1e-6) {
				best=candidate;
				move=swap;
			}
		}
		if (!move) break;
		move();
	}
	const refs=best.axes.map(()=>[]);
	project(best.axes,refs);
	return {best,children:best.axes,rim,refs,tried:seen.size,swaps};
}
