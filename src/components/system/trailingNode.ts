import { Extension } from '@tiptap/core'
import { Plugin, PluginKey } from '@tiptap/pm/state'

export const TrailingNode = Extension.create({
  name: 'trailingNode',
  addProseMirrorPlugins() {
    return [
      new Plugin({
        key: new PluginKey('trailingNode'),
        appendTransaction: (_transactions, _oldState, state) => {
          const last = state.doc.lastChild
          if (last && last.type.name === 'paragraph') return null
          const paragraph = state.schema.nodes.paragraph
          if (!paragraph) return null
          return state.tr.insert(state.doc.content.size, paragraph.create())
        },
      }),
    ]
  },
})
