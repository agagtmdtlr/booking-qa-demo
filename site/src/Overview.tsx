import { hitOf, plain, type Results } from './data.ts';

/** 놓치기 쉬운 이슈, 찾는 구조, 찾은 결과를 카드 하나에 담는다. onPick이 있으면 과정으로 가는 버튼을 붙인다. */
export function Overview({ results, onPick }: { results: Results; onPick?: (step: number) => void }) {
  return (
    <ul className="overview">
      {results.methods.map((method, i) => {
        const hit = hitOf(method);
        return (
          <li key={method.id} data-testid="overview">
            <h2>{method.issue}</h2>
            <p className="by"><b>{method.structure}</b>{hit ? '으로 찾았어요' : '으로는 찾지 못했어요'}</p>
            {hit && (
              <div className="found">
                <p>{method.example}</p>
                <dl>
                  <div><dt>기대</dt><dd>{plain(hit.expected)}</dd></div>
                  <div className="ng"><dt>실제</dt><dd>{hit.actual['1.0'] === null ? '확인 못 함' : plain(hit.actual['1.0'])}</dd></div>
                </dl>
              </div>
            )}
            {onPick && <button type="button" onClick={() => onPick(i)}>찾은 과정 보기</button>}
          </li>
        );
      })}
    </ul>
  );
}
