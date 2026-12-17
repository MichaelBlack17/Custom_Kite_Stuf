import { ThreeMFLoader } from 'three/addons/loaders/3MFLoader.js'
import { Box3, Vector3 } from 'three'
export function check(data) {
  const scene = new ThreeMFLoader().parse(data)
  const colors = []
  scene.traverse((m) => {
    if (m.isMesh) colors.push(m.material.color.getHexString())
  })
  return {
    size: new Box3().setFromObject(scene).getSize(new Vector3()).toArray(),
    meshes: colors.length,
    palette: [...new Set(colors)].sort(),
  }
}
