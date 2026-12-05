import { useEffect, useRef, useState } from 'react';
import { page } from '../lib/page.jsx';
import { qrApi } from '../../public/js/api/phase2.js';
import { PageHeader, Notice, EmptyCard, StatusBadge } from '../components/ui.jsx';
import { toast } from '../../public/js/components/toast.js';

const PAYLOAD = /^attendx:qr:([a-f0-9]{24}):(\d{6})$/;
const cameraSupported = () => 'BarcodeDetector' in window && Boolean(navigator.mediaDevices?.getUserMedia);

/** Position for classrooms that check location. The server decides whether it is good enough. */
const position = () => new Promise(resolve => {
  if (!navigator.geolocation) return resolve({});
  navigator.geolocation.getCurrentPosition(
    p => resolve({ lat: p.coords.latitude, lng: p.coords.longitude, accuracy: p.coords.accuracy }),
    () => resolve({}), { enableHighAccuracy: true, timeout: 8000, maximumAge: 0 });
});

/** Shows the camera until it reads an AttendX QR code. The camera stops when this component is removed. */
function Camera({ onCode, onClose }) {
  const video = useRef(null);
  useEffect(() => {
    let stream = null;
    let timer = null;
    let stopped = false;
    async function start() {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
      } catch {
        toast('The camera could not be opened. Type the code instead.', 'error');
        return onClose();
      }
      if (stopped) return stream.getTracks().forEach(t => t.stop());
      video.current.srcObject = stream;
      await video.current.play();
      const detector = new window.BarcodeDetector({ formats: ['qr_code'] });
      const tick = async () => {
        if (stopped) return;
        try {
          const found = (await detector.detect(video.current)).map(c => PAYLOAD.exec(c.rawValue)).find(Boolean);
          if (found) return onCode(found[1], found[2]);
        } catch { /* keep scanning */ }
        timer = setTimeout(tick, 300);
      };
      tick();
    }
    start();
    window.addEventListener('hashchange', onClose);
    return () => {
      stopped = true;
      clearTimeout(timer);
      stream?.getTracks().forEach(t => t.stop());
      window.removeEventListener('hashchange', onClose);
    };
  }, []);
  return (
    <div className="card card-pad" style={{ marginTop: 12 }}>
      <video ref={video} playsInline muted style={{ width: '100%', maxWidth: 420, borderRadius: 8 }} />
      <div className="mt-8"><button type="button" className="btn btn-ghost btn-sm" onClick={onClose}>Close camera</button></div>
    </div>
  );
}

function ClassWindow({ item, onSubmit, onScan }) {
  const [code, setCode] = useState('');
  return (
    <div className="card card-pad" style={{ marginBottom: 12 }}>
      <div className="flex-between wrap">
        <div>
          <div className="strong">{item.subject}</div>
          <div className="small muted">{item.startTime ? `${item.startTime}–${item.endTime}` : item.slot}{item.geofence ? ' · your location will be checked' : ''}</div>
        </div>
        {item.marked ? <StatusBadge status="completed" label="Marked" /> : <StatusBadge status="open" label="Open" />}
      </div>
      {!item.marked && (
        <form className="flex gap-8 wrap mt-12" onSubmit={e => { e.preventDefault(); onSubmit(item.id, code.replace(/\D/g, '')); }}>
          <input name="code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} placeholder="6-digit code" aria-label="6-digit code"
            style={{ maxWidth: 180 }} required value={code} onChange={e => setCode(e.target.value)} />
          <button type="submit" className="btn btn-primary">Submit code</button>
          {cameraSupported() && <button type="button" className="btn btn-outline" onClick={onScan}>Scan QR with camera</button>}
        </form>
      )}
    </div>
  );
}

function Qr({ data: open, refresh }) {
  const [camera, setCamera] = useState(false);

  async function submit(sessionId, code) {
    setCamera(false);
    const needsPlace = open.find(o => o.id === sessionId)?.geofence !== false;
    const where = needsPlace ? await position() : {};
    try {
      const result = await qrApi.scan({ sessionId, code, ...where });
      toast(result.alreadyMarked ? 'You are already marked for this class.' : 'Attendance marked. Your teacher confirms the final register.', 'success');
      refresh();
    } catch (err) { toast(err.message, 'error'); }
  }

  return (
    <>
      <PageHeader title="Mark my attendance" subtitle="Use the code or QR shown by your teacher in the classroom." />
      <Notice tone="info" title="How this works">Your teacher opens a short window and shows a code that changes every few seconds. Your teacher still reviews and submits the final register, and can correct any entry.</Notice>
      {open.length
        ? open.map(o => <ClassWindow key={o.id} item={o} onSubmit={submit} onScan={() => setCamera(true)} />)
        : <EmptyCard>No class is taking attendance by code right now.</EmptyCard>}
      {camera && <Camera onCode={submit} onClose={() => setCamera(false)} />}
    </>
  );
}

export default page(() => qrApi.openForStudent(), Qr);
