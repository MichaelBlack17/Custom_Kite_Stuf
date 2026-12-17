import { checkMesh } from './diagnostics.ts'
import { strToU8, zipSync } from 'fflate'
import { inspect, stl } from '../../prototype/stl.mjs'
import type { Part } from './model.ts'
import type { Config } from './config.ts'
export function exportFiles(
  parts: Part[],
  colors: Config['colors'],
  format: 'stl' | '3mf',
) {
  if (!parts.some((p) => p.name === 'body')) throw Error('mesh')
  const files: Record<string, Uint8Array> = {}
  for (const p of parts) {
    checkMesh(p)
    const bytes = stl(p)
    try {
      inspect(bytes)
    } catch {
      throw Error('integrity:' + p.name)
    }
    files[p.name + '.stl'] = bytes
  }
  if (format === 'stl') return zipSync(files)
  const materials = Object.keys(colors) as Part['material'][]
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
 <model unit="millimeter" xml:lang="en-US" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02">
 <resources><basematerials id="1">${materials.map((k) => `<base name="${k}" displaycolor="${colors[k].toUpperCase()}"/>`).join('')}</basematerials>
 ${parts
   .map(({ name, vertices: v, triangles: t, material }, i) => {
     let vertices = '',
       faces = ''
     for (let j = 0; j < v.length; j += 3)
       vertices += `<vertex x="${v[j]}" y="${v[j + 1]}" z="${v[j + 2]}"/>`
     for (let j = 0; j < t.length; j += 3)
       faces += `<triangle v1="${t[j]}" v2="${t[j + 1]}" v3="${t[j + 2]}"/>`
     return `<object id="${i + 2}" type="model" name="${name}" pid="1" pindex="${materials.indexOf(material)}"><mesh><vertices>${vertices}</vertices><triangles>${faces}</triangles></mesh></object>`
   })
   .join('')}
 <object id="${parts.length + 2}" type="model" name="CKS"><components>${parts.map((_, i) => `<component objectid="${i + 2}"/>`).join('')}</components></object>
 </resources><build><item objectid="${parts.length + 2}"/></build></model>`
  return zipSync({
    '[Content_Types].xml': strToU8(
      '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/></Types>',
    ),
    '_rels/.rels': strToU8(
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Target="/3D/3dmodel.model" Id="rel0" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/></Relationships>',
    ),
    '3D/3dmodel.model': strToU8(xml),
  })
}
export function download(file: string, content: Uint8Array | string) {
  const a = document.createElement('a')
  a.download = file
  a.href = URL.createObjectURL(
    new Blob([typeof content === 'string' ? content : new Uint8Array(content)]),
  )
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 30000)
}
