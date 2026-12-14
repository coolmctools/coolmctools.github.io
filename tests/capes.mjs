import assert from 'node:assert/strict'
import { mkdirSync, readFileSync } from 'node:fs'
import { chromium } from 'playwright'
import { preview } from 'vite'
mkdirSync('.artifacts', { recursive: true })
const server = process.env.TEST_URL
  ? null
  : await preview({ preview: { port: 4221, host: '127.0.0.1' } })
const root = new URL('/', process.env.TEST_URL || server.resolvedUrls.local[0])
const browser = await chromium.launch({ channel: process.env.CHROME_CHANNEL || 'chrome' })
const page = await browser.newPage({ viewport: { width: 1366, height: 810 } })
const errors = []
page.on('pageerror', (e) => {
  console.log(e)
  errors.push(e.message)
})
page.setDefaultTimeout(5000)
const button = (name) => page.getByRole('button', { name, exact: true })
const click = (name) => button(name).click()
const shot = async (name) => {
  await page.evaluate(() => document.fonts.ready.then(() => true))
  await page.screenshot({ path: '.artifacts/cape-' + name + '.png' })
}
const size = async (w, h) =>
  page.waitForFunction(
    ([w, h]) => {
      const c = document.querySelector('.sheet canvas')
      return c?.width === w && c.height === h && c.clientWidth > 0
    },
    [w, h],
  )
const pixel = async (x, y) => {
  const canvas = page.locator('.sheet canvas')
  const r = await canvas.boundingBox()
  const [w, h] = await canvas.evaluate((c) => [c.width, c.height])
  await page.mouse.click(r.x + (r.width * (x + 0.5)) / w, r.y + (r.height * (y + 0.5)) / h)
}
const sample = async (face, x, y, color) =>
  page.waitForFunction(
    ([face, x, y, color]) => {
      const c = document.querySelector('.cloth .' + face + ' canvas')
      return Array.from(c.getContext('2d').getImageData(x, y, 1, 1).data).join() === color
    },
    [face, x, y, color],
  )
const getPNG = async (name) => {
  const download = page.waitForEvent('download')
  await click('Export PNG')
  const file = await download
  assert.equal(file.suggestedFilename(), name + '.png')
  return readFileSync(await file.path())
}
const decode = async (buffer, points) =>
  page.evaluate(
    async ([src, points]) => {
      const i = new Image()
      i.src = 'data:image/png;base64,' + src
      await i.decode()
      const c = document.createElement('canvas')
      c.width = i.width
      c.height = i.height
      const ctx = c.getContext('2d')
      ctx.drawImage(i, 0, 0)
      return [
        c.width,
        c.height,
        ...points.map(([x, y]) => Array.from(ctx.getImageData(x, y, 1, 1).data).join()),
      ]
    },
    [buffer.toString('base64'), points],
  )
const upload = async (name, buffer) =>
  page.locator('input[type=file]').setInputFiles({ name, buffer, mimeType: 'image/png' })
const png = async (w, h) =>
  Buffer.from(
    await page.evaluate(
      ([w, h]) => {
        const c = document.createElement('canvas')
        c.width = w
        c.height = h
        const ctx = c.getContext('2d')
        ctx.fillStyle = '#efa810'
        ctx.fillRect(0, 0, w, h)
        return c.toDataURL().split(',')[1]
      },
      [w, h],
    ),
    'base64',
  )
const red = '255,96,96,255',
  cyan = '87,236,245,255',
  empty = '0,0,0,0',
  gold = '239,168,16,255'
