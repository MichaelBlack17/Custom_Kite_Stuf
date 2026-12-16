import {sample as p, letter} from './fixture.mjs'

export function build(k, angle, rise = 0) {
  if (![0,90].includes(angle)) throw Error('Expected 0 or 90 degrees')
  const {box, cylinder, ball, prism, join, cut, mesh} = k
  const z = p.axisZ + rise, h = p.topZ + rise
  const point = (x,y,t) => angle ? [-y,x,t] : [x,y,t]
  const axis = x => point(x,0,z)
  const brick = (a,b) => box(a.map((x,i)=>Math.min(x,b[i])),a.map((x,i)=>Math.max(x,b[i])))
  const glyph = (d,base,depth) => prism(letter(d).map(([x,y])=>point(x,y,base)),depth)
  try {
    let body = cylinder(axis(-p.halfSpan),axis(p.halfSpan),p.gripR)
    for (const s of [-1,1]) {
      const end = axis(s*p.halfSpan)
      const [w,b,t] = p.foot
      const x = s*p.footX, hole = s*p.spacing/2
      body = join(body,ball(end,p.gripR))
      body = join(body,cylinder([s*p.rootX,0,p.rootZ],end,p.supportR))
      body = join(body,box([x-w/2,-b/2,0],[x+w/2,b/2,t]))
      body = cut(body,cylinder([hole,0,-1],[hole,0,t+1],p.bore/2))
    }
    body = cut(body,box([-120,-90,-20],[120,90,0]))
    body = cut(body,box([-120,-90,h],[120,90,h+20]))
    const r=p.slotHeight/2, l=p.slotLength/2-r
    let slot = brick(point(-l,-20,z-r),point(l,20,z+r))
    for (const x of [-l,l]) slot = join(slot,cylinder(point(x,-20,z),point(x,20,z),r))
    body = cut(cut(body,slot),glyph(0.2,h-2.2,4))
    return {body:mesh(body),insert:mesh(glyph(0,h-2,2))}
  } finally { k.clear() }
}

export function direction(a,b) {
  const d=b.map((x,i)=>x-a[i]), length=Math.hypot(...d)
  return [length,d.map(x=>x/length)]
}
