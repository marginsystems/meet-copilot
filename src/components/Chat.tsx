/** Live transcript / coach / system lines (Day 1+). */
export type ChatKind = "transcript" | "coach" | "system";

export interface ChatLine {
  id: string;
  kind: ChatKind;
  text: string;
  at: string;
}

interface Props {
  lines: ChatLine[];
}

export function Chat({ lines }: Props) {
  if (lines.length === 0) {
    return (
      <section className="panel chat">
        <h2>Live</h2>
        <p className="chat-empty">
          Transcript and coaching will appear here once capture and vad-proxy
          are wired (see docs/MVP_PLAN.md).
        </p>
      </section>
    );
  }

  return (
    <section className="panel chat">
      <h2>Live</h2>
      {lines.map((line) => (
        <div
          key={line.id}
          className={`chat-line${line.kind === "coach" ? " coach" : ""}`}
        >
          <div className="meta">
            {line.kind} · {line.at}
          </div>
          <div>{line.text}</div>
        </div>
      ))}
    </section>
  );
}
