import '../base.css';
import './site.css';
import { render, won } from '../app/views.ts';
import { graph } from './graph.ts';
import { cancelScenario, DAY_REASON, DAYS, NOT_COVERED, PATHS, SPEC_REFUND, type Basis, type PathId, type Scenario, type Step } from './paths.ts';
import { authorOf, loadResults, scriptOf, type Results } from './scripts.ts';

const $ = (id: string) => document.getElementById(id)!;
const all = <T extends Element = HTMLElement>(selector: string) => [...document.querySelectorAll<T>(selector)];
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const escape = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;');
const badge = (status: string) => `<span class="badge ${status}">${status}</span>`;
const BASIS: Record<Basis, string> = { app: '앱에서 확인', public: '공개 자료, 앱 확인 전', demo: '데모 규칙', ask: '앱에서 확인할 것' };

let path: PathId = 'cancel';
let day: (typeof DAYS)[number] = 3;
let step = 0;
let timer = 0;
/** 직접 누른 뒤에는 저절로 재생하지 않는다. */
let touched = false;
let results: Results = { ranAt: null, runUrl: null, tests: {} };
const scenario = (): Scenario | null => (path === 'cancel' ? cancelScenario(day) : null);

$('graph').innerHTML = graph('wide') + graph('narrow');
const edges = all<SVGGElement>('.edge');
for (const edge of edges) {
  const open = () => {
    path = edge.dataset.path as PathId;
    restart();
    $('s2').scrollIntoView();
  };
  edge.addEventListener('click', open);
  edge.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    event.preventDefault();
    open();
  });
}

function restart(): void {
  touched = true;
  stop();
  step = 0;
  draw();
}

function draw(): void {
  const p = PATHS[path];
  const s = scenario();
  for (const edge of edges) {
    edge.classList.toggle('on', edge.dataset.path === path);
    edge.setAttribute('aria-pressed', String(edge.dataset.path === path));
  }
  $('path').textContent = `고른 길: ${p.from} → ${p.to}`;
  drawCriteria(s);
  drawScenario(s);
  drawScript(s);
  if (s) mark();
  else highlight(p.from);
}

function drawCriteria(s: Scenario | null): void {
  const p = PATHS[path];
  const [ok, ng] = s ? [s.ok, s.ng] : [p.ok, p.ng];
  $('criteria-lead').textContent = s
    ? '규칙이 바뀌는 날의 앞뒤를 나란히 봐요. 날짜를 눌러 보세요.'
    : ok ? '상태와 숫자가 함께 맞아야 정상이에요.' : '앱에서 확인할 것부터 정해요.';
  $('criteria').innerHTML = `${
    s
      ? `<div class="days" role="group" aria-label="취소하는 날">${DAYS.map((d) => `<button type="button" data-day="${d}" aria-pressed="${d === day}"><span>${d}일 전 취소</span><b>${won(SPEC_REFUND[d])}</b><span>${d < 3 ? '절반 환불' : '전액 환불'}</span></button>`).join('')}</div>`
      : ''
  }${
    ok
      ? `<div class="judge"><div class="ok"><b>정상</b><p>${ok}</p></div><div class="ng"><b>결함</b><p>${ng}</p></div></div>`
      : `<div class="ask"><b>앱에서 확인할 것</b>${p.ask!.map((q) => `<p>${q}</p>`).join('')}</div>`
  }${s ? `<p class="why"><b>고른 이유</b> ${DAY_REASON}</p>` : ''}
  <h3>이 기준이 나온 사양과 근거</h3>
  <ul class="specs">${p.specs.map(([text, basis]) => `<li><span>${text}</span><span class="tag ${basis}">${BASIS[basis]}</span></li>`).join('')}</ul>`;
  for (const button of all('[data-day]')) {
    button.addEventListener('click', () => {
      day = Number(button.dataset.day) as typeof day;
      restart();
      document.querySelector<HTMLElement>(`[data-day="${day}"]`)!.focus({ preventScroll: true });
    });
  }
}

