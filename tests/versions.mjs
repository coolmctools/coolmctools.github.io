import assert from 'node:assert/strict'
import { createServer } from 'vite'
import { unzipSync, strFromU8 } from 'fflate'
const server = await createServer({
  optimizeDeps: { noDiscovery: true, include: [] },
  server: { middlewareMode: true, hmr: false },
  appType: 'custom',
})
try {
  const { catalog, blank, archive, metadata, format, check, credit } =
    await server.ssrLoadModule('/src/pack.ts')
  for (const kind of ['resource', 'data']) {
    const selector = kind === 'resource' ? 1 : 3
    const targets = catalog.filter((row) => row[selector] > 0)
    const releases = targets.filter((row) => row[5])
    assert.equal(new Set(targets.map((row) => row[0])).size, targets.length)
    assert.equal(releases.at(-1)[0], kind === 'resource' ? '1.6.1' : '1.13')
    for (const v of targets) {
      const pack = blank(kind, 'Test', 'test', v[0])
      const exported = unzipSync(archive(pack))
      assert.deepEqual(
        Object.keys(exported).filter((k) => !k.endsWith('/')),
        ['pack.mcmeta'],
      )
      const result = JSON.parse(strFromU8(exported['pack.mcmeta']))
      assert.equal(result.credit, credit)
      assert.deepEqual(check(pack), [])
      if (v[selector] < (kind === 'resource' ? 65 : 82)) {
        assert.equal(result.pack.pack_format, v[selector])
        assert.equal(result.pack.min_format, undefined)
      } else {
        assert.deepEqual(result.pack.min_format, v.slice(selector, selector + 2))
        assert.deepEqual(result.pack.max_format, result.pack.min_format)
        assert.equal(result.pack.supported_formats, undefined)
      }
    }
    console.log('PASS', kind, targets.length, 'versions including', releases.length, 'releases')
  }
  assert.deepEqual(format('resource', '1.8.9'), [1, 0])
  assert.deepEqual(format('data', '1.20.5'), [41, 0])
  assert.deepEqual(format('resource', '1.21.1'), [34, 0])
  assert.deepEqual(format('data', '1.21.11'), [94, 1])
  const p = blank('data', 'Test', 'test', '1.21.11')
  p.range = true
  p.min = '1.21.1'
  assert.deepEqual(metadata(p).pack.supported_formats, [48, 94])
  p.min = '26.1'
  assert(check(p).length > 0)
} finally {
  await server.close()
}
