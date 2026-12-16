import init from 'replicad-opencascadejs'
import * as cad from 'replicad'
import {direction} from './geometry.mjs'

export async function kernel(options) {
  const oc=await init(options)
  cad.setOC(oc)
  const owned=[]
  function hold(x) {owned.push(x); return x}
  return {
    box:(a,b)=>hold(cad.makeBox(a,b)),
    cylinder(a,b,r) {
      const [length,dir]=direction(a,b)
      return hold(cad.makeCylinder(r,length,a,dir))
    },
    ball:(pos,r)=>hold(cad.makeSphere(r).translate(pos)),
    prism:(points,h)=>hold(cad.basicFaceExtrusion(hold(cad.makePolygon(points)),hold(new cad.Vector([0,0,h])))),
    join:(a,b)=>hold(a.fuse(b)), cut:(a,b)=>hold(a.cut(b)),
    mesh:s=>s.mesh({tolerance:0.02,angularTolerance:0.1}),
    clear(){while(owned.length) owned.pop().delete()}
  }
}
