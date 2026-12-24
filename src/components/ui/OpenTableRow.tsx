"use client";

import { useId, useState } from "react";
import { Plus } from "@/components/ui/OpenRow";

/**
 * OpenTableRow: a table row that opens in place, in a <table className="v-table v-table-open">.
 * It renders two rows: yours, with a button in the row's heading and a plus at the end, then
 * the panel's across the table. A press anywhere in the row but on a link opens it; the
 * keyboard and a screen reader use the button (aria-expanded).
 *
 *   <OpenTableRow
 *     name="Luka Dončić"                 the button, in the row's <th>
 *     before={<td>1</td>}                cells before the heading
 *     cells={<><td>33.9</td>…</>}        cells after it
 *     columns={17}                       how many columns the table has, the plus's included
 *   >
 *     … the panel …
 *   </OpenTableRow>
 *
 * Server parts can pass finished cells and panels. For a long table whose panels are heavy, let
 * a client parent hold which row is open: pass `open` and `onToggle`, and children only for
 * that row. End the head with <th><span className="sr-only">Open</span></th> for the plus.
 */
export function OpenTableRow({
  name,
  before,
  cells,
  columns,
  children,
  defaultOpen = false,
  open: controlled,
  onToggle,
  id,
}: {
  name: React.ReactNode;
  before?: React.ReactNode;
  cells?: React.ReactNode;
  columns: number;
  children: React.ReactNode;
  defaultOpen?: boolean;
  open?: boolean;
  onToggle?: (open: boolean) => void;
  id?: string;
}) {
  const [own, setOwn] = useState(defaultOpen);
  const open = controlled ?? own;
  const panel = useId();
  const toggle = () => {
    if (controlled === undefined) setOwn(!open);
    onToggle?.(!open);
  };
  return (
    <>
      <tr
        id={id}
        className="v-open-row"
        data-open={open ? "" : undefined}
        onClick={(event) => {
          // A link in the row keeps its press, and so does a selection the reader is making.
          if ((event.target as Element).closest("a, button") || window.getSelection()?.toString()) return;
          toggle();
        }}
      >
        {before}
        <th scope="row">
          <button type="button" className="v-open-btn" aria-expanded={open} aria-controls={open ? panel : undefined} onClick={toggle}>
            {name}
          </button>
        </th>
        {cells}
        <td className="v-open-end">
          <Plus />
        </td>
      </tr>
      {open ? (
        <tr id={panel} className="v-open-body">
          <td colSpan={columns}>{children}</td>
        </tr>
      ) : null}
    </>
  );
}
