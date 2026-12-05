import { useEffect, useState } from 'react';
import { openReactModal } from '../lib/modal.jsx';
import { qrApi } from '../../public/js/api/phase2.js';
import { plural } from '../../public/js/utils/format.js';

/** The code and QR shown to the class. It asks the server for the current code every 4 seconds. */
function QrCode({ id, ctx }) {
  const [current, setCurrent] = useState(null);
  const [scans, setScans] = useState(null);
  const [closed, setClosed] = useState(false);

  useEffect(() => {
    let timer = null;
    let active = true;
    async function tick() {
      try {
        const [code, marked] = await Promise.all([qrApi.current(id), qrApi.scans(id)]);
        if (active) { setCurrent(code); setScans(marked); }
      } catch {
        clearInterval(timer);
        if (active) setClosed(true);
      }
    }
    tick();
    timer = setInterval(tick, 4000);
    ctx.live.on('qr.scan', tick);
    return () => { active = false; clearInterval(timer); };
  }, [id]);

  return (
    <div style={{ textAlign: 'center' }}>
      {current && <img id="qrImg" alt="QR code for attendance" src={current.qr} style={{ width: 260, height: 260 }} />}
      <div id="qrCode" style={{ fontSize: 44, letterSpacing: 8, fontWeight: 700, margin: '8px 0' }}>{closed ? 'Closed' : current?.code || '······'}</div>
      <div className="small muted">The code changes every few seconds. Students scan it or type it. You still review and submit the final register.</div>
      <div id="qrCount" className="mt-12 strong">
        {scans && `${plural(scans.accepted.length, 'student')} marked${scans.rejected ? ` · ${scans.rejected} refused` : ''}`}
      </div>
    </div>
  );
}

export async function openQrWindow(session, ctx) {
  await qrApi.start(session.id);
  openReactModal(<QrCode id={session.id} ctx={ctx} />, {
    title: `Attendance code — ${session.subject?.name || ''}`,
    wide: true,
    confirmText: 'Close window for students',
    cancelText: 'Keep open',
    onConfirm: async () => { await qrApi.close(session.id); }
  });
}
