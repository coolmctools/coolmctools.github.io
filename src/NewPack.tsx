import { useState, useRef } from 'react'
import { Box, FileCode2, Upload, Plus } from 'lucide-react'
import { type Pack, type Kind, blank, latest, readZip, valid } from './pack'
import { Btn } from './ui'
import { Versions } from './Settings'
import logo from '../e.png'

export const kindName = (kind: Kind) => (kind === 'data' ? 'Datapack' : 'Resource pack')

export function NewPack({ initial = 'resource', open }: { initial?: Kind; open: (pack: Pack) => void }) {
  const [kind, choose] = useState(initial)
  const [version, pin] = useState(latest)
  const [error, warn] = useState('')
  return (
    <form
      className="newPack"
      onSubmit={(e) => {
        e.preventDefault()
        const data = new FormData(e.currentTarget)
        const name = String(data.get('name')).trim(),
          ns = String(data.get('ns'))
        if (!name || !valid(ns)) return warn('Enter a valid name and namespace.')
        open(blank(kind, name, ns, version))
      }}
    >
      <div className="switch row">
        {(['resource', 'data'] as Kind[]).map((k) => (
          <Btn
            key={k}
            aria-pressed={k === kind}
            className={k === kind ? 'active' : ''}
            onClick={() => {
              choose(k)
              pin(latest)
              warn('')
            }}
          >
            {k === 'resource' ? <Box /> : <FileCode2 />}
            {kindName(k)}
          </Btn>
        ))}
      </div>
      <label>
        Pack name
        <input required autoFocus name="name" autoComplete="off" placeholder="Pack name" />
      </label>
      <label>
        Namespace
        <input
          required
          key={kind}
          name="ns"
          pattern="[a-z0-9_.\-]+"
          defaultValue={kind === 'resource' ? 'minecraft' : 'my_pack'}
        />
      </label>
      <label>
        Minecraft version
        <Versions value={version} kind={kind} select={pin} />
      </label>
      {error && <p className="error">{error}</p>}
      <button className="primary">
        <Plus />
        Create pack
      </button>
    </form>
  )
}

export function Start({ open }: { open: (pack: Pack) => void }) {
  const [error, warn] = useState(''),
    [busy, working] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  async function importZip(file?: File) {
    if (!file || busy) return
    warn('')
    working(true)
    try {
      if (!/\.zip$/i.test(file.name))
        throw Error('Choose a pack ZIP. To import individual files, create a pack first.')
      if (file.size > 96 * 1024 * 1024) throw Error('Select a ZIP below 96 MB.')
      open(await readZip(file))
    } catch (e) {
      warn(e instanceof Error ? e.message : 'Could not open this ZIP.')
    } finally {
      working(false)
    }
  }
  return (
    <main
      className="start"
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault()
        importZip(e.dataTransfer.files[0])
      }}
    >
      <section>
        <h1>
          <a href="/" title="CoolMCTools home">
            <img src={logo} alt="" />
            CoolMCTools
          </a>
        </h1>
        <fieldset disabled={busy}>
          <NewPack open={open} />
          <div className="or">or</div>
          <input
            hidden
            aria-label="Pack ZIP"
            type="file"
            accept=".zip"
            ref={input}
            onChange={(e) => {
              importZip(e.target.files?.[0])
              e.target.value = ''
            }}
          />
          <Btn className="outline" onClick={() => input.current?.click()}>
            <Upload />
            {busy ? 'Opening…' : 'Import pack ZIP'}
          </Btn>
        </fieldset>
        {error && <p className="error">{error}</p>}
      </section>
    </main>
  )
}
