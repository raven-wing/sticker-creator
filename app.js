// Sticker Creator App - Auto shape detection from PNG transparency
(function() {
    'use strict';

    const MM_TO_INCH = 0.0393701;
    const CUT_MARK_LENGTH = 5; // mm
    const CUT_MARK_OFFSET = 2; // mm

    let state = {
        image: null,
        imageData: null,
        targetWidth: 50, // Target sticker width in mm
        borderWidth: 2,
        borderColor: '#ffffff',
        bleed: 3,
        showCutMarks: true,
        dpi: 300,
        bounds: null // Bounding box of non-transparent pixels
    };

    // DOM Elements
    const canvas = document.getElementById('preview-canvas');
    const ctx = canvas.getContext('2d');
    const dropZone = document.getElementById('drop-zone');
    const fileInput = document.getElementById('file-input');
    const exportBtn = document.getElementById('export-pdf');
    const resetBtn = document.getElementById('reset');
    const previewHint = document.getElementById('preview-hint');

    // Controls
    const targetWidthInput = document.getElementById('target-width');
    const borderWidthInput = document.getElementById('border-width');
    const borderWidthValue = document.getElementById('border-width-value');
    const borderColorInput = document.getElementById('border-color');
    const bleedInput = document.getElementById('bleed');
    const bleedValue = document.getElementById('bleed-value');
    const cutMarksInput = document.getElementById('cut-marks');
    const dpiSelect = document.getElementById('output-dpi');

    function init() {
        setupEventListeners();
    }

    function setupEventListeners() {
        dropZone.addEventListener('click', () => fileInput.click());
        fileInput.addEventListener('change', handleFileSelect);
        dropZone.addEventListener('dragover', handleDragOver);
        dropZone.addEventListener('dragleave', handleDragLeave);
        dropZone.addEventListener('drop', handleDrop);

        targetWidthInput.addEventListener('input', (e) => {
            state.targetWidth = parseFloat(e.target.value) || 50;
            render();
        });

        borderWidthInput.addEventListener('input', (e) => {
            state.borderWidth = parseFloat(e.target.value);
            borderWidthValue.textContent = state.borderWidth;
            render();
        });

        borderColorInput.addEventListener('input', (e) => {
            state.borderColor = e.target.value;
            render();
        });

        bleedInput.addEventListener('input', (e) => {
            state.bleed = parseFloat(e.target.value);
            bleedValue.textContent = state.bleed;
            render();
        });

        cutMarksInput.addEventListener('change', (e) => {
            state.showCutMarks = e.target.checked;
            render();
        });

        dpiSelect.addEventListener('change', (e) => {
            state.dpi = parseInt(e.target.value);
        });

        exportBtn.addEventListener('click', exportPDF);
        resetBtn.addEventListener('click', reset);
    }

    function handleDragOver(e) {
        e.preventDefault();
        dropZone.classList.add('drag-over');
    }

    function handleDragLeave(e) {
        e.preventDefault();
        dropZone.classList.remove('drag-over');
    }

    function handleDrop(e) {
        e.preventDefault();
        dropZone.classList.remove('drag-over');
        if (e.dataTransfer.files.length > 0) {
            loadImage(e.dataTransfer.files[0]);
        }
    }

    function handleFileSelect(e) {
        if (e.target.files.length > 0) {
            loadImage(e.target.files[0]);
        }
    }

    function loadImage(file) {
        if (!file.type.startsWith('image/')) {
            alert('Please select an image file');
            return;
        }

        const reader = new FileReader();
        reader.onload = (e) => {
            const img = new Image();
            img.onload = () => {
                state.image = img;
                analyzeImage();
                dropZone.classList.add('hidden');
                canvas.classList.add('visible');
                exportBtn.disabled = false;
                render();
            };
            img.src = e.target.result;
        };
        reader.readAsDataURL(file);
    }

    function analyzeImage() {
        // Get image data to analyze transparency
        const tempCanvas = document.createElement('canvas');
        const tempCtx = tempCanvas.getContext('2d');
        tempCanvas.width = state.image.width;
        tempCanvas.height = state.image.height;
        tempCtx.drawImage(state.image, 0, 0);

        state.imageData = tempCtx.getImageData(0, 0, tempCanvas.width, tempCanvas.height);
        const data = state.imageData.data;

        // Find bounds of non-transparent pixels
        let minX = tempCanvas.width, minY = tempCanvas.height, maxX = 0, maxY = 0;
        let hasContent = false;

        for (let y = 0; y < tempCanvas.height; y++) {
            for (let x = 0; x < tempCanvas.width; x++) {
                const alpha = data[(y * tempCanvas.width + x) * 4 + 3];
                if (alpha > 10) {
                    hasContent = true;
                    minX = Math.min(minX, x);
                    minY = Math.min(minY, y);
                    maxX = Math.max(maxX, x);
                    maxY = Math.max(maxY, y);
                }
            }
        }

        if (hasContent) {
            state.bounds = { minX, minY, maxX, maxY };
        } else {
            state.bounds = { minX: 0, minY: 0, maxX: tempCanvas.width, maxY: tempCanvas.height };
        }
    }

    function mmToPixels(mm, dpi) {
        return mm * MM_TO_INCH * dpi;
    }

    function pixelsToMm(px, dpi) {
        return px / MM_TO_INCH / dpi;
    }

    function render() {
        if (!state.image || !state.imageData) return;

        // Calculate actual sticker dimensions based on target width
        const imgWidthPx = state.bounds.maxX - state.bounds.minX;
        const imgHeightPx = state.bounds.maxY - state.bounds.minY;
        const aspectRatio = imgHeightPx / imgWidthPx;

        // Target dimensions in mm (image area, without border)
        const targetImgWidthMm = state.targetWidth;
        const targetImgHeightMm = targetImgWidthMm * aspectRatio;

        // Final sticker size including border
        const stickerWidthMm = targetImgWidthMm + state.borderWidth * 2;
        const stickerHeightMm = targetImgHeightMm + state.borderWidth * 2;

        // For preview, use a reasonable DPI to fit screen
        const previewDpi = 4; // 4 pixels per mm for preview
        const borderPx = state.borderWidth * previewDpi;
        const bleedPx = state.bleed * previewDpi;
        const cutMarkLengthPx = CUT_MARK_LENGTH * previewDpi;
        const cutMarkOffsetPx = CUT_MARK_OFFSET * previewDpi;

        // Scaled image dimensions for preview
        const scaledWidth = targetImgWidthMm * previewDpi;
        const scaledHeight = targetImgHeightMm * previewDpi;

        // Scale factor from original pixels to preview pixels
        const scale = scaledWidth / imgWidthPx;

        // Content area = image + border
        const contentWidth = scaledWidth + borderPx * 2;
        const contentHeight = scaledHeight + borderPx * 2;

        // Total canvas = content + bleed + cut mark space
        const cutMarkSpace = state.showCutMarks ? cutMarkOffsetPx + cutMarkLengthPx + 3 : 0;
        const totalWidth = contentWidth + bleedPx * 2 + cutMarkSpace * 2;
        const totalHeight = contentHeight + bleedPx * 2 + cutMarkSpace * 2;

        canvas.width = totalWidth;
        canvas.height = totalHeight;

        // Checkered background to show transparency/white borders
        const checkSize = 10;
        for (let y = 0; y < totalHeight; y += checkSize) {
            for (let x = 0; x < totalWidth; x += checkSize) {
                ctx.fillStyle = ((x + y) / checkSize) % 2 === 0 ? '#e0e0e0' : '#cccccc';
                ctx.fillRect(x, y, checkSize, checkSize);
            }
        }

        const contentX = cutMarkSpace + bleedPx;
        const contentY = cutMarkSpace + bleedPx;

        // Draw the sticker with border following the shape
        const result = drawSticker(ctx, contentX, contentY, scaledWidth, scaledHeight, borderPx, scale);

        // Draw cut line indicator (dashed red line showing where to cut)
        // Uses the same contour that defined the border, so they match exactly
        drawCutLine(ctx, result, contentX, contentY);

        // Draw cut marks at corners
        if (state.showCutMarks) {
            drawCutMarks(ctx, contentX, contentY, contentWidth, contentHeight, cutMarkLengthPx, cutMarkOffsetPx);
        }

        // Update hint with dimensions
        previewHint.textContent = `Sticker size: ${stickerWidthMm.toFixed(1)} × ${stickerHeightMm.toFixed(1)} mm`;
    }

    function drawSticker(ctx, x, y, width, height, border, scale) {
        const data = state.imageData.data;
        const imgW = state.image.width;
        const imgH = state.image.height;
        const bounds = state.bounds;

        const canvasW = Math.ceil(width + border * 2);
        const canvasH = Math.ceil(height + border * 2);

        // Create binary mask of expanded shape (original + border)
        const mask = new Uint8Array(canvasW * canvasH);
        const borderRadius = border / scale;

        for (let py = 0; py < canvasH; py++) {
            for (let px = 0; px < canvasW; px++) {
                const srcX = bounds.minX + (px - border) / scale;
                const srcY = bounds.minY + (py - border) / scale;

                let hasContent = false;
                const step = Math.max(1, borderRadius / 8);

                for (let dy = -borderRadius; dy <= borderRadius && !hasContent; dy += step) {
                    for (let dx = -borderRadius; dx <= borderRadius && !hasContent; dx += step) {
                        if (dx * dx + dy * dy <= borderRadius * borderRadius) {
                            const checkX = Math.floor(srcX + dx);
                            const checkY = Math.floor(srcY + dy);
                            if (checkX >= 0 && checkX < imgW && checkY >= 0 && checkY < imgH) {
                                const idx = (checkY * imgW + checkX) * 4;
                                if (data[idx + 3] > 10) {
                                    hasContent = true;
                                }
                            }
                        }
                    }
                }

                mask[py * canvasW + px] = hasContent ? 1 : 0;
            }
        }

        // Create sticker canvas
        const stickerCanvas = document.createElement('canvas');
        const stickerCtx = stickerCanvas.getContext('2d');
        stickerCanvas.width = canvasW;
        stickerCanvas.height = canvasH;

        // Parse border color
        const borderR = parseInt(state.borderColor.slice(1, 3), 16);
        const borderG = parseInt(state.borderColor.slice(3, 5), 16);
        const borderB = parseInt(state.borderColor.slice(5, 7), 16);

        // Draw sticker pixel by pixel using the mask
        const outputData = stickerCtx.createImageData(canvasW, canvasH);
        const out = outputData.data;

        for (let py = 0; py < canvasH; py++) {
            for (let px = 0; px < canvasW; px++) {
                const maskVal = mask[py * canvasW + px];
                if (maskVal === 0) continue;

                const srcX = bounds.minX + (px - border) / scale;
                const srcY = bounds.minY + (py - border) / scale;

                const outIdx = (py * canvasW + px) * 4;
                let isOriginal = false;

                if (srcX >= 0 && srcX < imgW && srcY >= 0 && srcY < imgH) {
                    const ix = Math.floor(srcX);
                    const iy = Math.floor(srcY);
                    const idx = (iy * imgW + ix) * 4;
                    if (data[idx + 3] > 10) {
                        isOriginal = true;
                        out[outIdx] = data[idx];
                        out[outIdx + 1] = data[idx + 1];
                        out[outIdx + 2] = data[idx + 2];
                        out[outIdx + 3] = data[idx + 3];
                    }
                }

                if (!isOriginal) {
                    out[outIdx] = borderR;
                    out[outIdx + 1] = borderG;
                    out[outIdx + 2] = borderB;
                    out[outIdx + 3] = 255;
                }
            }
        }

        stickerCtx.putImageData(outputData, 0, 0);
        ctx.drawImage(stickerCanvas, x, y);

        // Return mask for cut line drawing
        return { canvas: stickerCanvas, mask: mask, w: canvasW, h: canvasH };
    }

    function drawCutLine(ctx, result, x, y) {
        const { canvas: stickerCanvas } = result;
        const w = stickerCanvas.width;
        const h = stickerCanvas.height;

        // Get sticker image data
        const stickerCtx = stickerCanvas.getContext('2d');
        const imgData = stickerCtx.getImageData(0, 0, w, h);
        const data = imgData.data;

        // Find edge pixels that are JUST OUTSIDE the sticker
        // (transparent pixels that have at least one opaque neighbor)
        const outlineCanvas = document.createElement('canvas');
        outlineCanvas.width = w;
        outlineCanvas.height = h;
        const outlineCtx = outlineCanvas.getContext('2d');
        const outlineData = outlineCtx.createImageData(w, h);
        const out = outlineData.data;

        for (let py = 0; py < h; py++) {
            for (let px = 0; px < w; px++) {
                const idx = (py * w + px) * 4;
                const alpha = data[idx + 3];

                // Only process transparent pixels
                if (alpha <= 10) {
                    // Check if any orthogonal neighbor is opaque (part of sticker)
                    let hasOpaqueNeighbor = false;

                    // Check 4 orthogonal neighbors
                    if (px > 0 && data[(py * w + px - 1) * 4 + 3] > 10) hasOpaqueNeighbor = true;
                    if (px < w - 1 && data[(py * w + px + 1) * 4 + 3] > 10) hasOpaqueNeighbor = true;
                    if (py > 0 && data[((py - 1) * w + px) * 4 + 3] > 10) hasOpaqueNeighbor = true;
                    if (py < h - 1 && data[((py + 1) * w + px) * 4 + 3] > 10) hasOpaqueNeighbor = true;

                    if (hasOpaqueNeighbor) {
                        out[idx] = 255;
                        out[idx + 1] = 107;
                        out[idx + 2] = 107;
                        out[idx + 3] = 255;
                    }
                }
            }
        }

        outlineCtx.putImageData(outlineData, 0, 0);

        // Draw the solid outline (no dashing for pixel-perfect alignment)
        ctx.drawImage(outlineCanvas, x, y);
    }

    // Douglas-Peucker path simplification algorithm
    function simplifyPath(points, tolerance) {
        if (points.length <= 2) return points;

        let maxDist = 0;
        let maxIndex = 0;
        const first = points[0];
        const last = points[points.length - 1];

        for (let i = 1; i < points.length - 1; i++) {
            const dist = pointToLineDistance(points[i], first, last);
            if (dist > maxDist) {
                maxDist = dist;
                maxIndex = i;
            }
        }

        if (maxDist > tolerance) {
            const left = simplifyPath(points.slice(0, maxIndex + 1), tolerance);
            const right = simplifyPath(points.slice(maxIndex), tolerance);
            return left.slice(0, -1).concat(right);
        }

        return [first, last];
    }

    function pointToLineDistance(point, lineStart, lineEnd) {
        const dx = lineEnd[0] - lineStart[0];
        const dy = lineEnd[1] - lineStart[1];
        const lenSq = dx * dx + dy * dy;

        if (lenSq === 0) {
            return Math.sqrt((point[0] - lineStart[0]) ** 2 + (point[1] - lineStart[1]) ** 2);
        }

        const t = Math.max(0, Math.min(1, ((point[0] - lineStart[0]) * dx + (point[1] - lineStart[1]) * dy) / lenSq));
        const projX = lineStart[0] + t * dx;
        const projY = lineStart[1] + t * dy;

        return Math.sqrt((point[0] - projX) ** 2 + (point[1] - projY) ** 2);
    }

    function drawCutMarks(ctx, x, y, width, height, markLength, offset) {
        ctx.strokeStyle = '#000000';
        ctx.lineWidth = 0.5;

        // Top-left
        ctx.beginPath();
        ctx.moveTo(x - offset - markLength, y);
        ctx.lineTo(x - offset, y);
        ctx.moveTo(x, y - offset - markLength);
        ctx.lineTo(x, y - offset);
        ctx.stroke();

        // Top-right
        ctx.beginPath();
        ctx.moveTo(x + width + offset, y);
        ctx.lineTo(x + width + offset + markLength, y);
        ctx.moveTo(x + width, y - offset - markLength);
        ctx.lineTo(x + width, y - offset);
        ctx.stroke();

        // Bottom-left
        ctx.beginPath();
        ctx.moveTo(x - offset - markLength, y + height);
        ctx.lineTo(x - offset, y + height);
        ctx.moveTo(x, y + height + offset);
        ctx.lineTo(x, y + height + offset + markLength);
        ctx.stroke();

        // Bottom-right
        ctx.beginPath();
        ctx.moveTo(x + width + offset, y + height);
        ctx.lineTo(x + width + offset + markLength, y + height);
        ctx.moveTo(x + width, y + height + offset);
        ctx.lineTo(x + width, y + height + offset + markLength);
        ctx.stroke();
    }

    function exportPDF() {
        if (!state.image || !state.imageData) return;

        const { jsPDF } = window.jspdf;
        const dpi = state.dpi;
        const borderMm = state.borderWidth;
        const bleedMm = state.bleed;

        // Calculate dimensions based on target width
        const imgWidthPx = state.bounds.maxX - state.bounds.minX;
        const imgHeightPx = state.bounds.maxY - state.bounds.minY;
        const aspectRatio = imgHeightPx / imgWidthPx;

        const imgWidthMm = state.targetWidth;
        const imgHeightMm = imgWidthMm * aspectRatio;

        const stickerWidthMm = imgWidthMm + borderMm * 2;
        const stickerHeightMm = imgHeightMm + borderMm * 2;

        const cutMarkSpaceMm = state.showCutMarks ? CUT_MARK_LENGTH + CUT_MARK_OFFSET + 2 : 0;
        const pageWidthMm = stickerWidthMm + bleedMm * 2 + cutMarkSpaceMm * 2;
        const pageHeightMm = stickerHeightMm + bleedMm * 2 + cutMarkSpaceMm * 2;

        const pdf = new jsPDF({
            orientation: pageWidthMm > pageHeightMm ? 'landscape' : 'portrait',
            unit: 'mm',
            format: [pageWidthMm, pageHeightMm]
        });

        const contentX = cutMarkSpaceMm + bleedMm;
        const contentY = cutMarkSpaceMm + bleedMm;

        // Create high-res sticker canvas
        const pxWidth = mmToPixels(stickerWidthMm, dpi);
        const pxHeight = mmToPixels(stickerHeightMm, dpi);
        const borderPx = mmToPixels(borderMm, dpi);
        const scale = (pxWidth - borderPx * 2) / imgWidthPx;

        const exportCanvas = document.createElement('canvas');
        const exportCtx = exportCanvas.getContext('2d');
        exportCanvas.width = pxWidth;
        exportCanvas.height = pxHeight;

        // Render at export resolution
        drawStickerHighRes(exportCtx, pxWidth, pxHeight, borderPx, scale);

        // Add to PDF
        pdf.addImage(exportCanvas.toDataURL('image/png'), 'PNG', contentX, contentY, stickerWidthMm, stickerHeightMm);

        // Draw cut marks
        if (state.showCutMarks) {
            pdf.setDrawColor(0, 0, 0);
            pdf.setLineWidth(0.1);

            const markLen = CUT_MARK_LENGTH;
            const offset = CUT_MARK_OFFSET;

            pdf.line(contentX - offset - markLen, contentY, contentX - offset, contentY);
            pdf.line(contentX, contentY - offset - markLen, contentX, contentY - offset);

            pdf.line(contentX + stickerWidthMm + offset, contentY, contentX + stickerWidthMm + offset + markLen, contentY);
            pdf.line(contentX + stickerWidthMm, contentY - offset - markLen, contentX + stickerWidthMm, contentY - offset);

            pdf.line(contentX - offset - markLen, contentY + stickerHeightMm, contentX - offset, contentY + stickerHeightMm);
            pdf.line(contentX, contentY + stickerHeightMm + offset, contentX, contentY + stickerHeightMm + offset + markLen);

            pdf.line(contentX + stickerWidthMm + offset, contentY + stickerHeightMm, contentX + stickerWidthMm + offset + markLen, contentY + stickerHeightMm);
            pdf.line(contentX + stickerWidthMm, contentY + stickerHeightMm + offset, contentX + stickerWidthMm, contentY + stickerHeightMm + offset + markLen);
        }

        pdf.save('sticker.pdf');
    }

    function drawStickerHighRes(ctx, width, height, border, scale) {
        const data = state.imageData.data;
        const imgW = state.image.width;
        const imgH = state.image.height;
        const bounds = state.bounds;

        const borderR = parseInt(state.borderColor.slice(1, 3), 16);
        const borderG = parseInt(state.borderColor.slice(3, 5), 16);
        const borderB = parseInt(state.borderColor.slice(5, 7), 16);

        const outputData = ctx.createImageData(width, height);
        const out = outputData.data;
        const borderRadius = border / scale;

        for (let py = 0; py < height; py++) {
            for (let px = 0; px < width; px++) {
                const srcX = bounds.minX + (px - border) / scale;
                const srcY = bounds.minY + (py - border) / scale;

                let hasContent = false;
                let isOriginalContent = false;

                if (srcX >= 0 && srcX < imgW && srcY >= 0 && srcY < imgH) {
                    const idx = (Math.floor(srcY) * imgW + Math.floor(srcX)) * 4;
                    if (data[idx + 3] > 10) {
                        isOriginalContent = true;
                        hasContent = true;
                    }
                }

                if (!hasContent) {
                    const step = Math.max(1, borderRadius / 8);
                    for (let dy = -borderRadius; dy <= borderRadius && !hasContent; dy += step) {
                        for (let dx = -borderRadius; dx <= borderRadius && !hasContent; dx += step) {
                            if (dx * dx + dy * dy <= borderRadius * borderRadius) {
                                const checkX = Math.floor(srcX + dx);
                                const checkY = Math.floor(srcY + dy);
                                if (checkX >= 0 && checkX < imgW && checkY >= 0 && checkY < imgH) {
                                    const idx = (checkY * imgW + checkX) * 4;
                                    if (data[idx + 3] > 10) {
                                        hasContent = true;
                                    }
                                }
                            }
                        }
                    }
                }

                const outIdx = (py * width + px) * 4;

                if (isOriginalContent) {
                    const ix = Math.floor(srcX);
                    const iy = Math.floor(srcY);
                    const idx = (iy * imgW + ix) * 4;
                    out[outIdx] = data[idx];
                    out[outIdx + 1] = data[idx + 1];
                    out[outIdx + 2] = data[idx + 2];
                    out[outIdx + 3] = data[idx + 3];
                } else if (hasContent) {
                    out[outIdx] = borderR;
                    out[outIdx + 1] = borderG;
                    out[outIdx + 2] = borderB;
                    out[outIdx + 3] = 255;
                } else {
                    out[outIdx + 3] = 0;
                }
            }
        }

        ctx.putImageData(outputData, 0, 0);
    }

    function reset() {
        state.image = null;
        state.imageData = null;
        state.bounds = null;

        canvas.classList.remove('visible');
        dropZone.classList.remove('hidden');
        exportBtn.disabled = true;
        fileInput.value = '';
        previewHint.textContent = '';

        targetWidthInput.value = 50;
        state.targetWidth = 50;

        borderWidthInput.value = 2;
        borderWidthValue.textContent = '2';
        state.borderWidth = 2;

        borderColorInput.value = '#ffffff';
        state.borderColor = '#ffffff';

        bleedInput.value = 3;
        bleedValue.textContent = '3';
        state.bleed = 3;

        cutMarksInput.checked = true;
        state.showCutMarks = true;

        dpiSelect.value = '300';
        state.dpi = 300;

        ctx.clearRect(0, 0, canvas.width, canvas.height);
    }

    init();
})();
