import React, { useState } from 'react';
import { TEXT_DARK, TEXT_MUTE, BORDER, FONT, LAVENDER_DEEP } from '../theme';
import { parseDate, formatDateTime, DAYS } from '../inviteParts';
import { isDarkColor } from '../sampleCatalog';

// 종이청첩장 미리보기: 앞면 · 속지를 샘플별 디자인으로 그린다.
// 실제 인쇄 시안이 아니라, 입력한 청첩장 정보가 어떻게 들어가는지 보여주는 모형이다.

const SERIF = "'Gowun Batang', 'Apple SD Gothic Neo', serif";
const LATIN = "'Cormorant Garamond', 'Gowun Batang', serif";

// 형태별 디자인. 한장형(PI-01): 속지 한 면 / 두장형(PI-03, fold): 속지 두 면. 종이 색은 따로 고른다.
// 속지에는 대표 사진(갤러리 첫 장)이 반드시 들어간다.
const DESIGNS = {
  'PI-01': { accent: '#b8955a', cover: 'classic' },
  'PI-03': { accent: '#7f8f6a', cover: 'botanical', fold: true },
};

function designFor(code, color) {
  const base = DESIGNS[code] ?? DESIGNS['PI-01'];
  const paper = color || '#f7f1e6';
  return isDarkColor(paper)
    ? { ...base, paper, ink: '#f3ead8', accent: '#d8b878' }
    : { ...base, paper, ink: '#4a3f36' };
}

const VIEWS = [{ id: 'cover', label: '앞면' }, { id: 'inside', label: '속지' }];

function names(inv) {
  const g = { full: inv.groomFull || '신랑', short: inv.groomShort || inv.groomFull || '신랑' };
  const b = { full: inv.brideFull || '신부', short: inv.brideShort || inv.brideFull || '신부' };
  return inv.brideFirst ? [b, g] : [g, b];
}

function parentLine(p = {}, childLabel, child) {
  const n = (name, dead) => (name ? `${dead ? '故 ' : ''}${name}` : '');
  const parents = [n(p.father, p.fatherDeceased), n(p.mother, p.motherDeceased)].filter(Boolean).join(' · ');
  return { parents, relation: p.relation || childLabel, child };
}

const DEFAULT_GREETING = '서로 다른 길을 걸어온 두 사람이\n이제 같은 길을 함께 걸어가려 합니다.\n\n귀한 걸음 하시어\n축복해 주시면 감사하겠습니다.';

// ───────────────────────── 부품 ─────────────────────────

function Sheet({ d, ratio, children, style }) {
  return (
    <div style={{
      position: 'relative', aspectRatio: ratio, background: d.paper, color: d.ink, fontFamily: SERIF, overflow: 'hidden',
      borderRadius: 3, boxShadow: '0 16px 36px rgba(60,40,20,0.18), 0 2px 6px rgba(60,40,20,0.08)', ...style,
    }}>
      {/* 종이 질감 */}
      <div style={{ position: 'absolute', inset: 0, pointerEvents: 'none', background: 'radial-gradient(ellipse at 30% 20%, rgba(255,255,255,0.35), transparent 60%)' }} />
      {children}
    </div>
  );
}

