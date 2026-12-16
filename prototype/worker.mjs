import {build} from './geometry.mjs'
import {inspect,stl} from './stl.mjs'
import manifoldURL from 'manifold-3d/manifold.wasm?url'
import occtURL from 'replicad-opencascadejs/wasm?url'

self.onmessage=async ({data:name})=>{
  try {
    let memory
    const start=performance.now()
    const [module,bytes]=await Promise.all([
      name==='manifold'?import('./manifold.mjs'):import('./occt.mjs'),
      fetch(name==='manifold'?manifoldURL:occtURL).then(r=>r.arrayBuffer())
    ])
    const compiled=await WebAssembly.compile(bytes)
    const k=await module.kernel({
      instantiateWasm(imports,ready) {
        const instance=new WebAssembly.Instance(compiled,imports)
        memory=Object.values(instance.exports).find(x=>x instanceof WebAssembly.Memory)
        ready(instance,compiled)
        return instance.exports
      }
    })
    const initMs=performance.now()-start
    const results=[],files={}
    for(const angle of [0,90]){
      const times=[]
      for(const rise of [0,1,2,3,4,0]){
        const before=performance.now()
        const model=build(k,angle,rise)
        times.push(performance.now()-before)
        if(times.length===1) for(const [part,mesh] of Object.entries(model)){
          const data=stl(mesh)
          if(inspect(data).genus!==(part==='body'?3:0)) throw Error('Топология STL')
          files[name+'-'+angle+'-'+part+'.stl']=data
        }
      }
      results.push({angle,first:times[0],median:times.slice(1).sort((a,b)=>a-b)[2],times,
        wasmMiB:memory?memory.buffer.byteLength/1048576:null})
    }
    postMessage({name,initMs,wasmBytes:bytes.byteLength,results,files})
  } catch(e){postMessage({error:String(e.stack||e)})}
}
