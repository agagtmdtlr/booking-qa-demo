import { asset, keyMismatch, type CaseRecord, type Frame, type Results } from './data.ts';

export function Facts({ items }: { items: [string, string][] }) {
  return (
    <dl className="facts">
      {items.map(([name, value]) => <div key={name}><dt>{name}</dt><dd>{value}</dd></div>)}
    </dl>
  );
}

/** 실행 중에 찍은 화면. 누를 곳에는 표시를 그린다. */
export function Phone({ frame, label }: { frame: Frame | undefined; label: string }) {
  return (
    <figure className="phone">
      <div className="screen">
        {frame ? <img src={asset(frame.image)} alt={`${label}: ${frame.caption}`} width="390" height="640" /> : <p>찍어 둔 장면이 없어요.</p>}
        {frame?.tap && <span key={frame.image} className="tap" style={{ left: `${frame.tap.x * 100}%`, top: `${frame.tap.y * 100}%` }} />}
      </div>
      <figcaption><b>{label}</b> {frame?.caption}</figcaption>
    </figure>
  );
}

export interface RequirementRow {
  id: string;
  text: string;
  basis: 'reference' | 'own';
  cases: string[];
}

export function bookingRequirements({ requirements, cases }: Results): RequirementRow[] {
  const focus = cases.filter((c) => ['booking', 'pricing'].includes(c.feature));
  return [...new Set(focus.map((c) => c.requirement))].map((id) => ({
    id,
    ...requirements[id],
    cases: focus.filter((c) => c.requirement === id).map((c) => c.id),
  }));
}

export function SpecBoard({ rows, shown }: { rows: RequirementRow[]; shown: number }) {
  return (
    <div className="board">
      <p className="board-title">예약과 금액 사양에서 뽑은 TC</p>
      <ul className="spec-rows">
        {rows.map((row, i) => (
          <li key={row.id} className={i < shown ? 'on' : ''}>
            <p>{row.text}{row.basis === 'reference' && <span className="tag">네이버 예약 참고</span>}</p>
            <p className="ids">{row.cases.join(' ')}</p>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function RunBoard({ cases, features, done }: { cases: CaseRecord[]; features: Record<string, string>; done: number }) {
  const groups = Object.entries(features).map(([key, name]) => ({ name, list: cases.filter((c) => c.feature === key) }));
  const order = groups.flatMap((g) => g.list.map((c) => c.id));
  const finished = new Set(order.slice(0, done));
  const failed = cases.filter((c) => finished.has(c.id) && c.runs['1.0'].verdict !== 'pass').length;
  return (
    <div className="board">
      <p className="board-title">v1.0 실행 기록 <span>{finished.size}/{order.length}건, 실패 {failed}건</span></p>
      <dl className="run-rows">
        {groups.map(({ name, list }) => (
          <div key={name}>
            <dt>{name}</dt>
            <dd>
              {list.map((c) => {
                const state = !finished.has(c.id) ? 'wait' : c.runs['1.0'].verdict === 'pass' ? 'pass' : 'fail';
                return (
                  <span key={c.id} className={`chip ${state}`} title={c.title}>
                    {c.id.slice(3)}<i>{{ wait: '·', pass: '✓', fail: '✕' }[state]}</i>
                  </span>
                );
              })}
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

/** revealed: 그 TC의 마지막 장면에 왔을 때 비교와 판정을 보여 준다. */
export function CaseEvidence({ results, record, revealed }: { results: Results; record: CaseRecord; revealed: boolean }) {
  const mismatch = keyMismatch(record);
  const attempts = record.runs['1.0'].tests.find((t) => t.verdict === 'defect')?.attempts ?? [];
  const later = revealed ? undefined : 'later';
  return (
    <div className="evidence">
      <p className="case"><b>{record.id}</b> {record.title}</p>
      <dl className="facts">
        <div><dt>사양</dt><dd>{results.requirements[record.requirement].text}</dd></div>
        {mismatch && (
          <div className={later}>
            <dt>비교</dt>
            <dd>{mismatch.label}: 기대 <b>{mismatch.expected}</b>, 실제 <b className="defect">{mismatch.actual}</b></dd>
          </div>
        )}
        <div className={later}><dt>재현</dt><dd>{attempts.length}번 중 {attempts.filter((ok) => !ok).length}번 같은 값으로 실패</dd></div>
        <div className={later}><dt>판정</dt><dd><b className="badge defect">결함</b></dd></div>
      </dl>
    </div>
  );
}
