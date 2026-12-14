import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { readFileSync, mkdirSync } from 'node:fs'
import { unzipSync, strFromU8 } from 'fflate'
import { preview } from 'vite'
const live = process.env.TEST_URL
const server = live ? null : await preview({ preview: { port: 4198, host: '127.0.0.1' } })
const browser = await chromium.launch({
  channel: process.env.CHROME_CHANNEL || 'chrome',
  args: ['--enable-unsafe-swiftshader'],
})
const page = await browser.newPage({ viewport: { width: 1366, height: 810 }, acceptDownloads: true })
const errors = []
page.on('pageerror', (e) => {
  errors.push(e)
  console.error(e)
})
page.setDefaultTimeout(5500)
const home = new URL('/', live || server.resolvedUrls.local[0]).href
const url = new URL('/packs/', home).href
const enter = async () => {
  await page.getByRole('link', { name: 'Pack Editor' }).click()
  await page.waitForURL(url)
}
const btn = (name) => page.getByRole('button', { name, exact: true }).first()
const click = (name) => btn(name).click()
const shot = async (name) => {
  await page.waitForTimeout(320)
  await page.screenshot({ path: '.artifacts/' + name + '.png' })
}
const text = (z, path) => strFromU8(z[path])
const read = (z, path) => JSON.parse(text(z, path))
const credit = 'made with CoolMCTools (coolmctools.github.io)'
const download = async (name) => {
  const event = page.waitForEvent('download')
  await click(name)
  return readFileSync(await (await event).path())
}
async function zip() {
  await click('Export pack')
  const packed = await download('Download ZIP'),
    files = unzipSync(packed)
  const meta = read(files, 'pack.mcmeta')
  assert.equal(meta.credit, credit)
  return { packed, files, meta }
}
async function upload(name, buffer, mimeType) {
  await click('Import')
  await page.locator('input[type=file]').setInputFiles({ name, buffer, mimeType })
}
const pixel = () =>
  page
    .locator('.sheet canvas')
    .evaluate((e) => Array.from(e.getContext('2d').getImageData(0, 0, 1, 1).data))
