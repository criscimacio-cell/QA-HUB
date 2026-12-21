// Screenshot editor for ticket evidence: redact, pixelate, box, highlight, arrow, pen, text,
// numbered steps and crop. Everything happens in this browser; the download contains only pixels.
import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import Button from '../../components/Button'
import { TextField } from '../../components/Field'
import Notice from '../../components/Notice'
import {
  arrowHead,
  clampRect,
  nextStep,
  pixelate,
  pixelBlock,
  RECT_TOOLS,
  rectFrom,
  textOn,
  viewport,
  type Rect,
  type RectTool,
  type Shape,
  type Tool,
} from '../../lib/annotate'
import { Check, Choice, Facts } from './kit'

const TOOLS: { value: Tool; label: string; hint: string }[] = [
  { value: 'redact', label: 'Redact', hint: 'Drag to cover with a solid black box. Use this for names, IDs, dates of birth and tokens.' },
  { value: 'pixelate', label: 'Pixelate', hint: 'Drag to pixelate an area. Fine for faces or busy areas; for text and IDs use Redact, because small text can sometimes still be guessed.' },
  { value: 'box', label: 'Box', hint: 'Drag to draw an outline around what matters.' },
  { value: 'highlight', label: 'Highlight', hint: 'Drag to highlight like a marker pen.' },
  { value: 'arrow', label: 'Arrow', hint: 'Drag from where the arrow starts to what it points at.' },
  { value: 'pen', label: 'Pen', hint: 'Draw freehand.' },
  { value: 'text', label: 'Text', hint: 'Type the text below, then click where it should go.' },
  { value: 'step', label: 'Steps', hint: 'Click to place numbered markers (1, 2, 3…) that match the steps in your ticket.' },
  { value: 'crop', label: 'Crop', hint: 'Drag the area to keep. Undo removes the crop.' },
]

const COLORS = [
  { value: '#dc2626', label: 'Red' },
  { value: '#ea580c', label: 'Orange' },
  { value: '#facc15', label: 'Yellow' },
  { value: '#16a34a', label: 'Green' },
  { value: '#2563eb', label: 'Blue' },
  { value: '#000000', label: 'Black' },
  { value: '#ffffff', label: 'White' },
] as const

const WIDTHS = { thin: 2, medium: 4, thick: 8 } as const
const SIZES = { small: 16, medium: 24, large: 36 } as const
const FONT = '600 {size}px "IBM Plex Sans", system-ui, sans-serif'

