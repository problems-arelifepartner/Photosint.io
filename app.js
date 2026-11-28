/* Photosint.io — forensic console + LSB steganography suite
   Rewritten app.js: EXIF/GPS analysis + working payload injection/extraction */

(() => {
  const $ = (id) => document.getElementById(id);

  const dropzone = $('dropzone');
  const imageInput = $('imageInput');
  const preview = $('preview');
  const previewContainer = $('previewContainer');
  const perfMeter = $('perfMeter');
  const msVal = $('msVal');
  const bitplanePreview = $('bitplanePreview');

  const osintData = $('osintData');
  const gpsData = $('gpsData');
  const stegoData = $('stegoData');

  const tabAnalyzeBtn = $('tabAnalyzeBtn');
  const tabInjectBtn = $('tabInjectBtn');
  const panelAnalyze = $('panelAnalyze');
  const panelInject = $('panelInject');

  const payloadText = $('payloadText');
  const generatePayloadBtn = $('generatePayloadBtn');

  const terminalScreen = $('terminalScreen');

  // Internal state
  let currentImage = null;     // HTMLImageElement
  let currentCanvas = null;    // offscreen canvas holding raw pixel data
  let currentCtx = null;
  let currentImageData = null; // ImageData of the loaded image
  let currentFileName = 'image';

  // ---------- Terminal logging ----------
  function log(msg, tone = 'ok') {
    const colors = { ok: 'text-emerald-400/90', warn: 'text-yellow-400/90', err: 'text-red-400/90', sys: 'text-slate-500' };
    const line = document.createElement('div');
    line.innerHTML = `<span class="${colors.sys}">[${new Date().toLocaleTimeString()}]</span> <span class="${colors[tone] || colors.ok}">${msg}</span>`;
    terminalScreen.appendChild(line);
    terminalScreen.scrollTop = terminalScreen.scrollHeight;
  }

  function showPerf(ms) {
    perfMeter.classList.remove('hidden');
    msVal.textContent = ms.toFixed(1);
  }

  // ---------- Tabs ----------
  function activateTab(which) {
    const analyzing = which === 'analyze';
    panelAnalyze.classList.toggle('hidden', !analyzing);
    panelInject.classList.toggle('hidden', analyzing);

    tabAnalyzeBtn.classList.toggle('border-blue-500', analyzing);
    tabAnalyzeBtn.classList.toggle('text-blue-400', analyzing);
    tabAnalyzeBtn.classList.toggle('font-bold', analyzing);
    tabAnalyzeBtn.classList.toggle('border-transparent', !analyzing);
    tabAnalyzeBtn.classList.toggle('text-slate-400', !analyzing);

    tabInjectBtn.classList.toggle('border-purple-500', !analyzing);
    tabInjectBtn.classList.toggle('text-purple-400', !analyzing);
    tabInjectBtn.classList.toggle('font-bold', !analyzing);
    tabInjectBtn.classList.toggle('border-transparent', analyzing);
    tabInjectBtn.classList.toggle('text-slate-400', analyzing);
  }
  tabAnalyzeBtn.addEventListener('click', () => activateTab('analyze'));
  tabInjectBtn.addEventListener('click', () => activateTab('inject'));

  // ---------- File input / dropzone ----------
  dropzone.addEventListener('click', () => imageInput.click());
  dropzone.addEventListener('dragover', (e) => { e.preventDefault(); dropzone.classList.add('border-blue-500/50'); });
  dropzone.addEventListener('dragleave', () => dropzone.classList.remove('border-blue-500/50'));
  dropzone.addEventListener('drop', (e) => {
    e.preventDefault();
    dropzone.classList.remove('border-blue-500/50');
    if (e.dataTransfer.files && e.dataTransfer.files[0]) handleFile(e.dataTransfer.files[0]);
  });
  imageInput.addEventListener('change', (e) => {
    if (e.target.files && e.target.files[0]) handleFile(e.target.files[0]);
  });

  function handleFile(file) {
    if (!file.type.startsWith('image/')) {
      log('Rejected non-image file: ' + file.name, 'err');
      return;
    }
    currentFileName = file.name.replace(/\.[^.]+$/, '') || 'image';
    const reader = new FileReader();
    reader.onload = (ev) => {
      const img = new Image();
      img.onload = () => {
        currentImage = img;
        preview.src = ev.target.result;
        previewContainer.classList.remove('hidden');
        loadIntoCanvas(img);
        runExif(file, img);
        runStegoScan();
        payloadText.disabled = false;
        payloadText.placeholder = 'Enter your secret message to embed...';
        generatePayloadBtn.disabled = false;
        activateTab('analyze');
        log(`Loaded ${file.name} (${img.naturalWidth}x${img.naturalHeight})`);
      };
      img.onerror = () => log('Failed to decode image data.', 'err');
      img.src = ev.target.result;
    };
    reader.onerror = () => log('Failed to read file from disk.', 'err');
    reader.readAsDataURL(file);
  }

  function loadIntoCanvas(img) {
    const t0 = performance.now();
    currentCanvas = document.createElement('canvas');
    currentCanvas.width = img.naturalWidth;
    currentCanvas.height = img.naturalHeight;
    currentCtx = currentCanvas.getContext('2d', { willReadFrequently: true });
    currentCtx.drawImage(img, 0, 0);
    currentImageData = currentCtx.getImageData(0, 0, currentCanvas.width, currentCanvas.height);
    showPerf(performance.now() - t0);
    updateBitplanePreview(currentImageData);
  }

  // ---------- EXIF / GPS analysis ----------
  function runExif(file, img) {
    if (typeof EXIF === 'undefined') {
      osintData.innerHTML = '<span class="text-red-400">EXIF library failed to load.</span>';
      return;
    }
    EXIF.getData(file, function () {
      const tags = EXIF.getAllTags(this);
      renderOsint(tags, file, img);
      renderGps(tags);
    });
  }

  function renderOsint(tags, file, img) {
    const rows = [];
    const add = (label, val) => { if (val !== undefined && val !== null && val !== '') rows.push([label, val]); };

    add('File name', file.name);
    add('File size', `${(file.size / 1024).toFixed(1)} KB`);
    add('MIME type', file.type);
    add('Dimensions', `${img.naturalWidth} x ${img.naturalHeight}`);
    add('Make', tags.Make);
    add('Model', tags.Model);
    add('Software', tags.Software);
    add('Lens model', tags.LensModel);
    add('Date taken', tags.DateTimeOriginal || tags.DateTime);
    add('Exposure time', tags.ExposureTime ? `${tags.ExposureTime}s` : undefined);
    add('F-number', tags.FNumber ? `f/${tags.FNumber}` : undefined);
    add('ISO', tags.ISOSpeedRatings);
    add('Focal length', tags.FocalLength ? `${tags.FocalLength}mm` : undefined);
    add('Orientation', tags.Orientation);

    if (!rows.length) {
      osintData.innerHTML = '<span class="text-slate-600">No EXIF metadata found in this file.</span>';
      log('No EXIF metadata present (file may be stripped or a screenshot).', 'warn');
      return;
    }
    osintData.innerHTML = rows.map(([k, v]) =>
      `<div><span class="text-slate-600">${k}:</span> <span class="text-slate-300">${v}</span></div>`
    ).join('');
    log(`Extracted ${rows.length} EXIF field(s).`);
  }

  function renderGps(tags) {
    if (!tags.GPSLatitude || !tags.GPSLongitude) {
      gpsData.textContent = 'No GPS tags present in EXIF data.';
      return;
    }
    const toDecimal = (dms, ref) => {
      const deg = dms[0] + dms[1] / 60 + dms[2] / 3600;
      return (ref === 'S' || ref === 'W') ? -deg : deg;
    };
    const lat = toDecimal(tags.GPSLatitude, tags.GPSLatitudeRef);
    const lon = toDecimal(tags.GPSLongitude, tags.GPSLongitudeRef);
    gpsData.innerHTML = `
      <div>Lat: <span class="text-emerald-300">${lat.toFixed(6)}</span>, Lon: <span class="text-emerald-300">${lon.toFixed(6)}</span></div>
      <div class="mt-1"><a class="text-blue-400 underline" href="https://www.google.com/maps?q=${lat},${lon}" target="_blank" rel="noopener">View on map</a></div>
    `;
    log(`GPS coordinates recovered: ${lat.toFixed(6)}, ${lon.toFixed(6)}`, 'warn');
  }

  // ---------- LSB steganography: shared bit helpers ----------
  // Message is stored as: [32-bit big-endian length in bytes][UTF-8 bytes of message]
  // Bits are written into the LSB of R,G,B channels only, in order, skipping alpha.

  function strToBytes(str) {
    return new TextEncoder().encode(str);
  }
  function bytesToStr(bytes) {
    return new TextDecoder('utf-8', { fatal: false }).decode(bytes);
  }

  function bytesToBits(bytes) {
    const bits = [];
    for (const byte of bytes) {
      for (let i = 7; i >= 0; i--) bits.push((byte >> i) & 1);
    }
    return bits;
  }

  function encodeLSB(imageData, message) {
    const data = imageData.data; // Uint8ClampedArray, RGBA RGBA ...
    const msgBytes = strToBytes(message);
    const lenBytes = new Uint8Array(4);
    new DataView(lenBytes.buffer).setUint32(0, msgBytes.length, false);

    const payloadBytes = new Uint8Array(4 + msgBytes.length);
    payloadBytes.set(lenBytes, 0);
    payloadBytes.set(msgBytes, 4);

    const bits = bytesToBits(payloadBytes);

    // 3 usable channels per pixel (R,G,B) — skip alpha at index%4===3
    const capacityBits = Math.floor(data.length / 4) * 3;
    if (bits.length > capacityBits) {
      throw new Error(`Message too large: needs ${bits.length} bits, image holds ${capacityBits}.`);
    }

    let bitIdx = 0;
    for (let i = 0; i < data.length && bitIdx < bits.length; i += 4) {
      for (let ch = 0; ch < 3 && bitIdx < bits.length; ch++) {
        data[i + ch] = (data[i + ch] & 0xFE) | bits[bitIdx];
        bitIdx++;
      }
    }
    return imageData;
  }

  function decodeLSB(imageData) {
    const data = imageData.data;

    // Read first 32 bits (length header) from R,G,B channels
    const readBits = (startBit, count) => {
      const bits = [];
      let bitIdx = 0;
      for (let i = 0; i < data.length && bits.length < startBit + count; i += 4) {
        for (let ch = 0; ch < 3; ch++) {
          if (bitIdx >= startBit && bits.length < startBit + count) {
            bits.push(data[i + ch] & 1);
          }
          bitIdx++;
          if (bitIdx >= startBit + count) break;
        }
      }
      return bits;
    };

    const bitsToBytes = (bits) => {
      const bytes = new Uint8Array(Math.floor(bits.length / 8));
      for (let i = 0; i < bytes.length; i++) {
        let byte = 0;
        for (let b = 0; b < 8; b++) byte = (byte << 1) | bits[i * 8 + b];
        bytes[i] = byte;
      }
      return bytes;
    };

    const lenBits = readBits(0, 32);
    const lenBytes = bitsToBytes(lenBits);
    const msgLength = new DataView(lenBytes.buffer).getUint32(0, false);

    const capacityBits = Math.floor(data.length / 4) * 3;
    if (!Number.isFinite(msgLength) || msgLength <= 0 || (32 + msgLength * 8) > capacityBits || msgLength > 200000) {
      return null; // no plausible payload
    }

    const msgBits = readBits(32, msgLength * 8);
    const msgBytes = bitsToBytes(msgBits);
    try {
      return bytesToStr(msgBytes);
    } catch {
      return null;
    }
  }

  function updateBitplanePreview(imageData) {
    const data = imageData.data;
    const bits = [];
    // last 48 bits = last 16 pixels' R channel LSBs, shown for visual effect
    for (let i = data.length - 4; bits.length < 48 && i >= 0; i -= 4) {
      bits.push(data[i] & 1, data[i + 1] & 1, data[i + 2] & 1);
    }
    bits.length = 48;
    const grouped = [];
    for (let i = 0; i < bits.length; i += 8) grouped.push(bits.slice(i, i + 8).join(''));
    bitplanePreview.textContent = grouped.join(' ');
  }

  function runStegoScan() {
    if (!currentImageData) return;
    const t0 = performance.now();
    const found = decodeLSB(currentImageData);
    showPerf(performance.now() - t0);
    if (found) {
      stegoData.textContent = `Hidden payload detected:\n"${found}"`;
      log('LSB scan found an embedded payload.', 'warn');
    } else {
      stegoData.textContent = 'No LSB-encoded payload detected in this image.';
      log('LSB scan complete — clean image.');
    }
  }

  // ---------- Inject payload ----------
  generatePayloadBtn.addEventListener('click', () => {
    if (!currentImage || !currentCanvas) {
      log('No image loaded — cannot inject payload.', 'err');
      return;
    }
    const message = payloadText.value;
    if (!message.trim()) {
      log('Payload text is empty.', 'err');
      return;
    }

    try {
      const t0 = performance.now();

      // Work on a FRESH copy of the pixel data so re-clicking doesn't
      // stack encodes on top of an already-modified buffer.
      const workCanvas = document.createElement('canvas');
      workCanvas.width = currentCanvas.width;
      workCanvas.height = currentCanvas.height;
      const workCtx = workCanvas.getContext('2d');
      workCtx.drawImage(currentImage, 0, 0);
      let imgData = workCtx.getImageData(0, 0, workCanvas.width, workCanvas.height);

      imgData = encodeLSB(imgData, message);
      workCtx.putImageData(imgData, 0, 0);

      const elapsed = performance.now() - t0;
      showPerf(elapsed);
      updateBitplanePreview(imgData);

      workCanvas.toBlob((blob) => {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${currentFileName}-encoded.png`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
        log(`Payload injected (${strToBytes(message).length} bytes) and PNG downloaded.`);
      }, 'image/png');
    } catch (err) {
      log('Injection failed: ' + err.message, 'err');
    }
  });

  log('Core structural diagnostics online... Ready for media ingestion array.', 'sys');
})();
