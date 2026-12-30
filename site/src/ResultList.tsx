import {
  REPO, VERDICT_NAMES, asset, codePage, countOf, defectsOf, formatDuration, formatTime,
  type CaseRecord, type Method, type Results, type TestRecord, type Verdict,
} from './data.ts';
import { ProofCard } from './ProofCard.tsx';
import { TryTable } from './stages.tsx';

const SEVERITY = { critical: '심각', major: '중요', minor: '경미' };

const RULES: { verdict: Verdict; when: string }[] = [
  { verdict: 'pass', when: '처음 실행에서 모든 확인이 사양과 같음' },
  { verdict: 'defect', when: '세 번 모두 같은 값으로 사양과 다름' },
  { verdict: 'environment', when: '사양과 비교하기 전에 접속이 끊김' },
  { verdict: 'unsure', when: '실행할 때마다 결과가 다르거나 중간에 멈춤. 사람이 확인' },
];

const Badge = ({ verdict }: { verdict: Verdict }) => <span className={`badge ${verdict}`}>{VERDICT_NAMES[verdict]}</span>;

export function ResultList({ results }: { results: Results }) {
  const { methods, cases, detection, releases, environment } = results;
  const { planted, found, extra } = detection;
  const defects = defectsOf(results);
  // 방법에 연결하지 않은 결함이 나오면 빠뜨리지 않고 따로 보여 준다.
  const others = defects.filter((c) => !methods.some((m) => m.case === c.id));
  const caught = methods.filter((m) => defects.some((c) => c.id === m.case)).length;

  return (
    <section id="results" className="results" aria-labelledby="results-title">
      <h2 id="results-title">적용해 보니 구조 {methods.length}가지가 이슈 {caught}건을 탐지했어요</h2>
      <p className="lead">
        v1.0에 일부러 심은 결함 {planted}건 가운데 {found}건을 찾았고,{' '}
        {extra.length > 0 ? `심지 않은 곳에서 결함으로 나온 것이 ${extra.length}건 있어요.` : '잘못 잡은 것은 없어요.'} {formatTime(results.ranAt)} 실행이에요.
      </p>

      <ul className="methods">
        {methods.map((method) => (
          <MethodCard key={method.id} method={method} record={cases.find((c) => c.id === method.case)!} results={results} />
        ))}
      </ul>
      {others.length > 0 && <p className="lead">그 밖에 찾은 결함: {others.map((c) => `${c.id} ${c.title}`).join(', ')}</p>}

      <ProofCard proof={results.proof} />

      <p className="limits">
        <b>이 구조로 탐지하기 어려운 이슈</b> 마지막 한 자리에 여러 명이 동시에 예약하는 문제는 실제 서버가 없어 여기서 재현할 수 없어요. 사양에 적혀 있지 않은 문제도 이 방법만으로는 놓칠 수 있어요.
      </p>

      <h3>이렇게 돌렸어요</h3>
      <dl className="facts setup">
        <div><dt>집중한 곳</dt><dd>정원, 시간, 금액이 얽혀 틀리면 손해가 큰 예약</dd></div>
        <div><dt>코드 구조</dt><dd>예약, 금액, 탐색, 로그인을 모듈로 나눠 바뀐 기능의 파일만 고치기</dd></div>
        <div><dt>실행</dt><dd>{environment.runner}에서 Playwright 테스트 {releases['1.0'].tests}개를 버전마다 {formatDuration(releases['1.0'].durationMs)}, {formatDuration(releases['1.1'].durationMs)}</dd></div>
      </dl>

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
      <p className="lead">누르면 근거 사양과 수행한 동작이 나와요. 따로 표시하지 않은 TC는 AI 에이전트가 작성했어요.</p>
      {Object.entries(results.features).map(([key, name]) => (
        <div key={key} className="group">
          <h4>{name}</h4>
          <ul className="cases">
            {results.cases.filter((c) => c.feature === key).map((c) => (
              <li key={c.id} data-testid="case">
                <details>
                  <summary>
                    <span className="id">{c.id}</span>
                    <span className="title">{c.title}{c.author && <span className="tag">{c.author}</span>}</span>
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

function MethodCard({ method, record, results }: { method: Method; record: CaseRecord; results: Results }) {
  return (
    <li data-testid="method">
      <div className="method-text">
        <h3>{method.issue}</h3>
        <p><b>{method.structure}</b> {method.how}</p>
        <p className="after">
          적용 사례 {record.id}: v1.0 <Badge verdict={record.runs['1.0'].verdict} /> v1.1 <Badge verdict={record.runs['1.1'].verdict} />
        </p>
      </div>
      <TryTable method={method} />
      <details>
        <summary>{record.id}의 근거 보기</summary>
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
        <div><dt>위험</dt><dd>{SEVERITY[record.severity]}({record.priority}). {record.risk}</dd></div>
      </dl>
      {record.runs['1.0'].tests.map((t) => <TestDetail key={t.layer + t.title} test={t} />)}
      <p className="links"><a href={codePage(record.id)}>{record.id} 테스트 코드 보기</a></p>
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
