import { Fragment, useEffect, useRef, useState, type ReactNode } from 'react';
import { BASE, REPO, countOf, defectsOf, formatTime, type Method, type Results } from './data.ts';
import { ProofTable } from './ProofCard.tsx';
import { Phone, SortBoard, TryTable } from './stages.tsx';

/** 저장한 PDF에서도 열리도록 공개된 주소를 그대로 적는다. */
const PUBLIC = 'https://agagtmdtlr.github.io/booking-qa-demo/';

interface Slide { name: string; body: ReactNode }

function slidesFor(results: Results): Slide[] {
  const { methods, cases, releases, proof, replays, environment } = results;
  const defects = defectsOf(results);
  const passed = countOf(results, '1.1', 'pass');
  const missed = proof.cases.filter((c) => c.altered !== c.expected).map((c) => `${c.days}일\u00a0전`);
  const authors = [...new Set(cases.flatMap((c) => c.author ?? []))];

  const applied = methods.map((method: Method) => ({
    name: method.name,
    body: (
      <div className="split method">
        <div className="words">
          <p className="small">{method.issue}</p>
          <h2>{method.answer}</h2>
          <p className="how"><b>{method.structure}</b> {method.how}</p>
          <TryTable method={method} />
        </div>
        <Phone frame={replays['1.0'][method.case]?.at(-1)} label={`v1.0 ${method.case}`} />
      </div>
    ),
  }));

  return [
    {
      name: '질문',
      body: (
        <div className="split">
          <div className="words">
            <p className="small">하루예약 QA 데모 (개인 프로젝트)</p>
            <h1>어떤 구조로 보면 이런 이슈를 탐지할 수 있을까?</h1>
            <p>정답은 아니지만 제가 고른 방법이에요. 가상 예약 서비스에 적용하고 결과를 확인했어요.</p>
            <p className="small">네이버 예약의 공개된 이용 규칙만 참고했고, 네이버와 관계없는 비공식 포트폴리오예요.</p>
          </div>
          <table className="tries">
            <thead><tr><th scope="col">놓치기 쉬운 이슈</th><th scope="col">찾는 구조</th></tr></thead>
            <tbody>{methods.map((m) => <tr key={m.id}><th scope="row">{m.issue}</th><td><b>{m.structure}</b></td></tr>)}</tbody>
          </table>
        </div>
      ),
    },
    ...applied,
    {
      name: '판정',
      body: (
        <div className="split">
          <div className="words">
            <h2>실패는 재현해서 나누고, 고친 버전에서 다시 확인해요</h2>
            <p>한 번 실패했다고 결함으로 보지 않아요. 새로 만든 같은 환경에서 두 번 더 돌려 결함과 환경 문제를 나눠요.</p>
            <dl className="score">
              <div><dt>v1.0 (결함을 심은 버전)</dt><dd><b className="defect">결함 {defects.length}건</b> 통과 {countOf(results, '1.0', 'pass')}건</dd></div>
              <div><dt>v1.1 (고친 버전)</dt><dd><b className="pass">통과 {passed}건</b> {passed === cases.length ? '모두 고쳐짐' : `남은 문제 ${cases.length - passed}건`}</dd></div>
            </dl>
          </div>
          <SortBoard results={results} shown={defects.length} />
        </div>
      ),
    },
    {
      name: '직접 고른 테스트',
      body: (
        <div className="split">
          <div className="words">
            <p className="small">{proof.rule}</p>
            <h2>일부러 만든 결함을 {missed.join(', ')} 테스트가 잡았어요</h2>
            <p>{proof.why}</p>
          </div>
          <div>
            <ProofTable proof={proof} />
            <p className="small">바꾼 사본은 이 확인을 하려고 코드의 <code>{proof.change.from}</code>을 <code>{proof.change.to}</code>으로 바꾼 것이에요.</p>
          </div>
        </div>
      ),
    },
    {
      name: '만든 방식',
      body: (
        <>
          <h2>이렇게 만들고 돌렸어요</h2>
          <table className="tries about">
            <tbody>
              <tr><th scope="row">실행</th><td>{environment.runner}에서 Playwright 테스트 {releases['1.1'].tests}개를 두 버전에 똑같이 돌려요. 이 결과는 {formatTime(results.ranAt)} 기록이에요.</td></tr>
              <tr><th scope="row">코드 구조</th><td>예약, 금액, 탐색, 로그인을 모듈로 나눠, 바뀐 기능의 파일만 고쳐요.</td></tr>
              <tr><th scope="row">작성</th><td>{authors.map((author) => <Fragment key={author}><span className="keep">{cases.filter((c) => c.author === author).map((c) => c.id).join(', ')}</span>: {author}<br /></Fragment>)}나머지 TC는 AI 에이전트가 작성했어요.</td></tr>
              <tr><th scope="row">찾기 어려운 것</th><td>마지막 한 자리에 여러 명이 동시에 예약하는 문제, 사양에 적혀 있지 않은 문제</td></tr>
              <tr><th scope="row">더 보기</th><td><a href={PUBLIC}>agagtmdtlr.github.io/<wbr />booking-qa-demo</a><br /><a href={`${PUBLIC}code.html`}>TC별 테스트 코드</a>, <a href={REPO}>GitHub 저장소</a></td></tr>
            </tbody>
          </table>
        </>
      ),
    },
  ];
}

