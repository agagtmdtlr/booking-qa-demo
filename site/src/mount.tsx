import { StrictMode, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import './styles.css';

/** 기록을 다 읽은 뒤에 화면을 그린다. 읽지 못하면 이유를 알린다. */
export function mount(page: Promise<ReactNode>): void {
  const root = createRoot(document.getElementById('root')!);
  page.then(
    (node) => root.render(<StrictMode>{node}</StrictMode>),
    () =>
      root.render(
        <div className="boot" role="alert">
          <p>검증 기록을 불러오지 못했어요. 잠시 뒤에 새로 고쳐 주세요.</p>
          <p>내 컴퓨터에서 띄웠다면 <code>npm run qa</code>를 먼저 실행해 주세요.</p>
        </div>,
      ),
  );
}
