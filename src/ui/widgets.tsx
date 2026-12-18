import { useEffect, useRef, useState } from 'react';

/** Large numeric input: commits on blur/Enter, accepts Arabic digits, reverts when invalid. */
export function NumField(props: { label: string; value: number; onCommit: (n: number) => void; min?: number; step?: number; testId?: string }) {
  const [text, setText] = useState(String(props.value));
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => setText(String(Math.round(props.value * 10) / 10)), [props.value]);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);
  /** Commit what is typed even if the field never loses focus (a thumb that wanders off the keyboard). */
  const commitSoon = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => { if (timer.current) { timer.current = null; commit(); } }, 700);
  };
  const commit = () => {
    const t = text.replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).replace(/[٫,]/g, '.');
    const n = Number(t);
    if (t.trim() === '' || !Number.isFinite(n) || (props.min !== undefined && n < props.min)) {
      setText(String(props.value));
      return;
    }
    if (n !== props.value) props.onCommit(n);
  };
  return (
    <label className="f">
      {props.label}
      <input
        data-testid={props.testId}
        inputMode="decimal"
        value={text}
        onChange={(e) => { setText(e.target.value); commitSoon(); }}
        onBlur={commit}
        onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }}
      />
    </label>
  );
}

export function Select<T extends string | number>(props: { label: string; value: T; options: Array<[T, string]>; onChange: (v: T) => void }) {
  return (
    <label className="f">
      {props.label}
      <select value={String(props.value)} onChange={(e) => {
        const raw = e.target.value;
        const hit = props.options.find(([v]) => String(v) === raw);
        if (hit) props.onChange(hit[0]);
      }}>
        {props.options.map(([v, l]) => <option key={String(v)} value={String(v)}>{l}</option>)}
      </select>
    </label>
  );
}
