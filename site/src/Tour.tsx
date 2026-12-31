import { useEffect, useRef, useState } from 'react';
import { codePage, countOf, defectsOf, formatTime, type Results } from './data.ts';
import { Facts, Phone, SortBoard, TryTable } from './stages.tsx';

interface Step {
  name: string;
  /** 제목 위에 작게 적는 말 */
  topic: string;
  title: string;
  why: string;
  /** 장면 수와 한 장면에 머무는 시간(ms) */
  ticks: number;
  pace: number;
  body: (tick: number) => React.ReactNode;
  stage: (tick: number) => React.ReactNode;
}

const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
/** 마지막 장면을 읽을 시간 */
const HOLD = 4000;

function stepsFor(results: Results): Step[] {
  const { environment, replays, cases, methods } = results;
  const total = cases.length;
  const defects = defectsOf(results);
  const passed = countOf(results, '1.1', 'pass');

  const applied = methods.map((method): Step => {
    const frames = replays['1.0'][method.case] ?? [];
    return {
      name: method.name,
      topic: method.issue,
      title: method.answer,
      why: method.missed,
      ticks: Math.max(frames.length, 1),
      pace: 2300,
      body: (tick) => (
        <>
          <p className="how"><b>{method.structure}</b> {method.how}</p>
          <TryTable method={method} shown={frames[tick]?.tried} />
          <a className="more" href={codePage(method.case)}>{method.case} 테스트 코드 보기</a>
        </>
      ),
      stage: (tick) => <Phone frame={frames[tick]} label={`v1.0 ${method.case}`} />,
    };
  });

  return [
    ...applied,
    {
      name: '판정',
      topic: '실패가 정말 결함인지 가리기',
      title: '실패하면 두 번 더 돌려 봐요',
      why: '한 번의 실패는 환경 탓일 수 있어요. 매번 똑같은 환경을 새로 만들어 다시 돌려요.',
      ticks: Math.max(defects.length, 1),
      pace: 1600,
      body: () => (
        <Facts
          items={[
            ['환경', `${environment.runner}, ${environment.browser}, 한국어, 서울 시간`],
            ['결과', `결함 ${countOf(results, '1.0', 'defect')}건, 환경 문제 ${countOf(results, '1.0', 'environment')}건, 확인 필요 ${countOf(results, '1.0', 'unsure')}건`],
          ]}
        />
      ),
      stage: (tick) => <SortBoard results={results} shown={tick + 1} />,
    },
    {
      name: '재검증',
      topic: '정말 고쳐졌는지 보기',
      title: '고친 버전에 같은 테스트를 다시 돌려요',
      why: '이슈가 고쳐졌는지, 다른 곳이 망가지지 않았는지 함께 봐요.',
      ticks: methods.length,
      pace: 3600,
      body: () => (
        <>
          <dl className="score">
            <div><dt>v1.0 결함을 숨긴 버전</dt><dd><b className="defect">결함 {defects.length}건</b> 통과 {countOf(results, '1.0', 'pass')}건</dd></div>
            <div><dt>v1.1 고친 버전</dt><dd><b className="pass">통과 {passed}건</b> {passed === total ? '모두 고쳐짐' : `남은 문제 ${total - passed}건`}</dd></div>
          </dl>
          <a className="more" href="#results">테스트 {total}건의 결과 보기</a>
        </>
      ),
      stage: (tick) => {
        const id = methods[tick].case;
        return (
          <div className="pair">
            <Phone frame={replays['1.0'][id]?.at(-1)} label={`v1.0 ${id}`} />
            <Phone frame={replays['1.1'][id]?.at(-1)} label={`v1.1 ${id}`} />
          </div>
        );
      },
    },
  ];
}

/** jump가 바뀌면 그 단계로 옮기고 안내가 보이게 화면을 내린다. */
export function Tour({ results, jump }: { results: Results; jump: { step: number } | null }) {
  const [steps] = useState(() => stepsFor(results));
  const [playing, setPlaying] = useState(() => !reducedMotion());
  const [step, setStep] = useState(0);
  const [tick, setTick] = useState(() => (reducedMotion() ? steps[0].ticks - 1 : 0));
  const [visible, setVisible] = useState(true);
  const ref = useRef<HTMLElement>(null);

  const last = steps[step].ticks - 1;
  const finished = step === steps.length - 1 && tick === last;

  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting), { threshold: 0.15 });
    observer.observe(ref.current!);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!playing || !visible) return;
    const timer = setTimeout(
      () => {
        if (tick < last) setTick(tick + 1);
        else if (step < steps.length - 1) {
          setStep(step + 1);
          setTick(0);
        } else setPlaying(false);
      },
      steps[step].pace + (tick === last ? HOLD : 0),
    );
    return () => clearTimeout(timer);
  }, [playing, visible, step, tick, last, steps]);

  // 재생 중이면 처음부터, 멈춰 있으면 그 단계의 마지막 장면을 보여 준다.
  const go = (next: number) => {
    setStep(next);
    setTick(playing ? 0 : steps[next].ticks - 1);
  };

  useEffect(() => {
    if (!jump) return;
    setStep(jump.step);
    setTick(reducedMotion() ? steps[jump.step].ticks - 1 : 0);
    setPlaying(!reducedMotion());
    ref.current!.scrollIntoView();
  }, [jump, steps]);

  const toggle = () => {
    if (!playing && finished) {
      setStep(0);
      setTick(0);
    } else if (!playing && tick === last && step < steps.length - 1) {
      setStep(step + 1);
      setTick(0);
    }
    setPlaying(!playing);
  };

  return (
    <section className="process" aria-labelledby="tour-title" ref={ref}>
      <h2 id="tour-title">이렇게 찾았어요</h2>
      <div className="tour">
      <ol className="steps">
        {steps.map(({ name }, i) => (
          <li key={name}>
            <button type="button" aria-current={i === step ? 'step' : undefined} onClick={() => go(i)}>
              <span className="bar" aria-hidden="true">
                <i style={{ width: i < step ? '100%' : i > step ? 0 : `${((tick + 1) / steps[i].ticks) * 100}%` }} />
              </span>
              <span className="num">{i + 1}</span> <span className="name">{name}</span>
            </button>
          </li>
        ))}
      </ol>
      <div className="controls">
        <button type="button" onClick={() => go(step - 1)} disabled={step === 0}>이전</button>
        <button type="button" className="play" onClick={toggle}>{playing ? '일시정지' : finished ? '처음부터 보기' : '이어서 재생'}</button>
        <button type="button" onClick={() => go(step + 1)} disabled={step === steps.length - 1}>다음</button>
      </div>
      {/* 넓은 화면에서는 단계마다 글 길이가 달라도 아래 내용이 밀리지 않게 모두 같은 칸에 겹쳐 둔다. */}
      <div className="panels">
        {steps.map(({ name, topic, title, why, ticks, body, stage }, i) => {
          const active = i === step;
          const at = active ? tick : ticks - 1;
          return (
            <article key={name} className={active ? 'panel active' : 'panel'} aria-hidden={!active} inert={!active}>
              <div className="text">
                <p className="topic">{topic}</p>
                <h3>{title}</h3>
                <p className="why">{why}</p>
                {body(at)}
              </div>
              <div className="stage">{stage(at)}</div>
            </article>
          );
        })}
      </div>

      <p className="note">{formatTime(results.ranAt)}에 돌린 기록을 다시 보여 주는 화면이에요.</p>
      </div>
    </section>
  );
}
