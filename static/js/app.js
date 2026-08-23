/**
 * Real Garment Capture & Virtual Try-On System Engine
 * Authoritative Garment Source: Shopkeeper Camera Capture (Camera 2)
 */

document.addEventListener('DOMContentLoaded', () => {

    // =========================================================================
    // Application State & Pipeline Variables
    // =========================================================================
    let activeGarmentSource = 'SHOPKEEPER_CAPTURE'; // 'SHOPKEEPER_CAPTURE' or 'DEMO_ASSET'
    let activeGarmentImg = new Image();
    let activeGarmentMeta = { scale_factor: 1.65, collar_offset: 0.12, name: 'Real Captured Garment' };

    let demoGarmentsCatalog = [];
    let customerStream = null;
    let shopkeeperStream = null;

    let poseEngine = null;
    let isCustomerCamRunning = false;
    let isShopkeeperCamRunning = false;

    let showDebugPose = false;
    let enableArmOcclusion = true;

    // Interactive Garment Bounding Box Selection State (Shopkeeper Camera 2)
    let isSelectingBBox = false;
    let isDraggingBBox = false;
    let bboxStart = { x: 0, y: 0 };
    let garmentBBox = null; // { x, y, w, h } in video pixel space

    let lastFrameTime = performance.now();
    let currentFps = 0;

    // DOM References
    const customerVideo = document.getElementById('customerVideo');
    const customerCanvas = document.getElementById('customerCanvas');
    const ctx = customerCanvas.getContext('2d');

    const shopkeeperVideo = document.getElementById('shopkeeperVideo');
    const selectionCanvas = document.getElementById('selectionCanvas');
    const selCtx = selectionCanvas.getContext('2d');

    const customerCamSelect = document.getElementById('customerCamSelect');
    const shopkeeperCamSelect = document.getElementById('shopkeeperCamSelect');

    const btnStartCustomer = document.getElementById('btnStartCustomer');
    const btnStopCustomer = document.getElementById('btnStopCustomer');
    const btnCapture = document.getElementById('btnCapture');
    const btnToggleDebug = document.getElementById('btnToggleDebug');
    const btnToggleOcclusion = document.getElementById('btnToggleOcclusion');

    const btnStartShopkeeper = document.getElementById('btnStartShopkeeper');
    const btnStopShopkeeper = document.getElementById('btnStopShopkeeper');
    const btnCaptureGarment = document.getElementById('btnCaptureGarment');

    const extractedPreviewCard = document.getElementById('extractedPreviewCard');
    const extractedGarmentImg = document.getElementById('extractedGarmentImg');
    const noGarmentPlaceholder = document.getElementById('noGarmentPlaceholder');

    const btnApplyGarment = document.getElementById('btnApplyGarment');
    const btnAdjustSelection = document.getElementById('btnAdjustSelection');
    const btnRetakeGarment = document.getElementById('btnRetakeGarment');

    const customerPlaceholder = document.getElementById('customerPlaceholder');
    const shopkeeperPlaceholder = document.getElementById('shopkeeperPlaceholder');

    const statusText = document.getElementById('statusText');
    const sourceNameText = document.getElementById('sourceNameText');
    const garmentStatusText = document.getElementById('garmentStatusText');
    const garmentsGrid = document.getElementById('garmentsGrid');
    const toastNotification = document.getElementById('toastNotification');

    const telWidth = document.getElementById('telWidth');
    const telTorso = document.getElementById('telTorso');
    const telTilt = document.getElementById('telTilt');
    const telFps = document.getElementById('telFps');


    // =========================================================================
    // 1. Initialization & Camera Device Discovery
    // =========================================================================
    async function initApp() {
        await enumerateCameraDevices();
        await fetchDemoGarments();
        initMediaPipePose();
        initSelectionCanvasEvents();
    }

    async function enumerateCameraDevices() {
        try {
            const devices = await navigator.mediaDevices.enumerateDevices();
            const videoDevices = devices.filter(d => d.kind === 'videoinput');

            customerCamSelect.innerHTML = '';
            shopkeeperCamSelect.innerHTML = '';

            if (videoDevices.length === 0) {
                const opt = new Option('No Cameras Detected', '');
                customerCamSelect.add(opt);
                shopkeeperCamSelect.add(opt.cloneNode(true));
                return;
            }

            videoDevices.forEach((device, index) => {
                const label = device.label || `Camera ${index + 1} (${device.deviceId.slice(0, 5)})`;
                customerCamSelect.add(new Option(label, device.deviceId));
                shopkeeperCamSelect.add(new Option(label, device.deviceId));
            });

            if (videoDevices.length > 1) {
                shopkeeperCamSelect.selectedIndex = 1;
            }
        } catch (err) {
            console.warn('[WARNING] Device enumeration error:', err);
        }
    }


    // =========================================================================
    // 2. Demo Garments Catalog (Fallback Assets Drawer)
    // =========================================================================
    async function fetchDemoGarments() {
        try {
            const response = await fetch('/api/garments');
            const data = await response.json();
            if (data.status === 'success') {
                demoGarmentsCatalog = data.garments;
                renderDemoGarmentsGrid();
            }
        } catch (err) {
            console.error('[ERROR] Failed to fetch demo garments:', err);
        }
    }

    function renderDemoGarmentsGrid() {
        garmentsGrid.innerHTML = '';
        demoGarmentsCatalog.forEach(garment => {
            const card = document.createElement('div');
            card.className = 'garment-card';
            card.dataset.id = garment.id;

            card.innerHTML = `
                <img src="/static/clothes/${garment.filename}" alt="${garment.name}" class="garment-thumb">
                <div class="garment-name">${garment.name}</div>
            `;

            card.addEventListener('click', () => selectDemoGarment(garment.id));
            garmentsGrid.appendChild(card);
        });
    }

    function selectDemoGarment(garmentId) {
        const found = demoGarmentsCatalog.find(g => g.id === garmentId);
        if (!found) return;

        activeGarmentSource = 'DEMO_ASSET';
        activeGarmentMeta = {
            scale_factor: found.scale_factor || 1.65,
            collar_offset: found.collar_offset || 0.12,
            name: found.name
        };

        sourceNameText.textContent = `DEMO: ${found.name.toUpperCase()}`;
        activeGarmentImg = new Image();
        activeGarmentImg.src = `/static/clothes/${found.filename}`;

        showToast(`Demo Asset Selected: ${found.name}`);
    }


    // =========================================================================
    // 3. Shopkeeper Camera & Real Garment Extraction Engine
    // =========================================================================
    async function startShopkeeperCamera() {
        const deviceId = shopkeeperCamSelect.value;
        const constraints = {
            video: deviceId ? { deviceId: { exact: deviceId }, width: 1280, height: 720 } : { width: 1280, height: 720 }
        };

        try {
            shopkeeperStream = await navigator.mediaDevices.getUserMedia(constraints);
            shopkeeperVideo.srcObject = shopkeeperStream;
            await shopkeeperVideo.play();

            isShopkeeperCamRunning = true;
            shopkeeperPlaceholder.style.display = 'none';
            btnStartShopkeeper.disabled = true;
            btnStopShopkeeper.disabled = false;
            btnCaptureGarment.disabled = false;

            // Align selection overlay canvas
            selectionCanvas.width = shopkeeperVideo.videoWidth || 1280;
            selectionCanvas.height = shopkeeperVideo.videoHeight || 720;
            setDefaultGarmentBBox();
            drawSelectionOverlay();

        } catch (err) {
            console.error('[ERROR] Failed to start Shopkeeper camera:', err);
            showToast('Shopkeeper Camera Error: ' + err.message);
        }
    }

    function stopShopkeeperCamera() {
        if (shopkeeperStream) {
            shopkeeperStream.getTracks().forEach(track => track.stop());
            shopkeeperStream = null;
        }
        isShopkeeperCamRunning = false;
        shopkeeperPlaceholder.style.display = 'flex';
        btnStartShopkeeper.disabled = false;
        btnStopShopkeeper.disabled = true;
        btnCaptureGarment.disabled = true;
        selCtx.clearRect(0, 0, selectionCanvas.width, selectionCanvas.height);
    }

    function setDefaultGarmentBBox() {
        const w = selectionCanvas.width;
        const h = selectionCanvas.height;
        // Default Bounding Box centered around central 50% width x 70% height
        garmentBBox = {
            x: Math.round(w * 0.25),
            y: Math.round(h * 0.15),
            w: Math.round(w * 0.50),
            h: Math.round(h * 0.70)
        };
    }

    // Interactive Selection Canvas Events (Mouse & Touch Box Selection)
    function initSelectionCanvasEvents() {
        selectionCanvas.addEventListener('mousedown', (e) => {
            if (!isShopkeeperCamRunning || !isSelectingBBox) return;
            const rect = selectionCanvas.getBoundingClientRect();
            const scaleX = selectionCanvas.width / rect.width;
            const scaleY = selectionCanvas.height / rect.height;

            bboxStart.x = (e.clientX - rect.left) * scaleX;
            bboxStart.y = (e.clientY - rect.top) * scaleY;
            isDraggingBBox = true;
        });

        selectionCanvas.addEventListener('mousemove', (e) => {
            if (!isDraggingBBox) return;
            const rect = selectionCanvas.getBoundingClientRect();
            const scaleX = selectionCanvas.width / rect.width;
            const scaleY = selectionCanvas.height / rect.height;

            const currentX = (e.clientX - rect.left) * scaleX;
            const currentY = (e.clientY - rect.top) * scaleY;

            garmentBBox = {
                x: Math.min(bboxStart.x, currentX),
                y: Math.min(bboxStart.y, currentY),
                w: Math.abs(currentX - bboxStart.x),
                h: Math.abs(currentY - bboxStart.y)
            };

            drawSelectionOverlay();
        });

        selectionCanvas.addEventListener('mouseup', () => {
            if (isDraggingBBox) {
                isDraggingBBox = false;
                drawSelectionOverlay();
            }
        });
    }

    function drawSelectionOverlay() {
        selCtx.clearRect(0, 0, selectionCanvas.width, selectionCanvas.height);

        if (!garmentBBox) return;

        // Draw semi-transparent dark mask outside selection box
        selCtx.fillStyle = 'rgba(0, 0, 0, 0.45)';
        selCtx.fillRect(0, 0, selectionCanvas.width, garmentBBox.y);
        selCtx.fillRect(0, garmentBBox.y + garmentBBox.h, selectionCanvas.width, selectionCanvas.height - (garmentBBox.y + garmentBBox.h));
        selCtx.fillRect(0, garmentBBox.y, garmentBBox.x, garmentBBox.h);
        selCtx.fillRect(garmentBBox.x + garmentBBox.w, garmentBBox.y, selectionCanvas.width - (garmentBBox.x + garmentBBox.w), garmentBBox.h);

        // Draw selection bounding box handles
        selCtx.strokeStyle = '#8b5cf6';
        selCtx.lineWidth = 3;
        selCtx.setLineDash([6, 6]);
        selCtx.strokeRect(garmentBBox.x, garmentBBox.y, garmentBBox.w, garmentBBox.h);
        selCtx.setLineDash([]);

        // BBox Corner Anchors
        selCtx.fillStyle = '#38bdf8';
        const s = 8;
        selCtx.fillRect(garmentBBox.x - s/2, garmentBBox.y - s/2, s, s);
        selCtx.fillRect(garmentBBox.x + garmentBBox.w - s/2, garmentBBox.y - s/2, s, s);
        selCtx.fillRect(garmentBBox.x - s/2, garmentBBox.y + garmentBBox.h - s/2, s, s);
        selCtx.fillRect(garmentBBox.x + garmentBBox.w - s/2, garmentBBox.y + garmentBBox.h - s/2, s, s);

        // Selection Label
        selCtx.fillStyle = '#8b5cf6';
        selCtx.fillRect(garmentBBox.x, garmentBBox.y - 26, 140, 24);
        selCtx.fillStyle = '#ffffff';
        selCtx.font = '12px Outfit, sans-serif';
        selCtx.fillText('Garment Selection', garmentBBox.x + 8, garmentBBox.y - 9);
    }

    // Real Garment Extraction Handler
    function captureGarment() {
        if (!isShopkeeperCamRunning || !shopkeeperVideo.videoWidth) return;

        if (!garmentBBox || garmentBBox.w < 20 || garmentBBox.h < 20) {
            setDefaultGarmentBBox();
        }

        // Create temporary canvas to extract selection frame
        const tempCanvas = document.createElement('canvas');
        tempCanvas.width = shopkeeperVideo.videoWidth;
        tempCanvas.height = shopkeeperVideo.videoHeight;
        const tempCtx = tempCanvas.getContext('2d');
        tempCtx.drawImage(shopkeeperVideo, 0, 0);

        // Perform Browser-Side Garment Segmentation & Background Removal
        const extractedCanvas = extractGarmentWithBackgroundRemoval(tempCtx, tempCanvas.width, tempCanvas.height, garmentBBox);

        // Convert extracted canvas to image source
        const garmentPngDataUrl = extractedCanvas.toDataURL('image/png');

        extractedGarmentImg.src = garmentPngDataUrl;
        extractedGarmentImg.style.display = 'block';
        noGarmentPlaceholder.style.display = 'none';

        btnApplyGarment.disabled = false;
        btnAdjustSelection.disabled = false;
        btnRetakeGarment.disabled = false;

        garmentStatusText.textContent = 'GARMENT EXTRACTED (READY)';
        garmentStatusText.className = 'status-ready';

        showToast('✨ Garment Captured! Click [APPLY TO CUSTOMER] to fit.');
    }

    /**
     * Browser-Side Background Removal Algorithm:
     * Isolates garment inside bounding box by sampling background color distribution
     * near selection edges and converting background pixels to transparent (alpha = 0),
     * preserving real garment colors, patterns, textures, sleeves & neckline!
     */
    function extractGarmentWithBackgroundRemoval(sourceCtx, fullW, fullH, bbox) {
        const cropW = Math.round(bbox.w);
        const cropH = Math.round(bbox.h);

        // Extract raw ImageData inside selection box
        const imgData = sourceCtx.getImageData(Math.round(bbox.x), Math.round(bbox.y), cropW, cropH);
        const data = imgData.data;

        // Sample background color statistics from top and side outer edges of selection box
        let bgR = 0, bgG = 0, bgB = 0, sampleCount = 0;

        // Top edge sampling
        for (let x = 0; x < cropW; x += 4) {
            const idx = (0 * cropW + x) * 4;
            bgR += data[idx]; bgG += data[idx+1]; bgB += data[idx+2];
            sampleCount++;
        }
        // Side edges sampling
        for (let y = 0; y < cropH; y += 4) {
            const idx1 = (y * cropW + 0) * 4;
            const idx2 = (y * cropW + (cropW - 1)) * 4;
            bgR += data[idx1] + data[idx2];
            bgG += data[idx1+1] + data[idx2+1];
            bgB += data[idx1+2] + data[idx2+2];
            sampleCount += 2;
        }

        bgR /= sampleCount; bgG /= sampleCount; bgB /= sampleCount;

        // Color distance thresholding for background removal
        const colorThreshold = 42.0;

        for (let i = 0; i < data.length; i += 4) {
            const r = data[i];
            const g = data[i+1];
            const b = data[i+2];

            // Euclidean color distance from background sample
            const dist = Math.hypot(r - bgR, g - bgG, b - bgB);

            if (dist < colorThreshold) {
                // Background pixel: make transparent
                data[i+3] = 0;
            } else {
                // Smooth edge anti-aliasing feathering
                if (dist < colorThreshold + 15) {
                    data[i+3] = Math.round(((dist - colorThreshold) / 15) * 255);
                } else {
                    data[i+3] = 255;
                }
            }
        }

        // Render transparent RGBA result onto output canvas
        const outputCanvas = document.createElement('canvas');
        outputCanvas.width = cropW;
        outputCanvas.height = cropH;
        const outCtx = outputCanvas.getContext('2d');
        outCtx.putImageData(imgData, 0, 0);

        return outputCanvas;
    }

    function applyGarmentToCustomer() {
        if (!extractedGarmentImg.src) return;

        activeGarmentSource = 'SHOPKEEPER_CAPTURE';
        activeGarmentMeta = {
            scale_factor: 1.65,
            collar_offset: 0.12,
            name: 'Captured Physical Garment'
        };

        activeGarmentImg = new Image();
        activeGarmentImg.src = extractedGarmentImg.src;

        sourceNameText.textContent = 'SHOPKEEPER CAPTURE (ACTIVE)';
        showToast('👕 Real Garment Applied to Customer Camera!');
    }


    // =========================================================================
    // 4. Customer Camera Pose & Fitting Engine (MediaPipe)
    // =========================================================================
    function initMediaPipePose() {
        poseEngine = new Pose({
            locateFile: (file) => `https://cdn.jsdelivr.net/npm/@mediapipe/pose/${file}`
        });

        poseEngine.setOptions({
            modelComplexity: 1,
            smoothLandmarks: true,
            minDetectionConfidence: 0.5,
            minTrackingConfidence: 0.5
        });

        poseEngine.onResults(onCustomerPoseResults);
    }

    async function startCustomerCamera() {
        const deviceId = customerCamSelect.value;
        const constraints = {
            video: deviceId ? { deviceId: { exact: deviceId }, width: 1280, height: 720 } : { width: 1280, height: 720 }
        };

        try {
            customerStream = await navigator.mediaDevices.getUserMedia(constraints);
            customerVideo.srcObject = customerStream;
            await customerVideo.play();

            isCustomerCamRunning = true;
            customerPlaceholder.style.display = 'none';
            btnStartCustomer.disabled = true;
            btnStopCustomer.disabled = false;
            btnCapture.disabled = false;
            statusText.textContent = 'Customer Camera Active';

            requestAnimationFrame(processCustomerFrame);
        } catch (err) {
            console.error('[ERROR] Failed to start Customer camera:', err);
            showToast('Customer Camera Error: ' + err.message);
        }
    }

    function stopCustomerCamera() {
        if (customerStream) {
            customerStream.getTracks().forEach(track => track.stop());
            customerStream = null;
        }
        isCustomerCamRunning = false;
        customerPlaceholder.style.display = 'flex';
        btnStartCustomer.disabled = false;
        btnStopCustomer.disabled = true;
        btnCapture.disabled = true;
        statusText.textContent = 'System Ready';
        ctx.clearRect(0, 0, customerCanvas.width, customerCanvas.height);
    }

    async function processCustomerFrame() {
        if (!isCustomerCamRunning) return;
        if (customerVideo.readyState >= 2) {
            await poseEngine.send({ image: customerVideo });
        }
        requestAnimationFrame(processCustomerFrame);
    }


    // =========================================================================
    // 5. Mathematical Fitting & Body Occlusion Engine
    // =========================================================================
    function onCustomerPoseResults(results) {
        const now = performance.now();
        currentFps = Math.round(1000 / (now - lastFrameTime));
        lastFrameTime = now;
        telFps.textContent = currentFps;

        customerCanvas.width = customerVideo.videoWidth || 1280;
        customerCanvas.height = customerVideo.videoHeight || 720;
        const cWidth = customerCanvas.width;
        const cHeight = customerCanvas.height;

        ctx.save();
        ctx.clearRect(0, 0, cWidth, cHeight);

        // Render mirrored customer webcam feed
        ctx.translate(cWidth, 0);
        ctx.scale(-1, 1);
        ctx.drawImage(results.image, 0, 0, cWidth, cHeight);
        ctx.restore();

        if (!results.poseLandmarks) {
            telWidth.textContent = '0 px';
            telTorso.textContent = '0 px';
            telTilt.textContent = '0.0°';
            return;
        }

        const lms = results.poseLandmarks;

        // Extract key body landmarks (mirrored coordinates)
        const ls = { x: (1 - lms[11].x) * cWidth, y: lms[11].y * cHeight, vis: lms[11].visibility }; // Left Shoulder
        const rs = { x: (1 - lms[12].x) * cWidth, y: lms[12].y * cHeight, vis: lms[12].visibility }; // Right Shoulder
        const lh = { x: (1 - lms[23].x) * cWidth, y: lms[23].y * cHeight, vis: lms[23].visibility }; // Left Hip
        const rh = { x: (1 - lms[24].x) * cWidth, y: lms[24].y * cHeight, vis: lms[24].visibility }; // Right Hip

        const le = { x: (1 - lms[13].x) * cWidth, y: lms[13].y * cHeight, vis: lms[13].visibility }; // Left Elbow
        const re = { x: (1 - lms[14].x) * cWidth, y: lms[14].y * cHeight, vis: lms[14].visibility }; // Right Elbow
        const lw = { x: (1 - lms[15].x) * cWidth, y: lms[15].y * cHeight, vis: lms[15].visibility }; // Left Wrist
        const rw = { x: (1 - lms[16].x) * cWidth, y: lms[16].y * cHeight, vis: lms[16].visibility }; // Right Wrist

        if (ls.vis < 0.4 || rs.vis < 0.4) return;

        // 1. Shoulder Width Calculation
        const shoulderWidth = Math.hypot(rs.x - ls.x, rs.y - ls.y);

        // 2. Mid-Shoulder Center & Mid-Hip Torso Height
        const midShoulderX = (ls.x + rs.x) / 2.0;
        const midShoulderY = (ls.y + rs.y) / 2.0;
        const midHipX = (lh.x + rh.x) / 2.0;
        const midHipY = (lh.y + rh.y) / 2.0;
        const torsoHeight = Math.hypot(midHipX - midShoulderX, midHipY - midShoulderY) || (shoulderWidth * 1.35);

        // 3. Body Tilt Angle
        const dy = rs.y - ls.y;
        const dx = rs.x - ls.x;
        const tiltAngle = Math.atan2(dy, dx);

        // Telemetry Update
        telWidth.textContent = `${Math.round(shoulderWidth)} px`;
        telTorso.textContent = `${Math.round(torsoHeight)} px`;
        telTilt.textContent = `${(tiltAngle * (180 / Math.PI)).toFixed(1)}°`;

        // 4. Render Active Garment (Captured Real Garment or Demo Asset)
        if (activeGarmentImg && activeGarmentImg.complete && activeGarmentImg.naturalWidth > 0) {
            const scaleFactor = activeGarmentMeta.scale_factor || 1.65;
            const collarOffsetFactor = activeGarmentMeta.collar_offset || 0.12;

            const garmentWidth = shoulderWidth * scaleFactor;
            const aspectRatio = activeGarmentImg.naturalHeight / activeGarmentImg.naturalWidth;
            const garmentHeight = garmentWidth * aspectRatio;

            const collarY = midShoulderY - (garmentHeight * collarOffsetFactor);

            // Canvas Affine Transformation for Garment Fitting
            ctx.save();
            ctx.translate(midShoulderX, collarY);
            ctx.rotate(tiltAngle);

            ctx.drawImage(
                activeGarmentImg,
                -garmentWidth / 2.0,
                0,
                garmentWidth,
                garmentHeight
            );
            ctx.restore();
        }

        // 5. Body Arm Occlusion Layer (Render customer arms over garment when crossing chest)
        if (enableArmOcclusion) {
            drawArmOcclusionLayer(ctx, ls, le, lw, rs, re, rw);
        }

        // 6. Debug Pose Overlay
        if (showDebugPose) {
            drawDebugPose(ctx, ls, rs, lh, rh, midShoulderX, midShoulderY);
        }
    }

    function drawArmOcclusionLayer(context, ls, le, lw, rs, re, rw) {
        context.save();
        context.strokeStyle = 'rgba(240, 200, 170, 0.85)';
        context.lineWidth = 14;
        context.lineCap = 'round';

        // Left Arm (Shoulder -> Elbow -> Wrist)
        if (le.vis > 0.5 && lw.vis > 0.5) {
            context.beginPath();
            context.moveTo(le.x, le.y);
            context.lineTo(lw.x, lw.y);
            context.stroke();
        }

        // Right Arm (Shoulder -> Elbow -> Wrist)
        if (re.vis > 0.5 && rw.vis > 0.5) {
            context.beginPath();
            context.moveTo(re.x, re.y);
            context.lineTo(rw.x, rw.y);
            context.stroke();
        }

        context.restore();
    }

    function drawDebugPose(context, ls, rs, lh, rh, msX, msY) {
        context.save();
        context.strokeStyle = '#8b5cf6';
        context.lineWidth = 3;
        context.beginPath();
        context.moveTo(ls.x, ls.y);
        context.lineTo(rs.x, rs.y);
        context.stroke();

        context.fillStyle = '#10b981';
        context.beginPath();
        context.arc(ls.x, ls.y, 7, 0, 2 * Math.PI);
        context.arc(rs.x, rs.y, 7, 0, 2 * Math.PI);
        context.fill();

        context.fillStyle = '#f59e0b';
        context.beginPath();
        context.arc(msX, msY, 8, 0, 2 * Math.PI);
        context.fill();
        context.restore();
    }


    // =========================================================================
    // 6. Snapshot Capture
    // =========================================================================
    async function captureSnapshot() {
        if (!isCustomerCamRunning) return;

        try {
            const dataUrl = customerCanvas.toDataURL('image/png');
            const response = await fetch('/api/save_capture', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    image: dataUrl,
                    garment: activeGarmentMeta.name
                })
            });

            const res = await response.json();
            if (res.status === 'success') {
                showToast(`📸 Photo Captured! Saved as ${res.filename}`);
            } else {
                showToast('Capture Failed: ' + res.message);
            }
        } catch (err) {
            console.error('[ERROR] Snapshot capture failed:', err);
        }
    }


    // =========================================================================
    // 7. Event Handlers & Bindings
    // =========================================================================
    btnStartCustomer.addEventListener('click', startCustomerCamera);
    btnStopCustomer.addEventListener('click', stopCustomerCamera);
    btnCapture.addEventListener('click', captureSnapshot);

    btnStartShopkeeper.addEventListener('click', startShopkeeperCamera);
    btnStopShopkeeper.addEventListener('click', stopShopkeeperCamera);
    btnCaptureGarment.addEventListener('click', captureGarment);

    btnApplyGarment.addEventListener('click', applyGarmentToCustomer);
    btnAdjustSelection.addEventListener('click', () => {
        isSelectingBBox = !isSelectingBBox;
        btnAdjustSelection.classList.toggle('btn-primary', isSelectingBBox);
        showToast(isSelectingBBox ? '🎯 Drag box on Camera 2 to adjust garment area.' : 'Selection adjustment locked.');
    });

    btnRetakeGarment.addEventListener('click', () => {
        extractedGarmentImg.style.display = 'none';
        noGarmentPlaceholder.style.display = 'block';
        btnApplyGarment.disabled = true;
        garmentStatusText.textContent = 'WAITING FOR CAPTURE';
        garmentStatusText.className = 'status-waiting';
        setDefaultGarmentBBox();
        drawSelectionOverlay();
        showToast('🔄 Retake Garment: Show new item to Camera 2.');
    });

    btnToggleDebug.addEventListener('click', () => {
        showDebugPose = !showDebugPose;
        btnToggleDebug.innerHTML = `<span class="btn-icon">🦴</span> Debug: ${showDebugPose ? 'ON' : 'OFF'}`;
    });

    btnToggleOcclusion.addEventListener('click', () => {
        enableArmOcclusion = !enableArmOcclusion;
        btnToggleOcclusion.innerHTML = `<span class="btn-icon">🛡️</span> Arm Layer: ${enableArmOcclusion ? 'ON' : 'OFF'}`;
    });

    function showToast(message) {
        toastNotification.textContent = message;
        toastNotification.classList.add('show');
        setTimeout(() => toastNotification.classList.remove('show'), 3000);
    }

    // Initialize application
    initApp();
});
