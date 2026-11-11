export function Leaf({ className = '' }: { className?: string }) {
  return <svg className={className} width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M20 4C9 2 3 7 5 14c2 7 14 5 15-10Z" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round"/><path d="m4 21 9-11" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round"/></svg>;
}

export function Sprout() {
  return <svg viewBox="0 0 160 110" fill="none" aria-hidden="true"><ellipse cx="80" cy="102" rx="42" ry="5" fill="currentColor" opacity=".1"/><path d="M81 100V50" stroke="currentColor" strokeWidth="3" strokeLinecap="round"/><path d="M80 69C43 74 37 45 39 34c25-3 45 8 41 35Z" fill="currentColor" opacity=".45"/><path d="M81 54C78 19 102 8 122 12c4 27-9 46-41 42Z" fill="currentColor" opacity=".8"/><path d="m82 54 23-24M80 70 54 49" stroke="var(--panel)" strokeWidth="1.7" opacity=".8"/></svg>;
}
