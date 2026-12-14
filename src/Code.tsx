import { useEffect, useRef, useState } from 'react'
import { EditorView, lineNumbers, keymap, highlightActiveLine, drawSelection } from '@codemirror/view'
import { history, historyKeymap, defaultKeymap, indentWithTab, undo, redo } from '@codemirror/commands'
import { searchKeymap, openSearchPanel } from '@codemirror/search'
import { oneDark } from '@codemirror/theme-one-dark'
import { StreamLanguage, bracketMatching, indentOnInput } from '@codemirror/language'
import { json, jsonParseLinter } from '@codemirror/lang-json'
import { linter, lintGutter } from '@codemirror/lint'
import {
  closeBrackets,
  closeBracketsKeymap,
  autocompletion,
  startCompletion,
} from '@codemirror/autocomplete'
import { Undo2, Redo2, Search, Braces, ListPlus } from 'lucide-react'
import { Btn } from './ui'
const commands =
  'advancement attribute ban banlist bossbar clear clone damage data datapack debug defaultgamemode difficulty effect enchant execute experience fill fillbiome forceload function gamemode gamerule give help item kill list locate loot me msg particle place playsound random recipe reload return ride rotate say schedule scoreboard seed setblock setworldspawn spawnpoint spectate spreadplayers stopsound summon tag team teammsg teleport tell tellraw test tick time title tp trigger weather worldborder xp'.split(
    ' ',
  )
const mc = StreamLanguage.define({
  token(s) {
    if (s.sol() && s.match(/^\s*#/)) {
      s.skipToEnd()
      return 'comment'
    }
    if (s.eatSpace()) return null
    if (s.match(/^@[aeprsn]/)) return 'variableName.special'
    if (s.match(/^"(?:\\.|[^"\\])*"/)) return 'string'
    if (s.match(/^-?\d+(?:\.\d+)?/)) return 'number'
    if (s.match(/^[\w.:/-]+/))
      return commands.includes(s.current())
        ? 'keyword'
        : s.current().includes(':')
          ? 'typeName'
          : 'variableName'
    s.next()
    return null
  },
  languageData: { commentTokens: { line: '#' } },
})
export default function Code({
  path,
  text,
  update,
  paths,
}: {
  path: string
  text: string
  update: (value: string) => void
  paths: string[]
}) {
  const root = useRef<HTMLDivElement>(null),
    view = useRef<EditorView | null>(null),
    change = useRef(update)
  change.current = update
  const [cursor, position] = useState('Ln 1, Col 1'),
    [message, warn] = useState('')
  const isJson = /\.(json|mcmeta)$/.test(path),
    fn = path.endsWith('.mcfunction')
  useEffect(() => {
    const options = [
      ...commands,
      ...['@a', '@p', '@s', '@e', '@r'],
      ...paths
        .filter((p) => p.endsWith('.mcfunction'))
        .map((p) => p.replace(/^data\/([^/]+)\/functions?\//, '$1:').slice(0, -11)),
    ].map((label) => ({ label, type: 'function' }))
    const editor = new EditorView({
      doc: text,
      parent: root.current!,
      extensions: [
        lineNumbers(),
        highlightActiveLine(),
        history(),
        drawSelection(),
        oneDark,
        closeBrackets(),
        bracketMatching(),
        indentOnInput(),
        keymap.of([
          ...closeBracketsKeymap,
          ...defaultKeymap,
          ...historyKeymap,
          ...searchKeymap,
          indentWithTab,
        ]),
        isJson
          ? [json(), linter(jsonParseLinter()), lintGutter()]
          : fn
            ? [
                mc,
                autocompletion({
                  override: [
                    (ctx) => {
                      const word = ctx.matchBefore(/[@\w:./-]*/)
                      if (!word || (!word.text && !ctx.explicit)) return null
                      return { from: word.from, options }
                    },
                  ],
                }),
              ]
            : [],
        EditorView.updateListener.of((e) => {
          if (e.docChanged) {
            change.current(e.state.doc.toString())
            warn('')
          }
          const at = e.state.selection.main.head,
            line = e.state.doc.lineAt(at)
          position('Ln ' + line.number + ', Col ' + (at - line.from + 1))
        }),
      ],
    })
    view.current = editor
    return () => editor.destroy()
  }, [path])
  return (
    <div className="center">
      <div className="toolbar row">
        <Btn title="Undo" onClick={() => undo(view.current!)}>
          <Undo2 />
        </Btn>
        <Btn title="Redo" onClick={() => redo(view.current!)}>
          <Redo2 />
        </Btn>
        <Btn title="Find and replace" onClick={() => openSearchPanel(view.current!)}>
          <Search />
        </Btn>
        {isJson && (
          <Btn
            onClick={() => {
              try {
                view.current!.dispatch({
                  changes: {
                    from: 0,
                    to: text.length,
                    insert: JSON.stringify(JSON.parse(text), null, 2),
                  },
                })
              } catch {
                warn('Fix JSON errors first.')
              }
            }}
          >
            <Braces />
            Format JSON
          </Btn>
        )}
        {fn && (
          <Btn
            onClick={() => {
              view.current!.focus()
              startCompletion(view.current!)
            }}
          >
            <ListPlus />
            Suggestions
          </Btn>
        )}
        <span className="grow" />
        <small>{message || cursor}</small>
      </div>
      <div ref={root} className="code" />
    </div>
  )
}
