import init from 'manifold-3d'
import {sample} from './fixture.mjs'
import {direction} from './geometry.mjs'

export async function kernel(options) {
  const wasm=await init(options)
  wasm.setup()
  const {Manifold:M}=wasm, n=sample.segments
  const owned=[]
  function hold(x) { owned.push(x); return x }
  return {
    box:(a,b)=>hold(hold(M.cube(b.map((x,i)=>x-a[i]))).translate(a)),
    cylinder(a,b,r) {
      const [length,[x,y,z]]=direction(a,b)
      const deg=180/Math.PI
      const c=hold(M.cylinder(length,r,r,n))
      return hold(hold(c.rotate([0,Math.acos(z)*deg,Math.atan2(y,x)*deg])).translate(a))
    },
    ball:(pos,r)=>hold(hold(M.sphere(r,n)).translate(pos)),
    prism:(points,h)=>hold(hold(M.extrude([points.map(p=>p.slice(0,2))],h)).translate([0,0,points[0][2]])),
    join:(a,b)=>hold(a.add(b)), cut:(a,b)=>hold(a.subtract(b)),
    mesh(s) {
      const m=s.getMesh()
      if (s.status()!=='NoError'||!m.triVerts.length) throw Error('Manifold: '+s.status())
      return {vertices:m.vertProperties.slice(),triangles:m.triVerts.slice()}
    },
    clear(){while(owned.length) owned.pop().delete()}
  }
}
