import React, { useState } from 'react';
import { TEXT_DARK, BORDER, inputStyle } from '../theme';
import { DEFAULT_ACCOUNT_TITLE } from '../InvitationContent';
import { SECTIONS, resolveOrder, isHidden } from '../inviteSections';
import { Panel, Row, Check, GroupTitle, CopyLink, smallBtn, noteStyle, textareaStyle } from './ui';
import {
  AccountEditor, TitledListEditor, GalleryEditor, GalleryLayoutPicker, ParentsEditor, EndingImageEditor, openAddressSearch,
} from './inviteEditors';
import { ACCENT_PRESETS, WEDDING_ACCENT, GREETING_SAMPLES, SECTION_SAMPLES, youtubeId } from './inviteData';

// 패널 제목 (섹션 정의의 라벨과 다르게 보여줄 것만)
const PANEL_TITLE = { account: '계좌번호', calendar: '달력' };
// 펼칠 내용 없이 자동으로 만들어지는 섹션의 한 줄 설명
const AUTO_HINT = {
  couple: '혼주 정보로 자동 생성',
  calendar: '예식 일시로 달력 · D-day 자동 생성',
};
const SIDES = [['groom', '신랑'], ['bride', '신부']];

export default function InviteTab({ me, invite, setInvite, onActivate }) {
  // 청첩장 구성 목록은 한 번에 하나만 펼친다
  const [openId, setOpenId] = useState(null);

  const update = (key, value) => setInvite(prev => ({ ...prev, [key]: value }));
  const updateIn = (group, key, value) => setInvite(prev => ({ ...prev, [group]: { ...prev[group], [key]: value } }));
  // 단순 텍스트 입력
  const text = (key, placeholder, extra) => (
    <input style={inputStyle} placeholder={placeholder} value={invite[key]} onChange={e => update(key, e.target.value)} {...extra} />
  );
  const textarea = (key, minHeight) => (
    <textarea style={textareaStyle(minHeight)} value={invite[key]} onChange={e => update(key, e.target.value)} />
  );

  // 섹션 켜기/끄기. 켤 때 내용이 비어 있으면 샘플을 채워준다.
  const toggleSection = (id, on) => setInvite(prev => {
    const hidden = new Set(prev.hiddenSections);
    if (on) hidden.delete(id); else hidden.add(id);
    const next = { ...prev, hiddenSections: [...hidden] };
    if (on) {
      for (const [k, v] of Object.entries(SECTION_SAMPLES[id] ?? {})) {
        const empty = Array.isArray(prev[k]) ? prev[k].length === 0 : !prev[k];
        if (empty) next[k] = v;
      }
    }
    return next;
  });

  const accountCount = invite.accounts.groom.length + invite.accounts.bride.length;
  const labels = Object.fromEntries(SECTIONS.map(s => [s.id, PANEL_TITLE[s.id] ?? s.label]));

  // 섹션별 편집 내용. 없으면 펼치지 않는 패널이 된다.
  const body = {
    greeting: (
      <>
        <Row label="샘플 문구">
          <select value="" onChange={e => { if (e.target.value !== '') update('greeting', GREETING_SAMPLES[Number(e.target.value)]); }} style={inputStyle}>
            <option value="">샘플 문구 넣기 ({GREETING_SAMPLES.length}가지)</option>
            {GREETING_SAMPLES.map((g, i) => <option key={i} value={i}>{g.split('\n')[0]}</option>)}
          </select>
        </Row>
        <Row label="내용">{textarea('greeting', 130)}</Row>
      </>
    ),
    gallery: (
      <>
        <Row label="사진" hint="첫 사진이 대표 사진 (맨 위 · 카톡 미리보기)">
          <GalleryEditor gallery={invite.gallery} onChange={g => update('gallery', g)} />
        </Row>
        <Row label="배치"><GalleryLayoutPicker value={invite.galleryLayout} onChange={v => update('galleryLayout', v)} /></Row>
        <Row label="타이틀">{text('galleryTitle', "비우면 'Gallery' 만 표시")}</Row>
      </>
    ),
    location: (
      <>
        <div style={noteStyle}>지도와 길찾기 버튼은 기본 정보의 예식장 주소로 자동으로 들어가요.</div>
        <Row label="교통 안내" hint="최대 10개">
          <TitledListEditor items={invite.transport} onChange={v => update('transport', v)}
            titlePlaceholder="예: 지하철" descPlaceholder="예: 7호선 청담역 9번 출구 도보 10분" addLabel="교통 안내 추가" />
        </Row>
      </>
    ),
    contact: (
      <>
        <div style={noteStyle}>입력한 번호만 전화 · 문자 버튼으로 보여요.</div>
        {SIDES.map(([side, label]) => (
          <Row key={side} label={`${label}측`}>
            <div className="ed-3col">
              {[[side, label], [`${side}Father`, `${label} 아버지`], [`${side}Mother`, `${label} 어머니`]].map(([key, ph]) => (
                <input key={key} style={inputStyle} inputMode="tel" placeholder={ph} value={invite.contacts[key]} onChange={e => updateIn('contacts', key, e.target.value)} />
              ))}
            </div>
          </Row>
        ))}
      </>
    ),
    notice: (
      <TitledListEditor items={invite.notices} onChange={v => update('notices', v)}
        titlePlaceholder="예: 주차 안내" descPlaceholder="예: 건물 지하 주차장 2시간 무료" addLabel="안내사항 추가" />
    ),
    account: (
      <>
        {SIDES.map(([side, label]) => (
          <Row key={side} label={`${label}측`}>
            <AccountEditor label={`${label}측`} list={invite.accounts[side]} onChange={list => updateIn('accounts', side, list)} />
          </Row>
        ))}
        <Row label="타이틀">{text('accountTitle', DEFAULT_ACCOUNT_TITLE)}</Row>
        <Row label="안내 문구">{textarea('accountMessage', 90)}</Row>
        <Row label="보여주기">
          <div style={{ paddingTop: 9 }}>
            <Check checked={invite.accountsCollapsed} onChange={v => update('accountsCollapsed', v)}>계좌번호 접어두기</Check>
          </div>
        </Row>
      </>
    ),
    ending: (
      <>
        <Row label="사진"><EndingImageEditor value={invite.endingImage} onChange={v => update('endingImage', v)} /></Row>
        <Row label="문구">{textarea('endingText', 80)}</Row>
      </>
    ),
  };

  const badge = {
    gallery: invite.gallery.length ? `${invite.gallery.length}장` : null,
    account: accountCount ? `${accountCount}개` : null,
    notice: invite.notices.length ? `${invite.notices.length}개` : null,
  };

  return (
    <div>
      <CopyLink label="하객에게 보낼 링크" url={`https://mypad.kr/invite/${me.slug}`} />

      <GroupTitle text="기본 정보" />

      <Panel title="신랑 · 신부 · 예식" defaultOpen onActivate={() => onActivate('main')}>
        <Row label="신랑 *"><div className="ed-2col">
          {text('groomFull', '이름 (예: 김민준)')}
          {text('groomShort', '부르는 이름 (예: 민준)')}
        </div></Row>
        <Row label="신부 *"><div className="ed-2col">
          {text('brideFull', '이름 (예: 이서연)')}
          {text('brideShort', '부르는 이름 (예: 서연)')}
        </div></Row>
        <Row label="표시 순서">
          <div style={{ paddingTop: 9 }}>
            <Check checked={invite.brideFirst} onChange={v => update('brideFirst', v)}>신부 이름 먼저</Check>
          </div>
        </Row>
        <Row label="일시 *">{text('weddingDate', '', { type: 'datetime-local' })}</Row>
        <Row label="예식장"><div className="ed-2col">
          {text('venueName', '이름 (예: 더채플앳청담)')}
          {text('venueHall', '층 · 홀 (예: 3층 그랜드홀)')}
        </div></Row>
        <Row label="주소" hint="지도가 자동으로 표시돼요">
          <div style={{ display: 'flex', gap: 6 }}>
            <input style={{ ...inputStyle, flex: 1, minWidth: 0 }} placeholder="검색하거나 직접 입력" value={invite.venueAddr} onChange={e => update('venueAddr', e.target.value)} />
            <button onClick={() => openAddressSearch(addr => update('venueAddr', addr))} style={{ ...smallBtn, color: TEXT_DARK, flexShrink: 0 }}>🔍 검색</button>
          </div>
        </Row>
      </Panel>

      <Panel title="혼주 (부모님)" onActivate={() => onActivate('couple')}>
        <div style={noteStyle}>고인에 체크하면 이름 앞에 故 가 붙고, 연락하기에서는 빠져요.</div>
        <div className="ed-2col">
          <ParentsEditor label="신랑측" value={invite.parents.groom} onChange={v => updateIn('parents', 'groom', v)} relationPlaceholder="관계 (예: 장남) · 비우면 '아들'" />
          <ParentsEditor label="신부측" value={invite.parents.bride} onChange={v => updateIn('parents', 'bride', v)} relationPlaceholder="관계 (예: 장녀) · 비우면 '딸'" />
        </div>
      </Panel>

      <GroupTitle text="청첩장 구성" sub="체크한 항목만 청첩장에 표시" />

      {resolveOrder(invite).map(id => (
        <Panel
          key={id}
          title={labels[id]}
          badge={badge[id]}
          hint={AUTO_HINT[id]}
          enabled={!isHidden(invite, id)}
          onToggle={(on) => { toggleSection(id, on); onActivate(id); if (on && body[id]) setOpenId(id); }}
          open={openId === id}
          onOpenChange={(o) => setOpenId(o ? id : null)}
          onActivate={() => onActivate(id)}
        >
          {body[id]}
        </Panel>
      ))}

      <GroupTitle text="꾸미기" />

      <Panel title="색상 · 배경음악" badge={invite.bgmYoutubeId ? '음악 설정됨' : null}>
        <Row label="포인트 색상">
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', paddingTop: 4 }}>
            {ACCENT_PRESETS.map(c => (
              <button key={c} onClick={() => update('accentColor', c)} aria-label={c} style={{
                width: 28, height: 28, borderRadius: '50%', background: c, cursor: 'pointer',
                border: invite.accentColor === c ? `3px solid ${TEXT_DARK}` : '3px solid #fff', boxShadow: `0 0 0 1px ${BORDER}`,
              }} />
            ))}
            <input type="color" value={invite.accentColor || WEDDING_ACCENT} onChange={e => update('accentColor', e.target.value)} style={{ width: 34, height: 28, border: 'none', background: 'none', cursor: 'pointer' }} />
          </div>
        </Row>
        <Row label="배경음악" hint="유튜브 주소 · 비우면 없음">
          <input style={inputStyle} placeholder="예: https://youtu.be/h-XrgiZiQgw" value={invite.bgmYoutubeId} onChange={e => update('bgmYoutubeId', youtubeId(e.target.value))} />
        </Row>
      </Panel>
    </div>
  );
}
