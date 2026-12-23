'use client';

import { useState } from 'react';
import { api, carName, useAction, useApi } from '@/lib/client';
import { ErrorNote, PageHead } from '@/components/app/ui';

const STARTERS = ['How many cars do I have in stock?', 'What is my profit?', 'How is my team doing?', 'Give me a summary'];

export function Ask() {
  const { data: cars } = useApi<any[]>('/api/vehicles');
  const [vehicleId, setVehicleId] = useState('');
  const [question, setQuestion] = useState('');
  const [thread, setThread] = useState<Array<{ q: string; a: string; why: string[] }>>([]);
  const { busy, error, run } = useAction();

  const ask = (q: string) => run(async () => {
    const res = await api('/api/copilot/ask', 'POST', { question: q, vehicleId: vehicleId || undefined });
    setThread((t) => [{ q, a: res.answer, why: res.reasoning }, ...t]);
    setQuestion('');
  });

  return (
    <>
      <PageHead title="Ask" note="Answers come from your own cars, customers and sales. It understands questions about stock, price, buying, profit and VINs." />
      <div className="max-w-[760px]">
        <form className="panel grid gap-3" onSubmit={(e) => { e.preventDefault(); void ask(question.trim()); }}>
          <select className="field" aria-label="About which car" value={vehicleId} onChange={(e) => setVehicleId(e.target.value)}><option value="">About my whole business</option>{cars?.map((v) => <option key={v.id} value={v.id}>About the {carName(v)}</option>)}</select>
          <div className="grid gap-2 sm:grid-cols-[1fr_auto]"><input className="field" aria-label="Your question" required maxLength={500} value={question} onChange={(e) => setQuestion(e.target.value)} placeholder={vehicleId ? 'What should I price it at?' : 'What is my profit?'} /><button className="btn btn-gold" disabled={busy || !question.trim()}>{busy ? 'Looking…' : 'Ask'}</button></div>
          <div className="flex flex-wrap gap-2">{(vehicleId ? ['Should I buy it?', 'What price should I ask?', 'Any VIN problems?'] : STARTERS).map((s) => <button key={s} type="button" className="btn btn-line text-sm" disabled={busy} onClick={() => ask(s)}>{s}</button>)}</div>
          <ErrorNote>{error}</ErrorNote>
        </form>
        <ul className="mt-5 grid gap-4" aria-live="polite">{thread.map((t, i) => <li key={thread.length - i} className="panel"><p className="text-mute">{t.q}</p><p className="mt-1 text-lg font-semibold">{t.a}</p>{t.why.length ? <ul className="mt-2 text-sm text-mute">{t.why.map((w) => <li key={w}>{w}</li>)}</ul> : null}</li>)}</ul>
      </div>
    </>
  );
}
