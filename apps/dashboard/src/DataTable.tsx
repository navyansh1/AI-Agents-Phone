import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Filter } from "lucide-react";

// Excel-style table: click a header to sort (A→Z, Z→A, off); the funnel opens a value list
// with search, Select all and Clear, like Excel's AutoFilter.
export type Column<T> = {
  key: string;
  label: string;
  /** Raw value used for sorting and filtering. */
  value: (row: T) => string | number;
  /** Text shown in the filter list (defaults to the value). */
  text?: (row: T) => string;
  render?: (row: T) => ReactNode;
  className?: string;
  filter?: boolean;
};

export function DataTable<T>({
  columns,
  rows,
  rowKey,
  onRow,
  empty,
}: {
  columns: Column<T>[];
  rows: T[];
  rowKey: (row: T) => string;
  onRow?: (row: T) => void;
  empty?: ReactNode;
}) {
  const [sort, setSort] = useState<{ key: string; dir: 1 | -1 } | null>(null);
  const [hidden, setHidden] = useState<Record<string, Set<string>>>({});
  const [open, setOpen] = useState<string | null>(null);

  const label = (c: Column<T>, r: T) => (c.text ? c.text(r) : String(c.value(r) ?? ""));
  const shown = useMemo(() => {
    const out = rows.filter((r) => columns.every((c) => !hidden[c.key]?.has(label(c, r))));
    if (sort) {
      const c = columns.find((x) => x.key === sort.key);
      if (c)
        out.sort((a, b) => {
          const x = c.value(a), y = c.value(b);
          return (typeof x === "number" && typeof y === "number" ? x - y : String(x).localeCompare(String(y))) * sort.dir;
        });
    }
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows, columns, hidden, sort]);

  const cycle = (key: string) =>
    setSort((s) => (!s || s.key !== key ? { key, dir: 1 } : s.dir === 1 ? { key, dir: -1 } : null));

  return (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>
            {columns.map((c) => {
              const sorted = sort?.key === c.key;
              const active = !!hidden[c.key]?.size;
              return (
                <th
                  key={c.key}
                  className={`${c.label ? "sortable" : ""} ${sorted ? "sorted" : ""}`}
                  style={{ position: "relative" }}
                  aria-sort={sorted ? (sort!.dir === 1 ? "ascending" : "descending") : "none"}
                >
                  {c.label && (
                    <span className="th-inner">
                      <span onClick={() => cycle(c.key)}>{c.label}</span>
                      <span className="sort" onClick={() => cycle(c.key)}>
                        {sorted ? (sort!.dir === 1 ? "▲" : "▼") : "↕"}
                      </span>
                      {c.filter !== false && (
                        <button
                          className={`filter-btn ${active ? "on" : ""}`}
                          aria-label={`Filter ${c.label}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            setOpen(open === c.key ? null : c.key);
                          }}
                        >
                          <Filter size={13} />
                        </button>
                      )}
                    </span>
                  )}
                  {open === c.key && (
                    <ValueFilter
                      values={[...new Set(rows.map((r) => label(c, r)))].sort((a, b) => a.localeCompare(b))}
                      hidden={hidden[c.key] ?? new Set()}
                      onChange={(next) => setHidden((h) => ({ ...h, [c.key]: next }))}
                      onSort={(dir) => setSort({ key: c.key, dir })}
                      onClose={() => setOpen(null)}
                    />
                  )}
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody>
          {shown.map((r) => (
            <tr
              key={rowKey(r)}
              tabIndex={onRow ? 0 : undefined}
              onClick={() => onRow?.(r)}
              onKeyDown={(e) => {
                if (e.key === "Enter") onRow?.(r);
              }}
            >
              {columns.map((c) => (
                <td key={c.key} className={c.className}>
                  {c.render ? c.render(r) : label(c, r)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {!shown.length && empty}
      {rows.length > 0 && shown.length < rows.length && (
        <p className="muted" style={{ padding: "10px 23px", margin: 0 }}>
          {shown.length} of {rows.length} shown ·{" "}
          <button className="quiet" style={{ padding: 0 }} onClick={() => setHidden({})}>
            Clear column filters
          </button>
        </p>
      )}
    </div>
  );
}

function ValueFilter({
  values,
  hidden,
  onChange,
  onSort,
  onClose,
}: {
  values: string[];
  hidden: Set<string>;
  onChange: (next: Set<string>) => void;
  onSort: (dir: 1 | -1) => void;
  onClose: () => void;
}) {
  const [q, setQ] = useState("");
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const away = (e: MouseEvent) => {
      if (box.current && !box.current.contains(e.target as Node)) onClose();
    };
    const esc = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("mousedown", away);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", away);
      document.removeEventListener("keydown", esc);
    };
  }, [onClose]);
  const list = values.filter((v) => v.toLowerCase().includes(q.toLowerCase()));
  return (
    <div className="col-filter" ref={box} onClick={(e) => e.stopPropagation()}>
      <div className="row">
        <button onClick={() => onSort(1)}>Sort A → Z</button>
        <button onClick={() => onSort(-1)}>Sort Z → A</button>
      </div>
      <input type="text" placeholder="Search" value={q} onChange={(e) => setQ(e.target.value)} autoFocus />
      <div className="row">
        <button onClick={() => onChange(new Set())}>Select all</button>
        <button onClick={() => onChange(new Set(values))}>Clear</button>
      </div>
      {list.map((v) => (
        <label key={v}>
          <input
            type="checkbox"
            checked={!hidden.has(v)}
            onChange={() => {
              const next = new Set(hidden);
              if (next.has(v)) next.delete(v);
              else next.add(v);
              onChange(next);
            }}
          />
          {v || "(blank)"}
        </label>
      ))}
    </div>
  );
}