/** 앱과 같은 화면을 그리고, 이 단계에서 볼 곳을 표시한다. 누르는 곳이 아니므로 조작은 막는다. */
function phone(s: Scenario, { screen, state, picked, mark: selector }: Step): string {
  const view = document.createElement('div');
  // 내역은 지금 따라가는 예약만 보여 준다.
  const only = { ...state, bookings: state.bookings.filter((b) => b.id === s.bookingId) };
  view.innerHTML = render(screen, only, s.bookingId, picked);
  const heading = view.querySelector('h1')!;
  heading.outerHTML = `<strong class="title">${heading.textContent}</strong>`;
  view.querySelector('.back')?.remove();
  view.querySelectorAll('[id]').forEach((node) => node.removeAttribute('id'));
  if (selector === 'label') view.querySelector('label')!.classList.add('look');
  else view.querySelectorAll(selector).forEach((node) => node.classList.add('look'));
  return `<div class="phone" inert>${view.innerHTML}</div>`;
}

function drawScenario(s: Scenario | null): void {
  $('scenario-lead').textContent = s ? '재생을 누르면 화면, 사양서, 스크립트가 같은 단계를 함께 가리켜요.' : '';
  if (!s) {
    $('scenario').innerHTML = '<div class="empty"><b>다음 단계에서 만들 화면이에요</b><span>앱에서 화면과 규칙을 확인한 뒤에 만들어요.</span></div>';
    return;
  }
  $('scenario').innerHTML = `<div class="head"><div><h3>${s.id} ${s.title}</h3></div><a class="try" href="app/">작은 화면 직접 눌러 보기</a></div>
    <div class="given"><h4>사전 조건</h4><dl>${s.given.map(([name, value]) => `<div><dt>${name}</dt><dd>${value}</dd></div>`).join('')}</dl><p>${NOT_COVERED}</p></div>
    <div class="bar"><button type="button" class="play" id="play"></button><button type="button" id="prev">이전</button><button type="button" id="next">다음</button><span id="now" aria-live="polite"></span></div>
    <ol class="flow" id="flow">${s.steps
      .map(
        (item, i) => `<li class="shot" data-step="${i}"><button type="button">${i + 1}. ${item.name}</button>${phone(s, item)}
          <p>${item.caption}</p><p class="go">${s.steps[i + 1] ? `다음 동작: ${s.steps[i + 1].action}` : '시나리오 끝'}</p></li>`,
      )
      .join('')}</ol>
    <table><thead><tr><th scope="col">화면</th><th scope="col">동작</th><th scope="col">기대 결과</th><th scope="col">예약 상태</th></tr></thead><tbody>${s.steps
      .map(
        (item, i) => `<tr data-step="${i}"><th scope="row">${i + 1}. ${item.name}</th><td data-label="동작">${item.action}</td><td data-label="기대 결과">${item.expect}</td><td data-label="예약 상태">${badge(item.status)}</td></tr>`,
      )
      .join('')}</tbody></table>`;
  for (const node of all('#scenario [data-step]')) node.addEventListener('click', () => go(Number(node.dataset.step)));
  $('prev').addEventListener('click', () => go(step - 1));
  $('next').addEventListener('click', () => go(step + 1));
  $('play').addEventListener('click', () => {
    touched = true;
    if (timer) {
      stop();
      mark();
    } else play();
  });
}