function draw(ctx: CanvasRenderingContext2D, s: Shape, ox: number, oy: number) {
  ctx.save()
  ctx.lineJoin = 'round'
  ctx.lineCap = 'round'
  switch (s.t) {
    case 'redact':
      ctx.fillStyle = '#000'
      ctx.fillRect(s.x - ox, s.y - oy, s.w, s.h)
      break
    case 'pixelate': {
      const r = clampRect({ x: s.x - ox, y: s.y - oy, w: s.w, h: s.h }, ctx.canvas.width, ctx.canvas.height)
      if (r) {
        const img = ctx.getImageData(r.x, r.y, r.w, r.h)
        pixelate(img.data, r.w, r.h, pixelBlock(s))
        ctx.putImageData(img, r.x, r.y)
      }
      break
    }
    case 'box':
      ctx.strokeStyle = s.color
      ctx.lineWidth = s.width
      ctx.strokeRect(s.x - ox, s.y - oy, s.w, s.h)
      break
    case 'highlight':
      ctx.globalAlpha = 0.4
      ctx.globalCompositeOperation = 'multiply'
      ctx.fillStyle = s.color
      ctx.fillRect(s.x - ox, s.y - oy, s.w, s.h)
      break
    case 'crop':
      break
    case 'arrow': {
      const head = Math.max(10, s.width * 4)
      const [a, b] = arrowHead(s.x1, s.y1, s.x2, s.y2, head)
      ctx.strokeStyle = ctx.fillStyle = s.color
      ctx.lineWidth = s.width
      ctx.beginPath()
      // Stop the line inside the head so the tip stays sharp.
      const len = Math.hypot(s.x2 - s.x1, s.y2 - s.y1) || 1
      const k = Math.max(0, (len - head * 0.8) / len)
      ctx.moveTo(s.x1 - ox, s.y1 - oy)
      ctx.lineTo(s.x1 + (s.x2 - s.x1) * k - ox, s.y1 + (s.y2 - s.y1) * k - oy)
      ctx.stroke()
      ctx.beginPath()
      ctx.moveTo(s.x2 - ox, s.y2 - oy)
      ctx.lineTo(a[0] - ox, a[1] - oy)
      ctx.lineTo(b[0] - ox, b[1] - oy)
      ctx.closePath()
      ctx.fill()
      break
    }
    case 'pen':
      ctx.strokeStyle = s.color
      ctx.lineWidth = s.width
      ctx.beginPath()
      s.pts.forEach(([x, y], i) => (i ? ctx.lineTo(x - ox, y - oy) : ctx.moveTo(x - ox, y - oy)))
      ctx.stroke()
      break
    case 'text': {
      ctx.font = FONT.replace('{size}', String(s.size))
      ctx.textBaseline = 'top'
      const lines = s.text.split('\n')
      const lh = s.size * 1.25
      const pad = s.size * 0.3
      const w = Math.max(...lines.map((l) => ctx.measureText(l).width))
      // Keep the whole text inside the image: move it left or up if it would be cut off.
      const x = Math.max(pad, Math.min(s.x - ox, ctx.canvas.width - w - pad))
      const y = Math.max(pad, Math.min(s.y - oy, ctx.canvas.height - lines.length * lh - pad))
      if (s.bg) {
        ctx.fillStyle = s.color
        ctx.fillRect(x - pad, y - pad, w + 2 * pad, lines.length * lh + 2 * pad - (lh - s.size))
        ctx.fillStyle = textOn(s.color)
        lines.forEach((l, i) => ctx.fillText(l, x, y + i * lh))
      } else {
        // An outline in the opposite tone keeps the text readable on any background.
        ctx.lineWidth = Math.max(2, s.size / 6)
        ctx.strokeStyle = textOn(s.color)
        ctx.fillStyle = s.color
        lines.forEach((l, i) => {
          ctx.strokeText(l, x, y + i * lh)
          ctx.fillText(l, x, y + i * lh)
        })
      }
      break
    }
    case 'step': {
      const r = s.size * 0.75
      ctx.fillStyle = s.color
      ctx.strokeStyle = '#ffffff'
      ctx.lineWidth = Math.max(2, r / 6)
      ctx.beginPath()
      ctx.arc(s.x - ox, s.y - oy, r, 0, Math.PI * 2)
      ctx.fill()
      ctx.stroke()
      ctx.fillStyle = textOn(s.color)
      ctx.font = FONT.replace('{size}', String(Math.round(s.size * (s.n > 9 ? 0.75 : 0.9))))
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText(String(s.n), s.x - ox, s.y - oy + 1)
      break
    }
  }
  ctx.restore()
}

type Point = { x: number; y: number }

