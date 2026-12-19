/**
 * A search excerpt from the API: matched words arrive between the control characters
 * U+0002 and U+0003 (never typed by people, so a real "[" in a document stays as it is).
 */
export default function Highlight({ text }: { text: string }) {
  const parts = text.split(/\u0002(.*?)\u0003/s)
  return (
    <>
      {parts.map((part, i) =>
        i % 2 ? (
          <mark key={i} className="rounded-sm bg-accent-100 px-0.5 text-inherit dark:bg-accent-800">
            {part}
          </mark>
        ) : (
          part.replace(/[\u0002\u0003]/g, '')
        ),
      )}
    </>
  )
}
