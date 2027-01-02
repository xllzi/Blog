// D · 在同一棵树上比较不同深度的切法。只改变展示层，不改聚类和 parent。
export const bands = n => Math.min(5,2+Math.floor(Math.log10(n)));
export const side = count => 84-32/count;
export const logFrames = n => n ? 1+Math.floor(Math.log2(n)) : 0;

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
	const density=occupied/(k*(k-1)), offset=Math.hypot(x,y)/total;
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
	const loss=5*(density-.55)**2 + 2*crowded/frames + .075*Math.max(0,peak-5)
		+ 12*offset**2 + 1.8*imbalance**2 + 3*Math.max(0,Math.abs(contrast-.55)-.12)**2;
	return {axes,loss,density,offset,imbalance,contrast,links,peak,frames};
}

export function chooseCut(roots,compressed=false) {
	if (roots.length<2 || roots.length>26) return;
	const edges=[];
	for (const group of roots) for (const from of group.members) {
		for (const ref of from.links) edges.push({from,ref});
	}
	const owner=new Map();
	function project(axes,refs) {
		const k=axes.length;
		const counts=new Uint32Array(k*k);
		axes.forEach((a,i)=>{for (const note of a.members) owner.set(note.id,i);});
		for (const edge of edges) {
			const i=owner.get(edge.from.id),j=owner.get(edge.ref.target);
			if (j===undefined || i===j) continue;
			counts[i*k+j]++;
			if (refs) (refs[i][j]??=[]).push(edge);
		}
		return evaluate(axes,counts,compressed);
	}
	// 每步展开一个节点。保留六个候选继续试，允许经过暂时变差的中间构图。
	const initial=project(roots), seen=new Set();
	let best=initial, beam=[initial];
	while (beam.length) {
		const next=[];
		for (const {axes} of beam) for (const a of axes) {
			if (!a.children || axes.length+a.children.length-1>26) continue;
			const cut=axes.flatMap(c=>c===a?a.children:[c]);
			const key=cut.map(c=>c.i).join(',');
			if (seen.has(key)) continue;
			seen.add(key);
			const candidate=project(cut);
			if (candidate.loss<best.loss) best=candidate;
			next.push(candidate);
		}
		beam=next.sort((a,b)=>a.loss-b.loss).slice(0,6);
	}
	// 同父分支整块交换，同时置换行和列。已选中的节点、各格引用与簇内顺序不变。
	const frontier=new Set(best.axes), siblings=[];
	function block(nodes) {
		const row=nodes.map(a=>frontier.has(a)?a:block(a.children));
		siblings.push(row);
		return row;
	}
	const tree=block(roots);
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
	return {initial,best,children:best.axes,refs,tried:seen.size+1,swaps};
}
