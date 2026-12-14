import { useState } from 'react'
import {
  FilePlus2,
  FolderPlus,
  Search,
  ChevronDown,
  ChevronRight,
  Folder,
  FolderOpen,
  FileCode2,
  Box,
  Braces,
  Ellipsis,
  FileJson,
  File,
  Settings2,
  X,
} from 'lucide-react'
import { type Pack, meta, base } from './pack'
import { Btn } from './ui'
export function FileIcon({ p, path }: { p: Pack; path: string }) {
  const file = p.files[path]
  if (file?.url) return <img className="thumb" src={file.url} />
  if (path === meta) return <Braces className="gold" />
  if (path.includes('/models/')) return <Box className="lilac" />
  if (path.endsWith('.json')) return <FileJson className="gold" />
  if (path.endsWith('.mcfunction')) return <FileCode2 className="mint" />
  return <File />
}
type Node = { dirs: Map<string, Node>; files: string[] }
const node = (): Node => ({ dirs: new Map(), files: [] })
export function Tree({
  p,
  open,
  action,
}: {
  p: Pack
  open: (s: string) => void
  action: (name: string, path?: string) => void
}) {
  const [query, filter] = useState(''),
    [closed, fold] = useState<Set<string>>(new Set())
  const root = node(),
    prefix = p.kind === 'resource' ? 'assets/' + p.namespace + '/' : ''
  function add(full: string, dir = false) {
    if (!full.toLowerCase().includes(query.toLowerCase())) return
    const path = full.startsWith(prefix) ? full.slice(prefix.length) : full
    const parts = path.split('/')
    if (!dir) parts.pop()
    let n = root,
      trail = full.slice(0, full.length - path.length)
    for (const part of parts) {
      const key = trail + part
      if (!n.dirs.has(key)) n.dirs.set(key, node())
      n = n.dirs.get(key)!
      trail = key + '/'
    }
    if (!dir) n.files.push(full)
  }
  for (const path of [...p.dirs, ...Object.keys(p.files)]) add(path, p.dirs.includes(path))
  add(meta)
  function render(n: Node, depth = 0): React.ReactNode {
    return (
      <>
        {[...n.dirs]
          .sort(
            ([a], [b]) =>
              Number(base(b) === 'textures') - Number(base(a) === 'textures') || a.localeCompare(b),
          )
          .map(([k, sub]) => {
            const expanded = query || !closed.has(k)
            return (
              <div key={k}>
                <div className="treeRow row" style={{ paddingLeft: 6 + depth * 15 }}>
                  <Btn
                    className="treeLink"
                    title={k}
                    onClick={() => {
                      const copy = new Set(closed)
                      expanded ? copy.add(k) : copy.delete(k)
                      fold(copy)
                    }}
                  >
                    {expanded ? <ChevronDown /> : <ChevronRight />}
                    {k.endsWith('/models') ? (
                      <Box className="lilac" />
                    ) : expanded ? (
                      <FolderOpen className="folder" />
                    ) : (
                      <Folder className="folder" />
                    )}
                    <span className="truncate">{base(k)}</span>
                  </Btn>
                  <Btn
                    className="more"
                    title={'Folder actions for ' + k}
                    onClick={() => action('Folder actions', k)}
                  >
                    <Ellipsis />
                  </Btn>
                </div>
                {expanded && render(sub, depth + 1)}
              </div>
            )
          })}
        {n.files.sort().map((k) => (
          <div
            key={k}
            className={'row treeRow ' + (k === p.active ? 'active' : '')}
            style={{ paddingLeft: 27 + depth * 15 }}
          >
            <Btn className="treeLink" title={k} onClick={() => open(k)}>
              <FileIcon p={p} path={k} />
              <span className="truncate">{base(k)}</span>
            </Btn>
            {k !== meta && (
              <Btn
                className="more"
                title={'File actions for ' + k}
                onClick={() => action('File actions', k)}
              >
                <Ellipsis />
              </Btn>
            )}
          </div>
        ))}
      </>
    )
  }
  return (
    <aside className="sidebar">
      <div className="row explorer">
        <strong>Explorer</strong>
        <span className="grow" />
        <Btn title="New file" onClick={() => action('New file')}>
          <FilePlus2 />
        </Btn>
        <Btn title="New folder" onClick={() => action('New folder')}>
          <FolderPlus />
        </Btn>
      </div>
      <div className="search row">
        <Search />
        <input placeholder="Search files" value={query} onChange={(e) => filter(e.target.value)} />
        {query && (
          <Btn title="Clear search" onClick={() => filter('')}>
            <X />
          </Btn>
        )}
      </div>
      <div className="tree">
        {render(root)}
        {!root.files.length && !root.dirs.size && <p>No matching files</p>}
      </div>
      <Btn className="settingsLink" onClick={() => open(meta)}>
        <Settings2 />
        Pack settings
        <span className="grow" />
        <ChevronRight />
      </Btn>
    </aside>
  )
}
