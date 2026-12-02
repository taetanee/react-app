import React, { useEffect, useRef } from 'react';
import { CREAM, LAVENDER, LAVENDER_DEEP, TEXT_DARK, BORDER, FONT, primaryButtonStyle } from '../theme';
import InvitationContent from '../InvitationContent';

// focusId 섹션이 보이도록 미리보기 안쪽만 스크롤한다 (페이지 전체는 움직이지 않게)
function useScrollToSection(containerRef, focusId, deps) {
  useEffect(() => {
    const box = containerRef.current;
    const el = focusId && box?.querySelector(`[data-section="${focusId}"]`);
    if (!el) return;
    const top = el.getBoundingClientRect().top - box.getBoundingClientRect().top + box.scrollTop;
    box.scrollTo({ top: Math.max(0, top - 8), behavior: 'smooth' });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusId, ...deps]);
}

// 넓은 화면: 편집기 옆에 붙는 휴대폰 모양 미리보기
export function PhonePreview({ invite, slug, focusId }) {
  const ref = useRef(null);
  useScrollToSection(ref, focusId, [invite.hiddenSections]);
  return (
    <div style={{
      width: 380, height: '100%', margin: '0 auto', borderRadius: 34, background: '#1f1c1d', padding: 9,
      boxShadow: '0 20px 50px rgba(124,92,181,0.2)', boxSizing: 'border-box',
    }}>
      <div ref={ref} style={{ width: '100%', height: '100%', borderRadius: 26, overflowY: 'auto', overflowX: 'hidden', background: '#fff' }}>
        <InvitationContent invite={invite} slug={slug} preview />
      </div>
    </div>
  );
}

// 좁은 화면: 전체 화면으로 덮는 미리보기
export function MobilePreviewOverlay({ invite, slug, focusId, onClose }) {
  const ref = useRef(null);
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = prev; };
  }, []);
  useScrollToSection(ref, focusId, []);
  return (
    <div style={{ position: 'fixed', inset: 0, zIndex: 300, background: '#fff', display: 'flex', flexDirection: 'column' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '12px 16px', borderBottom: `1px solid ${BORDER}`, fontFamily: FONT }}>
        <span style={{ fontSize: 14, fontWeight: 700, color: TEXT_DARK }}>미리보기</span>
        <button onClick={onClose} style={{ border: 'none', background: 'none', fontSize: 14, color: LAVENDER_DEEP, cursor: 'pointer', fontFamily: FONT }}>닫기 ✕</button>
      </div>
      <div ref={ref} style={{ flex: 1, overflowY: 'auto' }}>
        <InvitationContent invite={invite} slug={slug} preview />
      </div>
    </div>
  );
}

export function SaveBar({ dirty, saving, savedAt, onSave, onPreview }) {
  return (
    <div style={{
      position: 'sticky', bottom: 0, zIndex: 40, marginTop: 6, padding: '12px 0 16px',
      background: `linear-gradient(to top, ${CREAM} 75%, rgba(253,248,241,0))`,
    }}>
      <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
        <button className="mp-preview-btn" onClick={onPreview} style={{
          flex: '0 0 auto', padding: '12px 16px', borderRadius: 10, border: `1.5px solid ${LAVENDER}`, background: '#fff',
          color: LAVENDER_DEEP, fontSize: 14, fontWeight: 600, cursor: 'pointer', fontFamily: FONT,
        }}>미리보기</button>
        <button onClick={onSave} disabled={saving || !dirty} style={{ ...primaryButtonStyle(saving || !dirty), flex: 1 }}>
          {saving ? '저장 중...' : dirty ? '저장하기' : savedAt ? '저장되었습니다 ✓' : '변경사항 없음'}
        </button>
      </div>
      {dirty && <div style={{ fontSize: 12, color: '#c2185b', marginTop: 6, textAlign: 'center' }}>저장하지 않은 변경사항이 있어요</div>}
    </div>
  );
}
