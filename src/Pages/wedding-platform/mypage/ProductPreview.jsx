import React, { useEffect, useState } from 'react';
import { TEXT_MUTE, FONT } from '../theme';
import { parseDate, formatDateTime } from '../inviteParts';
import { isDarkColor } from '../sampleCatalog';

// 마이페이지 식전영상 · 식권 탭의 미리보기 (종이청첩장은 PaperInvitationPreview.jsx).
// 실제 영상/인쇄물이 아니라, 지금 입력한 정보가 대략 어떻게 들어가는지 보여주는 모형이다.

const SERIF = "'Gowun Batang', 'Apple SD Gothic Neo', serif";
const LATIN = "'Cormorant Garamond', 'Gowun Batang', serif";
const GOLD = '#b8955a';

const shortNames = (inv) => [inv.groomShort || inv.groomFull || '신랑', inv.brideShort || inv.brideFull || '신부'];
const ordered = (inv, pair) => (inv.brideFirst ? [pair[1], pair[0]] : pair);
const venueText = (inv) => [inv.venueName, inv.venueHall].filter(Boolean).join(' ') || '예식장';
const dateText = (inv) => {
  const d = parseDate(inv.weddingDate);
  return d ? formatDateTime(d) : '예식 일시';
};

export function PreviewPanel({ title, note, children }) {
  return (
    <div style={{ fontFamily: FONT }}>
      <div style={{ fontSize: 13, fontWeight: 700, color: TEXT_MUTE, marginBottom: 10 }}>{title}</div>
      {children}
      {note && <div style={{ fontSize: 11.5, color: TEXT_MUTE, marginTop: 10, lineHeight: 1.6 }}>{note}</div>}
    </div>
  );
}

// ───────────────────────── 식전영상 ─────────────────────────

export function VideoPreview({ invite, video }) {
  const slides = invite.gallery ?? [];
  const [index, setIndex] = useState(0);
  const slideMs = Math.max(1000, Number(video.slideMs) || 4000);

  useEffect(() => {
    if (slides.length < 2) return undefined;
    const t = setInterval(() => setIndex(i => (i + 1) % slides.length), slideMs);
    return () => clearInterval(t);
  }, [slides.length, slideMs]);

  const [a, b] = [video.titleLine1 || shortNames(invite)[0], video.titleLine2 || shortNames(invite)[1]];

  // 배경음악: 기본은 꺼짐. 버튼을 누르면 숨겨진 유튜브 플레이어로 재생한다 (누르는 동작이 있어야 브라우저가 소리를 허용함)
  const [soundOn, setSoundOn] = useState(false);
  const songIds = (video.songIds || '').split(',').map(v => v.trim()).filter(Boolean);
  const hasMusic = songIds.length > 0;
  const musicSrc = soundOn && hasMusic
    ? `https://www.youtube.com/embed/${songIds[0]}?autoplay=1&loop=1&playlist=${songIds.join(',')}&controls=0&playsinline=1&rel=0`
    : null;

  return (
    <div style={{ position: 'relative', aspectRatio: '16 / 9', borderRadius: 10, overflow: 'hidden', background: '#0d0b0a', boxShadow: '0 12px 32px rgba(0,0,0,0.25)' }}>
      {slides.map((src, i) => (
        <img key={src + i} src={src} alt="" style={{
          position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover',
          opacity: i === index % slides.length ? 1 : 0, transition: 'opacity 1.2s ease', filter: 'brightness(0.62)',
        }} />
      ))}
      <div style={{
        position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
        color: '#f5efe6', fontFamily: SERIF, textAlign: 'center', padding: 12,
        background: 'radial-gradient(ellipse at center, transparent 45%, rgba(0,0,0,0.5) 100%)',
      }}>
        {slides.length === 0 && <div style={{ fontSize: 12, opacity: 0.7, marginBottom: 14 }}>갤러리 사진을 추가하면 슬라이드로 나와요</div>}
        <div style={{ fontFamily: LATIN, fontSize: 10, letterSpacing: '0.4em', color: '#c9a96e' }}>PRE-WEDDING FILM</div>
        <div style={{ width: 28, height: 1, background: '#c9a96e', opacity: 0.6, margin: '10px 0 12px' }} />
        <div style={{ fontSize: 24, letterSpacing: '0.1em' }}>
          {a}<span style={{ fontFamily: LATIN, fontStyle: 'italic', color: '#c9a96e', margin: '0 0.35em' }}>&amp;</span>{b}
        </div>
        {video.dateLabel && <div style={{ fontFamily: LATIN, fontSize: 12, letterSpacing: '0.25em', marginTop: 10, opacity: 0.85 }}>{video.dateLabel}</div>}
      </div>
      {musicSrc && (
        <iframe key={musicSrc} src={musicSrc} title="배경음악" allow="autoplay; encrypted-media"
          style={{ position: 'absolute', width: 1, height: 1, opacity: 0, pointerEvents: 'none', border: 0 }} />
      )}
      <button
        type="button"
        onClick={() => setSoundOn(on => !on)}
        disabled={!hasMusic}
        aria-pressed={soundOn}
        title={hasMusic ? undefined : '배경음악을 추가하면 들을 수 있어요'}
        style={{
          position: 'absolute', right: 10, bottom: 10, display: 'inline-flex', alignItems: 'center', gap: 6,
          padding: '6px 11px', borderRadius: 16, border: '1px solid rgba(245,239,230,0.45)', fontFamily: FONT, fontSize: 12,
          background: soundOn ? 'rgba(201,169,110,0.85)' : 'rgba(13,11,10,0.55)', color: '#f5efe6',
          cursor: hasMusic ? 'pointer' : 'default', opacity: hasMusic ? 1 : 0.5, backdropFilter: 'blur(6px)',
        }}
      >
        <span aria-hidden="true">{soundOn ? '🔊' : '🔇'}</span>
        {!hasMusic ? '음악 없음' : soundOn ? '소리 끄기' : '소리 켜기'}
      </button>
      {slides.length > 1 && (
        <div style={{ position: 'absolute', top: 8, left: 10, right: 10, display: 'flex', gap: 3 }}>
          {slides.map((_, i) => (
            <div key={i} style={{ flex: 1, height: 2, borderRadius: 1, background: i <= index % slides.length ? '#f5efe6' : 'rgba(245,239,230,0.25)' }} />
          ))}
        </div>
      )}
    </div>
  );
}

