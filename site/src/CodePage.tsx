import { useEffect, useState, type ReactNode } from 'react';
import { BASE, REPO, VERDICT_NAMES, sourceUrl, type Results, type TestCode } from './data.ts';

/** 테스트가 불러 쓰는 파일이 하는 일 */
const ROLES: Record<string, string> = {
  'tests/features/auth.ts': '로그인 화면 조작',
  'tests/features/search.ts': '목록과 검색 화면 조작',
  'tests/features/booking.ts': '예약과 내 예약 화면 조작',
  'tests/features/pricing.ts': '쿠폰과 금액 화면 조작',
  'tests/features/qa-panel.ts': '이슈 제보 패널 조작',
  'tests/helpers/api.ts': 'API 요청',
  'tests/helpers/data.ts': '계정, 상품, 날짜 같은 테스트 값',
  'tests/helpers/fixtures.ts': '로그인 같은 준비',
};

const idFromHash = (code: TestCode) => {
  const id = decodeURIComponent(location.hash.slice(1));
  return code.tests.some((t) => t.case === id) ? id : null;
};

export function CodePage({ results, code }: { results: Results; code: TestCode }) {
  const [id, setId] = useState(() => idFromHash(code) ?? results.cases[0].id);
  useEffect(() => {
    const follow = () => setId((now) => idFromHash(code) ?? now);
    addEventListener('hashchange', follow);
    return () => removeEventListener('hashchange', follow);
  }, [code]);

  const record = results.cases.find((c) => c.id === id)!;
  const tests = code.tests.filter((t) => t.case === id);
  const uses = [...new Set(tests.flatMap((t) => t.uses))];
  const groups = Object.entries(results.features).map(([key, name]) => ({ name, cases: results.cases.filter((c) => c.feature === key) }));

  return (
    <>
      <header className="top">
        <p className="brand"><img src={`${BASE}favicon.svg`} alt="" width="26" height="26" />하루예약 QA 데모</p>
        <nav aria-label="주요 메뉴">
          <a href={BASE}>데모로 돌아가기</a>
          <a href={`${REPO}/tree/${results.commit ?? 'main'}/tests`}>GitHub</a>
        </nav>
      </header>
      <main className="code-page">
        <section className="intro">
          <h1>테스트 코드</h1>
          <p>테스트 케이스(TC)를 고르면 실제로 돌아간 Playwright 코드가 나와요.</p>
        </section>

        <label className="pick">
          TC 고르기
          <select value={id} onChange={(e) => { location.hash = e.target.value; }}>
            {groups.map(({ name, cases }) => (
              <optgroup key={name} label={name}>
                {cases.map((c) => <option key={c.id} value={c.id}>{c.id} {c.title}</option>)}
              </optgroup>
            ))}
          </select>
        </label>

        <nav className="tc-nav" aria-label="TC 목록">
          {groups.map(({ name, cases }) => (
            <div key={name}>
              <h2>{name}</h2>
              <ul>
                {cases.map((c) => (
                  <li key={c.id}>
                    <a href={`#${c.id}`} aria-current={c.id === id ? 'true' : undefined}>
                      <span className="id">{c.id}</span> {c.title}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </nav>

        <article className="tc" aria-labelledby="tc-title">
          <h2 id="tc-title"><span className="id">{record.id}</span> {record.title}</h2>
          <dl className="facts">
            <div><dt>근거 사양</dt><dd>{results.requirements[record.requirement].text}</dd></div>
            <div><dt>기대 결과</dt><dd>{record.expected}</dd></div>
            <div>
              <dt>결과</dt>
              <dd>
                {(['1.0', '1.1'] as const).map((v) => (
                  <span key={v} className="run">v{v} <span className={`badge ${record.runs[v].verdict}`}>{VERDICT_NAMES[record.runs[v].verdict]}</span></span>
                ))}
              </dd>
            </div>
            <div><dt>작성</dt><dd>{record.author ?? 'AI 에이전트'}</dd></div>
          </dl>

          {tests.map((t) => (
            <CodeBlock key={`${t.file}:${t.line}`} name={`${t.layer} 테스트`} file={t.file} line={t.line} text={t.code} commit={results.commit} />
          ))}

          <h3>내 컴퓨터에서 돌리기</h3>
          <pre className="command"><code>{`npx playwright test --project=e2e --project=api -g ${id}`}</code></pre>

          <h3>이 테스트가 불러 쓰는 코드</h3>
          <p className="lead">화면을 조작하는 코드는 기능별 모듈에 모았어요.</p>
          {uses.map((file) => (
            <details key={file}>
              <summary>{file.replace('tests/', '')} <span className="role">{ROLES[file]}</span></summary>
              <CodeBlock name={ROLES[file]} file={file} line={1} text={code.files[file].trimEnd()} commit={results.commit} />
            </details>
          ))}
        </article>
      </main>
    </>
  );
}

function CodeBlock({ name, file, line, text, commit }: { name: string; file: string; line: number; text: string; commit: string | null }) {
  const [copied, setCopied] = useState(false);
  const last = line + text.split('\n').length - 1;
  const copy = () =>
    navigator.clipboard.writeText(text).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  return (
    <section className="block" aria-label={`${name}: ${file}`}>
      <header>
        <p><b>{name}</b> <a href={`${sourceUrl(commit, file)}#L${line}-L${last}`}>{file}:{line}</a></p>
        <button type="button" onClick={copy}>{copied ? '복사했어요' : '복사'}</button>
      </header>
      <div className="lines" tabIndex={0}>
        <pre aria-hidden="true">{Array.from({ length: last - line + 1 }, (_, i) => line + i).join('\n')}</pre>
        <pre data-testid="code"><code>{highlight(text)}</code></pre>
      </div>
    </section>
  );
}

const TOKEN =
  /(?<comment>\/\/[^\n]*|\/\*[\s\S]*?\*\/)|(?<string>'(?:\\.|[^'\\\n])*'|`(?:\\.|[^`\\])*`)|(?<word>\b(?:import|from|export|default|const|let|new|return|if|else|for|of|in|async|await|class|extends|constructor|private|readonly|type|interface|throw|try|catch|void|null|true|false|this)\b)|(?<number>\b\d[\d_]*\b)/g;

/** 주석, 문자열, 예약어, 숫자만 색을 나눈다. 글자는 바꾸지 않는다. */
function highlight(text: string): ReactNode[] {
  const out: ReactNode[] = [];
  let at = 0;
  for (const m of text.matchAll(TOKEN)) {
    const kind = Object.entries(m.groups!).find(([, value]) => value !== undefined)![0];
    out.push(text.slice(at, m.index), <span key={m.index} className={`t-${kind}`}>{m[0]}</span>);
    at = m.index + m[0].length;
  }
  return [...out, text.slice(at)];
}
