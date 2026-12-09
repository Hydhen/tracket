import { agentStatus, TONE_COLOR, useSprocketTickets } from './useSprocket'

/** What a ticket's row says about its latest Sprocket run: Needs you, Agent running, Run failed. */
export function AgentChip({ issueKey }: { issueKey: string }) {
  const status = agentStatus(useSprocketTickets().byKey.get(issueKey))
  if (!status) return null
  const color = TONE_COLOR[status.tone]
  return (
    <span data-part="agent-chip" className="inline-flex shrink-0 items-center gap-1.5 font-medium" style={{ color }}>
      <span aria-hidden className="size-1.5 rounded-full" style={{ background: color }} />
      {status.label}
    </span>
  )
}
