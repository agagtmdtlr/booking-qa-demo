import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App.tsx';
import { loadResults } from './data.ts';
import './styles.css';

const root = createRoot(document.getElementById('root')!);

loadResults().then(
  (results) => root.render(<StrictMode><App results={results} /></StrictMode>),
  () =>
    root.render(
      <div className="boot" role="alert">
        <p>검증 기록을 불러오지 못했어요. 잠시 뒤에 새로 고쳐 주세요.</p>
        <p>내 컴퓨터에서 띄웠다면 <code>npm run qa</code>를 먼저 실행해 주세요.</p>
      </div>,
    ),
);