function MiniCalendar({ date, d }) {
  if (!date) return null;
  const y = date.getFullYear(), m = date.getMonth();
  const first = new Date(y, m, 1).getDay();
  const last = new Date(y, m + 1, 0).getDate();
  const cells = [...Array(first).fill(null), ...Array.from({ length: last }, (_, i) => i + 1)];
  return (
    <div style={{ fontSize: 7.5, textAlign: 'center' }}>
      <div style={{ fontFamily: LATIN, fontSize: 10, letterSpacing: '0.2em', color: d.accent, marginBottom: 4 }}>{y}. {m + 1}</div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: '2px 0' }}>
        {DAYS.map((w, i) => <div key={w} style={{ opacity: 0.6, color: i === 0 ? '#c0504d' : undefined }}>{w}</div>)}
        {cells.map((c, i) => (
          <div key={i} style={{ lineHeight: '13px' }}>
            {c && (
              <span style={{
                display: 'inline-block', width: 13, height: 13, borderRadius: '50%',
                background: c === date.getDate() ? d.accent : 'none', color: c === date.getDate() ? '#fff' : i % 7 === 0 ? '#c0504d' : undefined,
              }}>{c}</span>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

// 약도 자리 (인쇄용 지도는 업체에서 넣어준다)
function MapBox({ inv, d }) {
  return (
    <div style={{
      height: 46, borderRadius: 3, border: `1px solid ${d.accent}55`, display: 'flex', alignItems: 'center', justifyContent: 'center',
      fontSize: 8, color: d.accent, background: `repeating-linear-gradient(45deg, transparent 0 6px, ${d.accent}14 6px 7px)`,
    }}>
      약도 · {inv.venueName || '예식장'}
    </div>
  );
}

// ───────────────────────── 앞면 ─────────────────────────

function Leaf({ color, flip }) {
  return (
    <svg width="58" height="58" viewBox="0 0 60 60" style={{ transform: flip ? 'scale(-1, -1)' : undefined }} aria-hidden="true">
      <path d="M4 56 C 20 40, 30 26, 56 4" fill="none" stroke={color} strokeWidth="1.2" />
      {[12, 22, 32, 42].map((t, i) => (
        <ellipse key={t} cx={t + 2} cy={60 - t - 4} rx="7" ry="3" fill="none" stroke={color} strokeWidth="1"
          transform={`rotate(${i % 2 ? -60 : 30} ${t + 2} ${60 - t - 4})`} />
      ))}
    </svg>
  );
}

function Cover({ inv, d, date }) {
  const [a, b] = names(inv);
  const dateLine = date ? `${date.getFullYear()}. ${date.getMonth() + 1}. ${date.getDate()} ${DAYS[date.getDay()]}요일` : '예식 일시';

  return (
    <Sheet d={d} ratio="5 / 7" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', textAlign: 'center', padding: 28 }}>
      {d.cover === 'botanical' && (
        <>
          <div style={{ position: 'absolute', top: 10, left: 10 }}><Leaf color={d.accent} /></div>
          <div style={{ position: 'absolute', bottom: 10, right: 10 }}><Leaf color={d.accent} flip /></div>
        </>
      )}
      <div style={{ fontFamily: LATIN, fontStyle: 'italic', fontSize: 15, color: d.accent, marginBottom: 16 }}>We're getting married</div>
      <div style={{ fontSize: 21, letterSpacing: '0.14em', color: d.cover === 'classic' ? d.accent : d.ink }}>{a.short}</div>
      <div style={{ fontSize: 11, margin: '8px 0', opacity: 0.7 }}>그리고</div>
      <div style={{ fontSize: 21, letterSpacing: '0.14em', color: d.cover === 'classic' ? d.accent : d.ink }}>{b.short}</div>
      <div style={{ width: 22, height: 1, background: d.accent, margin: '18px 0 12px', opacity: 0.6 }} />
      <div style={{ fontSize: 10.5, letterSpacing: '0.1em' }}>{dateLine}</div>
      <div style={{ fontSize: 10, marginTop: 4, opacity: 0.75 }}>{inv.venueName || '예식장'}</div>
    </Sheet>
  );
}

// ───────────────────────── 속지 ─────────────────────────

function Greeting({ inv, d }) {
  const g = parentLine(inv.parents?.groom, '아들', inv.groomFull || '신랑');
  const br = parentLine(inv.parents?.bride, '딸', inv.brideFull || '신부');
  const rows = inv.brideFirst ? [br, g] : [g, br];
  return (
    <div style={{ textAlign: 'center' }}>
      <div style={{ fontFamily: LATIN, fontSize: 9, letterSpacing: '0.35em', color: d.accent, marginBottom: 10 }}>INVITATION</div>
      <div style={{ fontSize: 9, lineHeight: 1.85, whiteSpace: 'pre-line', marginBottom: 14 }}>{inv.greeting || DEFAULT_GREETING}</div>
      <div style={{ display: 'inline-grid', gridTemplateColumns: 'auto auto auto', gap: '4px 6px', fontSize: 9, textAlign: 'left', alignItems: 'baseline' }}>
        {rows.map(r => (
          <React.Fragment key={r.child}>
            <span style={{ textAlign: 'right', opacity: 0.85 }}>{r.parents ? `${r.parents}의` : ''}</span>
            <span style={{ opacity: 0.7 }}>{r.relation}</span>
            <span style={{ fontSize: 10.5, fontWeight: 700 }}>{r.child}</span>
          </React.Fragment>
        ))}
      </div>
    </div>
  );
}

// 속지 사진 (필수). 없으면 눈에 띄게 비어 있음을 알린다.
function InsidePhoto({ inv, height }) {
  const photo = inv.gallery?.[0];
  if (photo) return <div style={{ height, flexShrink: 0, background: `center / cover no-repeat url("${photo}")`, borderRadius: 2 }} />;
  return (
    <div style={{
      height, flexShrink: 0, borderRadius: 2, border: '1.5px dashed #c2185b', background: 'rgba(194,24,91,0.05)', color: '#c2185b',
      display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', fontFamily: FONT, fontSize: 10, lineHeight: 1.6, textAlign: 'center',
    }}>
      <b>사진 필수</b>
      모바일 청첩장 갤러리에 사진을 추가해주세요
    </div>
  );
}

function Info({ inv, d, date, compact }) {
  const transport = (inv.transport ?? []).filter(t => t.title || t.desc).slice(0, 2);
  return (
    <div>
      <div style={{ textAlign: 'center', fontSize: 9.5, lineHeight: 1.75, marginBottom: 10 }}>
        <div style={{ fontWeight: 700 }}>{date ? formatDateTime(date) : '예식 일시'}</div>
        <div>{[inv.venueName, inv.venueHall].filter(Boolean).join(' ') || '예식장'}</div>
        {inv.venueAddr && <div style={{ fontSize: 8.5, opacity: 0.75 }}>{inv.venueAddr}</div>}
      </div>
      {compact ? (
        // 한장형: 사진이 들어가서 달력과 약도를 나란히
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, alignItems: 'center' }}>
          <MiniCalendar date={date} d={d} />
          <MapBox inv={inv} d={d} />
        </div>
      ) : (
        <>
          <MiniCalendar date={date} d={d} />
          <div style={{ marginTop: 10 }}><MapBox inv={inv} d={d} /></div>
        </>
      )}
      {transport.length > 0 && (
        <div style={{ fontSize: 8, lineHeight: 1.6, marginTop: 6, opacity: 0.85 }}>
          {transport.map((t, i) => <div key={i}><b>{t.title}</b> {t.desc.split('\n')[0]}</div>)}
        </div>
      )}
    </div>
  );
}

function Inside({ inv, d, date }) {
  if (d.fold) {
    // 두장형: 속지 두 면 (왼쪽 사진 · 인사말 · 혼주, 오른쪽 예식 정보)
    return (
      <Sheet d={d} ratio="10 / 7" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr' }}>
        <div style={{ padding: '14px 12px', display: 'flex', flexDirection: 'column', gap: 10, borderRight: '1px dashed rgba(0,0,0,0.14)' }}>
          <InsidePhoto inv={inv} height="38%" />
          <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center' }}><Greeting inv={inv} d={d} /></div>
        </div>
        <div style={{ padding: '18px 14px' }}><Info inv={inv} d={d} date={date} /></div>
      </Sheet>
    );
  }
  // 한장형: 한 면에 사진 · 인사말 · 혼주 · 예식 정보
  return (
    <Sheet d={d} ratio="5 / 7" style={{ padding: '16px 18px', display: 'flex', flexDirection: 'column', gap: 12 }}>
      <InsidePhoto inv={inv} height="28%" />
      <Greeting inv={inv} d={d} />
      <div style={{ height: 1, background: `${d.accent}55` }} />
      <Info inv={inv} d={d} date={date} compact />
    </Sheet>
  );
}

// ───────────────────────── 미리보기 ─────────────────────────

export default function PaperInvitationPreview({ invite, sample, color }) {
  const [view, setView] = useState('cover');
  const d = designFor(sample?.code, color);
  const date = parseDate(invite.weddingDate);

  return (
    <div>
      <div role="group" aria-label="미리볼 면" style={{ display: 'flex', gap: 4, justifyContent: 'center', marginBottom: 14 }}>
        {VIEWS.map(v => (
          <button key={v.id} type="button" aria-pressed={view === v.id} onClick={() => setView(v.id)} style={{
            border: `1px solid ${view === v.id ? LAVENDER_DEEP : BORDER}`, background: view === v.id ? '#f3edfb' : '#fff',
            color: view === v.id ? LAVENDER_DEEP : TEXT_MUTE, fontWeight: view === v.id ? 700 : 400,
            borderRadius: 16, padding: '5px 14px', fontSize: 12.5, cursor: 'pointer', fontFamily: FONT,
          }}>{v.label}</button>
        ))}
      </div>
      <div style={{ maxWidth: view === 'cover' || (view === 'inside' && !d.fold) ? 300 : 400, margin: '0 auto' }}>
        {view === 'cover' && <Cover inv={invite} d={d} date={date} />}
        {view === 'inside' && <Inside inv={invite} d={d} date={date} />}
      </div>
      <div style={{ textAlign: 'center', fontSize: 11.5, color: TEXT_DARK, marginTop: 10, opacity: 0.7 }}>
        {view === 'inside' ? '속지에는 갤러리 첫 번째 사진이 들어가요' : sample?.desc}
      </div>
    </div>
  );
}
