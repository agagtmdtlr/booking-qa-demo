import { BASE, REPO, formatTime, type Results } from './data.ts';
import { ResultList } from './ResultList.tsx';
import { Tour } from './Tour.tsx';

export function App({ results }: { results: Results }) {
  return (
    <>
      <header className="top">
        <p className="brand"><img src={`${BASE}favicon.svg`} alt="" width="26" height="26" />하루예약 QA 데모</p>
        <nav aria-label="주요 메뉴">
          <a href="#results">결과만 보기</a>
          <a href={REPO}>코드</a>
        </nav>
      </header>
      <main>
        <section className="intro">
          <h1>예약 서비스를 이렇게 검증했어요</h1>
          <p>네이버 예약의 공개된 이용 규칙을 참고해 가상 서비스를 만들고, 자동 검증 환경을 꾸렸어요. 왜 그렇게 했는지 단계별로 보여 드려요.</p>
        </section>
        <Tour results={results} />
        <ResultList results={results} />
      </main>
      <footer>
        <p>네이버와 관계없는 비공식 개인 포트폴리오예요. 공개된 이용 규칙만 참고했고, 예약과 금액은 모두 가상이에요.</p>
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
