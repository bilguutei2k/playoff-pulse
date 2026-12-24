/**
 * Figures: a row of big numbers, each over a short gray label.
 *
 *   <Figures columns={5}>
 *     <Figure value="24–8" label="1st in the East" />
 *     <Figure value="58" unit="%" label="Playoffs" />
 *   </Figures>
 *
 * 68px at full width, 42 on a phone, where they stand three to a row (`phoneColumns` for
 * another count). A `unit` of % is raised; others print in place, "28.9" stays one string.
 */
export function Figures({
  columns,
  phoneColumns = 3,
  children,
}: {
  columns: number;
  phoneColumns?: number;
  children: React.ReactNode;
}) {
  return (
    <dl className="v-figs" style={{ "--v-figs": columns, "--v-figs-phone": phoneColumns } as React.CSSProperties}>
      {children}
    </dl>
  );
}

export function Figure({ value, unit, label }: { value: React.ReactNode; unit?: "%"; label: React.ReactNode }) {
  return (
    <div className="v-figure">
      <dt className="v-figure-note">{label}</dt>
      <dd className="v-figure-value">
        {value}
        {unit ? <small>{unit}</small> : null}
      </dd>
    </div>
  );
}
