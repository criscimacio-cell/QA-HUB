import { useEffect, useState } from 'react'
import Button from '../../components/Button'
import { TextField } from '../../components/Field'
import Notice from '../../components/Notice'
import { api, ApiError, type Note } from '../../lib/api'
import { formatDate } from '../../lib/format'
import { useUnsavedChanges } from '../../lib/useUnsavedChanges'

/** Notes saved on this computer. lessonKey null = general notes. */
export default function NotesPanel({ lessonKey }: { lessonKey: string | null }) {
  const [notes, setNotes] = useState<Note[]>([])
  const [body, setBody] = useState('')
  const [editing, setEditing] = useState<Note | null>(null)
  const [error, setError] = useState('')
  useUnsavedChanges(editing ? body !== editing.body : body.trim() !== '')

  async function load() {
    try {
      setNotes((await api.listNotes(lessonKey ?? undefined)).items)
    } catch (e) {
      setError((e as ApiError).message)
    }
  }

  useEffect(() => {
    void load()
  }, [lessonKey])

  async function save() {
    if (!body.trim()) {
      setError('Write something first.')
      return
    }
    setError('')
    try {
      if (editing) await api.updateNote(editing.id, { lesson_key: lessonKey, title: editing.title, body })
      else await api.createNote({ lesson_key: lessonKey, body })
      setBody('')
      setEditing(null)
      await load()
    } catch (e) {
      setError((e as ApiError).message)
    }
  }

  async function remove(n: Note) {
    try {
      await api.deleteNote(n.id)
      await load()
    } catch (e) {
      setError((e as ApiError).message)
    }
  }

  return (
    <div className="space-y-3">
      <TextField
        label={editing ? 'Edit note' : 'New note'}
        value={body}
        onChange={setBody}
        multiline
        rows={3}
        help="Saved on this computer only. Do not write patient data."
      />
      <div className="flex gap-2">
        <Button onClick={() => void save()}>{editing ? 'Save changes' : 'Save note'}</Button>
        {editing && (
          <Button
            variant="secondary"
            onClick={() => {
              setEditing(null)
              setBody('')
            }}
          >
            Cancel
          </Button>
        )}
      </div>
      {error && <Notice tone="error">{error}</Notice>}
      <ul className="space-y-2">
        {notes.map((n) => (
          <li key={n.id} className="rounded border border-slate-300 p-3 dark:border-slate-700">
            <p className="whitespace-pre-wrap">{n.body}</p>
            <p className="mt-1 flex flex-wrap items-center gap-2 text-sm text-slate-600 dark:text-slate-300">
              {formatDate(n.updated_at)}
              <Button
                variant="secondary"
                onClick={() => {
                  setEditing(n)
                  setBody(n.body)
                }}
              >
                Edit
              </Button>
              <Button variant="danger" onClick={() => void remove(n)}>
                Delete
              </Button>
            </p>
          </li>
        ))}
      </ul>
    </div>
  )
}
