import { Link, NavLink, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { RELEASE } from '../shared/release.ts';
import { APP_VERSION } from '../shared/version.ts';
import { api } from './api.ts';
import { QaPanel } from './qa/QaPanel.tsx';
import { qaMode } from './qa/mode.ts';
import { clearSession, useSession } from './session.ts';
import { BookingsPage } from './pages/BookingsPage.tsx';
import { DetailPage } from './pages/DetailPage.tsx';
import { ListPage } from './pages/ListPage.tsx';
import { LoginPage } from './pages/LoginPage.tsx';

declare const __SITE__: string;

const HOME = import.meta.env.BASE_URL;

export function App() {
  return (
    <>
      <DemoBar />
      <Header />
      <main className="page">
        <Routes>
          <Route index element={<ListPage />} />
          <Route path="login" element={<LoginPage />} />
          <Route path="items/:id" element={<DetailPage />} />
          <Route path="bookings" element={<RequireLogin><BookingsPage /></RequireLogin>} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </main>
      <Footer />
      {qaMode && <QaPanel />}
    </>
  );
}

function RequireLogin({ children }: { children: React.ReactNode }) {
  const session = useSession();
  const { pathname } = useLocation();
  return session ? children : <Navigate to={`/login?next=${encodeURIComponent(pathname)}`} replace />;
}

function Header() {
  const session = useSession();
  const navigate = useNavigate();

  const logout = async () => {
    // 서버 세션 정리에 실패해도 이 탭에서는 로그아웃한다.
    await api.logout().catch(() => undefined);
    clearSession();
    navigate('/login');
  };

  return (
    <header className="header">
      <div className="header-inner">
        <Link to="/" className="logo">
          <img src={`${HOME}favicon.svg`} alt="" width="28" height="28" />
          하루예약
        </Link>
        <nav aria-label="주요 메뉴">
          <NavLink to="/bookings">내 예약</NavLink>
          {session ? (
            <>
              <span className="user" data-testid="user-name">{session.user.name}님</span>
              <button type="button" className="link" onClick={logout}>로그아웃</button>
            </>
          ) : (
            <NavLink to="/login">로그인</NavLink>
          )}
        </nav>
      </div>
    </header>
  );
}

function DemoBar() {
  return (
    <aside className="demo-bar" aria-label="데모 안내">
      <p><strong>검증용 가상 서비스 v{RELEASE}</strong> {RELEASE === '1.0' ? '결함이 숨어 있는 버전' : '결함을 고친 버전'}</p>
      <a href={__SITE__}>검증 과정과 결과 보기</a>
    </aside>
  );
}

function Footer() {
  return (
    <footer className="footer">
      <p>QA 자동화 시연용 가상 스토어예요. 실제 예약과 결제는 이루어지지 않고, 데이터는 이 브라우저에만 저장돼요.</p>
      <p>
        수동 검증:{' '}
        <a href={`${HOME}?qa=${qaMode ? '' : '1'}`}>{qaMode ? '이슈 제보 패널 끄기' : '이슈 제보 패널 켜기'}</a>
        버전 {APP_VERSION}
      </p>
    </footer>
  );
}

function NotFound() {
  return (
    <section className="notice">
      <h1>페이지를 찾을 수 없어요</h1>
      <p><Link to="/">목록으로 돌아가기</Link></p>
    </section>
  );
}
