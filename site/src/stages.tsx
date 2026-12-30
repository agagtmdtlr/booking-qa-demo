import { VERDICT_NAMES, asset, defectsOf, plain, type Frame, type Method, type Results, type Version } from './data.ts';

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

/** 시도마다 기대와 실제를 나란히 놓은 표. shown보다 뒤의 실제 값은 아직 가려 둔다. */
export function TryTable({ method, version = '1.0', shown = method.tries.length }: { method: Method; version?: Version; shown?: number }) {
  return (
    <table className="tries">
      <thead><tr><th scope="col">시도</th><th scope="col">기대</th><th scope="col">실제 (v{version})</th></tr></thead>
      <tbody>
        {method.tries.map(({ name, expected, actual }, i) => {
          const value = actual[version];
          const ok = value === expected;
          return (
            <tr key={name} className={ok ? '' : 'ng'}>
              <th scope="row">{name}</th>
              <td>{plain(expected)}</td>
              {i < shown ? (
                <td className="on"><span className="mark">{ok ? '✓' : '✕'}</span> {value === null ? '확인 못 함' : plain(value)}</td>
              ) : (
                <td className="later">…</td>
              )}
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

/** 실패를 세 번 재현한 기록과 거기서 나온 판정 */
export function SortBoard({ results, shown }: { results: Results; shown: number }) {
  const defects = defectsOf(results);
  return (
    <div className="board">
      <p className="board-title">v1.0에서 실패한 TC <span>처음 실행 + 재현 2번</span></p>
      <ul className="sort-rows">
        {defects.map((c, i) => {
          const attempts = c.runs['1.0'].tests.find((t) => t.verdict === 'defect')!.attempts;
          return (
            <li key={c.id} className={i < shown ? 'on' : ''}>
              <span className="id">{c.id}</span>
              <span className="runs">{attempts.map((ok, n) => <i key={n} className={ok ? 'ok' : 'ng'}>{ok ? '✓' : '✕'}</i>)}</span>
              <span className={`badge ${c.runs['1.0'].verdict}`}>{VERDICT_NAMES[c.runs['1.0'].verdict]}</span>
            </li>
          );
        })}
      </ul>
      <dl className="rule-rows">
        <div><dt><span className="badge defect">결함</span></dt><dd>매번 같은 값으로 사양과 다름</dd></div>
        <div><dt><span className="badge environment">환경 문제</span></dt><dd>비교하기 전에 접속이 끊김</dd></div>
        <div><dt><span className="badge unsure">확인 필요</span></dt><dd>돌릴 때마다 결과가 다름</dd></div>
      </dl>
    </div>
  );
}
