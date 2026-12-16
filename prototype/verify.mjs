import {mkdir,readFile,writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
import {sample as p} from './fixture.mjs'
import {build} from './geometry.mjs'
import {stl,inspect} from './stl.mjs'

const near=(x,y)=>assert.ok(Math.abs(x-y)<=p.tolerance, x+' ≠ '+y)
function check(m,angle,part){
  const body=part==='body'
  assert.equal(m.genus,body?3:0,'two bores and one transverse slot')
  const size=body?[212,angle?140:34,100]:angle?[12,14,2]:[14,12,2]
  m.bounds.forEach(([a,b],i)=>{
    near(a,i===2?100-size[i]:-size[i]/2)
    near(b,i===2?100:size[i]/2)
  })
  if(!body) return
  for(const x of [-90,90]) for(const z of [0,10]){
    const rim=m.points.filter(([u,v,w])=>Math.abs(w-z)<1e-4 && Math.hypot(u-x,v)<6)
    assert.ok(rim.length>=16,'missing rim')
    for(const [u,v] of rim) near(Math.hypot(u-x,v),3.3)
    for(const i of [0,1]){
      const coords=rim.map(pt=>pt[i])
      near((Math.max(...coords)+Math.min(...coords))/2,i?0:x)
      near(Math.max(...coords)-Math.min(...coords),6.6)
    }
  }
  assert.ok(m.points.some(([x,y,z])=>Math.abs(z-97.8)<0.001 && Math.hypot(x,y)<10),'missing pocket')
}
await mkdir('out',{recursive:true})
const engines=process.argv.slice(2)
for(const name of engines.length?engines:['manifold','occt']){
  const k=await (await import('./'+name+'.mjs')).kernel()
  for(const angle of [0,90]){
    const model=build(k,angle)
    for(const [part,mesh] of Object.entries(model)){
      const path='out/'+name+'-'+angle+'-'+part+'.stl'
      await writeFile(path,stl(mesh))
      const m=inspect(await readFile(path))
      check(m,angle,part)
      console.log(path, m.count, m.volume.toFixed(2),m.bounds)
    }
  }
  assert.throws(()=>build(k,45),/0 or 90/)
}
