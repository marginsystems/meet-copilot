/** User-supplied meeting goals for Day 4 coaching. */
export interface MeetingContext {
  goal: string;
  avoid: string;
  talkingPoints: string;
}

interface Props {
  value: MeetingContext;
  onChange: (next: MeetingContext) => void;
  disabled?: boolean;
}

export function ContextPanel({ value, onChange, disabled }: Props) {
  return (
    <section className="panel">
      <h2>Meeting context</h2>
      <div className="field">
        <label htmlFor="goal">Goal</label>
        <textarea
          id="goal"
          disabled={disabled}
          value={value.goal}
          placeholder="e.g. Close a $20k pilot by Friday"
          onChange={(e) => onChange({ ...value, goal: e.target.value })}
        />
      </div>
      <div className="field">
        <label htmlFor="avoid">Avoid</label>
        <textarea
          id="avoid"
          disabled={disabled}
          value={value.avoid}
          placeholder="Topics or promises to avoid"
          onChange={(e) => onChange({ ...value, avoid: e.target.value })}
        />
      </div>
      <div className="field">
        <label htmlFor="talking">Talking points</label>
        <textarea
          id="talking"
          disabled={disabled}
          value={value.talkingPoints}
          placeholder="Points to hit during the call"
          onChange={(e) => onChange({ ...value, talkingPoints: e.target.value })}
        />
      </div>
    </section>
  );
}
