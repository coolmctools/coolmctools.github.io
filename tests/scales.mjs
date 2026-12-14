import { mkdirSync } from 'node:fs'
mkdirSync('.artifacts', { recursive: true })
import { chromium } from 'playwright'
import { preview } from 'vite'
const server = process.env.TEST_URL
  ? null
  : await preview({ preview: { port: 4211, host: '127.0.0.1' } })
const url = process.env.TEST_URL || server.resolvedUrls.local[0]
const b = await chromium.launch({ channel: process.env.CHROME_CHANNEL || 'chrome' })
let failed = false
try {
  for (const [width, height, deviceScaleFactor] of [
    [390, 844, 1],
    [320, 640, 2],
    [768, 900, 1.25],
    [1280, 800, 1.5],
    [1440, 900, 2],
    [1000, 660, 1],
    [1200, 720, 1.25],
    [1280, 720, 0.9],
  ]) {
    const p = await b.newPage({ viewport: { width, height }, deviceScaleFactor })
    await p.goto(new URL('/', url).href)
    await p.waitForSelector('h1')
    const audit = async (label) => {
      const result = await p.evaluate(async () => {
        await document.fonts.ready
        const issues = []
        for (const e of document.querySelectorAll(
          'h1,header,main,button,label,footer,.newPack,.switch,.toolbar,.model,.fields,.preview,.settingsGrid,.tabheader,small,strong,.start section,select,.home a,.home p',
        )) {
          if (!e.clientWidth || !e.clientHeight) continue
          const style = getComputedStyle(e)
          if (
            style.fontFamily.startsWith('Mojangles') &&
            Math.abs(
              (parseFloat(style.fontSize) * devicePixelRatio) / 10 -
                Math.round((parseFloat(style.fontSize) * devicePixelRatio) / 10),
            ) > 0.001
          )
            issues.push('font ' + style.fontSize)
          if (e.scrollWidth > e.clientWidth + 2 && style.overflowX !== 'auto')
            issues.push([
              e.tagName,
              e.className,
              e.innerText?.slice(0, 30),
              e.scrollWidth,
              e.clientWidth,
            ])
        }
        return issues
      })
      if (result.length) failed = true
      if (result.length)
        console.log(width, deviceScaleFactor, label, JSON.stringify(result).slice(0, 450))
    }
    await audit('home')
    if (width === 320 || width === 390)
      await p.screenshot({ path: '.artifacts/home-' + width + '.png', scale: 'css' })
    await p.getByRole('link', { name: 'Pack Editor' }).click()
    await p.waitForURL(new URL('/packs/', url).href)
    await p.getByPlaceholder('Pack name').waitFor()
    await audit('start')
    await p.getByPlaceholder('Pack name').fill('Smooth text')
    await p.getByRole('button', { name: 'Create pack', exact: true }).click()
    await p.locator('.preview').waitFor()
    await audit('settings')
    if ([390, 1280, 1000].includes(width))
      await p.screenshot({
        path: '.artifacts/scale-' + width + '-' + deviceScaleFactor + '.png',
        scale: 'css',
      })
    await p.getByTitle('Create file', { exact: true }).click()
    await p.getByLabel('Template').selectOption('Model')
    await p.getByRole('button', { name: 'Create', exact: true }).click()
    await p.getByRole('button', { name: 'Cube', exact: true }).click()
    await audit('model')
    if (width === 390) await p.screenshot({ path: '.artifacts/m-model.png' })
    await p.getByTitle('Create file', { exact: true }).click()
    await p.getByRole('button', { name: 'Create', exact: true }).click()
    await p.locator('.sheet canvas').waitFor()
    await audit('texture')
    await p.close()
  }
  if (failed) throw Error('Display-scale check failed')
  console.log('PASS Mojangles grid and text overflow at eight viewport and device scale combinations')
} finally {
  await b.close()
  await server?.close()
}
