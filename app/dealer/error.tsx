'use client';

export default function DealerError({ reset }: { error: Error; reset: () => void }) {
  return (
    <div className="panel grid justify-items-start gap-3">
      <h1>This page did not load</h1>
      <p className="text-mute">Your data is safe. Try loading it again.</p>
      <button className="btn btn-gold" onClick={() => reset()}>Try again</button>
    </div>
  );
}
