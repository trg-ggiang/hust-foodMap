'use client';
import { useLanguage } from "@/lib/language";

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
  const { t } = useLanguage();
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
      setError(t("URLは https:// で始めてください。"));
      (form.elements.namedItem('sourceUrl') as HTMLInputElement).focus();
      return;
    }
    if (restaurant?.status === 'active' && status === 'inactive'
      && !window.confirm(t("店舗を非公開にし、有効な来店予定を取り消しますか？"))) return;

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
      await onSave(status === 'draft' ? t("下書きを保存しました。")
        : status === 'inactive' ? t("店舗を非公開にしました。") : t("店舗を公開しました。"));
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : t("店舗を保存できません。"));
    } finally { setBusy(false); }
  }

  return <form className="admin-fields" autoComplete="off" onSubmit={submit} onChange={onChange}>
    <fieldset disabled={busy}>
      <legend>{t("基本情報")}</legend>
      <label>{t("店舗名")} <span>{t("（必須）")}</span>
        <input name="name" defaultValue={source?.name} minLength={2} maxLength={160} required />
      </label>
      <label>{t("住所")} <span>{t("（必須）")}</span>
        <input name="address" defaultValue={source?.address} minLength={3} maxLength={300} required />
      </label>
      <label>{t("電話番号")}
        <input type="tel" name="phone" defaultValue={source?.phone??''} maxLength={22} placeholder={t("未登録")}/>
      </label>
      <label>{t("出典URL")} <span>{t("（必須）")}</span>
        <input name="sourceUrl" type="url" defaultValue={source?.sourceUrl} maxLength={2048}
          required spellCheck={false} aria-describedby="admin-source-help" />
      </label>
    </fieldset>

    <fieldset disabled={busy}>
      <legend>{t("位置・写真")}</legend>
      <div className="admin-grid">
        <label>{t("緯度")}
          <input name="latitude" type="number" inputMode="decimal" min="-90" max="90" step="any"
            defaultValue={restaurant?.latitude} required />
        </label>
        <label>{t("経度")}
          <input name="longitude" type="number" inputMode="decimal" min="-180" max="180" step="any"
            defaultValue={restaurant?.longitude} required />
        </label>
      </div>
      {restaurant?.image && <img className="admin-photo" src={restaurant.image} alt={t("登録済みの写真：{0}", restaurant.name)}
        width={144} height={96} loading="lazy" />}
      <label>{restaurant ? t("写真を変更") : t("店舗写真を登録")}
        <input name="photo" type="file" accept="image/jpeg,image/png,image/webp" required={!restaurant}
          aria-describedby="admin-photo-help" />
      </label>
      <small id="admin-photo-help">{t("JPG・PNG・WebP（12 MB未満）")}</small>
    </fieldset>

    <fieldset disabled={busy}>
      <legend>{t("店舗情報")}</legend>
      <label>Nhóm món
        <input name="categories" defaultValue={restaurant?.categories.join(', ')} maxLength={485}
          placeholder={t("ご飯もの、韓国料理など")} required />
      </label>
      <small>{t("カンマ区切り（最大6件）")}</small>
      <div className="admin-grid">
        <label>{t("最低価格（VND）")}
          <input name="priceMin" type="number" inputMode="numeric" min="0" max="100000000" defaultValue={restaurant?.priceMin ?? ''} />
        </label>
        <label>{t("最高価格（VND）")}
          <input name="priceMax" type="number" inputMode="numeric" min="0" max="100000000" defaultValue={restaurant?.priceMax ?? ''} />
        </label>
      </div>
      <small>{t("価格不明の場合は両方空欄")}</small>
      <label>{t("滞在時間の目安（分）")}
        <input name="duration" type="number" inputMode="numeric" min="1" max="720" defaultValue={restaurant?.duration ?? 45} required />
      </label>
      <label>{t("紹介文")}<textarea name="description" rows={3} maxLength={1000} defaultValue={restaurant?.description ?? ''} /></label>
    </fieldset>

    <fieldset disabled={busy}>
      <legend>{t("営業時間")}</legend>
      {hours.length === 0 && <p></p>}
      {hours.map(({ id, open, close }, index) => <div className="admin-hours" key={id}>
        <label>{t("開店時刻")} {index + 1}<input type="time" name={`open-${id}`} value={open} required
          onChange={event => setHours(hours.map(hour => hour.id === id ? { ...hour, open: event.target.value } : hour))} /></label>
        <label>{t("閉店時刻")} {index + 1}<input type="time" name={`close-${id}`} value={close} required
          onChange={event => setHours(hours.map(hour => hour.id === id ? { ...hour, close: event.target.value } : hour))} /></label>
        <button type="button" onClick={() => { setHours(hours.filter(hour => hour.id !== id)); onChange(); }}
          aria-label={t("時間帯を削除 {0}", index + 1)}>{t("時間帯を削除")}</button>
      </div>)}
      <button type="button" disabled={hours.length >= 8} onClick={() => {
        setHours([...hours, { id: nextHour, open: '', close: '' }]);
        setNextHour(nextHour + 1);
        onChange();
      }}>{t("時間帯を追加")}</button>
    </fieldset>

    <fieldset disabled={busy}>
      <legend>{t("公開設定")}</legend>
      <label>{t("公開設定")}
        <select name="visibility" defaultValue={restaurant?.status ?? 'active'}>
          <option value="active">{t("公開")}</option>
          <option value="inactive">{t("非公開")}</option>
        </select>
      </label>
      <small>{t("非公開にすると来店予定を取り消します。")}</small>
    </fieldset>

    {error && <p className="admin-error" role="alert">{t(error)}</p>}
    <div className="admin-actions">
      <button className="admin-primary" type="submit" disabled={busy}>{busy ? t("保存中…") : t("店舗を保存")}</button>
      {!restaurant && <button type="submit" value="draft" formNoValidate disabled={busy}>{t("下書きを保存")}</button>}
    </div>
    {!restaurant && <small></small>}
  </form>;
}
