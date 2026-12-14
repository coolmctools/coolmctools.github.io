import { blank, latest, meta, json, type Asset, type Layer } from './pack'
export function canvas(w: number, h = w) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  return c
}
export function load(url: string) {
  const i = new Image()
  i.src = url
  return i.decode().then(() => i)
}
export function combine(cs: HTMLCanvasElement[], layers: Layer[]) {
  const c = canvas(cs[0].width, cs[0].height)
  cs.forEach((a, i) => {
    if (!layers[i].hidden) c.getContext('2d')!.drawImage(a, 0, 0)
  })
  return c
}
function gem(): Asset {
  const cs = [canvas(32), canvas(32), canvas(32)]
  function dot(layer: number, x: number, y: number, color: string) {
    const ctx = cs[layer].getContext('2d')!
    ctx.fillStyle = '#' + color
    ctx.fillRect(x, y, 1, 1)
  }
  function poly(color: string, points: number[], layer = 1) {
    const path = new Path2D()
    for (let i = 0; i < points.length; i += 2) path.lineTo(points[i], points[i + 1])
    const ctx = cs[layer].getContext('2d')!
    for (let y = 0; y < 32; y++)
      for (let x = 0; x < 32; x++) if (ctx.isPointInPath(path, x + 0.5, y + 0.5)) dot(layer, x, y, color)
  }
  poly('112541', [2, 12, 8, 5, 24, 5, 30, 12, 30, 14, 17, 28, 15, 28, 2, 14], 0)
  poly('0a546f', [3, 13, 9, 6, 23, 6, 29, 13, 16, 27], 0)
  poly('0c9cb2', [4, 12, 9, 6, 23, 6, 28, 12, 16, 26], 0)
  poly('7bf9ee', [4, 12, 9, 6, 14, 6, 10, 12])
  poly('dffff4', [4, 12, 9, 6, 11, 6, 6, 12])
  poly('45dcdb', [10, 12, 13, 6, 16, 6, 16, 12])
  poly('a3fff2', [10, 12, 16, 6, 22, 12])
  poly('35cecf', [16, 6, 22, 6, 23, 12, 22, 12])
  poly('65f8e5', [19, 6, 23, 6, 28, 12, 23, 12])
  poly('1bbac6', [22, 7, 28, 12, 23, 12])
  poly('23cdd1', [4, 13, 10, 13, 16, 26])
  poly('66f6e4', [4, 13, 7, 13, 12, 22])
  poly('1583a8', [6, 16, 12, 20, 16, 26])
  poly('12aebc', [11, 13, 21, 13, 16, 26])
  poly('45e9dc', [11, 13, 21, 13, 14, 20])
  poly('83fff1', [11, 13, 16, 13, 12, 16])
  poly('1379a3', [14, 20, 20, 16, 16, 26])
  poly('195179', [15, 23, 18, 21, 16, 26])
  poly('12608c', [22, 13, 29, 13, 16, 26])
  poly('0b87ab', [23, 13, 29, 13, 20, 22])
  poly('12b4c0', [23, 13, 27, 13, 21, 18])
  poly('037b8a', [6, 12, 27, 12, 26, 13, 4, 13])
  poly('c3fff2', [7, 11, 15, 11, 14, 12, 6, 12], 2)
  poly('f0fff8', [10, 6, 21, 6, 22, 7, 9, 7], 2)
  poly('eaffff', [11, 11, 15, 7, 18, 7, 14, 11], 2)
  poly('b8fff2', [16, 11, 18, 9, 19, 10, 18, 11], 2)
  for (const [cx, cy, r] of [
    [6, 10, 3],
    [26, 22, 2],
    [25, 3, 2],
    [6, 23, 1],
    [2, 6, 0],
    [29, 18, 0],
  ]) {
    for (let d = -r; d <= r; d++) {
      const color = Math.abs(d) === r ? '89ece8' : 'f4ffff'
      dot(2, cx, cy + d, color)
      dot(2, cx + d, cy, color)
    }
    if (r === 3) for (const x of [-1, 1]) for (const y of [-1, 1]) dot(2, cx + x, cy + y, 'ffffff')
  }
  const layers = cs.map((c, i) => ({ url: c.toDataURL(), name: ['Base', 'Facets', 'Highlights'][i] }))
  return { layers, url: combine(cs, layers).toDataURL() }
}
function tile(kind: string) {
  let seed = 77
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const c = canvas(16),
    ctx = c.getContext('2d')!
  const colors: Record<string, string[]> = {
    dirt: ['674431', '976648', '81513d', 'b47f55', '764831'],
    grass_block_top: ['579435', '80b544', '78b741', '92c65c', '6ba643'],
    stone: ['85868a', '75757a', '98989a', '808287', '6a6a72'],
    oak_planks: ['916039', 'b6804e', 'dbac6c', 'c29158', 'c28851'],
  }
  for (let y = 0; y < 16; y++)
    for (let x = 0; x < 16; x++) {
      const type = kind === 'grass_block_side' ? (y < 3 + rand() * 4 ? 'grass_block_top' : 'dirt') : kind
      ctx.fillStyle =
        '#' +
        (type === 'oak_planks' && (y % 4 === 3 || x === (Math.floor(y / 4) * 7) % 16)
          ? '61422b'
          : colors[type][Math.floor(rand() * 5)])
      ctx.fillRect(x, y, 1, 1)
    }
  return { url: c.toDataURL() }
}
function sprite(rows: string[], colors: string[]) {
  const c = canvas(16),
    ctx = c.getContext('2d')!
  rows.forEach((row, y) =>
    [...row].forEach((v, x) => {
      if (v !== '.') {
        ctx.fillStyle = '#' + colors[+v]
        ctx.fillRect(x, y, 1, 1)
      }
    }),
  )
  return { url: c.toDataURL() }
}
export function cube(texture: string) {
  return {
    from: [0, 0, 0],
    to: [16, 16, 16],
    faces: Object.fromEntries(
      ['up', 'down', 'east', 'west', 'north', 'south'].map((d) => [d, { uv: [0, 0, 16, 16], texture }]),
    ),
  }
}
export function starter() {
  const p = blank('resource', 'Verdant', 'minecraft', latest),
    a = 'assets/minecraft/',
    t = a + 'textures/',
    i = t + 'item/',
    b = t + 'block/'
  p.description = 'A touch of color for your world.'
  p.dirs = []
  for (const name of ['dirt', 'grass_block_side', 'grass_block_top', 'oak_planks', 'stone'])
    p.files[b + name + '.png'] = tile(name)
  p.files[i + 'apple.png'] = sprite(
    [
      '.........00',
      '........0100333',
      '........003343',
      '....000.00333',
      '...0666006660',
      '..065566666760',
      '.06556666667770',
      '.06566666667770',
      '.06666666667770',
      '.06666666677770',
      '..066666677770',
      '..076667777770',
      '...0777777770',
      '....07770770',
      '.....000.00',
    ],
    ['382032', '95603b', '', '44923a', '9be44e', 'ffe69a', 'fa4951', 'b92747'],
  )
  p.files[i + 'diamond.png'] = gem()
  p.files[i + 'gold_ingot.png'] = sprite(
    [
      '',
      '',
      '',
      '',
      '......00000000',
      '.....0111111220',
      '....01111222330',
      '...01122222330',
      '..01122222330',
      '.00000000030',
      '.0333333300',
      '.044444440',
      '..0000000',
    ],
    ['703c1e', 'fffbaa', 'ffd735', 'ed9926', 'c6721b'],
  )
  p.files[i + 'emerald.png'] = sprite(
    [
      '',
      '......0000',
      '....00111100',
      '...0112222330',
      '...0121441230',
      '...0124554230',
      '...0124554230',
      '...0124554230',
      '...0124554230',
      '...0124554230',
      '...0324444230',
      '...0332222330',
      '....00333300',
      '......0000',
    ],
    ['053e36', 'caffb7', '55ec75', '059b54', '008d51', '23c765'],
  )
  p.files[a + 'models/block/oak_planks.json'] = {
    text: json({
      textures: { all: 'minecraft:block/oak_planks', particle: '#all' },
      elements: [cube('#all')],
    }),
  }
  p.files['pack.png'] = tile('grass_block_side')
  p.active = i + 'diamond.png'
  p.tabs = [p.active, b + 'grass_block_side.png', meta]
  const d = blank('data', 'First Steps', 'first_steps', latest)
  d.description = 'A welcome message for your world.'
  d.files[d.active].text =
    '# Welcome to First Steps\n# Called by the minecraft:load tag\n\ntellraw @a {"text":"Welcome to the world!","color":"green"}\nfunction first_steps:hello\n'
  d.files['data/first_steps/function/hello.mcfunction'] = {
    text: '# Try /function first_steps:hello\nsay Hello from CoolMCTools!\n',
  }
  d.dirs = ['data/first_steps/recipe', 'data/first_steps/advancement', 'data/first_steps/loot_table']
  return [p, d]
}
