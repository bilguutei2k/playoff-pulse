"use client";

/**
 * Switch: turns one step off and on. Ink with the square at the right is on.
 *
 *   <Switch on={injuries} onChange={setInjuries}>Injuries</Switch>
 */
export function Switch({ on, onChange, children }: { on: boolean; onChange: (on: boolean) => void; children: React.ReactNode }) {
  return (
    <button type="button" role="switch" aria-checked={on} className="v-switch" onClick={() => onChange(!on)}>
      <i aria-hidden />
      {children}
    </button>
  );
}