const fromHash = (total: number) => Math.min(total, Math.max(1, Number(location.hash.slice(1)) || 1)) - 1;

export function Slides({ results }: { results: Results }) {
  const [slides] = useState(() => slidesFor(results));
  const [current, setCurrent] = useState(() => fromHash(slides.length));
  const track = useRef<HTMLElement>(null);
  const at = useRef(current);

  const go = (index: number, smooth = true) => {
    const next = Math.max(0, Math.min(slides.length - 1, index));
    at.current = next;
    setCurrent(next);
    history.replaceState(null, '', `#${next + 1}`);
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    track.current!.scrollTo({ left: next * track.current!.clientWidth, behavior: smooth && !calm ? 'smooth' : 'instant' });
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      const onControl = (e.target as Element).closest?.('button, a');
      const moves: Record<string, number> = { ArrowRight: 1, ArrowLeft: -1, PageDown: 1, PageUp: -1, ' ': onControl ? 0 : e.shiftKey ? -1 : 1 };
      if (moves[e.key]) go(at.current + moves[e.key]);
      else if (e.key === 'Home') go(0);
      else if (e.key === 'End') go(slides.length - 1);
      else return;
      e.preventDefault();
    };
    const onResize = () => go(at.current, false);
    const onHash = () => go(fromHash(slides.length));
    go(at.current, false);
    addEventListener('keydown', onKey);
    addEventListener('resize', onResize);
    addEventListener('hashchange', onHash);
    return () => {
      removeEventListener('keydown', onKey);
      removeEventListener('resize', onResize);
      removeEventListener('hashchange', onHash);
    };
  }, [slides]);

  // 손가락으로 넘겼을 때는 움직임이 멈춘 뒤의 장을 현재 장으로 삼는다.
  const settle = useRef<ReturnType<typeof setTimeout>>(undefined);
  const onScroll = () => {
    clearTimeout(settle.current);
    settle.current = setTimeout(() => {
      const shown = Math.round(track.current!.scrollLeft / track.current!.clientWidth);
      if (shown !== at.current) go(shown, false);
    }, 120);
  };

  // 그림까지 다 열린 뒤에 인쇄 창을 연다. 거기서 "PDF로 저장"을 고르면 된다.
  const savePdf = async () => {
    await Promise.allSettled([...track.current!.querySelectorAll('img')].map((img) => img.decode()));
    print();
  };

  return (
    <div className="deck">
      <header className="deck-top">
        <a href={BASE}>데모로 돌아가기</a>
        <ol className="deck-tabs">
          {slides.map(({ name }, i) => (
            <li key={name} className={i <= current ? 'done' : undefined}>
              <button type="button" aria-current={i === current ? 'step' : undefined} onClick={() => go(i)}>{name}</button>
            </li>
          ))}
        </ol>
        <button type="button" onClick={savePdf}>PDF로 저장</button>
      </header>
      <main className="track" ref={track} onScroll={onScroll}>
        {slides.map(({ name, body }, i) => (
          <section key={name} className="slide" aria-label={`${i + 1}. ${name}`} inert={i !== current}>
            <div className="paper"><div className="body">{body}</div></div>
          </section>
        ))}
      </main>
      <nav className="deck-nav" aria-label="슬라이드 넘기기">
        <button type="button" disabled={current === 0} onClick={() => go(current - 1)}>이전</button>
        <span data-testid="count">{current + 1} / {slides.length}</span>
        <button type="button" className="next" disabled={current === slides.length - 1} onClick={() => go(current + 1)}>다음</button>
      </nav>
    </div>
  );
}
