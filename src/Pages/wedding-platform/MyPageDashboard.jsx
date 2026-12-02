import React, { useEffect, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { getToken, getMe, logout, saveInvite, listMyOrders } from '../../api/weddingPlatform';
import { CREAM, LAVENDER_DEEP, TEXT_DARK, TEXT_MUTE, BORDER, FONT } from './theme';
import { PAPER_INVITATION_SAMPLES, MEAL_TICKET_SAMPLES, COLOR_PRESETS, colorName } from './sampleCatalog';
import { EMPTY_INVITE, EMPTY_VIDEO, normalizeInvite } from './mypage/inviteData';
import InviteTab from './mypage/InviteTab';
import VideoTab from './mypage/VideoTab';
import SampleOrderTab from './mypage/SampleOrderTab';
import { PhonePreview, MobilePreviewOverlay, SaveBar } from './mypage/Preview';
import { PreviewPanel, VideoPreview, MealTicketPreview } from './mypage/ProductPreview';
import PaperInvitationPreview from './mypage/PaperInvitationPreview';

const TABS = [
  { id: 'invite', label: '모바일 청첩장' },
  { id: 'video', label: '식전영상' },
  { id: 'paper', label: '종이청첩장 신청' },
  { id: 'meal', label: '식권 신청' },
];

const LAYOUT_CSS = `
  .mp-layout { display: grid; grid-template-columns: minmax(0, 1fr); gap: 36px; }
  .mp-side { display: none; }
  .mp-inline-preview { margin-bottom: 20px; }
  .ed-row { display: grid; grid-template-columns: 112px minmax(0, 1fr); gap: 12px; margin-bottom: 12px; }
  .ed-2col { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
  .ed-3col { display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px; }
  @media (max-width: 560px) {
    .pn-hint { display: none; }
    .ed-row { grid-template-columns: 1fr; gap: 4px; }
    .ed-3col { grid-template-columns: 1fr; }
  }
  @media (min-width: 1000px) {
    .mp-layout.with-preview { grid-template-columns: 400px minmax(0, 1fr); }
    .mp-layout.with-preview .mp-side { display: block; order: -1; }
    .mp-preview-btn { display: none; }
    .mp-inline-preview { display: none; }
  }
`;

const WIDE_QUERY = '(min-width: 1000px)'; // LAYOUT_CSS 의 미리보기 옆 배치 기준과 같게

function useMediaQuery(query) {
  const [match, setMatch] = useState(() => window.matchMedia(query).matches);
  useEffect(() => {
    const mq = window.matchMedia(query);
    const onChange = () => setMatch(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, [query]);
  return match;
}

const centerScreen = { minHeight: '100vh', background: CREAM, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', fontFamily: FONT, gap: 12 };

export default function MyPageDashboard() {
  const navigate = useNavigate();
  const [me, setMe] = useState(null);
  const [invite, setInvite] = useState(EMPTY_INVITE);
  const [savedInvite, setSavedInvite] = useState(EMPTY_INVITE);
  const [video, setVideo] = useState(EMPTY_VIDEO);
  const [orders, setOrders] = useState([]);
  const [tab, setTab] = useState('invite');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [savedAt, setSavedAt] = useState(null);
  const [showPreview, setShowPreview] = useState(false);
  const [focusId, setFocusId] = useState('main');
  const [paperSample, setPaperSample] = useState(PAPER_INVITATION_SAMPLES[0].code);
  const [paperColor, setPaperColor] = useState(COLOR_PRESETS[0].hex);
  const [mealColor, setMealColor] = useState(COLOR_PRESETS[0].hex);
  const [mealSample, setMealSample] = useState(MEAL_TICKET_SAMPLES[0].code);
  // 미리보기는 화면 폭에 맞는 한 곳에만 그린다 (두 곳에 그리면 배경음악이 겹쳐 나옴)
  const wide = useMediaQuery(WIDE_QUERY);

  const dirty = JSON.stringify(invite) !== JSON.stringify(savedInvite);

  // 주문 조회 실패는 치명적이지 않으므로 무시
  const loadOrders = useCallback(() => listMyOrders().then(setOrders).catch(() => {}), []);

  useEffect(() => {
    if (!getToken()) {
      navigate('/mypage/login', { replace: true });
      return;
    }
    (async () => {
      try {
        const meData = await getMe();
        const loaded = normalizeInvite(meData.invite);
        setMe(meData);
        setInvite(loaded);
        setSavedInvite(loaded);
        setVideo({ ...EMPTY_VIDEO, ...meData.video });
        await loadOrders();
      } catch (err) {
        setError(err.message);
      } finally {
        setLoading(false);
      }
    })();
  }, [navigate, loadOrders]);

  // 저장하지 않고 나가려 하면 경고
  useEffect(() => {
    if (!dirty) return undefined;
    const warn = (e) => { e.preventDefault(); e.returnValue = ''; };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  const handleSave = async () => {
    setSaving(true);
    try {
      await saveInvite(invite);
      setSavedInvite(invite);
      setSavedAt(Date.now());
    } catch (err) {
      alert(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleLogout = async () => {
    if (dirty && !window.confirm('저장하지 않은 변경사항이 있어요. 로그아웃할까요?')) return;
    await logout();
    navigate('/mypage/login', { replace: true });
  };

  if (loading) return <div style={{ ...centerScreen, color: TEXT_MUTE }}>불러오는 중...</div>;

  if (error) {
    return (
      <div style={centerScreen}>
        <div style={{ color: '#c2185b', fontSize: 14 }}>{error}</div>
        <button onClick={handleLogout} style={{ border: 'none', background: 'none', color: LAVENDER_DEEP, cursor: 'pointer', fontSize: 13 }}>다시 로그인하기</button>
      </div>
    );
  }

  const isInviteTab = tab === 'invite';
  const width = 1180;

  // 식전영상 · 종이청첩장 · 식권 탭의 미리보기 (넓은 화면은 왼쪽, 좁은 화면은 폼 위)
  const NOTE = '실제 인쇄물과 색감 · 배치가 다를 수 있어요. 지금 입력한 청첩장 정보로 보여드려요.';
  const productPreview = {
    video: (
      <PreviewPanel title="식전영상 미리보기" note={`사진 ${invite.gallery.length}장이 ${Math.max(1, (Number(video.slideMs) || 4000) / 1000)}초씩 넘어가요. 오른쪽 아래 버튼으로 배경음악을 켜고 끌 수 있어요.`}>
        <VideoPreview invite={invite} video={video} />
      </PreviewPanel>
    ),
    paper: (
      <PreviewPanel title={`종이청첩장 미리보기 · ${PAPER_INVITATION_SAMPLES.find(s => s.code === paperSample)?.name ?? ''} · ${colorName(paperColor)}`} note={NOTE}>
        <PaperInvitationPreview invite={invite} sample={PAPER_INVITATION_SAMPLES.find(s => s.code === paperSample)} color={paperColor} />
      </PreviewPanel>
    ),
    meal: (
      <PreviewPanel title={`식권 미리보기 · ${MEAL_TICKET_SAMPLES.find(s => s.code === mealSample)?.name ?? ''} · ${colorName(mealColor)}`} note={NOTE}>
        <MealTicketPreview invite={invite} sample={MEAL_TICKET_SAMPLES.find(s => s.code === mealSample)} color={mealColor} />
      </PreviewPanel>
    ),
  }[tab];
  const container = { maxWidth: width, margin: '0 auto', boxSizing: 'border-box' };

  return (
    <div style={{ minHeight: '100vh', background: CREAM, fontFamily: FONT, textAlign: 'left' }}>
      <style>{LAYOUT_CSS}</style>

      <div style={{ position: 'sticky', top: 0, zIndex: 50, background: 'rgba(253,248,241,0.96)', borderBottom: `1px solid ${BORDER}`, backdropFilter: 'blur(6px)' }}>
        <div style={{ ...container, padding: '14px 20px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div style={{ fontSize: 15, fontWeight: 700, color: TEXT_DARK }}>{me.customerName || me.loginId}님의 마이페이지</div>
          <button onClick={handleLogout} style={{ border: 'none', background: 'none', color: TEXT_MUTE, fontSize: 13, cursor: 'pointer' }}>로그아웃</button>
        </div>
        <div style={{ ...container, display: 'flex', overflowX: 'auto', padding: '0 12px' }}>
          {TABS.map(t => {
            const active = tab === t.id;
            return (
              <button key={t.id} onClick={() => setTab(t.id)} style={{
                flex: '0 0 auto', border: 'none', background: 'none', cursor: 'pointer',
                padding: '10px 14px', fontSize: 13.5, whiteSpace: 'nowrap', fontFamily: FONT,
                color: active ? LAVENDER_DEEP : TEXT_MUTE, fontWeight: active ? 700 : 500,
                borderBottom: `2px solid ${active ? LAVENDER_DEEP : 'transparent'}`,
              }}>
                {t.label}
                {t.id === 'invite' && dirty && <span style={{ color: '#c2185b' }}> •</span>}
              </button>
            );
          })}
        </div>
      </div>

      <div style={{ ...container, padding: '24px 20px 40px' }}>
        <div className="mp-layout with-preview">
          <div>
            {productPreview && !wide && <div className="mp-inline-preview">{productPreview}</div>}
            {isInviteTab && (
              <>
                <InviteTab me={me} invite={invite} setInvite={setInvite} onActivate={setFocusId} />
                <SaveBar dirty={dirty} saving={saving} savedAt={savedAt} onSave={handleSave} onPreview={() => setShowPreview(true)} />
              </>
            )}
            {tab === 'video' && <VideoTab me={me} invite={savedInvite} video={video} setVideo={setVideo} />}
            {tab === 'paper' && (
              <SampleOrderTab productType="PAPER_INVITATION" samples={PAPER_INVITATION_SAMPLES} orders={orders} onOrderCreated={loadOrders}
                selected={paperSample} onSelect={setPaperSample}
                colors={COLOR_PRESETS} color={paperColor} onColorChange={setPaperColor}
                blockReason={savedInvite.gallery.length ? null : '종이청첩장 속지에는 사진이 꼭 들어가요. 모바일 청첩장 탭의 갤러리에 사진을 1장 이상 추가하고 저장해주세요.'} />
            )}
            {tab === 'meal' && (
              <SampleOrderTab productType="MEAL_TICKET" samples={MEAL_TICKET_SAMPLES} orders={orders} onOrderCreated={loadOrders}
                selected={mealSample} onSelect={setMealSample}
                colors={COLOR_PRESETS} color={mealColor} onColorChange={setMealColor} />
            )}
          </div>
          <div className="mp-side">
            {isInviteTab ? (
              <div style={{ position: 'sticky', top: 116, height: 'calc(100vh - 140px)', maxHeight: 860 }}>
                <PhonePreview invite={invite} slug={me.slug} focusId={focusId} />
              </div>
            ) : (
              <div style={{ position: 'sticky', top: 116 }}>{wide && productPreview}</div>
            )}
          </div>
        </div>
      </div>

      {showPreview && <MobilePreviewOverlay invite={invite} slug={me.slug} focusId={focusId} onClose={() => setShowPreview(false)} />}
    </div>
  );
}
