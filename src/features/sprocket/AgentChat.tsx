import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useSession } from '@/features/auth/useSession'
import { api, type ApiError, type SprocketRun, type SprocketTranscript } from '@/lib/api'

/**
 * A conversation with one agent of a run: what it said, one line for each tool it used, and what you wrote to it.
 * While its step works it reads what you write at its next turn; once the step is over it answers in a chat of its
 * own, which doesn't move the run. Sprocket keeps the conversation: this only asks for it.
 */
export function AgentChat({
  run,
  agent,
  sub,
  jobId,
  onClose,
}: {
  run: SprocketRun
  /** The agent type */
  agent: string
  /** Its state in a few words, under its name */
  sub: string
  /** The job of its step */
  jobId: string
  onClose: () => void
}) {
  const queryClient = useQueryClient()
  const me = useSession().data?.displayName ?? 'Tracket'
  const [draft, setDraft] = useState('')
  const log = useRef<HTMLDivElement>(null)

  // Sprocket says nothing in advance to a caller that isn't listening: ask every two seconds while the agent works
  const transcript = useQuery<SprocketTranscript, ApiError>({
    queryKey: ['sprocket-transcript', jobId],
    queryFn: () => api.sprocketTranscript(jobId),
    refetchInterval: (query) => (query.state.data?.working === 'idle' ? 10_000 : 2_000),
    retry: false,
  })
  const lines = transcript.data?.lines ?? []
  const working = transcript.data?.working ?? 'idle'

  const last = lines.at(-1)?.seq
  useEffect(() => {
    log.current?.scrollTo({ top: log.current.scrollHeight })
  }, [last])

  const send = useMutation<void, ApiError, string>({
    mutationFn: (text) => api.sprocketSay(jobId, text, me),
    onSuccess: () => {
      setDraft('')
      void queryClient.invalidateQueries({ queryKey: ['sprocket-transcript', jobId] })
      void queryClient.invalidateQueries({ queryKey: ['sprocket-runs'] })
    },
  })
  const submit = () => draft.trim() && !send.isPending && send.mutate(draft.trim())

  return (
    <div className="flex flex-col border-t">
      <div className="flex items-center gap-2.5 px-3.5 py-2.5">
        <span aria-hidden className="flex size-7 shrink-0 items-center justify-center rounded-full text-[10px] font-semibold" style={{ background: '#1C1511', color: '#FFB27A' }}>
          SP
        </span>
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="text-[13px] font-medium">{agent}</span>
          <span className="text-xs text-muted-foreground">{sub}</span>
        </span>
        <button
          type="button"
          className="text-xs text-muted-foreground underline hover:text-foreground"
          onClick={() => void api.sprocketShowRun(run.id)}
        >
          Open session in Sprocket
        </button>
        <Button size="icon-sm" variant="ghost" aria-label="Close the conversation" onClick={onClose}>
          <X />
        </Button>
      </div>

      <div ref={log} role="log" aria-label={`Conversation with ${agent}`} className="flex max-h-[300px] flex-col gap-2 overflow-y-auto px-3.5 pt-1 pb-3">
        {transcript.isPending && <p className="text-xs text-muted-foreground">Loading…</p>}
        {transcript.error && <p className="text-xs text-destructive">{transcript.error.message}</p>}
        {transcript.data && lines.length === 0 && <p className="text-xs text-muted-foreground">{agent} hasn't said anything yet.</p>}
        {lines.map((l) =>
          l.role === 'tool' ? (
            <p key={l.seq} className="font-mono text-xs break-words text-muted-foreground">
              {l.text}
            </p>
          ) : (
            <p
              key={l.seq}
              className={
                l.role === 'you'
                  ? 'max-w-[85%] self-end rounded-lg bg-primary px-3 py-1.5 text-[13px] leading-normal whitespace-pre-wrap text-primary-foreground'
                  : 'max-w-[85%] self-start rounded-lg bg-muted px-3 py-1.5 text-[13px] leading-normal whitespace-pre-wrap'
              }
            >
              {l.text}
            </p>
          ),
        )}
        {working === 'working' && (
          <p className="self-start text-xs" style={{ color: 'var(--sp-run)' }}>
            {agent} is working…
          </p>
        )}
        {working === 'waiting' && (
          <p className="self-start text-xs" style={{ color: 'var(--sp-lit)' }}>
            {agent} waits for your decision above, and reads what you write after it.
          </p>
        )}
      </div>

      <div className="flex items-center gap-2 border-t px-3.5 py-2.5">
        <Input
          aria-label={`Write to ${agent}`}
          placeholder={`Write to ${agent}…`}
          value={draft}
          maxLength={20000}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && submit()}
        />
        <Button disabled={!draft.trim() || send.isPending} onClick={submit}>
          Send
        </Button>
      </div>
      {send.error && <p className="px-3.5 pb-2.5 text-xs text-destructive">{send.error.message}</p>}
    </div>
  )
}