export default function RedactTool() {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [image, setImage] = useState<HTMLImageElement | null>(null)
  const [name, setName] = useState('')
  const [shapes, setShapes] = useState<Shape[]>([])
  const [redo, setRedo] = useState<Shape[]>([])
  const [tool, setTool] = useState<Tool>('redact')
  const [color, setColor] = useState<string>(COLORS[0].value)
  const [width, setWidth] = useState<keyof typeof WIDTHS>('medium')
  const [size, setSize] = useState<keyof typeof SIZES>('medium')
  const [text, setText] = useState('')
  const [textBg, setTextBg] = useState(true)
  const [drag, setDrag] = useState<Point | null>(null)
  const [preview, setPreview] = useState<Shape | null>(null)
  const [area, setArea] = useState({ x: '0', y: '0', w: '100', h: '40' })
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [over, setOver] = useState(false)

  // Line widths and text grow with the screenshot, so marks stay visible on large captures.
  const scale = image ? Math.max(1, Math.round((Math.max(image.naturalWidth, image.naturalHeight) / 1400) * 2) / 2) : 1
  const lineWidth = WIDTHS[width] * scale
  const fontSize = SIZES[size] * scale

  const view: Rect | null = image ? viewport(shapes, image.naturalWidth, image.naturalHeight) : null

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas || !image || !view) return
    canvas.width = view.w
    canvas.height = view.h
    const ctx = canvas.getContext('2d', { willReadFrequently: true })
    if (!ctx) return
    ctx.drawImage(image, -view.x, -view.y)
    for (const s of preview ? [...shapes, preview] : shapes) draw(ctx, s, view.x, view.y)
    if (preview?.t === 'crop') {
      // Show what a crop would keep: dim the rest.
      ctx.save()
      ctx.fillStyle = 'rgba(0,0,0,0.45)'
      ctx.beginPath()
      ctx.rect(0, 0, view.w, view.h)
      ctx.rect(preview.x - view.x, preview.y - view.y, preview.w, preview.h)
      ctx.fill('evenodd')
      ctx.strokeStyle = '#fff'
      ctx.setLineDash([6, 4])
      ctx.strokeRect(preview.x - view.x, preview.y - view.y, preview.w, preview.h)
      ctx.restore()
    }
  }, [image, shapes, preview, view?.x, view?.y, view?.w, view?.h]) // eslint-disable-line react-hooks/exhaustive-deps

  const load = useCallback((file: File | undefined | null) => {
    setError('')
    setMessage('')
    setShapes([])
    setRedo([])
    setImage(null) // never leave the previous screenshot on screen after a failed choice
    if (!file) return
    if (!/^image\/(png|jpeg|webp|gif|bmp)$/.test(file.type)) {
      setError('Choose a PNG, JPEG, WebP, GIF or BMP image.')
      return
    }
    // Read as a data: URL. The app's security policy allows data: images but not blob: ones, and the
    // file never leaves this browser either way.
    const reader = new FileReader()
    reader.onerror = () => setError('The image could not be read.')
    reader.onload = () => {
      const img = new Image()
      img.onload = () => {
        setImage(img)
        setName(file.name.replace(/\.[^.]+$/, '') || 'screenshot')
      }
      img.onerror = () => setError('The image could not be read.')
      img.src = String(reader.result)
    }
    reader.readAsDataURL(file)
  }, [])

  // Paste a screenshot (Ctrl+V / Cmd+V) anywhere on the page while this tool is open.
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const target = e.target as HTMLElement | null
      if (target && /^(INPUT|TEXTAREA)$/.test(target.tagName)) return
      const file = [...(e.clipboardData?.files ?? [])].find((f) => f.type.startsWith('image/'))
      if (file) {
        e.preventDefault()
        load(new File([file], file.name || 'pasted-screenshot.png', { type: file.type }))
      }
    }
    window.addEventListener('paste', onPaste)
    return () => window.removeEventListener('paste', onPaste)
  }, [load])

  const add = (s: Shape) => {
    setShapes((list) => [...list, s])
    setRedo([])
  }
  const undo = () => {
    if (!shapes.length) return
    setRedo((r) => [...r, shapes[shapes.length - 1]])
    setShapes((list) => list.slice(0, -1))
  }
  const redoLast = () => {
    if (!redo.length) return
    setShapes((list) => [...list, redo[redo.length - 1]])
    setRedo((r) => r.slice(0, -1))
  }

  const point = (e: PointerEvent<HTMLCanvasElement>): Point => {
    const r = e.currentTarget.getBoundingClientRect()
    const sx = e.currentTarget.width / r.width
    const sy = e.currentTarget.height / r.height
    return { x: Math.round((e.clientX - r.left) * sx) + (view?.x ?? 0), y: Math.round((e.clientY - r.top) * sy) + (view?.y ?? 0) }
  }

  const shapeFor = (a: Point, b: Point): Shape | null => {
    if ((RECT_TOOLS as readonly string[]).includes(tool)) return { t: tool as RectTool, ...rectFrom(a, b), color, width: lineWidth }
    if (tool === 'arrow') return { t: 'arrow', x1: a.x, y1: a.y, x2: b.x, y2: b.y, color, width: lineWidth }
    return null
  }

  const onDown = (e: PointerEvent<HTMLCanvasElement>) => {
    const p = point(e)
    if (tool === 'text') {
      if (!text.trim()) {
        setMessage('Type the text first, then click on the image.')
        return
      }
      add({ t: 'text', x: p.x, y: p.y, text, color, size: fontSize, bg: textBg })
      return
    }
    if (tool === 'step') {
      add({ t: 'step', x: p.x, y: p.y, n: nextStep(shapes), color, size: fontSize })
      return
    }
    e.currentTarget.setPointerCapture(e.pointerId)
    setDrag(p)
    if (tool === 'pen') setPreview({ t: 'pen', pts: [[p.x, p.y]], color, width: lineWidth })
  }
  const onMove = (e: PointerEvent<HTMLCanvasElement>) => {
    if (!drag) return
    const p = point(e)
    if (tool === 'pen') setPreview((s) => (s && s.t === 'pen' ? { ...s, pts: [...s.pts, [p.x, p.y]] } : s))
    else setPreview(shapeFor(drag, p))
  }
  const onUp = (e: PointerEvent<HTMLCanvasElement>) => {
    if (drag) {
      const p = point(e)
      if (tool === 'pen') {
        if (preview && preview.t === 'pen' && preview.pts.length > 1) add({ ...preview, pts: [...preview.pts, [p.x, p.y]] })
      } else {
        const s = shapeFor(drag, p)
        if (s && 'w' in s ? s.w > 2 && s.h > 2 : s && s.t === 'arrow' && Math.hypot(s.x2 - s.x1, s.y2 - s.y1) > 4) add(s!)
      }
    }
    setDrag(null)
    setPreview(null)
  }

  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (/^(INPUT|TEXTAREA|SELECT)$/.test((e.target as HTMLElement).tagName)) return
    const mod = e.ctrlKey || e.metaKey
    if (mod && e.key.toLowerCase() === 'z' && !e.shiftKey) (e.preventDefault(), undo())
    else if (mod && (e.key.toLowerCase() === 'y' || (e.key.toLowerCase() === 'z' && e.shiftKey))) (e.preventDefault(), redoLast())
  }

  const addArea = () => {
    if (!image) return
    const n = Object.fromEntries(Object.entries(area).map(([k, v]) => [k, Number(v)])) as Record<'x' | 'y' | 'w' | 'h', number>
    if (Object.values(n).some((v) => !Number.isInteger(v) || v < 0)) {
      setMessage('Use whole numbers of pixels, 0 or more.')
      return
    }
    const r = clampRect(n, image.naturalWidth, image.naturalHeight)
    if (!r) {
      setMessage('That area is outside the image.')
      return
    }
    add({ t: tool as RectTool, ...r, color, width: lineWidth })
    setMessage('')
  }

  const toBlob = () =>
    new Promise<Blob | null>((resolve) => {
      const c = canvasRef.current
      if (!c) return resolve(null)
      c.toBlob(resolve, 'image/png')
    })

  const download = async () => {
    const blob = await toBlob()
    if (!blob) return
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `${name || 'screenshot'}-edited.png`
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 1000)
  }
  const copy = async () => {
    try {
      const blob = await toBlob()
      if (!blob || !('ClipboardItem' in window)) throw new Error('unsupported')
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })])
      setMessage('Copied. Paste it into Jira, Slack or an e-mail.')
    } catch {
      setMessage('This browser did not allow copying an image. Use Download instead.')
    }
  }

  const isRectTool = (RECT_TOOLS as readonly string[]).includes(tool)
  const counts = shapes.reduce<Record<string, number>>((m, s) => ((m[s.t] = (m[s.t] ?? 0) + 1), m), {})
  const hint = TOOLS.find((t) => t.value === tool)!.hint

  return (
    <div className="space-y-3" onKeyDown={onKey}>
      <Notice tone="warn">
        Check every corner: names, IDs, dates of birth, tokens and URLs with IDs. Redact boxes are burned into the downloaded file, so they really hide what is under them.
      </Notice>
      <div
        className={'rounded-md border-2 border-dashed p-4 text-sm ' + (over ? 'border-accent-600 bg-accent-50 dark:bg-slate-900' : 'border-slate-300 dark:border-slate-700')}
        onDragOver={(e) => (e.preventDefault(), setOver(true))}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault()
          setOver(false)
          load(e.dataTransfer.files[0])
        }}
      >
        <label className="block font-medium">
          Screenshot
          <input type="file" accept="image/png,image/jpeg,image/webp,image/gif,image/bmp" className="mt-1 block" onChange={(e) => load(e.target.files?.[0])} />
        </label>
        <p className="mt-2 text-slate-700 dark:text-slate-300">Or drop an image here, or press Ctrl+V to paste a screenshot you just took.</p>
      </div>
      {error && <Notice tone="error">{error}</Notice>}
      {image && view && (
        <>
          <Choice legend="Tool" value={tool} onChange={(t) => (setTool(t), setMessage(''))} options={TOOLS} />
          <p className="text-sm text-slate-700 dark:text-slate-300">{hint}</p>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
            {tool !== 'redact' && tool !== 'pixelate' && tool !== 'crop' && <Choice legend="Colour" value={color} onChange={setColor} options={COLORS} />}
            {(tool === 'box' || tool === 'arrow' || tool === 'pen') && (
              <Choice legend="Line" value={width} onChange={setWidth} options={[{ value: 'thin', label: 'Thin' }, { value: 'medium', label: 'Medium' }, { value: 'thick', label: 'Thick' }]} />
            )}
            {(tool === 'text' || tool === 'step') && (
              <Choice legend="Size" value={size} onChange={setSize} options={[{ value: 'small', label: 'Small' }, { value: 'medium', label: 'Medium' }, { value: 'large', label: 'Large' }]} />
            )}
            {tool === 'text' && <Check label="On a coloured label" checked={textBg} onChange={setTextBg} />}
          </div>
          {tool === 'text' && (
            <div className="max-w-xl">
              <TextField label="Text to place" value={text} onChange={setText} placeholder="e.g. Price did not change" />
            </div>
          )}
          {tool === 'step' && <p className="text-sm">Next marker: {nextStep(shapes)}</p>}
          {isRectTool && (
            <details className="text-sm">
              <summary className="cursor-pointer font-medium">Or enter the area in pixels (keyboard)</summary>
              <div className="mt-2 flex flex-wrap items-end gap-2">
                {(['x', 'y', 'w', 'h'] as const).map((k) => (
                  <div key={k} className="w-28">
                    <TextField label={{ x: 'Left', y: 'Top', w: 'Width', h: 'Height' }[k]} value={area[k]} onChange={(v) => setArea((a) => ({ ...a, [k]: v }))} />
                  </div>
                ))}
                <Button variant="secondary" onClick={addArea}>
                  Add {TOOLS.find((t) => t.value === tool)!.label.toLowerCase()} area
                </Button>
              </div>
            </details>
          )}
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="secondary" onClick={undo} disabled={!shapes.length}>
              Undo
            </Button>
            <Button variant="secondary" onClick={redoLast} disabled={!redo.length}>
              Redo
            </Button>
            <Button variant="secondary" onClick={() => (setRedo([...shapes].reverse()), setShapes([]))} disabled={!shapes.length}>
              Clear all
            </Button>
            <span aria-live="polite" className="text-sm text-slate-700 dark:text-slate-300">
              {shapes.length} {shapes.length === 1 ? 'mark' : 'marks'}
              {counts.redact ? ` · ${counts.redact} redacted` : ''}
              {counts.crop ? ' · cropped' : ''}
            </span>
          </div>
          <Facts
            items={[
              `Original ${image.naturalWidth} × ${image.naturalHeight} px`,
              (view.w !== image.naturalWidth || view.h !== image.naturalHeight) && `after crop ${view.w} × ${view.h} px`,
              'Ctrl+Z undo · Ctrl+Y redo',
            ]}
          />
          <canvas
            ref={canvasRef}
            aria-label="Screenshot being edited"
            className="max-w-full cursor-crosshair touch-none border border-slate-400"
            onPointerDown={onDown}
            onPointerMove={onMove}
            onPointerUp={onUp}
            onPointerCancel={() => (setDrag(null), setPreview(null))}
          />
          <div className="flex flex-wrap items-center gap-2">
            <Button onClick={download}>Download PNG</Button>
            <Button variant="secondary" onClick={copy}>
              Copy image
            </Button>
          </div>
          {message && <p role="status" className="text-sm">{message}</p>}
          <p className="text-sm text-slate-600 dark:text-slate-300">
            The download is a new PNG made of pixels only: no hidden layers, no original image data and no metadata such as location or camera details.
          </p>
        </>
      )}
    </div>
  )
}
