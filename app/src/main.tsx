import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { App } from './client/App.tsx';
import { startApi } from './client/api.ts';
import { startRecorder } from './client/qa/recorder.ts';
import './styles.css';

const root = createRoot(document.getElementById('root')!);

startRecorder();
startApi().then(
  () =>
    root.render(
      <StrictMode>
        <BrowserRouter basename={import.meta.env.BASE_URL}>
          <App />
        </BrowserRouter>
      </StrictMode>,
    ),
  (error: Error) =>
    root.render(
      <div className="boot" role="alert">
        <p>예약 스토어를 열지 못했어요. {error.message}</p>
        <p>일반 창의 최신 Chrome, Edge, Safari에서 다시 열어 주세요.</p>
      </div>,
    ),
);
