import { _electron as electron } from 'playwright'
import path from 'node:path'
import assert from 'node:assert/strict'
const profile = path.resolve('.artifacts/bb-' + Date.now())
const app = await electron.launch({
  executablePath:
    process.env.BLOCKBENCH || path.join(process.env.LOCALAPPDATA, 'Programs/Blockbench/Blockbench.exe'),
  args: ['--user-data-dir=' + profile, '--disable-extensions'],
  timeout: 15000,
})
try {
  const page = await app.firstWindow({ timeout: 12000 })
  await page.waitForFunction(
    () => window.Plugins && window.Codecs?.java_block && window.BarItems,
    null,
    { timeout: 10000 },
  )
  const dir = await app.evaluate(({ app }) => app.getPath('userData'))
  assert.equal(path.resolve(dir), profile)
  const data = await page.evaluate(async (file) => {
    const plugin = new Plugin()
    await plugin.loadFromFile({ path: file, name: 'coolmctools.js' })
    if (!BarItems.coolmctools_import) throw Error('Plugin did not load')
    // Substitute file dialogs only. Both Java codecs and actions run inside Blockbench.
    const model = {
      textures: { all: 'minecraft:block/stone' },
      elements: [
        { from: [1, 2, 3], to: [10, 11, 12], faces: { north: { texture: '#all', uv: [0, 0, 16, 16] } } },
      ],
    }
    let out
    Blockbench.import = (opts, done) =>
      done([{ path: 'example.json', no_file: true, content: JSON.stringify(model) }])
    Blockbench.export = (opts) => {
      out = opts.content
    }
    BarItems.coolmctools_import.click()
    if (!Cube.all[0]) throw Error('No cube after import')
    Cube.all[0].from[0] = 4
    BarItems.coolmctools_export.click()
    Project.saved = true
    return { version: Blockbench.version, out: JSON.parse(out) }
  }, path.resolve('public/coolmctools.js'))
  assert.deepEqual(data.out.elements[0].from, [4, 2, 3])
  assert.deepEqual(data.out.elements[0].to, [10, 11, 12])
  console.log('PASS Blockbench', data.version, 'native Java model round trip')
} finally {
  await app.close()
}
