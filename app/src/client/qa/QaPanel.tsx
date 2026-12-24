import { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { APP_VERSION } from '../../shared/version.ts';
import { bugMode } from '../bugMode.ts';
import { getSession } from '../session.ts';
import { clearLog, readLog, recordNavigation } from './recorder.ts';
import { AREAS, FREQUENCIES, PRIORITIES, SEVERITIES, issueUrl, logLines, stepsFrom, toMarkdown, type Report } from './report.ts';

function currentPreconditions(): string {
  const { booking } = readLog();
  const user = getSession()?.user;
  return [
    `앱 버전: ${APP_VERSION}`,
    `화면: ${window.location.href}`,
    `결함 모드: ${bugMode || '없음 (정상 모드)'}`,
    `로그인: ${user ? `${user.name} (체험 계정)` : '안 함'}`,
    booking && `예약 조건: ${booking}`,
    `브라우저: ${navigator.userAgent}`,
    `화면 크기: ${window.innerWidth}×${window.innerHeight}`,
  ]
    .filter(Boolean)
    .map((line) => `- ${line}`)
    .join('\n');
}

/** 지금 보고 있는 화면으로 영역을 짐작한다. 제보하는 사람이 바꿀 수 있다. */
const areaFor = (pathname: string): Report['area'] => (pathname === '/' ? 'search' : 'booking');

const blank: Report = { title: '', severity: 'Major', priority: 'P1', area: 'booking', frequency: '한 번', preconditions: '', steps: '', expected: '', actual: '' };

/** 수동 검증 중에 찾은 이슈를 스텝·로그·버전과 함께 제보하는 패널. ?qa=1 에서만 그린다. */
export function QaPanel() {
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  const [report, setReport] = useState(blank);
  const [message, setMessage] = useState('');

  useEffect(() => recordNavigation(pathname), [pathname]);

  const show = () => {
    // 직접 쓴 제목과 결과는 두고, 자동 기록만 지금 시점으로 새로 채운다.
    setReport((prev) => ({
      ...prev,
      area: prev.title || prev.actual ? prev.area : areaFor(pathname),
      preconditions: currentPreconditions(),
      steps: stepsFrom(readLog().events),
    }));
    setMessage('');
    setOpen(true);
  };

  if (!open) {
    return (
      <button type="button" className="qa-button" data-qa-panel onClick={show}>
        이슈 제보
      </button>
    );
  }

  const { events } = readLog();
  const { url, trimmed } = issueUrl(report, events);
  const set = (key: keyof Report) => (event: { target: { value: string } }) =>
    setReport({ ...report, [key]: event.target.value });

  const download = () => {
    const data = { version: APP_VERSION, report, events };
    const href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = href;
    link.download = `qa-log-${new Date().toISOString().slice(0, 19).replace(/[-:T]/g, '')}.json`;
    link.click();
    URL.revokeObjectURL(href);
  };

  const copy = () =>
    navigator.clipboard.writeText(toMarkdown(report, logLines(events, true))).then(
      () => setMessage('제보 내용을 복사했어요.'),
      () => setMessage('복사하지 못했어요. 로그 파일을 받아 주세요.'),
    );

  return (
    <aside className="qa-panel" role="dialog" aria-label="이슈 제보" data-qa-panel>
      <div className="qa-head">
        <h2>이슈 제보</h2>
        <button type="button" onClick={() => setOpen(false)}>닫기</button>
      </div>
      <p className="hint">사전조건, 스텝, 로그는 자동으로 채웠어요. 비밀번호와 이메일은 기록하지 않아요.</p>

      <label>제목<input value={report.title} onChange={set('title')} placeholder="무엇이 잘못됐나요?" /></label>
      <div className="qa-pair">
        <label>
          심각도
          <select value={report.severity} onChange={set('severity')}>
            {SEVERITIES.map((severity) => <option key={severity}>{severity}</option>)}
          </select>
        </label>
        <label>
          우선순위
          <select value={report.priority} onChange={set('priority')}>
            {Object.entries(PRIORITIES).map(([key, text]) => <option key={key} value={key}>{key} · {text}</option>)}
          </select>
        </label>
        <label>
          영역
          <select value={report.area} onChange={set('area')}>
            {Object.entries(AREAS).map(([key, text]) => <option key={key} value={key}>{text}</option>)}
          </select>
        </label>
        <label>
          재현 빈도
          <select value={report.frequency} onChange={set('frequency')}>
            {FREQUENCIES.map((frequency) => <option key={frequency}>{frequency}</option>)}
          </select>
        </label>
      </div>
      <label>기대 결과<textarea rows={2} value={report.expected} onChange={set('expected')} /></label>
      <label>실제 결과<textarea rows={2} value={report.actual} onChange={set('actual')} /></label>
      <label>재현 스텝<textarea rows={7} value={report.steps} onChange={set('steps')} /></label>
      <label>사전조건<textarea rows={6} value={report.preconditions} onChange={set('preconditions')} /></label>
      <details>
        <summary>로그 미리 보기</summary>
        <pre data-testid="qa-log">{logLines(events, true).join('\n') || '아직 기록된 로그가 없어요.'}</pre>
      </details>

      {trimmed && <p className="message">내용이 길어 이슈 본문을 줄였어요. 로그 파일을 받아 함께 첨부해 주세요.</p>}
      {message && <p className="message" role="status">{message}</p>}
      <div className="qa-actions">
        <a
          className="qa-submit"
          href={url}
          target="_blank"
          rel="noreferrer"
          onClick={(event) => {
            if (report.title.trim() && report.actual.trim()) return;
            event.preventDefault();
            setMessage('제목과 실제 결과를 적어 주세요.');
          }}
        >
          GitHub 이슈로 열기
        </a>
        <button type="button" onClick={download}>로그 파일 받기</button>
        <button type="button" onClick={copy}>내용 복사</button>
        <button
          type="button"
          onClick={() => {
            clearLog();
            setReport({ ...blank, area: areaFor(pathname), preconditions: currentPreconditions(), steps: stepsFrom(readLog().events) });
            setMessage('기록을 지웠어요. 지금부터 다시 기록해요.');
          }}
        >
          기록 새로 시작
        </button>
      </div>
      <p className="hint">이슈를 올리면 심각도·우선순위·영역이 라벨로 붙어요. 스크린샷과 로그 파일은 GitHub 작성 화면에 끌어다 넣어 주세요.</p>
    </aside>
  );
}
