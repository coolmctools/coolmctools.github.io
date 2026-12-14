import { chromium } from 'playwright'
import { preview } from 'vite'
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync } from 'node:fs'
import { unzipSync, strFromU8 } from 'fflate'
const server = process.env.TEST_URL
  ? null
  : await preview({ preview: { port: 4208, host: '127.0.0.1' } })
const browser = await chromium.launch({
  channel: process.env.CHROME_CHANNEL || 'chrome',
  args: ['--enable-unsafe-swiftshader'],
})
try {
  const page = await browser.newPage({ viewport: { width: 1366, height: 810 } })
  const errors = []
  page.on('console', (m) => {
    if (['warning', 'error'].includes(m.type())) console.log(m.text().slice(0, 650))
  })
  page.on('pageerror', (e) => {
    console.log(e)
    errors.push(e)
  })
  page.setDefaultTimeout(5000)
  const click = (name) => page.getByRole('button', { name, exact: true }).first().click()
  const field = (name) => page.getByLabel(name, { exact: true })
  const download = async (label) => {
    const event = page.waitForEvent('download')
    await click(label)
    return readFileSync(await (await event).path())
  }
  const bundle = JSON.parse(readFileSync('.artifacts/native.cmtmodel', 'utf8'))
  const upload = async (name, buffer) => {
    await click('Import')
    await page.locator('input[type=file]').setInputFiles({ name, buffer, mimeType: 'application/json' })
    await click('Import file')
    await page.locator('.scene canvas').waitFor()
  }
  await page.goto(new URL('/packs/', process.env.TEST_URL || server.resolvedUrls.local[0]).href)
  await page.getByPlaceholder('Pack name').fill('Studio')
  await click('Create pack')
  await upload('native.cmtmodel', Buffer.from(JSON.stringify(bundle)))
  await click('Blockbench')
  const web = await download('Model with textures')
  writeFileSync('.artifacts/web.cmtmodel', web)
  assert.deepEqual(JSON.parse(web).textures, bundle.textures)
  await click('Close dialog')
  await field('Face').selectOption('north')
  await click('Edit pixels')
  await page.waitForFunction(() => document.querySelector('.sheet canvas')?.width === 32)
  assert.deepEqual(
    await page
      .locator('.sheet canvas')
      .evaluate((c) => Array.from(c.getContext('2d').getImageData(0, 0, 1, 1).data)),
    [76, 250, 130, 255],
  )
  await click('Open assets/minecraft/models/block/native.json')
  await field('Face').selectOption('north')
  await click('Flip U')
  await click('Rotate UV')
  await click('Export pack')
  const files = unzipSync(await download('Download ZIP'))
  const model = JSON.parse(strFromU8(files['assets/minecraft/models/block/native.json']))
  assert.deepEqual(model.elements[0].faces.north.uv, [16, 0, 0, 16])
  assert.equal(model.elements[0].faces.north.rotation, 90)
  assert.equal(
    Buffer.from(files['assets/test/textures/block/bricks.png']).toString('base64'),
    bundle.textures['test:block/bricks'].split(',')[1],
  )
  console.log('PASS plugin PNG → pixel editor → UV edit → pack, and exchange file')
  await upload('project.bbmodel', readFileSync('.artifacts/native.bbmodel'))
  const nativeProject = JSON.parse(await download('Download model JSON'))
  assert.equal(nativeProject.textures['0'], 'test:block/bricks')
  assert.deepEqual(nativeProject.elements[0].from, [4, 2, 3])
  assert.equal(nativeProject.elements[0].faces.north.texture, '#0')
  console.log('PASS native Blockbench project to Java JSON')
  const bb = {
    meta: { model_format: 'java_block' },
    resolution: { width: 32, height: 32 },
    textures: [{ name: 'marble.png', folder: 'block', source: bundle.textures['test:block/bricks'] }],
    elements: [
      {
        type: 'cube',
        from: [0, 0, 0],
        to: [16, 16, 16],
        origin: [8, 8, 8],
        faces: Object.fromEntries(
          ['east', 'west', 'up', 'down', 'north', 'south'].map((f) => [
            f,
            { texture: 0, uv: [0, 0, 32, 32] },
          ]),
        ),
      },
    ],
  }
  await upload('block.bbmodel', Buffer.from(JSON.stringify(bb)))
  await page.waitForTimeout(350)
  const view = await page.locator('.scene canvas').boundingBox()
  const cx = view.x + view.width / 2,
    cy = view.y + view.height / 2
  async function drag(x, y, dx, dy) {
    await page.mouse.move(cx + x, cy + y)
    await page.mouse.down()
    await page.mouse.move(cx + x + dx, cy + y + dy, { steps: 8 })
    await page.mouse.up()
    await page.waitForTimeout(200)
  }
  async function shot(name) {
    await page.screenshot({ path: '.artifacts/tool-' + name + '.png' })
  }
  await click('Resize (S)')
  await shot('resize')
  await drag(0, -48, 0, -24)
  assert(Number(await field('size y').inputValue()) > 16)
  await click('Undo model edit')
  await click('Pivot (P)')
  await drag(0, -48, 0, -34)
  assert(Number(await field('pivot y').inputValue()) > 8)
  await click('Undo model edit')
  await click('Rotate (R)')
  await shot('rotate')

  await drag(43, 0, 5, -55)
  const angle = await Promise.all(['x', 'y', 'z'].map((a) => field('degrees ' + a).inputValue()))
  await shot('after')
  assert(
    angle.some((n) => Number(n) !== 0),
    'rotation drag',
  )
  await click('Undo model edit')
  await field('degrees x').fill('30')
  await field('degrees z').fill('60')
  const multi = JSON.parse(await download('Download model JSON'))
  assert.equal(multi.elements[0].rotation.x, 30)
  assert.equal(multi.elements[0].rotation.z, 60)
  assert(!multi.elements[0].rotation.axis)
  await click('Undo model edit')
  await click('Undo model edit')
  await click('Snap (N)')
  await shot('snap')
  const from = Number(await field('from x').inputValue())
  await page.mouse.click(cx - 160, cy - 83)
  await page.mouse.click(cx + 37, cy + 178)
  await page.waitForTimeout(300)
  assert.notEqual(Number(await field('from x').inputValue()), from)
  assert.deepEqual(errors, [])
  console.log('PASS Blockbench project, resize, pivot, rotation, multi-axis JSON, vertex snap')
} finally {
  await browser.close()
  await server?.close()
}
