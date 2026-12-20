import { useEffect, useRef, useState, type PointerEvent } from 'react'
import Button from '../../components/Button'
import Notice from '../../components/Notice'

interface Box {
  x: number
  y: number
  w: number
  h: number
}

/**
 * Black out parts of a screenshot before it goes into a ticket. Everything happens in the
 * browser canvas; the exported PNG contains only pixels (no original image data or metadata).
 */
export default function RedactTool() {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [image, setImage] = useState<HTMLImageElement | null>(null)
  const [boxes, setBoxes] = useState<Box[]>([])
  const [drag, setDrag] = useState<{ x: number; y: number } | null>(null)
  const [preview, setPreview] = useState<Box | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas || !image) return
    canvas.width = image.naturalWidth
    canvas.height = image.naturalHeight
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    ctx.drawImage(image, 0, 0)
    ctx.fillStyle = '#000'
    for (const b of preview ? [...boxes, preview] : boxes) ctx.fillRect(b.x, b.y, b.w, b.h)
  }, [image, boxes, preview])

  const load = (file: File | undefined) => {
    setError('')
    setBoxes([])
    setImage(null) // never leave the previous screenshot on screen after a failed choice
    if (!file) return
    if (!/^image\/(png|jpeg|webp)$/.test(file.type)) {
      setError('Choose a PNG, JPEG or WebP image.')
      return
    }
    // Read as a data: URL. The app's security policy allows data: images but not blob: ones, and the
    // file never leaves this browser either way.
    const reader = new FileReader()
    reader.onerror = () => setError('The image could not be read.')
    reader.onload = () => {
      const img = new Image()
      img.onload = () => setImage(img)
      img.onerror = () => setError('The image could not be read.')
      img.src = String(reader.result)
    }
    reader.readAsDataURL(file)
  }

  const point = (e: PointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    const sx = e.currentTarget.width / r.width
    const sy = e.currentTarget.height / r.height
    return { x: Math.round((e.clientX - r.left) * sx), y: Math.round((e.clientY - r.top) * sy) }
  }
  const boxFrom = (a: { x: number; y: number }, b: { x: number; y: number }): Box => ({
    x: Math.min(a.x, b.x),
    y: Math.min(a.y, b.y),
    w: Math.abs(a.x - b.x),
    h: Math.abs(a.y - b.y),
  })

  const download = () => {
    canvasRef.current?.toBlob((blob) => {
      if (!blob) return
      const a = document.createElement('a')
      a.href = URL.createObjectURL(blob)
      a.download = 'redacted-screenshot.png'
      a.click()
      setTimeout(() => URL.revokeObjectURL(a.href), 1000)
    }, 'image/png')
  }

  return (
    <div className="space-y-3">
      <Notice tone="warn">
        Check every corner: names, IDs, dates of birth, tokens and URLs with IDs. Black boxes cannot be undone in the
        downloaded file, so they really hide the text.
      </Notice>
      <label className="block font-medium">
        Screenshot
        <input
          type="file"
          accept="image/png,image/jpeg,image/webp"
          className="mt-1 block"
          onChange={(e) => load(e.target.files?.[0])}
        />
      </label>
      {error && <Notice tone="error">{error}</Notice>}
      {image && (
        <>
          <p className="text-sm text-slate-700 dark:text-slate-300">
            Drag on the image to draw a black box. {boxes.length} boxes drawn.
          </p>
          <canvas
            ref={canvasRef}
            aria-label="Screenshot being redacted"
            className="max-w-full cursor-crosshair border border-slate-400"
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId)
              setDrag(point(e))
            }}
            onPointerMove={(e) => drag && setPreview(boxFrom(drag, point(e)))}
            onPointerUp={(e) => {
              if (drag) {
                const b = boxFrom(drag, point(e))
                if (b.w > 2 && b.h > 2) setBoxes((bs) => [...bs, b])
              }
              setDrag(null)
              setPreview(null)
            }}
          />
          <div className="flex gap-2">
            <Button variant="secondary" onClick={() => setBoxes((b) => b.slice(0, -1))} disabled={!boxes.length}>
              Undo last box
            </Button>
            <Button onClick={download} disabled={!boxes.length}>
              Download redacted PNG
            </Button>
          </div>
        </>
      )}
    </div>
  )
}
