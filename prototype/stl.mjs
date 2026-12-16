// Write binary STL with normals computed from the actual float32 points.
function normal([a,b,c]) {
  const [x,y,z]=b.map((v,i)=>v-a[i]), [u,v,w]=c.map((t,i)=>t-a[i])
  const n=[y*w-z*v,z*u-x*w,x*v-y*u], len=Math.hypot(...n)
  if (!(len>0)) throw Error('Degenerate STL triangle')
  return n.map(t=>t/len)
}
export function stl({vertices,triangles}) {
  const count=triangles.length/3, out=new DataView(new ArrayBuffer(84+50*count))
  out.setUint32(80,count,true)
  for(let f=0;f<count;f++){
    const points=[0,1,2].map(j=>{
      const i=triangles[3*f+j]*3
      return [0,1,2].map(k=>Math.fround(vertices[i+k]))
    })
    ;[...normal(points),...points.flat()].forEach((v,i)=>out.setFloat32(84+50*f+4*i,v,true))
  }
  return new Uint8Array(out.buffer)
}

export function inspect(bytes) {
  const data=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength)
  const count=data.getUint32(80,true)
  if(!count || data.byteLength!==84+count*50) throw Error('Invalid STL')
  const ids=new Map(),edges=new Map(), points=[], graph=[]
  let volume=0
  for(let f=0;f<count;f++){
    const tri=[0,1,2].map(j=>{
      const p=[0,1,2].map(k=>data.getFloat32(96+50*f+12*j+4*k,true))
      const key=p.join(',')
      if(!ids.has(key)) {ids.set(key,points.length);points.push(p);graph.push([])}
      return ids.get(key)
    })
    const [a,b,c]=tri.map(i=>points[i])
    normal([a,b,c])
    volume+=(a[0]*(b[1]*c[2]-b[2]*c[1])+a[1]*(b[2]*c[0]-b[0]*c[2])+a[2]*(b[0]*c[1]-b[1]*c[0]))/6
    tri.forEach((i,j)=>{
      const k=tri[(j+1)%3],key=i<k?i+':'+k:k+':'+i
      graph[i].push(k)
      const e=edges.get(key)??{n:0, balance:0}
      e.n++; e.balance+=i<k?1:-1; edges.set(key,e)
    })
  }
  const seen=new Set(), stack=[0]
  while(stack.length){const i=stack.pop(); if(!seen.has(i)){seen.add(i);stack.push(...graph[i])}}
  if(seen.size!==points.length || volume<=0) throw Error('Disconnected or inverted body')
  const bad=[...edges.values()].filter(e=>e.n!==2||e.balance)
  if(bad.length) throw Error('Non-manifold or inconsistent edges: '+bad.length)
  const bounds=[0,1,2].map(i=>points.reduce(([lo,hi],p)=>[Math.min(lo,p[i]),Math.max(hi,p[i])],[Infinity,-Infinity]))
  return {count,volume,points,bounds,genus:1-(points.length-edges.size+count)/2}
}
