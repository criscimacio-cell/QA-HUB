import { Children, isValidElement, type ReactNode } from 'react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'

const TASK = /^(\s*(?:[-*+]|\d+[.)])\s+)\[( |x|X)\]/

/** Flip "[ ]" / "[x]" on one line (1-based) of Markdown text. */
export function toggleTaskLine(markdown: string, line: number): string {
  const lines = markdown.split('\n')
  const i = line - 1
  if (i < 0 || i >= lines.length || !TASK.test(lines[i])) return markdown
  lines[i] = lines[i].replace(TASK, (_m, lead: string, mark: string) => `${lead}[${mark === ' ' ? 'x' : ' '}]`)
  return lines.join('\n')
}

/**
 * Markdown with GFM. Task-list items ("- [ ] …") become labelled checkboxes; with `onChange`
 * a tick rewrites the Markdown so copying or saving keeps it. Code blocks can be focused and scrolled
 * with the keyboard. Raw HTML is never rendered.
 */
export default function MarkdownView({ body, onChange }: { body: string; onChange?: (next: string) => void }) {
  return (
    <ReactMarkdown
      remarkPlugins={[remarkGfm]}
      skipHtml
      components={{
        // Wide code blocks scroll sideways; tabIndex lets keyboard users focus and scroll them (WCAG 2.1.1).
        pre({ children }) {
          return <pre tabIndex={0}>{children}</pre>
        },
        li({ node, children, className }) {
          if (!className?.includes('task-list-item')) return <li className={className}>{children}</li>
          const line = node?.position?.start.line ?? 0
          const parts = Children.toArray(children)
          const box = parts.find((c) => isValidElement(c) && c.type === 'input')
          const checked = isValidElement<{ checked?: boolean }>(box) ? !!box.props.checked : false
          const rest: ReactNode[] = parts.filter((c) => c !== box)
          return (
            <li className={`${className} list-none`}>
              <label className="flex items-start gap-2">
                <input
                  type="checkbox"
                  className="mt-1.5"
                  checked={checked}
                  disabled={!onChange}
                  onChange={() => onChange?.(toggleTaskLine(body, line))}
                />
                <span>{rest}</span>
              </label>
            </li>
          )
        },
      }}
    >
      {body}
    </ReactMarkdown>
  )
}
