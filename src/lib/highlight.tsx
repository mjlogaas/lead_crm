// Renders a search snippet. The database wraps each match in U+E000 ... U+E001; split on them and build
// <mark> elements, so message text is only ever rendered as text, never as HTML.
import { Fragment } from 'react'

export const MATCH_START = ''
export const MATCH_END = ''

export function Highlight({ text }: { text: string }) {
  return (
    <>
      {text.split(MATCH_START).map((part, i) => {
        if (i === 0) return part
        const [hit, ...rest] = part.split(MATCH_END)
        return <Fragment key={i}><mark>{hit}</mark>{rest.join(MATCH_END)}</Fragment>
      })}
    </>
  )
}
