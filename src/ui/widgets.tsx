import { useEffect, useRef, useState } from 'react';

/** Large numeric input: commits on blur/Enter, accepts Arabic digits, reverts when invalid. */
export function NumField(props: { label: string; value: number; onCommit: (n: number) => void; min?: number; step?: number; testId?: string; hint?: string }) {
  const [text, setText] = useState(String(props.value));
  const latest = useRef(String(props.value));
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    const t = String(Math.round(props.value * 10) / 10);
    setText(t);
    latest.current = t;
  }, [props.value]);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);
  /** Commit what is typed even if the field never loses focus (a thumb that wanders off the keyboard). */
  const commitSoon = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => { timer.current = null; commit(); }, 900);
  };
  /** Commits the newest text, never a prefix captured by an earlier keystroke. */
  const commit = () => {
    if (timer.current) { clearTimeout(timer.current); timer.current = null; }
    const t = latest.current.replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).replace(/[٫,]/g, '.');
    const n = Number(t);
    if (t.trim() === '' || !Number.isFinite(n) || (props.min !== undefined && n < props.min)) {
      setText(String(props.value));
      latest.current = String(props.value);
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
        onChange={(e) => { latest.current = e.target.value; setText(e.target.value); commitSoon(); }}
        onBlur={commit}
        onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }}
      />
      {props.hint ? <span className="hint">{props.hint}</span> : null}
    </label>
  );
}

export function Select<T extends string | number>(props: { label: string; value: T; options: Array<[T, string]>; onChange: (v: T) => void; testId?: string }) {
  return (
    <label className="f">
      {props.label}
      <select data-testid={props.testId} value={String(props.value)} onChange={(e) => {
        const raw = e.target.value;
        const hit = props.options.find(([v]) => String(v) === raw);
        if (hit) props.onChange(hit[0]);
      }}>
        {props.options.map(([v, l]) => <option key={String(v)} value={String(v)}>{l}</option>)}
      </select>
    </label>
  );
}

/**
 * A number the project may not hold at all.
 *
 * The bar length is a purchase order: the app may not print 6000 as if he had chosen it. Empty is a state of its own —
 * «مش متحدد» — and it is what the field shows until he types a number, so the one screen he works from and the paper
 * agree about what is a choice and what is a default.
 */
export function OptionalNumField(props: { label: string; value: number | undefined; onCommit: (n: number | undefined) => void; min?: number; testId?: string; hint?: string; emptyLabel?: string }) {
  const shown = (v: number | undefined): string => (v === undefined ? '' : String(Math.round(v * 10) / 10));
  const [text, setText] = useState(shown(props.value));
  const latest = useRef(shown(props.value));
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => { const t = shown(props.value); setText(t); latest.current = t; }, [props.value]);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);
  const commitSoon = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => { timer.current = null; commit(); }, 900);
  };
  const commit = () => {
    if (timer.current) { clearTimeout(timer.current); timer.current = null; }
    const t = latest.current.replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).replace(/[٫,]/g, '.');
    // Empty is a decision too: it takes the value out of the project rather than keeping the last number.
    if (t.trim() === '') { if (props.value !== undefined) props.onCommit(undefined); return; }
    const n = Number(t);
    if (!Number.isFinite(n) || (props.min !== undefined && n < props.min)) {
      setText(shown(props.value));
      latest.current = shown(props.value);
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
        placeholder={props.emptyLabel ?? 'مش متحدد'}
        value={text}
        onChange={(e) => { latest.current = e.target.value; setText(e.target.value); commitSoon(); }}
        onBlur={commit}
        onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }}
      />
      {props.hint ? <span className="hint">{props.hint}</span> : null}
    </label>
  );
}
