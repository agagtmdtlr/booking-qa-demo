import { formatTime, type Proof } from './data.ts';

const Value = ({ expected, actual }: { expected: string; actual: string | null }) => {
  if (actual === null) return <td>확인 필요</td>;
  const ok = actual === expected;
  return <td className={ok ? undefined : 'ng'}><span className="mark">{ok ? '✓' : '✕'}</span> {actual}</td>;
};

/** 테스트마다 기대한 금액, 지금 코드와 일부러 틀리게 바꾼 사본의 결과를 나란히 놓은 표 */
export function ProofTable({ proof }: { proof: Proof }) {
  return (
    <table className="tries proof-table">
      <thead><tr><th scope="col">취소 시점</th><th scope="col">기대 환불</th><th scope="col">지금 코드</th><th scope="col">틀리게 바꾼 코드</th></tr></thead>
      <tbody>
        {proof.cases.map((c) => (
          <tr key={c.id} data-testid="proof">
            <th scope="row">{c.days}일 전</th>
            <td>{c.expected}</td>
            <Value expected={c.expected} actual={c.normal} />
            <Value expected={c.expected} actual={c.altered} />
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** 규칙, 고른 이유, 확인한 결과, 코드(접힘) 순서로 보여 준다. */
export function ProofCard({ proof }: { proof: Proof }) {
  const { rule, why, change, altered, cases } = proof;
  const caught = cases.filter((c) => c.altered !== c.expected).map((c) => `${c.days}일 전`);

  return (
    <section className="proof" aria-labelledby="proof-title">
      <h2 id="proof-title">직접 고른 테스트가 결함을 잡는지도 확인했어요</h2>
      <div className="proof-body">
        <dl className="facts setup">
          <div><dt>규칙</dt><dd>{rule}</dd></div>
          <div><dt>고른 이유</dt><dd>{why}</dd></div>
          <div>
            <dt>확인</dt>
            <dd>
              사본의 코드를 일부러 <code>{change.from}</code>에서 <code>{change.to}</code>로 바꿨더니{' '}
              <b>{caught.join(', ')} 테스트만 실패했어요.</b>
            </dd>
          </div>
        </dl>
        <div>
          <ProofTable proof={proof} />
          <p className="after">
            사본은 {formatTime(altered.ranAt)}에 따로 돌렸고, 공개된 스토어는 그대로예요. <a href={altered.runUrl}>실행 기록</a>
          </p>
        </div>
      </div>
      <div className="codes">
        {cases.map((c) => (
          <details key={c.id}>
            <summary>{c.id} 코드 보기<span className="tag">{c.author}</span></summary>
            <pre tabIndex={0}><code>{c.code}</code></pre>
          </details>
        ))}
      </div>
    </section>
  );
}
