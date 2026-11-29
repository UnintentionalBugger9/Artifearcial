import { readdir, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const scenesRoot = path.join(root, 'public', 'scenes')
const output = path.join(root, 'src', 'components', 'battle', 'sceneAssets.generated.js')
const scenes = {}

for (let number = 1; number <= 6; number += 1) {
  const name = `scene${number}`
  const folder = path.join(scenesRoot, name)
  let entries = []
  try {
    entries = await readdir(folder, { withFileTypes: true })
  } catch {
    scenes[name] = []
    continue
  }

  scenes[name] = entries
    .filter((entry) => entry.isFile() && /\.(png|jpe?g|webp)$/i.test(entry.name) && !/\bbg\./i.test(entry.name))
    .sort((left, right) => left.name.localeCompare(right.name))
    .map((entry) => ({
      name: entry.name.replace(/\.[^.]+$/, ''),
      url: `/scenes/${name}/${encodeURIComponent(entry.name)}`,
    }))
}

await writeFile(output, `export const SCENE_ASSETS = ${JSON.stringify(scenes, null, 2)}\n`)
