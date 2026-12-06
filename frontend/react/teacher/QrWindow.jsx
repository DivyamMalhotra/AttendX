import { useEffect, useState } from 'react';
import { openReactModal } from '../lib/modal.jsx';
import { qrApi } from '../../public/js/api/phase2.js';
import { toast } from '../../public/js/components/toast.js';
import { plural } from '../../public/js/utils/format.js';

/** The teacher's own position: the classroom is wherever this device is when the window opens. */
const whereAmI = () => new Promise((resolve, reject) => {
  if (!navigator.geolocation) return reject(new Error('This device cannot share its location, so the classroom cannot be verified.'));
  let best = null;
  let watch = null;
  const finish = () => {
    navigator.geolocation.clearWatch(watch);
    if (best) resolve(best);
    else reject(new Error('Allow location access for this site, then open the window again. Students are checked against the position of this device.'));
  };
  // keep listening for a few seconds: the first reading is often rough and GPS or Wi-Fi sharpens it
  const timer = setTimeout(finish, 9000);
  watch = navigator.geolocation.watchPosition(p => {
    if (!best || p.coords.accuracy < best.accuracy) best = { lat: p.coords.latitude, lng: p.coords.longitude, accuracy: p.coords.accuracy };
    if (best.accuracy <= 30) { clearTimeout(timer); finish(); }
  }, () => { clearTimeout(timer); finish(); }, { enableHighAccuracy: true, maximumAge: 0, timeout: 9000 });
});

/** The code and QR shown to the class. A new code is fetched the moment the old one runs out (every 15 seconds). */
function Countdown({ ms, total }) {
  const [left, setLeft] = useState(ms);
  useEffect(() => {
    const end = Date.now() + ms;
    setLeft(ms);
    const t = setInterval(() => setLeft(Math.max(0, end - Date.now())), 200);
    return () => clearInterval(t);
  }, [ms]);
  return (
    <div id="qrTimer" aria-label={`New code in ${Math.ceil(left / 1000)} seconds`} style={{ margin: '6px auto 0', maxWidth: 260 }}>
      <div style={{ height: 6, borderRadius: 3, background: 'var(--line)', overflow: 'hidden' }}>
        <div style={{ height: '100%', width: `${Math.min(100, (left / total) * 100)}%`, background: 'var(--brand)' }} />
      </div>
      <div className="small muted" style={{ marginTop: 4 }}>New code in {Math.ceil(left / 1000)} s</div>
    </div>
  );
}
function QrCode({ id, ctx }) {
  const [current, setCurrent] = useState(null);
  const [scans, setScans] = useState(null);
  const [closed, setClosed] = useState(false);

  useEffect(() => {
    let timer = null;
    let active = true;
    async function tick() {
      clearTimeout(timer);
      try {
        const [code, marked] = await Promise.all([qrApi.current(id), qrApi.scans(id)]);
        if (!active) return;
        setCurrent(code); setScans(marked);
        timer = setTimeout(tick, Math.max(300, Math.min(code.rotatesInMs + 150, 5000)));
      } catch {
        if (active) setClosed(true);
      }
    }
    tick();
    ctx.live.on('qr.scan', tick);
    return () => { active = false; clearTimeout(timer); };
  }, [id]);

  return (
    <div style={{ textAlign: 'center' }}>
      {current && <img id="qrImg" alt="QR code for attendance" src={current.qr} style={{ width: 260, height: 260 }} />}
      <div id="qrCode" style={{ fontSize: 44, letterSpacing: 8, fontWeight: 700, margin: '8px 0' }}>{closed ? 'Closed' : current?.code || '······'}</div>
      {current && !closed && <Countdown key={current.code} ms={current.rotatesInMs} total={(current.periodSeconds || 15) * 1000} />}
      {current?.geofence && <div id="qrPlace" className="small" style={{ marginTop: 8 }}>Location locked to this device. Students must be within {current.radiusMeters} m of you.</div>}
      <div className="small muted mt-8">The code changes every {current?.periodSeconds || 15} seconds. Students scan it or type it, and their phone location is checked against yours. You still review and submit the final register.</div>
      <div id="qrCount" className="mt-12 strong">
        {scans && `${plural(scans.accepted.length, 'student')} marked${scans.rejected ? ` · ${scans.rejected} refused` : ''}`}
      </div>
    </div>
  );
}

export async function openQrWindow(session, ctx) {
  let where;
  try { where = await whereAmI(); } catch (err) { toast(err.message, 'error'); return; }
  try { await qrApi.start(session.id, where); } catch (err) { toast(err.message, 'error'); return; }
  openReactModal(<QrCode id={session.id} ctx={ctx} />, {
    title: `Attendance code — ${session.subject?.name || ''}`,
    wide: true,
    confirmText: 'Close window for students',
    cancelText: 'Keep open',
    onConfirm: async () => { await qrApi.close(session.id); }
  });
}
