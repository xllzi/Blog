// D · 每层存有向引用矩阵。容量只约束合并，最外层可以有任意数量的行和列。
const capacity = 5;

export function clusterNotes(notes) {
	const places = new Map(), incoming = new Map(), clusters = [];
	for (const n of notes) for (const ref of n.links) {
		if (!incoming.has(ref.target)) incoming.set(ref.target, []);
		incoming.get(ref.target).push({n,ref});
	}
	// 保持原来的底层归属和编号。一次追加只影响新笔记的归属。
	for (const n of notes) {
		const votes = new Map();
		const vote = id => {
			const c = places.get(id);
			if (c) votes.set(c, (votes.get(c) ?? 0)+1);
		};
		for (const ref of n.links) vote(ref.target);
		for (const {n:source} of incoming.get(n.id) ?? []) vote(source.id);
		let [c] = [...votes.keys()].sort((a,b) => votes.get(b)-votes.get(a) || a.i-b.i);
		if (!c || c.members.length===capacity) {
			c = {i:clusters.length+1, members:[], depth:0};
			clusters.push(c);
		}
		c.members.push(n);
		places.set(n.id,c);
	}

	let edges = [];
	for (const from of notes) for (const ref of from.links) {
		const a=places.get(from.id), b=places.get(ref.target);
		if (b && a!==b) edges.push({from,ref,a,b});
	}
	let nodes=clusters.slice(), serial=clusters.length;
	const levels=[nodes.length];
	while (edges.length) {
		const {groups,joins,group}=partition(nodes,edges);
		// 如果再合并一轮就会消掉所有跨组引用，直接以本轮输入作为矩阵的轴。
		if (edges.every(({a,b})=>group.get(a)===group.get(b))) break;
		const next=[], owner=new Map();
		for (const group of groups) {
			// 不为本轮没有伙伴的节点套一层空壳。
			const children=[...group].sort((a,b)=>b.members.length-a.members.length || a.i-b.i);
			let branch=children[0];
			if (children.length>1) {
				branch={
					i:++serial, children, members:children.flatMap(c=>c.members),
					depth:1+Math.max(...children.map(c=>c.depth)),
					joins:[], refs:children.map(()=>children.map(()=>[]))
				};
				for (const child of children) child.parent=branch;
			}
			next.push(branch);
			children.forEach((child,index)=>owner.set(child,{branch,index}));
		}
		for (const {a,b,weight,score} of joins) {
			const {branch,index}=owner.get(a);
			branch.joins.push({row:index,col:owner.get(b).index,weight,score});
		}
		// 一条引用只在两端首次合并时入矩阵。跨簇引用带着原文信息继续向上。
		const remaining=[];
		for (const {from,ref,a,b} of edges) {
			const source=owner.get(a), target=owner.get(b);
			if (source.branch===target.branch) {
				source.branch.refs[source.index][target.index].push({from,ref});
			} else remaining.push({from,ref,a:source.branch,b:target.branch});
		}
		edges=remaining;
		nodes=next;
		levels.push(nodes.length);
	}
	const roots=nodes.sort((a,b)=>b.members.length-a.members.length || a.i-b.i);
	// 顶层是视图，不把各个分量合并成一个簇。稀疏存储，只为有引用的格子分配列表。
	let top=roots[0];
	if (roots.length>1) {
		const index=new Map(roots.map((c,i)=>[c,i]));
		top={i:0,members:notes,children:roots,refs:roots.map(()=>[]),depth:1+Math.max(...roots.map(c=>c.depth))};
		for (const node of roots) node.parent=top;
		for (const {a,b,from,ref} of edges) {
			const row=top.refs[index.get(a)];
			(row[index.get(b)]??=[]).push({from,ref});
		}
	}
	return {places,incoming,clusters,roots,top,levels};
}

// 对称化只用于确定归属。同一对簇的多个引用分别累加，大簇按对外连接总数归一化。
function partition(nodes,edges) {
	const degree=new Map(), pairs=new Map();
	for (let {a,b} of edges) {
		if (a.i>b.i) [a,b]=[b,a];
		for (const c of [a,b]) degree.set(c,(degree.get(c)??0)+1);
		const key=a.i+'-'+b.i;
		if (!pairs.has(key)) pairs.set(key,{a,b,weight:0});
		pairs.get(key).weight++;
	}
	const ordered=[...pairs.values()];
	for (const pair of ordered) {
		pair.score=pair.weight/Math.sqrt(degree.get(pair.a)*degree.get(pair.b));
	}
	ordered.sort((u,v)=>v.score-u.score || v.weight-u.weight || u.a.i-v.a.i || u.b.i-v.b.i);
	const group=new Map(nodes.map(n=>[n,new Set([n])]));
	const joins=[];
	for (const pair of ordered) {
		const {a,b}=pair;
		const x=group.get(a), y=group.get(b);
		if (x===y || x.size+y.size>capacity) continue;
		joins.push(pair);
		for (const c of y) { x.add(c); group.set(c,x); }
	}
	return {groups:new Set(group.values()),joins,group};
}
