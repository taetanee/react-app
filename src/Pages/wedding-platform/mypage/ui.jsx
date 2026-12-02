import React, { useState } from 'react';
import { LAVENDER, LAVENDER_DEEP, TEXT_DARK, TEXT_MUTE, BORDER, FONT, inputStyle, labelStyle, cardStyle } from '../theme';

// ───────── 공통 스타일 ─────────
export const smallBtn = { border: `1px solid ${BORDER}`, background: '#fff', borderRadius: 8, padding: '5px 10px', fontSize: 12.5, cursor: 'pointer', color: TEXT_MUTE, fontFamily: FONT };
export const addBtn = { ...smallBtn, border: `1px dashed ${BORDER}`, padding: '7px 12px' };
export const removeBtn = { border: 'none', background: 'none', color: '#c2185b', cursor: 'pointer', fontSize: 13, flexShrink: 0, fontFamily: FONT };
export const noteStyle = { fontSize: 12.5, color: TEXT_MUTE, lineHeight: 1.7, background: '#f8f5fb', borderRadius: 8, padding: '10px 12px', marginBottom: 12 };
export const textareaStyle = (minHeight) => ({ ...inputStyle, minHeight, resize: 'vertical', fontFamily: FONT });
export const subLabel = { fontSize: 12.5, fontWeight: 600, color: TEXT_MUTE, marginBottom: 8 };

// 식전영상 / 주문 탭에서 쓰는 단순 카드
export function Section({ title, children }) {
  return (
    <div style={{ ...cardStyle, marginBottom: 14 }}>
      {title && <div style={{ fontSize: 14.5, fontWeight: 700, color: TEXT_DARK, marginBottom: 12 }}>{title}</div>}
      {children}
    </div>
  );
}

// 위 라벨 / 아래 입력
export function Field({ label, children }) {
  return (
    <div style={{ marginBottom: 12 }}>
      <label style={labelStyle}>{label}</label>
      {children}
    </div>
  );
}

// 왼쪽 라벨 / 오른쪽 입력 (좁은 화면에서는 위아래)
export function Row({ label, hint, children }) {
  return (
    <div className="ed-row">
      <div style={{ fontSize: 13, fontWeight: 600, color: TEXT_DARK, paddingTop: 10 }}>
        {label}
        {hint && <div style={{ fontSize: 11.5, fontWeight: 400, color: TEXT_MUTE, marginTop: 2 }}>{hint}</div>}
      </div>
      <div style={{ minWidth: 0 }}>{children}</div>
    </div>
  );
}

export function Check({ checked, onChange, children }) {
  return (
    <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13, color: TEXT_DARK, cursor: 'pointer', whiteSpace: 'nowrap' }}>
      <input type="checkbox" checked={!!checked} onChange={e => onChange(e.target.checked)} style={{ accentColor: LAVENDER_DEEP }} />
      {children}
    </label>
  );
}

// 패널 제목 옆 표시 여부 체크박스 (클릭해도 패널이 접히거나 펼쳐지지 않게 한다)
function ShowCheckbox({ checked, onChange, label }) {
  return (
    <input
      type="checkbox" checked={checked} aria-label={label}
      onClick={e => e.stopPropagation()}
      onChange={e => onChange(e.target.checked)}
      style={{ width: 18, height: 18, margin: 0, flexShrink: 0, cursor: 'pointer', accentColor: LAVENDER_DEEP }}
    />
  );
}

// 접고 펼 수 있는 편집 패널.
// - enabled 가 있으면 제목 왼쪽에 표시 체크박스가 붙는다.
// - open/onOpenChange 를 넘기면 부모가 열림 상태를 관리한다 (한 번에 하나만 열기).
// - children 이 없으면 펼치지 않고 hint 한 줄만 보여준다.
export function Panel({ title, badge, hint, enabled, onToggle, open: openProp, onOpenChange, defaultOpen = false, onActivate, children }) {
  const [openState, setOpenState] = useState(defaultOpen);
  const controlled = openProp !== undefined;
  const expandable = !!children;
  const open = expandable && (controlled ? openProp : openState);
  const hasSwitch = typeof enabled === 'boolean';
  const dim = hasSwitch && !enabled;
  const toggleOpen = () => {
    onActivate?.();
    if (!expandable) return;
    if (controlled) onOpenChange(!open); else setOpenState(!open);
  };
  return (
    <div
      onFocusCapture={onActivate}
      style={{ background: '#fff', border: `1px solid ${open ? LAVENDER + '80' : BORDER}`, borderRadius: 12, marginBottom: 8, transition: 'border-color 0.2s' }}
    >
      <div onClick={toggleOpen} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '12px 14px', cursor: expandable ? 'pointer' : 'default', userSelect: 'none' }}>
        {hasSwitch && <ShowCheckbox checked={enabled} onChange={onToggle} label={`${title} 표시`} />}
        <div style={{ fontSize: 14, fontWeight: 700, color: dim ? TEXT_MUTE : TEXT_DARK, whiteSpace: 'nowrap' }}>{title}</div>
        {badge && <span style={{ fontSize: 11, color: LAVENDER_DEEP, background: '#f3edfb', borderRadius: 10, padding: '2px 8px', whiteSpace: 'nowrap' }}>{badge}</span>}
        {hint && <span className="pn-hint" style={{ fontSize: 11.5, color: TEXT_MUTE, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', minWidth: 0 }}>{hint}</span>}
        {expandable && (
          <span style={{ marginLeft: 'auto', fontSize: 11, color: TEXT_MUTE, transform: open ? 'rotate(180deg)' : 'none', transition: 'transform 0.2s' }}>▼</span>
        )}
      </div>
      {open && (
        <div style={{ padding: '12px 16px 16px', borderTop: `1px solid ${BORDER}`, opacity: dim ? 0.55 : 1 }}>
          {dim && <div style={noteStyle}>체크가 꺼져 있어서 청첩장에 보이지 않아요. 왼쪽 체크박스를 켜면 표시돼요.</div>}
          {children}
        </div>
      )}
    </div>
  );
}

export function GroupTitle({ text, sub }) {
  return (
    <div style={{ fontSize: 12, fontWeight: 700, color: LAVENDER_DEEP, letterSpacing: 1, margin: '20px 4px 8px' }}>
      {text}{sub && <span style={{ fontWeight: 400, color: TEXT_MUTE, letterSpacing: 0 }}> · {sub}</span>}
    </div>
  );
}

export function CopyLink({ label, url }) {
  const [done, setDone] = useState(false);
  const copy = () => navigator.clipboard.writeText(url).then(() => { setDone(true); setTimeout(() => setDone(false), 1500); });
  return (
    <div style={{ ...cardStyle, marginBottom: 14, padding: '12px 16px' }}>
      <div style={{ fontSize: 12, color: TEXT_MUTE, marginBottom: 4 }}>{label}</div>
      <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
        <a href={url} target="_blank" rel="noopener noreferrer" style={{ fontSize: 13, color: LAVENDER_DEEP, wordBreak: 'break-all' }}>{url}</a>
        <button onClick={copy} style={{ border: `1px solid ${LAVENDER}70`, background: '#fff', borderRadius: 14, padding: '3px 10px', fontSize: 12, cursor: 'pointer', flexShrink: 0 }}>
          {done ? '복사됨' : '복사'}
        </button>
      </div>
    </div>
  );
}
