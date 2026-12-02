import React, { useState } from 'react';
import { uploadImage } from '../../../api/weddingPlatform';
import { LAVENDER_DEEP, TEXT_MUTE, BORDER, FONT, inputStyle } from '../theme';
import { GALLERY_LAYOUTS } from '../InvitationContent';
import { Check, addBtn, removeBtn, textareaStyle, subLabel } from './ui';

// 목록의 idx 번째 항목에서 key 값만 바꾼다
const patch = (list, idx, key, value) => list.map((it, i) => (i === idx ? { ...it, [key]: value } : it));
const without = (list, idx) => list.filter((_, i) => i !== idx);

export function AccountEditor({ label, list, onChange }) {
  const field = (i, key, placeholder, flex) => (
    <input style={{ ...inputStyle, flex, minWidth: 0 }} placeholder={placeholder} value={list[i][key]} onChange={e => onChange(patch(list, i, key, e.target.value))} />
  );
  return (
    <div style={{ marginBottom: 14 }}>
      {list.map((_, i) => (
        <div key={i} style={{ display: 'flex', gap: 6, marginBottom: 6 }}>
          {field(i, 'name', '예금주 (예: 아버지 김OO)', 1)}
          {field(i, 'bank', '은행', 0.8)}
          {field(i, 'account', '계좌번호', 1.3)}
          <button onClick={() => onChange(without(list, i))} style={removeBtn}>삭제</button>
        </div>
      ))}
      <button onClick={() => onChange([...list, { name: '', bank: '', account: '' }])} style={addBtn}>+ {label} 계좌 추가</button>
    </div>
  );
}

// 제목 + 내용 목록 (교통 안내, 안내사항)
export function TitledListEditor({ items, onChange, titlePlaceholder, descPlaceholder, addLabel, max = 10 }) {
  return (
    <div>
      {items.map((it, i) => (
        <div key={i} style={{ border: `1px solid ${BORDER}`, borderRadius: 10, padding: 10, marginBottom: 8, background: '#fcfbfd' }}>
          <div style={{ display: 'flex', gap: 6, marginBottom: 6 }}>
            <input style={{ ...inputStyle, flex: 1, minWidth: 0 }} placeholder={titlePlaceholder} value={it.title} onChange={e => onChange(patch(items, i, 'title', e.target.value))} />
            <button onClick={() => onChange(without(items, i))} style={removeBtn}>삭제</button>
          </div>
          <textarea style={textareaStyle(64)} placeholder={descPlaceholder} value={it.desc} onChange={e => onChange(patch(items, i, 'desc', e.target.value))} />
        </div>
      ))}
      {items.length < max && <button onClick={() => onChange([...items, { title: '', desc: '' }])} style={addBtn}>+ {addLabel}</button>}
    </div>
  );
}

// 이미지 업로드 버튼. 올린 이미지 URL 배열을 onUploaded 로 넘긴다.
function UploadButton({ multiple, onUploaded, children }) {
  const [uploading, setUploading] = useState(false);
  const handle = async (e) => {
    const files = Array.from(e.target.files ?? []);
    if (files.length === 0) return;
    setUploading(true);
    try {
      const urls = [];
      for (const file of files) urls.push(await uploadImage(file));
      onUploaded(urls);
    } catch (err) {
      alert(err.message);
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };
  return (
    <label style={{ ...addBtn, display: 'inline-block' }}>
      {uploading ? '업로드 중...' : children}
      <input type="file" accept="image/*" multiple={multiple} onChange={handle} disabled={uploading} style={{ display: 'none' }} />
    </label>
  );
}

export function GalleryEditor({ gallery, onChange }) {
  const swap = (i, j) => {
    const next = [...gallery];
    [next[i], next[j]] = [next[j], next[i]];
    onChange(next);
  };
  const tiny = { width: 22, height: 22, borderRadius: '50%', border: 'none', background: 'rgba(0,0,0,0.6)', color: '#fff', fontSize: 11, cursor: 'pointer', padding: 0 };
  return (
    <div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(78px, 1fr))', gap: 8, marginBottom: 10 }}>
        {gallery.map((url, i) => (
          <div key={url + i} style={{ position: 'relative', aspectRatio: '1/1', borderRadius: 8, overflow: 'hidden', background: '#eee' }}>
            <img src={url} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
            {i === 0 && <span style={{ position: 'absolute', left: 4, bottom: 4, fontSize: 10.5, color: '#fff', background: LAVENDER_DEEP, borderRadius: 6, padding: '1px 6px' }}>대표</span>}
            <div style={{ position: 'absolute', top: 3, right: 3, display: 'flex', gap: 3 }}>
              {i > 0 && <button onClick={() => swap(i, i - 1)} style={tiny} aria-label="앞으로">‹</button>}
              <button onClick={() => onChange(without(gallery, i))} style={tiny} aria-label="삭제">✕</button>
            </div>
          </div>
        ))}
      </div>
      <UploadButton multiple onUploaded={urls => onChange([...gallery, ...urls])}>+ 사진 추가 (여러 장 선택 가능)</UploadButton>
    </div>
  );
}

