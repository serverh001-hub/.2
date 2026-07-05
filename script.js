let deviceId = "";
let ws;
let html5QrcodeScanner;

const urlParams = new URLSearchParams(window.location.search);
const urlDeviceId = urlParams.get('device_id');

const cameraNotice = document.getElementById('cameraNotice');

function showCameraNotice(msg) {
    cameraNotice.style.display = 'block';
    cameraNotice.innerText = msg;
}

function initScanner() {
    // กล้องต้องใช้ในหน้าที่โหลดผ่าน HTTPS (หรือ localhost) เท่านั้น
    if (!window.isSecureContext) {
        showCameraNotice('⚠️ ต้องเปิดหน้านี้ผ่าน HTTPS จึงจะใช้กล้องสแกน QR ได้ กรุณากรอกรหัสหมวกด้วยตนเองด้านล่าง');
        return;
    }
    if (!navigator.mediaDevices || !window.isSecureContext) {
        showCameraNotice('⚠️ อุปกรณ์นี้ไม่รองรับการสแกนกล้อง กรุณากรอกรหัสหมวกด้วยตนเองด้านล่าง');
        return;
    }

    try {
        html5QrcodeScanner = new Html5QrcodeScanner("reader", {
            fps: 10,
            qrbox: 240,
            rememberLastUsedCamera: true,
            // เลือกกล้องหลัง (ตัวที่หันออก) เป็นค่าเริ่มต้น เพื่อให้สแกน QR บนหมวกได้สะดวกทุกอุปกรณ์
            videoConstraints: { facingMode: { ideal: "environment" } }
        }, false);

        html5QrcodeScanner.render(
            (decodedText) => {
                // แยกรหัสหมวกออกจากข้อความที่สแกนได้ 2 กรณี:
                // 1) เป็น URL ที่มี ?device_id=xxx ต่อท้าย -> ดึงค่า device_id ออกมา
                // 2) เป็นข้อความล้วน (ไม่ใช่ URL) -> ใช้ข้อความทั้งหมดเป็นรหัสหมวกโดยตรง
                let extractedId = null;
                try {
                    const url = new URL(decodedText);
                    extractedId = url.searchParams.get('device_id');
                } catch (e) {
                    extractedId = decodedText.trim();
                }

                if (extractedId) {
                    deviceId = extractedId;
                    html5QrcodeScanner.clear().catch(() => {});
                    goToStep2();
                } else {
                    // เป็น URL จริง แต่ไม่มีพารามิเตอร์ device_id -> อย่าใช้ URL ทั้งอันเป็นรหัสหมวก
                    showCameraNotice('⚠️ QR นี้ไม่มีรหัสหมวกอยู่ในลิงก์ (ขาด device_id) กรุณาตรวจสอบ QR หรือกรอกรหัสด้วยตนเองด้านล่าง');
                }
            },
            () => { /* ไม่พบ QR ในเฟรมนี้ ข้ามไปเรื่อยๆ ตามปกติ */ }
        );
    } catch (err) {
        showCameraNotice('⚠️ ไม่สามารถเปิดกล้องได้ (อาจถูกปฏิเสธสิทธิ์การเข้าถึง) กรุณากรอกรหัสหมวกด้วยตนเองด้านล่าง');
    }
}

if (urlDeviceId) {
    deviceId = urlDeviceId;
    goToStep2();
} else {
    initScanner();
}

function useManualId() {
    const manualId = document.getElementById('manualDeviceId').value.trim();
    if (!manualId) return alert('กรุณากรอกรหัสอุปกรณ์');
    deviceId = manualId;
    if (html5QrcodeScanner) html5QrcodeScanner.clear().catch(() => {});
    goToStep2();
}

function goToStep2() {
    document.getElementById('step1').style.display = 'none';
    document.getElementById('step2').style.display = 'block';
    document.getElementById('statusBar').style.display = 'flex';
    document.getElementById('displayHelmetId').innerText = deviceId;
    document.getElementById('dot1').classList.remove('active');
    document.getElementById('dot2').classList.add('active');

    ws = new WebSocket('wss://smart-helmet-server.onrender.com');
    ws.onopen = () => {
        ws.send(JSON.stringify({ type: 'register', role: 'worker', deviceId: deviceId }));
        document.getElementById('wsDot').className = 'w-status-dot ok';
        document.getElementById('wsText').innerText = 'เซิร์ฟเวอร์พร้อมใช้งาน';
    };
    ws.onclose = () => {
        document.getElementById('wsDot').className = 'w-status-dot err';
        document.getElementById('wsText').innerText = 'ขาดการเชื่อมต่อ';
    };
}

function backToStep1() {
    if (ws) ws.close();
    document.getElementById('step2').style.display = 'none';
    document.getElementById('statusBar').style.display = 'none';
    document.getElementById('step1').style.display = 'block';
    document.getElementById('dot2').classList.remove('active');
    document.getElementById('dot1').classList.add('active');
    document.getElementById('manualDeviceId').value = '';
    if (!urlDeviceId && !html5QrcodeScanner) initScanner();
}

function workerSend() {
    const name = document.getElementById('wName').value.trim();
    const pos = document.getElementById('wPos').value.trim();
    const eid = document.getElementById('wEID').value.trim();

    if (!name) return alert('กรุณากรอกชื่อ-นามสกุล');

    ws.send(JSON.stringify({
        type: 'set_worker',
        deviceId: deviceId,
        workerName: name,
        workerPos: pos || "ไม่ระบุตำแหน่ง",
        workerID: eid || "-"
    }));

    document.getElementById('wsText').innerText = '✅ บันทึกเข้าหมวกสำเร็จ!';
}
