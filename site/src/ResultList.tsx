import {
  REPO, VERDICT_NAMES, asset, countOf, defectsOf, formatTime, keyMismatch,
  type CaseRecord, type Results, type TestRecord, type Verdict,
} from './data.ts';

const SEVERITY = { critical: '심각', major: '중요', minor: '경미' };

const RULES: { verdict: Verdict; when: string }[] = [
  { verdict: 'pass', when: '처음 실행에서 모든 확인이 사양과 같음' },
  { verdict: 'defect', when: '세 번 모두 같은 값으로 사양과 다름' },
  { verdict: 'environment', when: '사양과 비교하기 전에 접속이 끊김' },
  { verdict: 'unsure', when: '실행할 때마다 결과가 다르거나 중간에 멈춤. 사람이 확인' },
];

const Badge = ({ verdict }: { verdict: Verdict }) => <span className={`badge ${verdict}`}>{VERDICT_NAMES[verdict]}</span>;

export function ResultList({ results }: { results: Results }) {
  const defects = defectsOf(results);
  const { planted, found, extra } = results.detection;
  const fixed = defects.filter((c) => c.runs['1.1'].verdict === 'pass').length;

  return (
    <section id="results" className="results" aria-labelledby="results-title">
      <h2 id="results-title">
        TC {results.cases.length}건으로 결함 {defects.length}건을 찾았고, {fixed === defects.length ? '고친 버전에서 모두 통과했어요' : `${fixed}건이 고쳐졌어요`}
      </h2>
      <p className="lead">
        {formatTime(results.ranAt)} 실행. v1.0에 일부러 숨겨 둔 결함 {planted}건 가운데 {found}건을 찾았고,{' '}
        {extra.length > 0 ? `숨겨 둔 것이 아닌데 결함으로 나온 것이 ${extra.length}건 있어요.` : '잘못 잡은 것은 없어요.'}
      </p>

      <h3>찾은 결함</h3>
      <ul className="defects">
        {defects.map((c) => <Defect key={c.id} record={c} results={results} />)}
      </ul>

      <h3>판정 기준</h3>
      <table className="rules">
        <thead><tr><th scope="col">판정</th><th scope="col">이럴 때</th><th scope="col">v1.0</th><th scope="col">v1.1</th></tr></thead>
        <tbody>
          {RULES.map(({ verdict, when }) => (
            <tr key={verdict}>
              <th scope="row"><Badge verdict={verdict} /></th>
              <td>{when}</td>
              <td>{countOf(results, '1.0', verdict)}건</td>
              <td>{countOf(results, '1.1', verdict)}건</td>
            </tr>
          ))}
        </tbody>
      </table>

      <h3>수행한 TC {results.cases.length}건</h3>
      <p className="lead">누르면 근거 사양과 수행한 동작이 나와요.</p>
      {Object.entries(results.features).map(([key, name]) => (
        <div key={key} className="group">
          <h4>{name}</h4>
          <ul className="cases">
            {results.cases.filter((c) => c.feature === key).map((c) => (
              <li key={c.id} data-testid="case">
                <details>
                  <summary>
                    <span className="id">{c.id}</span>
                    <span className="title">{c.title}</span>
                    <span className="marks">
                      <span><small>v1.0</small> <Badge verdict={c.runs['1.0'].verdict} /></span>
                      <span><small>v1.1</small> <Badge verdict={c.runs['1.1'].verdict} /></span>
                    </span>
                  </summary>
                  <Evidence record={c} results={results} />
                </details>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </section>
  );
}

function Defect({ record, results }: { record: CaseRecord; results: Results }) {
  const mismatch = keyMismatch(record);
  return (
    <li data-testid="defect">
      <details>
        <summary>
          <span className="defect-head">
            <span className={`severity ${record.severity}`}>{SEVERITY[record.severity]} {record.priority}</span>
            <span className="title">{record.title}</span>
          </span>
          {mismatch && (
            <span className="compare">
              <span>{mismatch.label}</span>
              <span>기대 <b>{mismatch.expected}</b></span>
              <span>실제 <b className="defect">{mismatch.actual}</b></span>
            </span>
          )}
          <span className="after">{record.id}, v1.1에서 {VERDICT_NAMES[record.runs['1.1'].verdict]} <u>근거 보기</u></span>
        </summary>
        <Evidence record={record} results={results} />
      </details>
    </li>
  );
}

function Evidence({ record, results }: { record: CaseRecord; results: Results }) {
  const { text, basis } = results.requirements[record.requirement];
  const defect = record.runs['1.0'].verdict === 'defect';
  return (
    <div className="detail">
      <dl className="facts">
        <div>
          <dt>근거 사양</dt>
          <dd>
            {text} <a href={`${REPO}/blob/main/docs/SPEC_AND_TC.md`}>{record.requirement}</a>
            {basis === 'reference' && <span className="tag">네이버 예약 참고</span>}
          </dd>
        </div>
        <div><dt>기대 결과</dt><dd>{record.expected}</dd></div>
        <div><dt>위험</dt><dd>{record.risk}</dd></div>
      </dl>
      {record.runs['1.0'].tests.map((t) => <TestDetail key={t.layer + t.title} test={t} />)}
      {defect && (
        <p className="links">
          같은 TC를 v1.1에서 다시 돌린 결과는 <Badge verdict={record.runs['1.1'].verdict} />이에요.{' '}
          <a href={`${REPO}/issues?q=${encodeURIComponent(`label:${record.id.toLowerCase()}`)}`}>GitHub 이슈</a>
        </p>
      )}
    </div>
  );
}

function TestDetail({ test }: { test: TestRecord }) {
  const wrong = new Map(test.mismatches.map((m) => [m.label, m]));
  return (
    <section className="test">
      <h5>{test.layer} 테스트: {test.title}</h5>
      <p><Badge verdict={test.verdict} /> {test.reason}</p>
      <ol className="log">
        {test.steps.map((s, i) => {
          const m = s.kind === 'check' && !s.ok ? wrong.get(s.title) : undefined;
          return (
            <li key={i} className={s.kind === 'step' ? 'do' : s.ok ? 'ok' : 'ng'}>
              {s.kind === 'check' && <b>{s.ok ? '맞음' : '다름'}</b>} {s.title}
              {m && <span>: 기대 <b>{m.expected}</b>, 실제 <b className="defect">{m.actual}</b></span>}
            </li>
          );
        })}
      </ol>
      {test.capture && (
        <a className="capture" href={asset(test.capture)}>
          <img src={asset(test.capture)} alt={`${test.title}: 실패한 순간의 화면`} loading="lazy" />
        </a>
      )}
    </section>
  );
}
