// Install via Plugins > Load Plugin from File in Blockbench.
;(() => {
  const actions = []
  Plugin.register('coolmctools', {
    title: 'CoolMCTools',
    author: 'CoolMCTools',
    icon: 'view_in_ar',
    description: 'Exchange Java block and item model JSON with coolmctools.github.io.',
    version: '1.0.0',
    min_version: '4.10.0',
    variant: 'both',
    onload() {
      const add = (id, name, icon, click, condition) => {
        const action = new Action('coolmctools_' + id, { name, icon, click, condition })
        actions.push(action)
        MenuBar.addAction(action, 'file')
      }
      add('import', 'Import from CoolMCTools', 'file_upload', () => {
        Blockbench.import({ type: 'Java model', extensions: ['json'], multiple: false }, (files) => {
          if (!files.length) return
          const file = files[0]
          try {
            const model = JSON.parse(file.content)
            if (!model.parent && !Array.isArray(model.elements)) throw Error()
            Codecs.java_block.load(model, file)
          } catch {
            Blockbench.showQuickMessage('Choose a Java block or item model JSON.')
          }
        })
      })
      add(
        'export',
        'Export to CoolMCTools',
        'file_download',
        () => {
          const model = Codecs.java_block.compile({ raw: true })
          Blockbench.export({
            type: 'Java model',
            extensions: ['json'],
            name: Project.name || 'model',
            content: JSON.stringify(model, null, 2),
          })
        },
        () => Format.id === 'java_block',
      )
    },
    onunload() {
      actions.splice(0).forEach((action) => action.delete())
    },
  })
})()
