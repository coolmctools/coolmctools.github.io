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
    function dialog(action, values) {
      BarItems['coolmctools_' + action].click()
      if (!window.open_interface?.setFormValues) throw Error('Dialog missing: ' + action)
      window.open_interface.setFormValues(values)
      window.open_interface.confirm()
    }
    for (const tool of ['move_tool', 'resize_tool', 'rotate_tool', 'pivot_tool', 'vertex_snap_tool']) {
      dialog('tools', { tool, all: true })
      if (Toolbox.selected.id !== tool) throw Error(tool + ' failed: ' + Toolbox.selected.id)
    }
    Cube.all[0].from[0] = 4
    dialog('texture', {
      target: 'all',
      face: 'north',
      source: 'create',
      link: 'test:block/bricks',
      size: '32',
      color: '#e64d28',
      paint: true,
      full: true,
    })
    await new Promise((r) => setTimeout(r, 240))
    if (!Modes.paint || Toolbox.selected.id !== 'brush_tool') throw Error('Paint mode missing')
    const tex = Cube.all[0].faces.north.getTexture()
    if (!tex || tex.canvas.width !== 32) throw Error('New texture missing')
    const ctx = tex.canvas.getContext('2d')
    ctx.fillStyle = '#4cfa82'
    ctx.fillRect(0, 0, 1, 1)
    tex.updateSource(tex.canvas.toDataURL())
    await new Promise((r) => setTimeout(r, 150))
    BarItems.coolmctools_export.click()
    const bundle = JSON.parse(out)
    if (!bundle.textures?.['test:block/bricks'])
      throw Error('Missing PNG: ' + JSON.stringify(bundle.model.textures))
    Project.saved = true
    Blockbench.import = (_, done) =>
      done([{ name: 'roundtrip.cmtmodel', path: 'roundtrip.cmtmodel', content: JSON.stringify(bundle) }])
    BarItems.coolmctools_import.click()
    await new Promise((r) => setTimeout(r, 240))
    const imported = Cube.all[0].faces.north.getTexture()
    if (imported?.javaTextureLink() !== 'test:block/bricks')
      throw Error('Link was ' + imported?.javaTextureLink())
    const px = imported.canvas.getContext('2d').getImageData(0, 0, 2, 1).data
    if (px[1] !== 250 || px[4] !== 230) throw Error('Pixels did not roundtrip: ' + Array.from(px))
    const project = Codecs.project.compile({ raw: true, compressed: false, bitmaps: true })
    BarItems.coolmctools_json.click()
    const java = JSON.parse(out)
    Cube.all[0].select()
    const original = imported.getDataURL()
    Blockbench.import = (_, done) => done([{ name: 'paint.png', content: original }])
    dialog('texture', {
      target: 'selected',
      source: 'file',
      link: 'test:block/paint',
      face: 'all',
      paint: false,
      full: true,
    })
    await new Promise((r) => setTimeout(r, 225))
    for (const face of Object.values(Cube.all[0].faces)) {
      if (face.getTexture()?.javaTextureLink() !== 'test:block/paint')
        throw Error('PNG assignment failed: ' + face.getTexture()?.javaTextureLink())
    }
    dialog('texture', { target: 'all', source: imported.uuid, face: 'down', paint: false, full: false })
    if (Cube.all[0].faces.down.getTexture() !== imported) throw Error('Existing texture not applied')
    if (Cube.all[0].faces.north.getTexture() === imported) throw Error('Other face overwritten')
    Project.saved = true
    return { version: Blockbench.version, out: java, bundle, project }
  }, path.resolve('public/coolmctools.js'))
  assert.deepEqual(data.out.elements[0].from, [4, 2, 3])
  assert.deepEqual(data.out.elements[0].to, [10, 11, 12])
  const fs = await import('node:fs')
  fs.mkdirSync('.artifacts', { recursive: true })
  fs.writeFileSync('.artifacts/native.cmtmodel', JSON.stringify(data.bundle))
  fs.writeFileSync('.artifacts/native.bbmodel', JSON.stringify(data.project))
  if (process.env.IMPORT_WEB) {
    const bundle = JSON.parse(fs.readFileSync('.artifacts/web.cmtmodel', 'utf8'))
    const roundtrip = await page.evaluate(async (web) => {
      Blockbench.import = (_, done) =>
        done([{ name: 'web.cmtmodel', path: 'web.cmtmodel', content: JSON.stringify(web) }])
      BarItems.coolmctools_import.click()
      await new Promise((r) => setTimeout(r, 300))
      let result
      Blockbench.export = (opts) => (result = JSON.parse(opts.content))
      BarItems.coolmctools_export.click()
      Project.saved = true
      return result
    }, bundle)
    assert.equal(roundtrip.path, bundle.path)
    assert.deepEqual(roundtrip.model.elements, bundle.model.elements)
    assert.deepEqual(roundtrip.textures, bundle.textures)
    console.log('PASS browser to native plugin model, path and embedded PNG')
  }
  console.log('PASS Blockbench', data.version, 'native Java model round trip')
} finally {
  await app.close()
}
