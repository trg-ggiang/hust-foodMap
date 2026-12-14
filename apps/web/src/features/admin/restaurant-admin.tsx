'use client';

import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import type { AdminCatalog, AdminRestaurant, RestaurantSourceDraft } from '@hust-foodmap/contracts';
import { accountRequest } from '@/lib/account';
import { Brand } from '@/features/discovery/components/discovery-navigation';
import { RestaurantEditor } from './restaurant-editor';

type Selection = { kind: 'new' } | { kind: 'draft'; row: RestaurantSourceDraft }
  | { kind: 'restaurant'; row: AdminRestaurant };
type State = { kind: 'loading' | 'guest' | 'denied' }
  | { kind: 'ready'; data: AdminCatalog } | { kind: 'error'; message: string };

export function RestaurantAdmin() {
  const [state, setState] = useState<State>({ kind: 'loading' });
  const [selection, setSelection] = useState<Selection>({ kind: 'new' });
  const [query, setQuery] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [loginError, setLoginError] = useState('');
  const [dirty, setDirty] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const load = useCallback(async () => {
    try {
      const data = await accountRequest<AdminCatalog>('admin/restaurants');
      setState({ kind: 'ready', data });
    } catch (error) {
      const status = error instanceof Error && 'status' in error ? error.status : null;
      setState(status === 401 ? { kind: 'guest' } : status === 403 ? { kind: 'denied' } : {
        kind: 'error', message: error instanceof Error ? error.message : 'Hãy tải lại danh sách.',
      });
    }
  }, []);

  useEffect(() => { void load(); }, [load]);
  useEffect(() => {
    if (!dirty) return;
    function protect(event: BeforeUnloadEvent) { event.preventDefault(); }
    window.addEventListener('beforeunload', protect);
    return () => window.removeEventListener('beforeunload', protect);
  }, [dirty]);

  function choose(next: Selection) {
    if (dirty && !window.confirm('Bỏ các thay đổi chưa lưu?')) return;
    setDirty(false);
    setNotice('');
    setSelection(next);
    requestAnimationFrame(() => heading.current?.focus());
  }

  async function login(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    setBusy(true);
    setLoginError('');
    try {
      await accountRequest('auth/login', 'POST', { email: values.get('email'), password: values.get('password') });
      await load();
    } catch (error) {
      setLoginError(error instanceof Error ? error.message : 'Không đăng nhập được. Hãy thử lại.');
    } finally { setBusy(false); }
  }

  async function logout() {
    if (dirty && !window.confirm('Đăng xuất và bỏ các thay đổi chưa lưu?')) return;
    setBusy(true);
    try {
      await accountRequest('auth/logout', 'POST');
      setDirty(false);
      setSelection({ kind: 'new' });
      setNotice('');
      setState({ kind: 'guest' });
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Không đăng xuất được. Hãy thử lại.');
    } finally { setBusy(false); }
  }

  const normalize = (text: string) => text.toLocaleLowerCase('vi').normalize('NFD')
    .replace(/\p{M}/gu, '').replace(/đ/g, 'd');
  const matches = (row: RestaurantSourceDraft) => normalize(row.name + ' ' + row.address).includes(normalize(query.trim()));
  const row = selection.kind === 'new' ? undefined : selection.row;

  return <div className="catalog-admin">
    <a className="admin-skip" href="#admin-content">Bỏ qua đến nội dung</a>
    <header className="admin-bar">
      <Brand />
      {(state.kind === 'ready' || state.kind === 'denied') &&
        <button type="button" onClick={logout} disabled={busy}>Đăng xuất</button>}
    </header>
    <main id="admin-content" className="admin-main">
      <h1>Quản lý quán ăn</h1>
      <p role="status" className="admin-notice">{notice}</p>
      {state.kind === 'loading' && <p role="status">Đang kiểm tra quyền truy cập…</p>}
      {state.kind === 'error' && <section className="admin-panel">
        <p role="alert">{state.message}</p><button type="button" onClick={load}>Thử lại</button>
      </section>}
      {state.kind === 'denied' && <section className="admin-panel">
        <h2>Cần quyền quản trị</h2><p>Hãy đăng nhập bằng tài khoản quản trị viên hoặc chủ dự án.</p>
      </section>}
      {state.kind === 'guest' && <section className="admin-panel admin-login">
        <h2>Đăng nhập quản trị</h2>
        <form className="admin-fields" onSubmit={login}>
          <label>Email<input name="email" type="email" autoComplete="username" spellCheck={false} required /></label>
          <label>Mật khẩu<input name="password" type="password" autoComplete="current-password" required /></label>
          {loginError && <p className="admin-error" role="alert">{loginError}</p>}
          <button className="admin-primary" type="submit" disabled={busy}>{busy ? 'Đang đăng nhập…' : 'Đăng nhập'}</button>
        </form>
      </section>}
      {state.kind === 'ready' && <div className="admin-workspace">
        <section className="admin-panel admin-library" aria-labelledby="restaurant-list">
          <div className="admin-list-heading">
            <h2 id="restaurant-list">Danh sách quán</h2>
            <button type="button" onClick={() => choose({ kind: 'new' })}>Thêm quán</button>
          </div>
          <label>Tìm theo tên hoặc địa chỉ
            <input name="search" type="search" value={query} onChange={event => setQuery(event.target.value)} />
          </label>
          <h3>Đã lưu thông tin quán</h3><p>Chọn độ đông bên dưới quán để cập nhật ngay.</p>
          <ul>{state.data.restaurants.filter(matches).map(item => <li key={item.id}>
            <button type="button" aria-pressed={selection.kind === 'restaurant' && selection.row.id === item.id}
              onClick={() => choose({ kind: 'restaurant', row: item })}>
              <strong>{item.name}</strong>
              <span>{item.address}</span>
              <small>{item.status === 'active' ? 'Đang hiển thị' : 'Đang ẩn'}</small>
            </button>
            {item.status==='active'&&<div className="crowd-actions" role="group" aria-label={'Cập nhật độ đông '+item.name}>
             {(['Vắng','Vừa','Đông'] as const).map(level=><button type="button" key={level} disabled={busy} onClick={async()=>{
               setBusy(true);
               try{await accountRequest('admin/crowd/'+encodeURIComponent(item.slug),'PUT',{level});setNotice(item.name+' · '+level+' · '+new Date().toLocaleTimeString('vi-VN',{timeZone:'Asia/Ho_Chi_Minh'}));}
               catch(error){setNotice((error as Error).message);}finally{setBusy(false);}
             }}>{level==='Vừa'?'Bình thường':level}</button>)}
            </div>}
          </li>)}</ul>
          {!state.data.restaurants.some(matches) && <p>Không tìm thấy quán.</p>}
          <h3>Nguồn chờ bổ sung</h3>
          <ul>{state.data.drafts.filter(matches).map(item => <li key={item.sourceUrl}>
            <button type="button" aria-pressed={selection.kind === 'draft' && selection.row.sourceUrl === item.sourceUrl}
              onClick={() => choose({ kind: 'draft', row: item })}>
              <strong>{item.name}</strong><span>{item.address}</span>
            </button>
          </li>)}</ul>
          {!state.data.drafts.some(matches) && <p>Không tìm thấy nguồn chờ bổ sung.</p>}
        </section>
        <section className="admin-panel" aria-labelledby="restaurant-editor">
          <h2 id="restaurant-editor" ref={heading} tabIndex={-1}>
            {selection.kind === 'restaurant' ? 'Sửa thông tin quán' : selection.kind === 'draft' ? 'Bổ sung thông tin quán' : 'Thêm quán mới'}
          </h2>
          <RestaurantEditor key={selection.kind === 'restaurant' ? selection.row.id : row?.sourceUrl ?? 'new'}
            source={row} restaurant={selection.kind === 'restaurant' ? selection.row : undefined}
            onChange={() => setDirty(true)}
            onSave={async (message) => {
              setNotice(message);
              setDirty(false);
              setSelection({ kind: 'new' });
              await load();
              requestAnimationFrame(() => heading.current?.focus());
            }} />
        </section>
      </div>}
    </main>
  </div>;
}
