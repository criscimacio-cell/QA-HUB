import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { describe, expect, it } from 'vitest'
import MarkdownView, { toggleTaskLine } from '../src/components/MarkdownView'

describe('MarkdownView checklists', () => {
  it('toggles only task lines', () => {
    const md = '## Head\n- [ ] one\n- plain\n  - [x] nested'
    expect(toggleTaskLine(md, 2)).toBe('## Head\n- [x] one\n- plain\n  - [x] nested')
    expect(toggleTaskLine(md, 4)).toBe('## Head\n- [ ] one\n- plain\n  - [ ] nested')
    expect(toggleTaskLine(md, 3)).toBe(md)
    expect(toggleTaskLine(md, 99)).toBe(md)
  })

  it('renders labelled checkboxes that rewrite the Markdown when ticked', async () => {
    function Host() {
      const [body, setBody] = useState('- [ ] Correct status code\n- [ ] Read it back')
      return (
        <>
          <MarkdownView body={body} onChange={setBody} />
          <pre data-testid="md">{body}</pre>
        </>
      )
    }
    render(<Host />)
    const user = userEvent.setup()
    const box = screen.getByRole('checkbox', { name: 'Correct status code' })
    expect(box).not.toBeChecked()
    await user.click(box)
    expect(screen.getByRole('checkbox', { name: 'Correct status code' })).toBeChecked()
    expect(screen.getByTestId('md').textContent).toBe('- [x] Correct status code\n- [ ] Read it back')
  })

  it('is read-only without onChange and never renders raw HTML', () => {
    render(<MarkdownView body={'- [x] Done\n\n<script>alert(1)</script><b>x</b>'} />)
    expect(screen.getByRole('checkbox', { name: 'Done' })).toBeDisabled()
    expect(document.querySelector('script')).toBeNull()
    expect(document.querySelector('b')).toBeNull()
  })
})

it('code blocks can be focused with the keyboard so wide ones can be scrolled', () => {
  const { container } = render(<MarkdownView body={'```\n' + 'x'.repeat(300) + '\n```'} />)
  expect(container.querySelector('pre')?.getAttribute('tabindex')).toBe('0')
})
