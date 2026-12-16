const run=document.querySelector('#run'),state=document.querySelector('#state')
const cards=document.querySelector('section'),save=document.querySelector('#save')
const urls=[]
function link(label,file,blob){
  const a=document.createElement('a')
  a.textContent=label
  a.download=file
  a.href=URL.createObjectURL(blob)
  urls.push(a.href)
  return a
}
function measure(name){
  const worker=new Worker(new URL('./worker.mjs',import.meta.url),{type:'module'})
  return new Promise((resolve,reject)=>{
    worker.onmessage=({data})=>data.error?reject(Error(data.error)):resolve(data)
    worker.onerror=e=>reject(Error(e.message))
    worker.postMessage(name)
  }).finally(()=>worker.terminate())
}
run.onclick=async()=>{
  run.disabled=true
  urls.splice(0).forEach(url=>URL.revokeObjectURL(url))
  cards.replaceChildren()
  save.replaceChildren()
  const report={browser:navigator.userAgent,results:[]}
  try {
    for(const [name,title] of [['manifold','Manifold'],['occt','OpenCascade.js']]){
      state.textContent='Измеряем '+title+'…'
      const {files,...r}=await measure(name)
      report.results.push(r)
      const card=document.createElement('article')
      card.innerHTML='<h2>'+title+'</h2><p>Запуск '+r.initMs.toFixed(0)+' мс · WASM '+(r.wasmBytes/1048576).toFixed(2)+' МиБ</p>'
      for(const row of r.results){
        const line=document.createElement('p')
        line.innerHTML='<strong>'+row.angle+'°</strong>　'+row.first.toFixed(1)+' → '+row.median.toFixed(1)+' мс · '+(row.wasmMiB??'—')+' МиБ'
        card.append(line)
        for(const [part,label] of [['body','Корпус'],['insert','Вставка']]){
          const file=name+'-'+row.angle+'-'+part+'.stl'
          card.append(link(label+' ↓',file,new Blob([files[file]],{type:'model/stl'})))
        }
      }
      cards.append(card)
    }
    save.append(link('Скачать замеры','cks-01.json',new Blob([JSON.stringify(report,null,2)],{type:'application/json'})))
    state.textContent='Готово'
    window.report=report
  } catch(e){state.textContent='Ошибка: '+e.message; window.failure=e.message}
  finally {run.disabled=false}
}