// ───────────────────────── 식권 ─────────────────────────

export function MealTicketPreview({ invite, sample, color }) {
  const code = sample?.code ?? 'MT-01';
  const bg = color || sample?.color || '#f1e5d8';
  const dark = isDarkColor(bg);
  const minimal = code === 'MT-03';
  const floral = code === 'MT-04';
  const ink = dark ? '#e9dcc0' : '#4a3f36';
  const accent = dark ? '#c9a96e' : floral ? '#c48a9f' : GOLD;
  const names = ordered(invite, shortNames(invite));

  const ticket = (no) => (
    <div key={no} style={{
      display: 'flex', aspectRatio: '2.1 / 1', background: bg, color: ink, fontFamily: SERIF, borderRadius: 6, overflow: 'hidden',
      boxShadow: '0 8px 22px rgba(60,40,20,0.16)', position: 'relative',
      backgroundImage: floral ? 'radial-gradient(circle at 8% 20%, rgba(214,150,170,0.28) 0 22px, transparent 23px), radial-gradient(circle at 92% 85%, rgba(214,150,170,0.22) 0 30px, transparent 31px)' : undefined,
      border: dark ? `1px solid ${accent}` : undefined,
    }}>
      <div style={{ flex: 1, padding: '12px 16px', display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
        <div style={{ fontFamily: LATIN, fontSize: 9, letterSpacing: '0.35em', color: accent }}>MEAL TICKET</div>
        <div style={{ fontSize: 17, margin: '5px 0 6px', letterSpacing: '0.05em' }}>
          {names[0]} <span style={{ color: accent }}>♥</span> {names[1]}
        </div>
        <div style={{ fontSize: 9.5, lineHeight: 1.6, opacity: 0.85 }}>
          <div>{dateText(invite)}</div>
          <div>{venueText(invite)}</div>
        </div>
        {minimal && (
          <div style={{ display: 'flex', gap: 12, fontSize: 9.5, marginTop: 6 }}>
            <span>성함 ________</span><span>인원 ____</span>
          </div>
        )}
      </div>
      {/* 절취선 + 번호 */}
      <div style={{
        width: '24%', borderLeft: `1.5px dashed ${dark ? 'rgba(201,169,110,0.5)' : 'rgba(0,0,0,0.18)'}`,
        display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 4,
      }}>
        <div style={{ fontSize: 15, fontWeight: 700, color: accent }}>식권</div>
        {code === 'MT-01' && <div style={{ fontFamily: LATIN, fontSize: 10, letterSpacing: '0.1em', opacity: 0.8 }}>No. {no}</div>}
      </div>
    </div>
  );

  return <div style={{ display: 'grid', gap: 12 }}>{ticket('001')}{ticket('002')}</div>;
}
