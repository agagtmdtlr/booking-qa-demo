import {
  REPO, VERDICT_NAMES, asset, codePage, countOf, defectsOf, formatDuration,
  type CaseRecord, type Results, type TestRecord, type Verdict, type Version,
} from './data.ts';
import { ProofCard } from './ProofCard.tsx';

const SEVERITY = { critical: '심각', major: '중요', minor: '경미' };

const RULES: { verdict: Verdict; when: string }[] = [
  { verdict: 'pass', when: '처음 실행에서 모든 확인이 사양과 같음' },
  { verdict: 'defect', when: '세 번 모두 같은 값으로 사양과 다름' },
  { verdict: 'environment', when: '사양과 비교하기 전에 접속이 끊김' },
  { verdict: 'unsure', when: '실행할 때마다 결과가 다르거나 중간에 멈춤. 사람이 확인' },
];

const Badge = ({ verdict }: { verdict: Verdict }) => <span className={`badge ${verdict}`}>{VERDICT_NAMES[verdict]}</span>;

const passedOf = (cases: CaseRecord[], version: Version) => cases.filter((c) => c.runs[version].verdict === 'pass').length;

export function ResultList({ results }: { results: Results }) {
  const { methods, cases, detection, releases, environment } = results;
  const { planted, found, extra } = detection;
  // 방법에 연결하지 않은 결함이 나오면 빠뜨리지 않고 따로 보여 준다.
  const others = defectsOf(results).filter((c) => !methods.some((m) => m.case === c.id));
  const fixed = passedOf(cases, '1.1');

  return (
    <section id="results" className="results" aria-labelledby="results-title">
      <h2 id="results-title">
        테스트 {cases.length}건을 돌려 숨긴 결함 {planted}건{found === planted ? '을 모두' : ` 가운데 ${found}건을`} 찾았어요
      </h2>
      <p className="lead">
        {fixed === cases.length ? `고친 버전에서는 ${cases.length}건 모두 통과했어요.` : `고친 버전에서는 ${fixed}건이 통과했어요.`}{' '}
        {extra.length > 0 ? `심지 않은 곳에서 결함으로 나온 것이 ${extra.length}건 있어요.` : '잘못 잡은 결함은 없어요.'} 기능을 누르면 테스트 케이스(TC)와 근거가 나와요.
      </p>
      {others.length > 0 && <p className="lead">그 밖에 찾은 결함: {others.map((c) => `${c.id} ${c.title}`).join(', ')}</p>}

      <div className="board-head" aria-hidden="true"><span>기능</span><span>v1.0 결함을 숨긴 버전</span><span>v1.1 고친 버전</span></div>
      <div className="groups">
        {Object.entries(results.features).map(([key, name]) => (
          <Group key={key} name={name} cases={cases.filter((c) => c.feature === key)} results={results} />
        ))}
      </div>
      <p className="legend"><i className="cell pass" /> 통과 <i className="cell defect">✕</i> 결함</p>

      <ProofCard proof={results.proof} />

      <p className="limits">
        <b>이 구조로 찾기 어려운 이슈</b> 여러 명이 마지막 한 자리를 동시에 예약하는 문제(실제 서버가 없어 재현할 수 없음), 사양에 적혀 있지 않은 문제
      </p>

      <details className="more-info">
        <summary>실행 방법과 판정 기준</summary>
        <dl className="facts setup">
          <div><dt>집중한 곳</dt><dd>정원, 시간, 금액이 얽혀 틀리면 손해가 큰 예약</dd></div>
          <div><dt>코드 구조</dt><dd>예약, 금액, 탐색, 로그인을 모듈로 나눠 바뀐 기능의 파일만 고치기</dd></div>
          <div><dt>실행</dt><dd>{environment.runner}에서 Playwright 테스트 {releases['1.0'].tests}개를 버전마다 {formatDuration(releases['1.0'].durationMs)}, {formatDuration(releases['1.1'].durationMs)}</dd></div>
          <div><dt>작성</dt><dd>따로 표시하지 않은 TC는 AI 에이전트가 작성</dd></div>
        </dl>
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
      </details>
    </section>
  );
}

/** 기능 하나의 결과. 칸 하나가 TC 하나이고, 펼치면 TC 목록이 나온다. */
function Group({ name, cases, results }: { name: string; cases: CaseRecord[]; results: Results }) {
  return (
    <details className="group" data-testid="group">
      <summary>
        <span className="feature"><b>{name}</b> <small>{cases.length}건</small></span>
        {(['1.0', '1.1'] as const).map((version) => {
          const passed = passedOf(cases, version);
          const wrong = cases.length - passed;
          return (
            <span key={version} className="strip">
              <small className="version">v{version}</small>
              <span className="cells" aria-hidden="true">
                {cases.map((c) => {
                  const { verdict } = c.runs[version];
                  return <i key={c.id} className={`cell ${verdict}`}>{verdict === 'pass' ? '' : verdict === 'defect' ? '✕' : '?'}</i>;
                })}
              </span>
              <span className={wrong ? 'count wrong' : 'count'}>
                {wrong ? cases.filter((c) => c.runs[version].verdict !== 'pass').map((c) => `${c.id} ${VERDICT_NAMES[c.runs[version].verdict]}`).join(', ') : '모두 통과'}
              </span>
            </span>
          );
        })}
      </summary>
      <ul className="cases">
        {cases.map((c) => (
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
    </details>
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