const saved = () => page.getByText('Saved locally').waitFor()
async function checkLogo(selector, filename) {
  const src = await page.locator(selector).evaluate(async (img) => {
    await img.decode()
    if (Math.abs(img.width - (img.height * img.naturalWidth) / img.naturalHeight) > 1)
      throw Error('Logo proportions changed')
    return img.currentSrc
  })
  assert((await (await page.request.get(src)).body()).equals(readFileSync(filename)), selector)
  return src
}
mkdirSync('.artifacts', { recursive: true })
try {
  await page.goto(home)
  await page.evaluate(() => document.fonts.ready.then(() => true))
  assert.equal(await page.locator('nav a').count(), 1)
  await checkLogo('.homeLogo', 'e2.png')
  const packsIcon = await checkLogo('a[href="/packs/"] img', '8218418492.png')
  const icon = () => page.locator('link[rel=icon]').evaluate((link) => link.href)
  const smallLogo = await icon()
  await shot('home')
  await enter()
  await page.getByRole('heading', { name: 'CoolMCTools' }).waitFor()
  assert.equal(await icon(), packsIcon)
  assert.equal(await checkLogo('.start h1 img', 'e.png'), smallLogo)
  await page.getByRole('link', { name: 'CoolMCTools' }).click()
  await page.waitForURL(home)
  await enter()
  await page.evaluate(() => document.fonts.ready.then(() => true))
  assert(await page.evaluate(() => document.fonts.check('16px Mojangles')))
  assert.equal(await page.locator('.treeRow').count(), 0)
  await shot('start')
  await page.getByPlaceholder('Pack name').fill('Test resource')
  await click('Create pack')
  await saved()
  assert.equal(await checkLogo('.brand img', 'e.png'), smallLogo)
  console.log('PASS Pack Editor icon, site logos, proportions and both favicons')
  await page.getByRole('link', { name: 'CoolMCTools home' }).click()
  await page.waitForURL(home)
  await enter()
  await page.getByText('Test resource', { exact: true }).first().waitFor()
  console.log('PASS homepage, /packs/ and returning to a saved pack')
  const empty = await zip()
  assert.deepEqual(Object.keys(empty.files), ['pack.mcmeta'])
  assert.equal(empty.meta.pack.description, '')
  assert.equal(await page.locator('.tree .thumb').count(), 0)
  console.log('PASS empty start, no sample files and Mojangles')
  await click('New file')
  await page.getByLabel('Canvas size').selectOption('32')
  await page.getByLabel('Path in pack').fill('assets/minecraft/textures/block/paint.png')
  await click('Create')
  await page.waitForFunction(() => document.querySelector('.sheet canvas')?.width === 32)
  await shot('editor')
  await click('Add layer')
  await click('#ff6060')
  const rect = await page.locator('.sheet').boundingBox()
  await page.mouse.click(rect.x + 4, rect.y + 4)
  assert.deepEqual(await pixel(), [255, 96, 96, 255])
  await click('Undo (Ctrl+Z)')
  await page.waitForFunction(
    () =>
      document.querySelector('.sheet canvas').getContext('2d').getImageData(0, 0, 1, 1).data[3] === 0,
  )
  await click('Redo (Ctrl+Y)')
  await page.waitForFunction(
    () =>
      document.querySelector('.sheet canvas').getContext('2d').getImageData(0, 0, 1, 1).data[3] === 255,
  )
  await saved()
  await page.reload()
  await page.waitForFunction(() => document.querySelector('.sheet canvas')?.width === 32)
  assert.deepEqual(await pixel(), [255, 96, 96, 255])
  console.log('PASS layers, drawing, undo/redo, persisted pixels')
  const model = 'assets/minecraft/models/block/new_model.json'
  await click('New file')
  await page.getByLabel('Template').selectOption('Model')
  await click('Create')
  await click('Cube')
  await page.locator('.scene canvas').waitFor()
  await shot('model')
  const view = await page.locator('.scene').boundingBox()
  const cx = view.x + view.width / 2,
    cy = view.y + view.height / 2
  await page.mouse.move(cx, cy - 56)
  await page.mouse.down()
  await page.mouse.move(cx, cy - 105, { steps: 10 })
  await page.mouse.up()
  await page.waitForFunction(() => Number(document.querySelector('[aria-label="from y"]').value) > 0)
  await click('Undo model edit')
  await click('Cube')
  await page.getByLabel('from x').fill('2')
  await page.getByLabel('Rotation angle').selectOption('22.5')
  await page.getByLabel('Face', { exact: true }).selectOption('north')
  await page.getByLabel('Assign texture').selectOption('minecraft:block/paint')
  await click('Blockbench')
  const plugin = await downloadLink()
  assert(plugin.includes("Plugin.register('coolmctools'"))
  await click('Close dialog')
  const r = await zip()
  const obj = read(r.files, model),
    element = obj.elements[1]
  assert.equal(element.from[0], 2)
  assert.equal(element.rotation.angle, 22.5)
  assert.equal(obj.textures[element.faces.north.texture.slice(1)], 'minecraft:block/paint')
  assert.deepEqual(r.meta.pack.min_format, [104, 0])
  assert(!('pack_format' in r.meta.pack))
  const image = r.files['assets/minecraft/textures/block/paint.png']
  assert.equal(image[19], 32)
  console.log('PASS WebGL, cube edits, plugin download, resource ZIP')
  await upload('sample.png', Buffer.from(image), 'image/png')
  await click('Import file')
  await page.waitForFunction(() => document.querySelector('.sheet canvas')?.width === 32)
  assert.deepEqual(await pixel(), [255, 96, 96, 255])
  await click('New file')
  await page.getByLabel('Canvas size').selectOption('64')
  await click('Create')
  await page.waitForFunction(() => document.querySelector('.sheet canvas')?.width === 64)
  await click('Pack settings')
  await click('Version range')
  await page.getByLabel('Minimum version').selectOption('1.20.4')
  await shot('settings')
  const cross = await zip()
  assert.deepEqual(cross.meta.pack.supported_formats, [22, 104])
  assert.equal(cross.meta.pack.pack_format, 22)
  assert.deepEqual(cross.meta.pack.max_format, [104, 0])
  await click('Automatic')
  await page.getByLabel('Minecraft version').selectOption('1.6.1')
  const legacy = await zip()
  assert.equal(legacy.meta.pack.pack_format, 1)
  assert('assets/minecraft/textures/blocks/paint.png' in legacy.files)
  console.log('PASS image import, new texture, version range and legacy paths')
  await click('Datapack')
  await page.getByPlaceholder('Pack name').fill('Test data')
  await click('Create pack')
  const freshData = await zip()
  assert.deepEqual(
    Object.keys(freshData.files).filter((k) => !k.endsWith('/')),
    ['pack.mcmeta'],
  )
  await click('New file')
  await click('Create')
  const editor = page.locator('.cm-content')
  await editor.waitFor()
  assert.equal((await editor.innerText()).trim(), '')
  await shot('code')
  await editor.click()
  await page.keyboard.press('Control+End')
  await page.keyboard.insertText('\nsay Verified')
  await click('Pack settings')
  await page.getByLabel('Minecraft version').selectOption('1.13')
  const d = await zip()
  assert.equal(d.meta.pack.pack_format, 4)
  assert(text(d.files, 'data/my_pack/functions/new_function.mcfunction').includes('say Verified'))
  assert.equal(Object.keys(d.files).length, 2)
  await upload('Roundtrip.zip', d.packed, 'application/zip')

  await page.locator('input[value=Roundtrip]').waitFor()
  const again = await zip()
  assert.deepEqual(again.files, d.files)
  console.log('PASS empty datapack, edits, legacy paths and ZIP roundtrip')
  await click('Switch or create pack')
  await click('New pack')
  await page.getByPlaceholder('Pack name').fill('Test pack')
  await click('Create pack')
  await page.locator('.settings').waitFor()
  await click('New file')
  await page.getByLabel('Template').selectOption('Recipe')
  await page.getByLabel('Ingredient ID').fill('minecraft:oak_planks')
  await page.getByLabel('Result ID').fill('minecraft:stick')
  await page.getByLabel('Count', { exact: true }).fill('2')
  await click('Create')
  await click('Format JSON')
  const modern = await zip()
  assert('data/my_pack/recipe/new_recipe.json' in modern.files)
  assert.deepEqual(modern.meta.pack.min_format, [129, 0])
  await page.setViewportSize({ width: 390, height: 844 })
  await click('Toggle explorer')
  await shot('phone')
  await click('Pack settings')
  await shot('phoneSettings')
  const clean = await browser.newPage({ viewport: { width: 375, height: 780 } })
  await clean.goto(url)
  await clean
    .locator('input[type=file]')
    .setInputFiles({ name: 'Imported.zip', buffer: freshData.packed, mimeType: 'application/zip' })
  await clean.locator('input[value=Imported]').waitFor()
  assert.equal(await clean.locator('.modes .current').innerText(), 'Datapack')
  await clean.getByTitle('Switch or create pack').click()
  await clean.getByTitle('Delete Imported').click()
  await clean.getByText('Delete permanently').click()
  await clean.locator('h1').waitFor()
  await clean.reload()
  await clean.locator('h1').waitFor()
  assert.equal(errors.length, 0)
  console.log('PASS new pack, modern recipe, mobile explorer and settings', url)
} catch (e) {
  await shot('fail')
  throw e
} finally {
  await browser.close()
  await server?.close()
}
async function downloadLink() {
  const event = page.waitForEvent('download')
  await page.getByText('Download plugin').click()
  return readFileSync(await (await event).path(), 'utf8')
}