export function GalleryLayoutPicker({ value, onChange }) {
  return (
    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
      {GALLERY_LAYOUTS.map(l => {
        const active = (value || 'grid2') === l.id;
        return (
          <button key={l.id} onClick={() => onChange(l.id)} style={{
            border: `1.5px solid ${active ? LAVENDER_DEEP : BORDER}`, background: active ? '#f3edfb' : '#fff', borderRadius: 16,
            padding: '6px 14px', cursor: 'pointer', fontSize: 12.5, fontFamily: FONT,
            color: active ? LAVENDER_DEEP : TEXT_MUTE, fontWeight: active ? 700 : 400,
          }}>{l.label}</button>
        );
      })}
    </div>
  );
}

export function ParentsEditor({ label, value, onChange, relationPlaceholder }) {
  const set = (key, v) => onChange({ ...value, [key]: v });
  return (
    <div style={{ marginBottom: 6 }}>
      <div style={subLabel}>{label}</div>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr auto', gap: 6, alignItems: 'center', marginBottom: 6 }}>
        <input style={inputStyle} placeholder="아버지 성함" value={value.father} onChange={e => set('father', e.target.value)} />
        <Check checked={value.fatherDeceased} onChange={v => set('fatherDeceased', v)}>고인</Check>
        <input style={inputStyle} placeholder="어머니 성함" value={value.mother} onChange={e => set('mother', e.target.value)} />
        <Check checked={value.motherDeceased} onChange={v => set('motherDeceased', v)}>고인</Check>
      </div>
      <input style={inputStyle} placeholder={relationPlaceholder} value={value.relation} onChange={e => set('relation', e.target.value)} />
    </div>
  );
}

export function EndingImageEditor({ value, onChange }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
      {value && <img src={value} alt="" style={{ width: 64, height: 64, objectFit: 'cover', borderRadius: 8 }} />}
      <UploadButton onUploaded={urls => onChange(urls[0])}>{value ? '사진 바꾸기' : '+ 엔딩 사진 (선택)'}</UploadButton>
      {value && <button onClick={() => onChange('')} style={removeBtn}>삭제</button>}
    </div>
  );
}

// 다음(카카오) 우편번호 서비스로 주소 검색. 스크립트는 처음 누를 때만 불러온다.
const POSTCODE_SRC = 'https://t1.daumcdn.net/mapjsapi/bundle/postcode/prod/postcode.v2.js';
export function openAddressSearch(onSelect) {
  const open = () => new window.daum.Postcode({
    oncomplete: (data) => onSelect(data.roadAddress || data.jibunAddress || data.address),
  }).open();
  if (window.daum?.Postcode) { open(); return; }
  const script = document.createElement('script');
  script.src = POSTCODE_SRC;
  script.onload = open;
  script.onerror = () => alert('주소 검색을 불러오지 못했어요. 주소를 직접 입력해주세요.');
  document.head.appendChild(script);
}
