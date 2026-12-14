'use client';

import { useState, type FormEvent } from 'react';
import type { AdminRestaurant, RestaurantSourceDraft, SaveAdminRestaurant } from '@hust-foodmap/contracts';
import { accountRequest } from '@/lib/account';

import { encodePhoto } from '@/lib/encode-photo';

export function RestaurantEditor({ source, restaurant, onChange, onSave }: {
  source?: RestaurantSourceDraft;
  restaurant?: AdminRestaurant;
  onChange: () => void;
  onSave: (message: string) => Promise<void>;
}) {
  const [hours, setHours] = useState(() => (restaurant?.hours ?? []).map(([open, close], index) => ({
    id: index, open, close,
  })));
  const [nextHour, setNextHour] = useState(hours.length);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = event.currentTarget;
    const values = new FormData(form);
    const submitter = (event.nativeEvent as SubmitEvent).submitter;
    const draft = submitter?.getAttribute('value') === 'draft';
    const string = (name: string) => String(values.get(name) ?? '').trim();
    const number = (name: string) => string(name) ? Number(string(name)) : undefined;
    const status = draft ? 'draft' : values.get('visibility') === 'inactive' ? 'inactive' : 'active';
    const input: SaveAdminRestaurant = {
      id: restaurant?.id, name: string('name'), address: string('address'), phone:string('phone').replace(/[ .()-]/g,''), sourceUrl: string('sourceUrl'), status,
    };
    setError('');

    for (const name of ['name', 'address', 'sourceUrl']) {
      const field = form.elements.namedItem(name) as HTMLInputElement;
      if (!field.reportValidity()) return;
    }
    if (!/^https:\/\//i.test(input.sourceUrl)) {
      setError('Liên kết nguồn phải bắt đầu bằng https://.');
      (form.elements.namedItem('sourceUrl') as HTMLInputElement).focus();
      return;
    }
    if (restaurant?.status === 'active' && status === 'inactive'
      && !window.confirm('Ẩn quán và hủy các kế hoạch ghé quán còn hiệu lực?')) return;

    setBusy(true);
    try {
      if (!draft) {
        const file = values.get('photo');
        if (file instanceof File && file.size) input.photo = await encodePhoto(file);
        Object.assign(input, {
          latitude: number('latitude'), longitude: number('longitude'),
          categories: string('categories').split(',').map(category => category.trim()).filter(Boolean),
          priceMin: number('priceMin'), priceMax: number('priceMax'), duration: number('duration'),
          description: string('description'),
          hours: hours.map(({ open, close }) => [open, close]),
        });
      }
      await accountRequest('admin/restaurants', 'POST', input);
      form.reset();
      setHours([]);
      await onSave(status === 'draft' ? 'Đã lưu tên, địa chỉ và liên kết vào nguồn chờ bổ sung.'
        : status === 'inactive' ? 'Đã lưu thông tin và ẩn quán khỏi bản đồ.' : 'Đã lưu quán lên bản đồ.');
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Chưa lưu được quán. Hãy thử lại.');
    } finally { setBusy(false); }
  }

  return <form className="admin-fields" autoComplete="off" onSubmit={submit} onChange={onChange}>
    <fieldset disabled={busy}>
      <legend>Thông tin và nguồn</legend>
      <label>Tên quán <span>(bắt buộc)</span>
        <input name="name" defaultValue={source?.name} minLength={2} maxLength={160} required />
      </label>
      <label>Địa chỉ <span>(bắt buộc)</span>
        <input name="address" defaultValue={source?.address} minLength={3} maxLength={300} required />
      </label>
      <label>Số điện thoại
        <input type="tel" name="phone" defaultValue={source?.phone??''} maxLength={22} placeholder="Chưa cập nhật"/>
      </label>
      <label>Liên kết nguồn <span>(bắt buộc)</span>
        <input name="sourceUrl" type="url" defaultValue={source?.sourceUrl} maxLength={2048}
          required spellCheck={false} aria-describedby="admin-source-help" />
      </label>
      <small id="admin-source-help">Dùng liên kết tới bài viết, trang của quán hoặc danh sách giao đồ ăn.</small>
    </fieldset>

    <fieldset disabled={busy}>
      <legend>Vị trí và ảnh</legend>
      <p>Trên Google Maps, bấm chuột phải vào vị trí quán để lấy vĩ độ và kinh độ.</p>
      <div className="admin-grid">
        <label>Vĩ độ
          <input name="latitude" type="number" inputMode="decimal" min="-90" max="90" step="any"
            defaultValue={restaurant?.latitude} required />
        </label>
        <label>Kinh độ
          <input name="longitude" type="number" inputMode="decimal" min="-180" max="180" step="any"
            defaultValue={restaurant?.longitude} required />
        </label>
      </div>
      {restaurant?.image && <img className="admin-photo" src={restaurant.image} alt={`Ảnh hiện tại của ${restaurant.name}`}
        width={144} height={96} loading="lazy" />}
      <label>{restaurant ? 'Ảnh thay thế' : 'Tải ảnh quán lên'}
        <input name="photo" type="file" accept="image/jpeg,image/png,image/webp" required={!restaurant}
          aria-describedby="admin-photo-help" />
      </label>
      <small id="admin-photo-help">JPG, PNG hoặc WebP dưới 12 MB. Chọn ảnh bạn có quyền sử dụng.</small>
    </fieldset>

    <fieldset disabled={busy}>
      <legend>Thông tin ăn uống</legend>
      <label>Nhóm món
        <input name="categories" defaultValue={restaurant?.categories.join(', ')} maxLength={485}
          placeholder="Cơm, Món Hàn…" required />
      </label>
      <small>Ngăn cách các nhóm bằng dấu phẩy, tối đa 6 nhóm.</small>
      <div className="admin-grid">
        <label>Giá thấp nhất (đồng)
          <input name="priceMin" type="number" inputMode="numeric" min="0" max="100000000" defaultValue={restaurant?.priceMin ?? ''} />
        </label>
        <label>Giá cao nhất (đồng)
          <input name="priceMax" type="number" inputMode="numeric" min="0" max="100000000" defaultValue={restaurant?.priceMax ?? ''} />
        </label>
      </div>
      <small>Để trống cả hai ô nếu chưa rõ khoảng giá.</small>
      <label>Thời gian ghé dự kiến (phút)
        <input name="duration" type="number" inputMode="numeric" min="1" max="720" defaultValue={restaurant?.duration ?? 45} required />
      </label>
      <label>Mô tả ngắn<textarea name="description" rows={3} maxLength={1000} defaultValue={restaurant?.description ?? ''} /></label>
    </fieldset>

    <fieldset disabled={busy}>
      <legend>Giờ mở cửa</legend>
      {hours.length === 0 && <p>Thêm khung giờ nếu đã biết. Có thể thêm nhiều ca trong ngày.</p>}
      {hours.map(({ id, open, close }, index) => <div className="admin-hours" key={id}>
        <label>Giờ mở ca {index + 1}<input type="time" name={`open-${id}`} value={open} required
          onChange={event => setHours(hours.map(hour => hour.id === id ? { ...hour, open: event.target.value } : hour))} /></label>
        <label>Giờ đóng ca {index + 1}<input type="time" name={`close-${id}`} value={close} required
          onChange={event => setHours(hours.map(hour => hour.id === id ? { ...hour, close: event.target.value } : hour))} /></label>
        <button type="button" onClick={() => { setHours(hours.filter(hour => hour.id !== id)); onChange(); }}
          aria-label={`Bỏ ca ${index + 1}`}>Bỏ ca</button>
      </div>)}
      <button type="button" disabled={hours.length >= 8} onClick={() => {
        setHours([...hours, { id: nextHour, open: '', close: '' }]);
        setNextHour(nextHour + 1);
        onChange();
      }}>Thêm khung giờ</button>
    </fieldset>

    <fieldset disabled={busy}>
      <legend>Hiển thị</legend>
      <label>Trạng thái trên bản đồ
        <select name="visibility" defaultValue={restaurant?.status ?? 'active'}>
          <option value="active">Hiển thị quán</option>
          <option value="inactive">Ẩn quán</option>
        </select>
      </label>
      <small>Khi ẩn một quán đang hiển thị, hệ thống sẽ hủy các kế hoạch ghé quán còn hiệu lực.</small>
    </fieldset>

    {error && <p className="admin-error" role="alert">{error}</p>}
    <div className="admin-actions">
      <button className="admin-primary" type="submit" disabled={busy}>{busy ? 'Đang lưu…' : 'Lưu quán'}</button>
      {!restaurant && <button type="submit" value="draft" formNoValidate disabled={busy}>Chỉ lưu nguồn</button>}
    </div>
    {!restaurant && <small>“Chỉ lưu nguồn” giữ tên, địa chỉ và liên kết để bạn hoàn thiện sau.</small>}
  </form>;
}
