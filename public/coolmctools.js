// Install via Plugins > Load Plugin from File in Blockbench.
;(() => {
  const actions = []
  const paths = new WeakMap()
  const directions = ['up', 'down', 'north', 'south', 'east', 'west']
  const isJava = () => Format.id === 'java_block'
  const message = (text) => Blockbench.showQuickMessage(text, 3000)
  const resource = (s) => (s.includes(':') ? s : 'minecraft:' + s)
  const valid = (s) =>
    /^[a-z0-9_.-]+:[a-z0-9_./-]+$/.test(s) &&
    s.split(/[/:]/).every((part) => part && part !== '.' && part !== '..')
  function nameTexture(tex, link) {
    const [namespace, path] = resource(link).split(':')
    tex.namespace = namespace
    tex.folder = path.includes('/') ? path.slice(0, path.lastIndexOf('/')) : ''
    tex.name = path.split('/').pop() + '.png'
  }
  function resolve(model, key) {
    for (let i = 0; i < 24; i++) {
      const entry = model.textures?.[key],
        ref = typeof entry === 'string' ? entry : entry?.sprite
      if (!ref) return null
      if (!ref.startsWith('#')) return resource(ref)
      key = ref.slice(1)
    }
    return null
  }
  function importModel() {
    Blockbench.import(
      { type: 'CoolMCTools or Java model', extensions: ['cmtmodel', 'json'], multiple: false },
      (files) => {
        const file = files[0]
        if (!file) return
        try {
          const data = JSON.parse(file.content),
            bundle = data.coolmctools === 1
          const model = bundle ? data.model : data
          if (!model?.parent && !Array.isArray(model?.elements))
            throw Error('Choose a Java model or .cmtmodel file.')
          if (!bundle) {
            Codecs.java_block.load(model, file)
            return
          }
          // Embedded PNGs stay in memory. Avoid treating the bundle as an editable JSON path.
          const original = JSON.parse(JSON.stringify(model))
          for (const [key, entry] of Object.entries(model.textures || {})) {
            const link = resolve(original, key)
            if (!link || !valid(link)) throw Error('Invalid texture reference.')
            const image = data.textures?.[link]
            if (image) {
              if (!/^data:image\/png;base64,iVBORw0KGgo/.test(image)) throw Error('Invalid texture PNG.')
              if (typeof entry === 'object') entry.sprite = image
              else model.textures[key] = image
            }
          }
          Codecs.java_block.load(
            model,
            { name: file.name, path: '', no_file: true },
            { resolve_parent: false },
          )
          Project.name = file.name.replace(/\.cmtmodel$/i, '')
          paths.set(Project, data.path)
          for (const texture of Texture.all) {
            const link = resolve(original, texture.id)
            if (link) nameTexture(texture, link)
          }
          message('Model loaded. Use Tools → CoolMCTools to transform or texture cubes.')
        } catch (error) {
          message(error.message)
        }
      },
    )
  }
  function exportModel(bundle) {
    const model = Codecs.java_block.compile({ raw: true })
    const name = Project.name || 'model'
    if (!bundle) {
      Blockbench.export({
        type: 'Java model',
        extensions: ['json'],
        name,
        content: JSON.stringify(model, null, 2),
      })
      return
    }
    const textures = {}
    for (const tex of Texture.all) {
      if (!Object.hasOwn(model.textures || {}, tex.id) && !tex.particle) continue
      const key = tex.id in model.textures ? tex.id : 'particle'
      const link = resolve(model, key)
      if (!link || !valid(link)) return message('Use lowercase Minecraft texture names and folders.')
      if (tex.error) continue
      if (!tex.canvas?.width || !tex.canvas.height)
        return message('Wait for textures to finish loading.')
      const png = tex.canvas.toDataURL('image/png')
      if (textures[link] && textures[link] !== png)
        return message('Two textures share the same resource path. Rename one first.')
      textures[link] = png
    }
    const content = JSON.stringify({ coolmctools: 1, path: paths.get(Project), model, textures })
    Blockbench.export({ type: 'CoolMCTools model with PNGs', extensions: ['cmtmodel'], name, content })
  }
  function cubeTools() {
    const tools = {
      move_tool: 'Move',
      resize_tool: 'Resize',
      rotate_tool: 'Rotate',
      pivot_tool: 'Pivot',
      vertex_snap_tool: 'Vertex snap',
    }
    new Dialog({
      id: 'cmt_tools',
      title: 'CoolMCTools · Cube tools',
      form: {
        tool: { type: 'select', label: 'Tool', options: tools, value: 'move_tool' },
        all: { type: 'checkbox', label: 'Select all cubes', value: !Cube.selected.length },
      },
      onConfirm(result) {
        Modes.options.edit.select()
        if (result.all) {
          Cube.all.forEach((c) => {
            if (!c.selected) c.select({ ctrlKey: true, ctrlOrCmd: true })
          })
          updateSelection()
        }
        BarItems[result.tool].select()
      },
    }).show()
  }
  function textureDialog() {
    if (!Cube.all.length) return message('Add a cube first.')
    const options = { create: 'New texture', file: 'Import PNG' }
    for (const t of Texture.all) if (!t.error) options[t.uuid] = t.javaTextureLink()
    new Dialog({
      id: 'cmt_texture',
      title: 'CoolMCTools · Texture cubes',
      form: {
        target: {
          type: 'select',
          label: 'Cubes',
          options: { selected: 'Selection', all: 'All cubes' },
          value: Cube.selected.length ? 'selected' : 'all',
        },
        face: {
          type: 'select',
          label: 'Faces',
          options: { all: 'All faces', ...Object.fromEntries(directions.map((f) => [f, f])) },
          value: 'all',
        },
        source: {
          type: 'select',
          label: 'Texture',
          options,
          value: Texture.selected && !Texture.selected.error ? Texture.selected.uuid : 'create',
        },
        link: {
          type: 'text',
          label: 'Resource ID',
          value: 'minecraft:block/texture',
          condition: (r) => ['create', 'file'].includes(r.source),
        },
        size: {
          type: 'select',
          label: 'Resolution',
          value: '16',
          options: { 16: '16 × 16', 32: '32 × 32', 64: '64 × 64', 128: '128 × 128', 256: '256 × 256' },
          condition: (r) => r.source === 'create',
        },
        color: {
          type: 'text',
          label: 'Base color',
          value: '#ffffff',
          condition: (r) => r.source === 'create',
        },
        full: { type: 'checkbox', label: 'Fit entire texture to face', value: true },
        paint: { type: 'checkbox', label: 'Open Paint with brush', value: true },
      },
      onConfirm(result) {
        const cubes = [...(result.target === 'all' ? Cube.all : Cube.selected)]
        if (!cubes.length) return message('Select one or more cubes.')
        const source = result.source,
          link = resource(result.link || '')
        const adding = source === 'create' || source === 'file'
        if (adding && (!valid(link) || link.endsWith('.png')))
          return message('Enter a lowercase texture ID without .png.')
        if (adding && Texture.all.some((t) => !t.error && resource(t.javaTextureLink()) === link))
          return message('That ID exists. Choose the existing texture or use a different ID.')
        const project = Project
        function apply(png) {
          if (Project !== project) return
          let tex = Texture.all.find((t) => t.uuid === source)
          if (!adding && !tex) return message('Choose a texture.')
          const textures = []
          Undo.initEdit({ elements: cubes, textures })
          if (adding) {
            tex = new Texture()
            nameTexture(tex, link)
            tex.fromDataURL(png).add(false)
            textures.push(tex)
          }
          for (const cube of cubes) {
            for (const side of result.face === 'all' ? directions : [result.face]) {
              const face = cube.faces[side]
              face.texture = tex.uuid
              face.enabled = true
              if (result.full) {
                face.uv = [0, 0, 16, 16]
                face.rotation = 0
              }
            }
            cube.autouv = 0
          }
          Canvas.updateView({ elements: cubes, element_aspects: { faces: true, uv: true } })
          Undo.finishEdit('Texture cubes', { elements: cubes, textures })
          tex.select()
          if (result.paint) {
            Modes.options.paint.select()
            BarItems.brush_tool.select()
          }
        }
        if (source === 'create') {
          if (!/^#[0-9a-f]{6}$/i.test(result.color)) return message('Use a six-digit hex color.')
          const canvas = document.createElement('canvas')
          canvas.width = canvas.height = Number(result.size)
          const ctx = canvas.getContext('2d')
          ctx.fillStyle = result.color
          ctx.fillRect(0, 0, canvas.width, canvas.height)
          apply(canvas.toDataURL())
        } else if (source === 'file') {
          Blockbench.import(
            { type: 'PNG texture', extensions: ['png'], readtype: 'image', multiple: false },
            (files) => {
              if (!files[0]) return
              const image = new Image()
              image.onload = () => {
                const canvas = document.createElement('canvas')
                canvas.width = image.width
                canvas.height = image.height
                canvas.getContext('2d').drawImage(image, 0, 0)
                apply(canvas.toDataURL())
              }
              image.onerror = () => message('Unable to read this PNG.')
              image.src = files[0].content
            },
          )
        } else apply()
      },
    }).show()
  }
  Plugin.register('coolmctools', {
    title: 'CoolMCTools',
    author: 'CoolMCTools',
    icon: 'view_in_ar',
    description: 'Transform and texture Java cubes, then exchange models and PNGs with CoolMCTools.',
    version: '1.1.0',
    min_version: '5.0.0',
    variant: 'both',
    onload() {
      function add(id, name, icon, click, condition, menu = 'file') {
        const action = new Action('coolmctools_' + id, { name, icon, click, condition })
        actions.push(action)
        MenuBar.addAction(action, menu)
      }
      add('import', 'Import from CoolMCTools', 'file_upload', importModel)
      add(
        'export',
        'Export to CoolMCTools with textures',
        'file_download',
        () => exportModel(true),
        isJava,
      )
      add('json', 'CoolMCTools: Export Java JSON', 'code', () => exportModel(false), isJava)
      add('tools', 'CoolMCTools · Cube tools', 'open_with', cubeTools, isJava, 'tools')
      add('texture', 'CoolMCTools · Texture cubes', 'palette', textureDialog, isJava, 'tools')
    },
    onunload() {
      actions.splice(0).forEach((action) => action.delete())
    },
  })
})()
