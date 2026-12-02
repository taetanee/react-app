import React, { useState } from 'react';
import { saveVideo } from '../../../api/weddingPlatform';
import { TEXT_MUTE, inputStyle, primaryButtonStyle } from '../theme';
import { Section, Field, CopyLink, addBtn, removeBtn, subLabel } from './ui';
import { youtubeId } from './inviteData';

const MAX_SONGS = 10;

// 배경음악 목록. 한 칸에 한 곡씩 유튜브 주소나 영상 ID 를 넣는다.
// 저장 형식은 예전처럼 콤마로 이은 영상 ID 문자열(songIds)이다.
function SongListEditor({ value, onChange }) {
  const [rows, setRows] = useState(() => {
    const ids = (value || '').split(',').map(v => v.trim()).filter(Boolean);
    return ids.length ? ids : [''];
  });
  const commit = (next) => {
    setRows(next);
    onChange(next.map(youtubeId).filter(Boolean).join(','));
  };
  return (
    <div>
      {rows.map((row, i) => {
        const id = youtubeId(row);
        const valid = /^[A-Za-z0-9_-]{11}$/.test(id);
        return (
          <div key={i} style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 8 }}>
            <div style={{
              width: 64, height: 36, flexShrink: 0, borderRadius: 6, background: '#eee', overflow: 'hidden',
              display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 11, color: TEXT_MUTE,
            }}>
              {valid ? <img src={`https://img.youtube.com/vi/${id}/default.jpg`} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : `${i + 1}곡`}
            </div>
            <input style={{ ...inputStyle, flex: 1, minWidth: 0 }} placeholder="유튜브 주소 붙여넣기 (예: https://youtu.be/sSvAFjpLaGA)"
              value={row} onChange={e => commit(rows.map((r, k) => (k === i ? youtubeId(e.target.value) : r)))} />
            {rows.length > 1 && <button onClick={() => commit(rows.filter((_, k) => k !== i))} style={removeBtn}>삭제</button>}
          </div>
        );
      })}
      {rows.length < MAX_SONGS && <button onClick={() => setRows([...rows, ''])} style={addBtn}>+ 음악 추가</button>}
    </div>
  );
}

export default function VideoTab({ me, invite, video, setVideo }) {
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  const input = (key, placeholder) => (
    <input style={inputStyle} placeholder={placeholder} value={video[key]} onChange={e => setVideo(prev => ({ ...prev, [key]: e.target.value }))} />
  );

  const handleSave = async () => {
    setSaving(true);
    setSaved(false);
    try {
      await saveVideo(video);
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    } catch (err) {
      alert(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div>
      <CopyLink label="미리보기 링크" url={`https://mypad.kr/invite/video/${me.slug}`} />

      <div style={{ fontSize: 12.5, color: TEXT_MUTE, marginBottom: 18, lineHeight: 1.7 }}>
        슬라이드 사진은 <b>모바일 청첩장 갤러리</b>의 사진 {invite.gallery.length}장을 그대로 사용해요.
      </div>

      <Section>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
          <Field label="첫째 줄 (보통 신랑 애칭)">{input('titleLine1')}</Field>
          <Field label="둘째 줄 (보통 신부 애칭)">{input('titleLine2')}</Field>
          <Field label="날짜 라벨">{input('dateLabel', '예: 2026. 9. 13')}</Field>
          <Field label="사진 한 장당 (초)">
            <input type="number" min={1} step={0.5} style={inputStyle} value={video.slideMs / 1000}
              onChange={e => setVideo(prev => ({ ...prev, slideMs: Math.round(Number(e.target.value) * 1000) }))} />
          </Field>
        </div>
        <div style={{ marginBottom: 4 }}>
          <div style={subLabel}>배경음악 (위에서부터 차례로 재생)</div>
          <SongListEditor value={video.songIds} onChange={songIds => setVideo(prev => ({ ...prev, songIds }))} />
        </div>
      </Section>

      <button onClick={handleSave} disabled={saving} style={primaryButtonStyle(saving)}>
        {saving ? '저장 중...' : saved ? '저장되었습니다 ✓' : '저장하기'}
      </button>
    </div>
  );
}
