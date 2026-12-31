import { useState } from 'react';
import { BASE, REPO, codePage, formatTime, headline, type Results } from './data.ts';
import { Overview } from './Overview.tsx';
import { ResultList } from './ResultList.tsx';
import { Tour } from './Tour.tsx';

export function App({ results }: { results: Results }) {
  const [jump, setJump] = useState<{ step: number } | null>(null);
  return (
    <>
      <header className="top">
        <p className="brand"><img src={`${BASE}favicon.svg`} alt="" width="26" height="26" />하루예약 QA 데모</p>
        <nav aria-label="주요 메뉴">
          <a href="#results">결과</a>
          <a href={codePage()}>테스트 코드</a>
          <a href={REPO}>GitHub</a>
        </nav>
      </header>
      <main>
        <section className="intro">
          <h1>어떤 구조로 보면 이런 이슈를 탐지할 수 있을까?</h1>
          <p className="answer">{headline(results)}</p>
          <a className="button" href={`${BASE}slides.html`}>슬라이드로 보기</a>
        </section>
        <Overview results={results} onPick={(step) => setJump({ step })} />
        <p className="source-note">네이버 예약의 공개된 이용 규칙만 참고한 비공식 개인 포트폴리오예요. 정답은 아니지만, 제가 고른 방법을 결과와 함께 담았어요.</p>
        <Tour results={results} jump={jump} />
        <ResultList results={results} />
      </main>
      <footer>
        <p>네이버와 관계없는 비공식 개인 포트폴리오예요. 예약과 금액은 모두 가상이고, v1.0의 결함은 일부러 심었어요.</p>
        <p>
          검증 기록: {formatTime(results.ranAt)}, {results.environment.runner}
          {results.commit && `, 코드 ${results.commit}`}
          {results.runUrl && <> <a href={results.runUrl}>실행 기록</a></>}
        </p>
        <p>
          스토어 직접 써 보기: <a href={`${BASE}v1.0/`}>v1.0 결함이 숨은 버전</a> <a href={`${BASE}v1.1/`}>v1.1 고친 버전</a>
        </p>
      </footer>
    </>
  );
}
