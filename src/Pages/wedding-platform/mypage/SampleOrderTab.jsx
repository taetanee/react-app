import React, { useState } from 'react';
import { createOrder } from '../../../api/weddingPlatform';
import { LAVENDER_DEEP, TEXT_DARK, TEXT_MUTE, BORDER, inputStyle, primaryButtonStyle, cardStyle } from '../theme';
import { ORDER_STATUS_LABEL, colorName } from '../sampleCatalog';
import { Section, Field, textareaStyle } from './ui';

const EMPTY_FORM = { quantity: 1, recipientName: '', recipientPhone: '', shippingAddr: '', memo: '' };

// 샘플 신청 (종이청첩장 / 식권)
// 종이 색상 고르기: 프리셋 + 직접 고르기(색상 선택기)
function ColorPicker({ colors, value, onChange }) {
  const preset = colors.some(c => c.hex.toLowerCase() === (value || '').toLowerCase());
  const swatch = (hex, active) => ({
    width: 30, height: 30, borderRadius: '50%', background: hex, cursor: 'pointer', padding: 0, boxSizing: 'border-box',
    border: active ? `3px solid ${LAVENDER_DEEP}` : '3px solid #fff', boxShadow: `0 0 0 1px ${BORDER}`,
  });
  return (
    <div>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
        {colors.map(c => (
          <button key={c.hex} type="button" title={c.name} aria-label={c.name} aria-pressed={value === c.hex}
            onClick={() => onChange(c.hex)} style={swatch(c.hex, value === c.hex)} />
        ))}
        <label title="직접 고르기" style={{
          ...swatch(preset ? '#fff' : value, !preset), position: 'relative', overflow: 'hidden',
          display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontSize: 14, color: TEXT_MUTE,
        }}>
          {preset && '+'}
          <input type="color" value={value} onChange={e => onChange(e.target.value)} aria-label="직접 고르기"
            style={{ position: 'absolute', inset: 0, opacity: 0, cursor: 'pointer', width: '100%', height: '100%' }} />
        </label>
      </div>
      <div style={{ fontSize: 12.5, color: TEXT_MUTE, marginTop: 8 }}>
        {colorName(value)} <span style={{ fontFamily: 'monospace' }}>{value}</span>
      </div>
    </div>
  );
}

// selected / onSelect: 고른 샘플 코드 (미리보기와 같이 쓰려고 부모가 관리)
// colors / color / onColorChange: 색상 고르기 (종이청첩장 · 식권)
// blockReason: 신청할 수 없는 이유 (있으면 안내를 띄우고 신청 버튼을 막는다)
export default function SampleOrderTab({ productType, samples, orders, onOrderCreated, selected, onSelect, colors, color, onColorChange, blockReason }) {
  const setSelected = onSelect;
  const [form, setForm] = useState(EMPTY_FORM);
  const [submitting, setSubmitting] = useState(false);

  const set = (key, value) => setForm(prev => ({ ...prev, [key]: value }));
  const input = (key, extra) => <input style={inputStyle} value={form[key]} onChange={e => set(key, e.target.value)} {...extra} />;
  const myOrders = orders.filter(o => o.productType === productType);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (blockReason) { alert(blockReason); return; }
    if (!selected || !form.recipientName.trim() || !form.recipientPhone.trim() || !form.shippingAddr.trim()) {
      alert('샘플 선택, 받는 분 이름/연락처/주소는 필수입니다.');
      return;
    }
    setSubmitting(true);
    try {
      // 주문 테이블에 색상 칸이 없어서 요청사항 앞에 붙여 보낸다
      const memo = colors ? `[색상] ${colorName(color)} ${color}${form.memo ? `\n${form.memo}` : ''}` : form.memo;
      await createOrder({ productType, sampleCode: selected, ...form, memo, quantity: Number(form.quantity) });
      set('memo', '');
      await onOrderCreated();
      alert('신청이 접수되었습니다. 확인 후 순차적으로 발주 진행해드릴게요.');
    } catch (err) {
      alert(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div>
      <Section title={colors ? '형태 선택' : '샘플 선택'}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(140px, 1fr))', gap: 10 }}>
          {samples.map(s => (
            <button key={s.code} type="button" onClick={() => setSelected(s.code)} style={{
              border: `2px solid ${selected === s.code ? LAVENDER_DEEP : BORDER}`,
              borderRadius: 12, padding: 10, cursor: 'pointer', background: '#fff', textAlign: 'left', fontFamily: 'inherit',
            }}>
              <div style={{ width: '100%', aspectRatio: '4/3', borderRadius: 8, background: color || s.color, marginBottom: 8, boxShadow: `inset 0 0 0 1px ${BORDER}` }} />
              <div style={{ fontSize: 13, fontWeight: 600, color: TEXT_DARK }}>{s.name}</div>
              <div style={{ fontSize: 11.5, color: TEXT_MUTE, marginTop: 2 }}>{s.desc}</div>
            </button>
          ))}
        </div>
      </Section>

      {colors && (
        <Section title="색상">
          <ColorPicker colors={colors} value={color} onChange={onColorChange} />
        </Section>
      )}

      <form onSubmit={handleSubmit}>
        <Section title="신청 정보">
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            <Field label="받는 분 이름">{input('recipientName')}</Field>
            <Field label="받는 분 연락처">{input('recipientPhone', { inputMode: 'tel' })}</Field>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '3fr 1fr', gap: 10 }}>
            <Field label="배송 주소">{input('shippingAddr')}</Field>
            <Field label="수량">{input('quantity', { type: 'number', min: 1 })}</Field>
          </div>
          <Field label="요청사항 (선택)">
            <textarea style={textareaStyle(70)} value={form.memo} onChange={e => set('memo', e.target.value)} />
          </Field>
        </Section>
        {blockReason && (
          <div style={{ fontSize: 13, color: '#c2185b', background: '#fdecf2', borderRadius: 10, padding: '10px 12px', marginBottom: 10, lineHeight: 1.6 }}>
            {blockReason}
          </div>
        )}
        <button type="submit" disabled={submitting || !!blockReason} style={primaryButtonStyle(submitting || !!blockReason)}>
          {submitting ? '신청 중...' : '샘플 신청하기'}
        </button>
      </form>

      {myOrders.length > 0 && (
        <div style={{ marginTop: 14 }}>
          <Section title="나의 신청 내역">
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {myOrders.map(o => (
                <div key={o.idx} style={{ ...cardStyle, padding: 12, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div>
                    <div style={{ fontSize: 13, fontWeight: 600, color: TEXT_DARK }}>{o.sampleCode} · {o.quantity}개</div>
                    <div style={{ fontSize: 11.5, color: TEXT_MUTE, marginTop: 2 }}>{o.cDate}</div>
                  </div>
                  <span style={{ fontSize: 12, fontWeight: 600, color: LAVENDER_DEEP, background: '#f3edfb', borderRadius: 20, padding: '4px 12px' }}>
                    {ORDER_STATUS_LABEL[o.status] ?? o.status}
                  </span>
                </div>
              ))}
            </div>
          </Section>
        </div>
      )}
    </div>
  );
}
