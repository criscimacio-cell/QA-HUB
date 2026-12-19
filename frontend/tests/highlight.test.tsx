import { render } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import Highlight from '../src/components/Highlight'

describe('Highlight', () => {
  it('marks matched words and keeps real brackets', () => {
    const { container } = render(<Highlight text={'Code [E-404]: \u0002medicine\u0003 price'} />)
    expect(container.textContent).toBe('Code [E-404]: medicine price')
    expect([...container.querySelectorAll('mark')].map((m) => m.textContent)).toEqual(['medicine'])
  })

  it('drops a stray marker from a cut-off excerpt', () => {
    const { container } = render(<Highlight text={'end of \u0002med'} />)
    expect(container.textContent).toBe('end of med')
    expect(container.querySelector('mark')).toBeNull()
  })
})