function drawScript(s: Scenario | null): void {
  $('script-lead').textContent = s ? '지금 단계에 해당하는 줄이 밝게 보여요.' : '';
  if (!s) {
    $('script').innerHTML = '<div class="empty"><b>직접 작성 예정</b><span>사양을 확인하고 케이스를 고른 뒤에 써요.</span></div>';
    return;
  }
  const { written, lines } = scriptOf(s.tc);
  const result = written ? results.tests[s.tc] : undefined;
  const ran = results.ranAt && new Date(results.ranAt).toLocaleString('ko-KR', { timeZone: 'Asia/Seoul', dateStyle: 'medium', timeStyle: 'short' });
  $('script').innerHTML = `<div class="head"><h3>${s.tc}</h3><span class="tag ${written ? 'app' : 'public'}">${written ? authorOf(s.tc) : '직접 작성 예정'}</span></div>
    ${written ? '' : '<p class="notice">단계만 적어 둔 자리예요. 작은 화면을 움직이는 코드가 여기에 들어가요.</p>'}
    <pre class="code" tabindex="0" aria-label="${s.tc} 테스트 코드">${lines.map(({ text, step: n }) => `<span${n ? ` data-line="${n - 1}"` : ''}>${escape(text) || ' '}</span>`).join('')}</pre>
    ${result ? `<p class="result ${result}"><b>${result === 'passed' ? '통과' : '실패'}</b> ${ran}에 이 화면에서 돌렸어요.${results.runUrl ? ` <a href="${results.runUrl}">실행 기록</a>` : ''}</p>` : ''}`;
}

function highlight(status: string): void {
  for (const node of all('.node')) node.classList.toggle('on', node.dataset.status === status);
}

function mark(): void {
  const { steps } = scenario()!;
  const current = steps[step];
  for (const node of all('#scenario [data-step]')) {
    const on = Number(node.dataset.step) === step;
    node.classList.toggle('on', on);
    node.querySelector('button')?.setAttribute('aria-pressed', String(on));
  }
  for (const line of all('[data-line]')) line.classList.toggle('on', Number(line.dataset.line) === step);
  ($('prev') as HTMLButtonElement).disabled = step === 0;
  ($('next') as HTMLButtonElement).disabled = step === steps.length - 1;
  $('play').textContent = timer ? '멈춤' : '처음부터 재생';
  const before = steps[step - 1]?.status ?? current.status;
  $('now').innerHTML = `${step + 1} / ${steps.length} · 예약 상태 ${before === current.status ? '' : `${badge(before)} → `}${badge(current.status)}`;
  highlight(current.status);
  // 휴대폰에서는 화면이 옆으로 이어지므로 지금 단계를 가운데로 옮긴다.
  const flow = $('flow');
  const shot = flow.children[step] as HTMLElement;
  if (flow.scrollWidth > flow.clientWidth + 4) {
    flow.scrollTo({ left: shot.offsetLeft - flow.offsetLeft - (flow.clientWidth - shot.clientWidth) / 2, behavior: calm.matches ? 'auto' : 'smooth' });
  }
}

function go(to: number): void {
  touched = true;
  stop();
  step = to;
  mark();
}

function stop(): void {
  clearInterval(timer);
  timer = 0;
}

function play(): void {
  stop();
  step = 0;
  timer = window.setInterval(() => {
    step += 1;
    if (step === scenario()!.steps.length - 1) stop();
    mark();
  }, 2400);
  mark();
}

draw();
void loadResults().then((loaded) => {
  results = loaded;
  drawScript(scenario());
  if (scenario()) mark();
});

new IntersectionObserver(
  ([entry]) => {
    if (!entry.isIntersecting || touched || calm.matches || path !== 'cancel') return;
    touched = true;
    play();
  },
  { threshold: 0.35 },
).observe($('scenario'));

const links = all<HTMLAnchorElement>('.top nav a');
const sections = new IntersectionObserver(
  (entries) => {
    for (const { isIntersecting, target } of entries) {
      if (!isIntersecting) continue;
      for (const link of links) {
        if (link.hash === `#${target.id}`) link.setAttribute('aria-current', 'step');
        else link.removeAttribute('aria-current');
      }
    }
  },
  { rootMargin: '-30% 0px -60%' },
);
all('section').forEach((section) => sections.observe(section));
