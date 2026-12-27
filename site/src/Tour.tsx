import { useEffect, useRef, useState } from 'react';
import { CaseEvidence, Facts, Phone, RunBoard, SpecBoard, bookingRequirements } from './stages.tsx';
import { countOf, defectsOf, formatDuration, formatTime, type CaseRecord, type Frame, type Results } from './data.ts';

interface Step {
  name: string;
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
  const { environment, releases, replays, cases, requirements, features } = results;
  const total = cases.length;
  const tests = releases['1.0'].tests;
  const defects = defectsOf(results);
  // 장면을 찍어 둔 예약과 금액의 결함을 안내에서 다루고, 나머지는 아래 목록에서 본다.
  const shown = defects.filter((c) => replays['1.0'][c.id]?.length);
  const story = shown.length ? shown : defects.slice(0, 1);
  const scenes: { c: CaseRecord; frame?: Frame }[] = story.flatMap((c) => {
    const frames = replays['1.0'][c.id] ?? [];
    return frames.length ? frames.map((frame) => ({ c, frame })) : [{ c }];
  });
  const booking = replays['1.0'].booking ?? [];
  const rows = bookingRequirements(results);
  const passed = countOf(results, '1.1', 'pass');

  return [
    {
      name: '환경',
      title: '실제와 닮은 예약 서비스를 만들고, 매번 같은 환경에서 돌려요',
      why: '컴퓨터마다 결과가 다르면 결함인지 환경 탓인지 알 수 없어요. 그래서 실행할 때마다 깨끗한 환경을 새로 만들어요.',
      ticks: Math.max(booking.length, 1),
      pace: 2200,
      body: () => (
        <Facts
          items={[
            ['대상', '네이버 예약의 규칙을 참고한 가상 스토어'],
            ['실행', `${environment.runner}, ${environment.browser}`],
            ['조건', '한국어, 서울 시간, 데스크톱과 모바일 크기'],
          ]}
        />
      ),
      stage: (tick) => <Phone frame={booking[tick]} label="v1.0" />,
    },
    {
      name: 'TC 설계',
      title: '틀렸을 때 손해가 큰 예약부터 TC로 옮겼어요',
      why: '예약은 정원, 시간, 금액이 얽혀 있어 하나만 틀려도 손님과 가게가 바로 손해를 봐요. 그래서 사양을 먼저 적고, 로그인보다 예약에 힘을 실었어요.',
      ticks: rows.length,
      pace: 1100,
      body: () => (
        <Facts
          items={[
            ['결과', `사양 ${Object.keys(requirements).length}개에서 TC ${total}건`],
            ['비중', `예약과 금액 ${cases.filter((c) => ['booking', 'pricing'].includes(c.feature)).length}건`],
          ]}
        />
      ),
      stage: (tick) => <SpecBoard rows={rows} shown={tick + 1} />,
    },
    {
      name: '자동 실행',
      title: '기능별로 나눠, 바뀐 곳만 고치면 되게 했어요',
      why: '서비스는 계속 바뀌어요. 화면 조작을 예약, 금액, 탐색, 로그인 모듈로 나눠 두면 바뀐 기능의 파일 하나만 고치면 돼요.',
      ticks: total,
      pace: 380,
      body: () => (
        <Facts
          items={[
            ['도구', 'Playwright로 화면과 API를 함께 확인'],
            ['준비', '로그인은 공통 준비 단계가 맡음'],
            ['결과', `테스트 ${tests}개를 ${formatDuration(releases['1.0'].durationMs)}에 실행`],
          ]}
        />
      ),
      stage: (tick) => <RunBoard cases={cases} features={features} done={tick + 1} />,
    },
    {
      name: '판정',
      title: '실패했다고 바로 결함이라 하지 않아요',
      why: '실패하면 두 번 더 재현해 봐요. 매번 같은 값으로 사양과 다르면 결함, 접속이 끊기면 환경 문제, 결과가 오락가락하면 사람이 확인해요.',
      ticks: Math.max(scenes.length, 1),
      pace: 2400,
      body: (tick) => scenes[tick] && <CaseEvidence results={results} record={scenes[tick].c} revealed={scenes[tick].c !== scenes[tick + 1]?.c} />,
      stage: (tick) => <Phone frame={scenes[tick]?.frame} label={`v1.0 ${scenes[tick]?.c.id ?? ''}`} />,
    },
    {
      name: '재검증',
      title: '고친 버전에서 같은 TC로 다시 확인해요',
      why: '고쳤다는 말만으로는 끝나지 않아요. 결함을 찾은 바로 그 TC가 통과하고, 다른 곳이 망가지지 않았는지까지 봐요.',
      ticks: Math.max(story.length, 1),
      pace: 4500,
      body: () => (
        <>
          <dl className="score">
            <div><dt>v1.0</dt><dd><b className="defect">결함 {defects.length}건</b> 통과 {countOf(results, '1.0', 'pass')}건</dd></div>
            <div><dt>v1.1</dt><dd><b className="pass">통과 {passed}건</b> {passed === total ? '모두 고쳐짐' : `남은 문제 ${total - passed}건`}</dd></div>
          </dl>
          <a className="more" href="#results">TC {total}건의 결과와 근거 보기</a>
        </>
      ),
      stage: (tick) => {
        const id = story[tick]?.id ?? '';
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

export function Tour({ results }: { results: Results }) {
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
    <section className="tour" aria-label="검증 과정 안내" ref={ref}>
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
        {steps.map(({ name, title, why, ticks, body, stage }, i) => {
          const active = i === step;
          const at = active ? tick : ticks - 1;
          return (
            <article key={name} className={active ? 'panel active' : 'panel'} aria-hidden={!active} inert={!active}>
              <div className="text">
                <h2>{title}</h2>
                <p className="why">{why}</p>
                {body(at)}
              </div>
              <div className="stage">{stage(at)}</div>
            </article>
          );
        })}
      </div>

      <p className="note">
        지금 돌아가는 테스트가 아니라 {formatTime(results.ranAt)}에 실행한 기록이에요. 화면은 같은 빌드를 자동으로 조작하며 찍었어요.
      </p>
    </section>
  );
}