try {
  await page.goto(root.href)
  await page.getByRole('link', { name: 'Cape Editor' }).click()
  await page.waitForURL(new URL('/capes/', root).href)
  await size(10, 16)
  await shot('empty')
  await click('Fill (G)')
  await click('#ff6060')
  await pixel(5, 6)
  await sample('Outside', 0, 0, red)
  await sample('Inside', 0, 0, empty)
  await click('Pencil (B)')
  await click('#57ecf5')
  await pixel(0, 0)
  await sample('Outside', 0, 0, cyan)
  await click('Wrap outside onto lining and edges of this layer')
  await sample('Inside', 9, 0, cyan)
  await sample('Left', 0, 0, cyan)
  await sample('Top', 0, 0, cyan)
  await click('Undo (Ctrl+Z)')
  await sample('Inside', 9, 0, empty)
  await click('Redo (Ctrl+Y)')
  await sample('Inside', 9, 0, cyan)
  await click('Add layer')
  await click('Mirror horizontally')
  await pixel(3, 5)
  await sample('Outside', 6, 5, cyan)
  await click('Show mannequin')
  await shot('model')
  const view = await page.locator('.stage').boundingBox()
  const pose = () => page.locator('.turntable').evaluate((e) => e.style.transform)
  const start = await pose()
  await page.mouse.move(view.x + 50, view.y + 40)
  await page.mouse.down()
  await page.mouse.move(view.x + 150, view.y + 70, { steps: 6 })
  await page.mouse.up()
  assert.notEqual(await pose(), start)
  await click('Reset view')
  assert.equal(await pose(), start)
  await button('Hide layer').first().click()
  await sample('Outside', 6, 5, red)
  await click('Show layer')
  await sample('Outside', 6, 5, cyan)
  await click('Edit right')
  await size(1, 16)
  await click('Larger brush')
  await pixel(0, 9)
  await sample('Right', 0, 9, cyan)
  await click('Edit full texture')
  await size(64, 32)
  await shot('layout')
  const file = await getPNG('Untitled')
  assert.deepEqual(
    await decode(file, [
      [0, 0],
      [1, 1],
      [21, 1],
      [11, 10],
      [10, 10],
      [12, 10],
      [7, 6],
      [63, 31],
    ]),
    [64, 32, empty, cyan, cyan, cyan, red, red, cyan, empty],
  )
  console.log(
    'PASS six-face preview, rotation, isolated drawing, mirrored wrap, undo/redo, layers and PNG layout',
  )
  await page.getByText('Saved locally').waitFor()
  await page.reload()
  await size(10, 16)
  await sample('Outside', 6, 5, cyan)
  assert.equal(await page.locator('.layer').count(), 2)
  await click('New cape')
  await page.getByLabel('Cape name').fill('Large')
  await page.getByLabel('Texture size').selectOption('2')
  await click('Create cape')
  await size(20, 32)
  assert.deepEqual(await decode(await getPNG('Large'), [[1, 1]]), [128, 64, empty])
  await upload('import.png', file)
  await size(10, 16)
  await sample('Inside', 9, 0, cyan)
  await upload('outside.png', await png(20, 32))
  await size(20, 32)
  await sample('Inside', 19, 31, gold)
  await upload('texture.png', await png(64, 32))
  await size(10, 16)
  await pixel(2, 3)
  await sample('Outside', 2, 3, cyan)
  assert.deepEqual(
    await decode(await getPNG('texture'), [
      [3, 4],
      [63, 31],
    ]),
    [64, 32, cyan, gold],
  )
  await upload('invalid.png', await png(15, 15))
  await page.getByRole('dialog', { name: 'Import failed' }).waitFor()
  await click('Close dialog')
  await click('My capes')
  await click('Duplicate')
  await click('My capes')
  await click('Delete')
  await click('Delete permanently')
  await click('My capes')
  await page.locator('.capeList button').filter({ hasText: 'Untitled' }).click()
  await sample('Outside', 6, 5, cyan)
  console.log(
    'PASS saved drafts, high resolution, texture and face imports, unused pixels and invalid image handling',
  )
  for (const width of [1024, 820, 720, 390, 320]) {
    await page.setViewportSize({ width, height: width === 320 ? 640 : 800 })
    await shot(String(width))
    assert(await page.locator('header').evaluate((e) => e.scrollWidth <= e.clientWidth))
    if (width < 800) {
      await click('3D preview')
      await click('Edit inside')
      await page.getByLabel('Cape face').selectOption('Outside')
      await click('Toggle colors and layers')
      await page.locator('.palette').waitFor()
      await click('Toggle colors and layers')
    }
  }
  assert.deepEqual(errors, [])
  console.log('PASS desktop and mobile Cape Editor navigation', root.href)
} finally {
  await browser.close()
  await server?.close()
}
