// Motor de leitura óptica do HTML IAISIM fornecido pelo usuário.
// V5: leitura apenas dos blocos e linhas imprimíveis (até 100).
  // src/template.ts
  var TEMPLATE = {
    width: 1000,
    height: 1347.6,
    bigSide: 34.2,
    smallSide: 21.9,
    bubbleR: 13.65,
    big: [[0, 0], [1000, 0], [1000, 1347.6], [0, 1347.6], [0, 675.1], [1000, 675.1]],
    small: [[560.9, 96.1], [774.3, 97.3], [346.8, 510.6], [560.9, 510.6], [774.3, 510.6], [347.9, 923.9], [560.9, 923.9], [774.3, 923.1], [348.7, 1336.4], [560.9, 1339.1], [771.2, 1346.8]],
    stair: [-20, 931.6, 36.1, 1066.1],
    id: [[[170.7, 142.3], [170.7, 177.2], [170.7, 212.6], [170.7, 249.5], [170.7, 284.9], [170.7, 321.8], [170.7, 357.9], [170.7, 393.3], [170.7, 430.2], [170.7, 466.4]], [[202.2, 142.3], [202.2, 177.2], [202.2, 212.6], [202.2, 249.5], [202.2, 284.9], [202.2, 321.8], [202.2, 357.9], [202.2, 393.3], [202.2, 430.2], [202.2, 466.4]], [[234.1, 142.3], [234.1, 177.2], [234.1, 212.6], [234.1, 249.5], [234.1, 284.9], [234.1, 321.8], [234.1, 357.9], [234.1, 393.3], [234.1, 430.2], [234.1, 466.4]], [[266.8, 142.3], [266.8, 177.2], [266.8, 212.6], [266.8, 249.5], [266.8, 284.9], [266.8, 321.8], [266.8, 357.9], [266.8, 393.3], [266.8, 430.2], [266.8, 466.4]], [[298, 142.3], [298, 177.2], [298, 212.6], [298, 249.5], [298, 284.9], [298, 321.8], [298, 357.9], [298, 393.3], [298, 430.2], [298, 466.4]], [[329.9, 142.3], [329.9, 177.2], [329.9, 212.6], [329.9, 249.5], [329.9, 284.9], [329.9, 321.8], [329.9, 357.9], [329.9, 393.3], [329.9, 430.2], [329.9, 466.4]], [[361.8, 142.3], [361.8, 177.2], [361.8, 212.6], [361.8, 249.5], [361.8, 284.9], [361.8, 321.8], [361.8, 357.9], [361.8, 393.3], [361.8, 430.2], [361.8, 466.4]], [[393.7, 142.3], [393.7, 177.2], [393.7, 212.6], [393.7, 249.5], [393.7, 284.9], [393.7, 321.8], [393.7, 357.9], [393.7, 393.3], [393.7, 430.2], [393.7, 466.4]], [[425.2, 142.3], [425.2, 177.2], [425.2, 212.6], [425.2, 249.5], [425.2, 284.9], [425.2, 321.8], [425.2, 357.9], [425.2, 393.3], [425.2, 430.2], [425.2, 466.4]]],
    key: [[497.5, 140.3], [497.5, 176.5], [497.5, 212.6], [497.5, 248.8], [497.5, 284.9]],
    q: [[[172.2, 541.7], [206.1, 541.7], [239.9, 541.7], [274.5, 541.7], [309.1, 541.7]], [[172.2, 580.2], [206.1, 580.2], [239.9, 580.2], [274.5, 580.2], [309.1, 580.2]], [[172.2, 619], [206.1, 619], [239.9, 619], [274.5, 619], [309.1, 619]], [[172.2, 658.6], [206.1, 658.6], [239.9, 658.6], [274.5, 658.6], [309.1, 658.6]], [[172.2, 697.4], [206.1, 697.4], [239.9, 697.4], [274.5, 697.4], [309.1, 697.4]], [[172.2, 736.3], [206.1, 736.3], [239.9, 736.3], [274.5, 736.3], [309.1, 736.3]], [[172.2, 775.1], [206.1, 775.1], [239.9, 775.1], [274.5, 775.1], [309.1, 775.1]], [[172.2, 813.9], [206.1, 813.9], [239.9, 813.9], [274.5, 813.9], [309.1, 813.9]], [[172.2, 853.5], [206.1, 853.5], [239.9, 853.5], [274.5, 853.5], [309.1, 853.5]], [[172.2, 892.3], [206.1, 892.3], [239.9, 892.3], [274.5, 892.3], [309.1, 892.3]], [[172.2, 953.1], [206.1, 953.1], [239.9, 953.1], [274.5, 953.1], [309.1, 953.1]], [[172.2, 992.7], [206.1, 992.7], [239.9, 992.7], [274.5, 992.7], [309.1, 992.7]], [[172.2, 1031.5], [206.1, 1031.5], [239.9, 1031.5], [274.5, 1031.5], [309.1, 1031.5]], [[172.2, 1071.1], [206.1, 1071.1], [239.9, 1071.5], [274.5, 1071.5], [309.1, 1071.5]], [[172.2, 1110], [206.1, 1110], [239.9, 1110], [274.5, 1110], [309.1, 1110]], [[172.2, 1148.8], [206.1, 1148.8], [239.9, 1148.8], [274.5, 1148.8], [309.1, 1148.8]], [[172.2, 1188.4], [206.1, 1188.4], [239.9, 1188.4], [274.5, 1188.4], [309.1, 1188.4]], [[172.2, 1227.2], [206.1, 1227.2], [239.9, 1227.2], [274.5, 1227.2], [309.1, 1227.2]], [[172.2, 1266.8], [206.1, 1266.8], [239.9, 1266.8], [274.5, 1266.8], [309.1, 1266.8]], [[172.2, 1305.7], [206.1, 1305.7], [239.9, 1305.7], [274.5, 1305.7], [309.1, 1305.7]], [[386.4, 541.7], [421, 541.7], [454.4, 541.7], [489, 541.7], [522.9, 541.7]], [[386.4, 580.2], [421, 580.2], [454.4, 580.2], [489, 580.2], [522.9, 580.2]], [[386.4, 619], [421, 619], [454.4, 619], [489, 619], [522.9, 619]], [[386.4, 658.6], [421, 658.6], [454.4, 658.6], [489, 658.6], [522.9, 658.6]], [[386.4, 697.4], [421, 697.4], [454.4, 697.4], [489, 697.4], [522.9, 697.4]], [[386.4, 736.3], [421, 736.3], [454.4, 736.3], [489, 736.3], [522.9, 736.3]], [[386.4, 775.1], [421, 775.1], [454.4, 775.1], [489, 775.1], [522.9, 775.1]], [[386.4, 813.9], [421, 813.9], [454.4, 813.9], [489, 813.9], [522.9, 813.9]], [[386.4, 853.5], [421, 853.5], [454.4, 853.5], [489, 853.5], [522.9, 853.5]], [[386.4, 892.3], [421, 892.3], [454.4, 892.3], [489, 892.3], [522.9, 892.3]], [[386.4, 953.1], [421, 953.1], [454.4, 953.1], [489, 953.1], [522.9, 953.1]], [[386.4, 992.7], [421, 992.7], [454.4, 992.7], [489, 992.7], [522.9, 992.7]], [[386.4, 1031.5], [421, 1031.5], [454.4, 1031.5], [489, 1031.5], [522.9, 1031.5]], [[386.4, 1071.5], [421, 1071.5], [454.4, 1071.5], [489, 1071.5], [522.9, 1071.1]], [[386.4, 1110], [421, 1110], [454.4, 1110], [489, 1110], [522.9, 1110]], [[386.4, 1148.8], [421, 1148.8], [454.4, 1148.8], [489, 1148.8], [522.9, 1148.8]], [[386.4, 1188.4], [421, 1188.4], [454.4, 1188.4], [489, 1188.4], [522.9, 1188.4]], [[386.4, 1227.2], [421, 1227.2], [454.4, 1227.2], [489, 1227.2], [522.9, 1227.2]], [[386.4, 1266.8], [421, 1266.8], [454.4, 1266.8], [489, 1266.8], [522.9, 1266.8]], [[386.4, 1305.7], [421, 1305.7], [454.4, 1305.7], [489, 1305.7], [522.9, 1305.7]], [[599.8, 128], [633.2, 128], [667.8, 128], [701.3, 128], [735.9, 128]], [[599.8, 166.9], [633.2, 166.9], [667.8, 166.9], [701.3, 166.9], [735.9, 166.9]], [[599.8, 205.7], [633.2, 205.7], [667.8, 205.7], [701.3, 205.7], [735.9, 205.7]], [[599.8, 245.3], [633.2, 245.3], [667.8, 245.3], [701.3, 245.3], [735.9, 245.3]], [[599.8, 284.1], [633.2, 284.1], [667.8, 284.1], [701.3, 284.1], [735.9, 284.1]], [[599.8, 323], [633.2, 323], [667.8, 323], [701.3, 323], [735.9, 323]], [[599.8, 361.8], [633.2, 361.8], [667.8, 361.8], [701.3, 361.8], [735.9, 361.8]], [[599.8, 400.2], [633.2, 400.2], [667.8, 400.2], [701.3, 400.2], [735.9, 400.2]], [[599.8, 440.2], [633.2, 440.2], [667.8, 440.2], [701.3, 440.2], [735.9, 440.2]], [[599.8, 478.7], [633.2, 478.7], [667.8, 478.7], [701.3, 478.7], [735.9, 478.7]], [[599.8, 540.6], [633.2, 540.6], [667.8, 540.6], [701.3, 540.6], [735.9, 540.6]], [[599.8, 580.2], [633.2, 580.2], [667.8, 580.2], [701.3, 580.2], [735.9, 580.2]], [[599.8, 619], [633.2, 619], [667.8, 619], [701.3, 619], [735.9, 619]], [[599.8, 658.6], [633.2, 658.6], [667.8, 658.6], [701.3, 658.6], [735.9, 658.6]], [[599.8, 696.7], [633.2, 696.7], [667.8, 696.7], [701.3, 696.7], [735.9, 696.7]], [[599.8, 735.5], [633.2, 735.5], [667.8, 735.5], [701.3, 735.5], [735.9, 735.5]], [[599.8, 775.1], [633.2, 775.1], [667.8, 775.1], [701.3, 775.1], [735.9, 775.1]], [[599.8, 813.9], [633.2, 813.9], [667.8, 813.9], [701.3, 813.9], [735.9, 813.9]], [[599.8, 853.5], [633.2, 853.5], [667.8, 853.5], [701.3, 853.5], [735.9, 853.5]], [[599.8, 892.3], [633.2, 892.3], [667.8, 892.3], [701.3, 892.3], [735.9, 892.3]], [[599.8, 953.1], [633.2, 953.1], [667.8, 953.1], [701.3, 953.1], [735.9, 953.1]], [[599.8, 992.7], [633.2, 992.7], [667.8, 992.7], [701.3, 992.7], [735.9, 992.7]], [[599.8, 1031.5], [633.2, 1031.5], [667.8, 1031.5], [701.3, 1031.5], [735.9, 1031.5]], [[599.8, 1071.5], [633.2, 1071.5], [667.8, 1071.5], [701.3, 1071.5], [735.9, 1071.5]], [[599.8, 1110], [633.2, 1110], [667.8, 1110], [701.3, 1110], [735.9, 1110]], [[599.8, 1148.8], [633.2, 1148.8], [667.8, 1148.8], [701.3, 1148.8], [735.9, 1148.8]], [[599.8, 1188.4], [633.2, 1188.4], [667.8, 1188.4], [701.3, 1188.4], [735.9, 1188.4]], [[599.8, 1227.2], [633.2, 1227.2], [667.8, 1227.2], [701.3, 1227.2], [735.9, 1227.2]], [[599.8, 1266.8], [633.2, 1266.8], [667.8, 1266.8], [701.3, 1266.8], [735.9, 1266.8]], [[599.8, 1305.7], [633.2, 1305.7], [667.8, 1305.7], [701.3, 1305.7], [735.9, 1305.7]], [[812.8, 128], [846.6, 128], [880, 128], [914.6, 128], [948.1, 128]], [[812.8, 166.9], [846.6, 166.9], [880, 166.9], [914.6, 166.9], [948.1, 166.9]], [[812.8, 205.7], [846.6, 205.7], [880, 205.7], [914.6, 205.7], [948.1, 205.7]], [[812.8, 245.3], [846.6, 245.3], [880, 245.3], [914.6, 245.3], [948.1, 245.3]], [[812.8, 284.1], [846.6, 284.1], [880, 284.1], [914.6, 284.1], [948.1, 284.1]], [[812.8, 323], [846.6, 323], [880, 323], [914.6, 323], [948.1, 323]], [[812.8, 361.8], [846.6, 361.8], [880, 361.8], [914.6, 361.8], [948.1, 361.8]], [[812.8, 400.2], [846.6, 400.2], [880, 400.2], [914.6, 400.2], [948.1, 400.2]], [[812.8, 440.2], [846.6, 440.2], [880, 440.2], [914.6, 440.2], [948.1, 440.2]], [[812.8, 478.7], [846.6, 478.7], [880, 478.7], [914.6, 478.7], [948.1, 478.7]], [[812.8, 540.6], [846.6, 540.6], [880, 540.6], [914.6, 540.6], [948.1, 540.6]], [[812.8, 580.2], [846.6, 580.2], [880, 580.2], [914.6, 580.2], [948.1, 580.2]], [[812.8, 619], [846.6, 619], [880, 619], [914.6, 619], [948.1, 619]], [[812.8, 658.6], [846.6, 658.6], [880, 658.6], [914.6, 658.6], [948.1, 658.6]], [[812.8, 696.7], [846.6, 696.7], [880, 696.7], [914.6, 696.7], [948.1, 696.7]], [[812.8, 735.5], [846.6, 735.5], [880, 735.5], [914.6, 735.5], [948.1, 735.5]], [[812.8, 775.1], [846.6, 775.1], [880, 775.1], [914.6, 775.1], [948.1, 775.1]], [[812.8, 813.9], [846.6, 813.9], [880, 813.9], [914.6, 813.9], [948.1, 813.9]], [[812.8, 853.5], [846.6, 853.5], [880, 853.5], [914.6, 853.5], [948.1, 853.5]], [[812.8, 892.3], [846.6, 892.3], [880, 892.3], [914.6, 892.3], [948.1, 892.3]], [[812.8, 953.1], [846.6, 953.1], [880, 953.1], [914.6, 953.1], [948.1, 953.1]], [[812.8, 992.7], [846.6, 992.7], [880, 992.7], [914.6, 992.7], [948.1, 992.7]], [[812.8, 1031.5], [846.6, 1031.5], [880, 1031.5], [914.6, 1031.5], [948.1, 1031.5]], [[812.8, 1071.1], [846.6, 1071.5], [880, 1071.5], [914.6, 1071.5], [948.1, 1071.5]], [[812.8, 1110], [846.6, 1110], [880, 1110], [914.6, 1110], [948.1, 1110]], [[812.8, 1148.8], [846.6, 1148.8], [880, 1148.8], [914.6, 1148.8], [948.1, 1148.8]], [[812.8, 1188.4], [846.6, 1188.4], [880, 1188.4], [914.6, 1188.4], [948.1, 1188.4]], [[812.8, 1227.2], [846.6, 1227.2], [880, 1227.2], [914.6, 1227.2], [948.1, 1227.2]], [[812.8, 1266.8], [846.6, 1266.8], [880, 1266.8], [914.6, 1266.8], [948.1, 1266.8]], [[812.8, 1305.7], [846.6, 1305.7], [880, 1305.7], [914.6, 1305.7], [948.1, 1305.7]]]
  };

  // src/engine.ts
  var STRONG = 0.5;
  var WEAK = 0.24;
  function toGray(rgba, width, height) {
    const n = width * height;
    const data = new Uint8Array(n);
    for (let i = 0, j = 0;i < n; i++, j += 4) {
      const r = rgba[j], g = rgba[j + 1], b = rgba[j + 2];
      data[i] = r < g ? r < b ? r : b : g < b ? g : b;
    }
    return { data, width, height };
  }
  function binarize(img) {
    const { data, width: w, height: h } = img;
    const W1 = w + 1;
    const integral = new Uint32Array(W1 * (h + 1));
    for (let y = 0;y < h; y++) {
      let row = 0;
      const o = (y + 1) * W1, p = y * W1, d = y * w;
      for (let x = 0;x < w; x++) {
        row += data[d + x];
        integral[o + x + 1] = integral[p + x + 1] + row;
      }
    }
    const half = Math.max(10, Math.round(Math.max(w, h) / 16));
    const out = new Uint8Array(w * h);
    for (let y = 0;y < h; y++) {
      const y0 = y - half < 0 ? 0 : y - half;
      const y1 = y + half + 1 > h ? h : y + half + 1;
      for (let x = 0;x < w; x++) {
        const x0 = x - half < 0 ? 0 : x - half;
        const x1 = x + half + 1 > w ? w : x + half + 1;
        const sum = integral[y1 * W1 + x1] - integral[y0 * W1 + x1] - integral[y1 * W1 + x0] + integral[y0 * W1 + x0];
        const area = (x1 - x0) * (y1 - y0);
        if (data[y * w + x] * area < sum * 0.72)
          out[y * w + x] = 1;
      }
    }
    return out;
  }
  function shoelace(q) {
    let a = 0;
    for (let i = 0;i < 4; i++) {
      const j = (i + 1) % 4;
      a += q[i * 2] * q[j * 2 + 1] - q[j * 2] * q[i * 2 + 1];
    }
    return Math.abs(a) / 2;
  }
  var ANGLES = [];
  for (let d = 0;d < 90; d += 5)
    ANGLES.push(Math.cos(d * Math.PI / 180), Math.sin(d * Math.PI / 180));
  function findSquares(bin, w, h) {
    const minDim = Math.min(w, h);
    const minCount = Math.max(30, Math.round((minDim * 0.006) ** 2));
    const maxCount = Math.round((minDim * 0.09) ** 2);
    const stack = new Int32Array(w * h);
    const pix = new Int32Array(maxCount + 1);
    const blobs = [];
    for (let start = 0;start < bin.length; start++) {
      if (bin[start] !== 1)
        continue;
      let sp = 0;
      stack[sp++] = start;
      bin[start] = 2;
      let n = 0, sx = 0, sy = 0;
      let minX = w, maxX = 0, minY = h, maxY = 0;
      while (sp > 0) {
        const i = stack[--sp];
        const x = i % w, y = (i - x) / w;
        if (n <= maxCount)
          pix[n] = i;
        n++;
        sx += x;
        sy += y;
        if (x < minX)
          minX = x;
        if (x > maxX)
          maxX = x;
        if (y < minY)
          minY = y;
        if (y > maxY)
          maxY = y;
        if (x > 0 && bin[i - 1] === 1) {
          bin[i - 1] = 2;
          stack[sp++] = i - 1;
        }
        if (x < w - 1 && bin[i + 1] === 1) {
          bin[i + 1] = 2;
          stack[sp++] = i + 1;
        }
        if (y > 0 && bin[i - w] === 1) {
          bin[i - w] = 2;
          stack[sp++] = i - w;
        }
        if (y < h - 1 && bin[i + w] === 1) {
          bin[i + w] = 2;
          stack[sp++] = i + w;
        }
      }
      if (n < minCount || n > maxCount)
        continue;
      const bw = maxX - minX + 1, bh = maxY - minY + 1;
      if (bw > bh * 2 || bh > bw * 2 || n < bw * bh * 0.42)
        continue;
      let best = 0, aspect = 9;
      for (let a = 0;a < ANGLES.length; a += 2) {
        const c = ANGLES[a], s = ANGLES[a + 1];
        let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
        for (let k = 0;k < n; k++) {
          const i = pix[k];
          const x = i % w, y = (i - x) / w;
          const u = x * c + y * s, v = y * c - x * s;
          if (u < u0)
            u0 = u;
          if (u > u1)
            u1 = u;
          if (v < v0)
            v0 = v;
          if (v > v1)
            v1 = v;
        }
        const du = u1 - u0 + 1, dv = v1 - v0 + 1;
        const fill = n / (du * dv);
        if (fill > best) {
          best = fill;
          aspect = du > dv ? du / dv : dv / du;
        }
      }
      let ok = best >= 0.845 && aspect <= 1.6;
      if (!ok) {
        const e = new Float64Array(16);
        let aS = Infinity, bS = -Infinity, aD = Infinity, bD = -Infinity;
        let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
        for (let k = 0;k < n; k++) {
          const i = pix[k];
          const x = i % w, y = (i - x) / w;
          const s = x + y, d = x - y;
          if (s < aS) {
            aS = s;
            e[0] = x;
            e[1] = y;
          }
          if (d > bD) {
            bD = d;
            e[2] = x;
            e[3] = y;
          }
          if (s > bS) {
            bS = s;
            e[4] = x;
            e[5] = y;
          }
          if (d < aD) {
            aD = d;
            e[6] = x;
            e[7] = y;
          }
          if (y < y0) {
            y0 = y;
            e[8] = x;
            e[9] = y;
          }
          if (x > x1) {
            x1 = x;
            e[10] = x;
            e[11] = y;
          }
          if (y > y1) {
            y1 = y;
            e[12] = x;
            e[13] = y;
          }
          if (x < x0) {
            x0 = x;
            e[14] = x;
            e[15] = y;
          }
        }
        const q1 = Array.from(e.subarray(0, 8)), q2 = Array.from(e.subarray(8, 16));
        const q = shoelace(q1) >= shoelace(q2) ? q1 : q2;
        let mn = Infinity, mx = 0;
        for (let i = 0;i < 4; i++) {
          const j = (i + 1) % 4;
          const l = Math.hypot(q[i * 2] - q[j * 2], q[i * 2 + 1] - q[j * 2 + 1]);
          if (l < mn)
            mn = l;
          if (l > mx)
            mx = l;
        }
        const ratio = n / (shoelace(q) + mn + mx + 1);
        ok = mn >= 2 && mx <= mn * 1.7 && ratio >= 0.8 && ratio <= 1.17;
      }
      if (!ok)
        continue;
      blobs.push({ n, cx: sx / n, cy: sy / n, side: Math.sqrt(n) });
    }
    return blobs;
  }
  function solve(A, b) {
    const n = b.length;
    for (let c = 0;c < n; c++) {
      let p = c;
      for (let r = c + 1;r < n; r++)
        if (Math.abs(A[r][c]) > Math.abs(A[p][c]))
          p = r;
      if (Math.abs(A[p][c]) < 0.000000000001)
        return null;
      [A[c], A[p]] = [A[p], A[c]];
      [b[c], b[p]] = [b[p], b[c]];
      for (let r = c + 1;r < n; r++) {
        const f = A[r][c] / A[c][c];
        if (f === 0)
          continue;
        for (let k = c;k < n; k++)
          A[r][k] -= f * A[c][k];
        b[r] -= f * b[c];
      }
    }
    const x = new Array(n).fill(0);
    for (let r = n - 1;r >= 0; r--) {
      let s = b[r];
      for (let k = r + 1;k < n; k++)
        s -= A[r][k] * x[k];
      x[r] = s / A[r][r];
    }
    return x;
  }
  var SRC = 1000;
  function fitHomography(src, dst, scale) {
    const A = Array.from({ length: 8 }, () => new Array(8).fill(0));
    const b = new Array(8).fill(0);
    const n = src.length / 2;
    const row = new Array(8);
    const add = (r, v) => {
      for (let i = 0;i < 8; i++) {
        if (r[i] === 0)
          continue;
        for (let j = 0;j < 8; j++)
          A[i][j] += r[i] * r[j];
        b[i] += r[i] * v;
      }
    };
    for (let k = 0;k < n; k++) {
      const X = src[k * 2] / SRC, Y = src[k * 2 + 1] / SRC;
      const x = dst[k * 2] / scale, y = dst[k * 2 + 1] / scale;
      row[0] = X;
      row[1] = Y;
      row[2] = 1;
      row[3] = 0;
      row[4] = 0;
      row[5] = 0;
      row[6] = -x * X;
      row[7] = -x * Y;
      add(row, x);
      row[0] = 0;
      row[1] = 0;
      row[2] = 0;
      row[3] = X;
      row[4] = Y;
      row[5] = 1;
      row[6] = -y * X;
      row[7] = -y * Y;
      add(row, y);
    }
    return solve(A, b);
  }
  function project(H, scale, X, Y) {
    const u = X / SRC, v = Y / SRC;
    const d = H[6] * u + H[7] * v + 1;
    return [(H[0] * u + H[1] * v + H[2]) / d * scale, (H[3] * u + H[4] * v + H[5]) / d * scale];
  }
  var EXTRA = [
    { p: TEMPLATE.big[4], side: TEMPLATE.bigSide },
    { p: TEMPLATE.big[5], side: TEMPLATE.bigSide },
    ...TEMPLATE.small.map((p) => ({ p, side: TEMPLATE.smallSide }))
  ];
  function matchExtras(H, scale, blobs, span, tolK) {
    const src = [], dst = [];
    const tol = span * tolK;
    for (const m of EXTRA) {
      const [px, py] = project(H, scale, m.p[0], m.p[1]);
      const want = m.side * span / 1000;
      let best = null, bd = tol;
      for (const b of blobs) {
        const d = Math.hypot(b.cx - px, b.cy - py);
        if (d < bd && b.side > want * 0.55 && b.side < want * 1.7) {
          bd = d;
          best = b;
        }
      }
      if (best) {
        src.push(m.p[0], m.p[1]);
        dst.push(best.cx, best.cy);
      }
    }
    return { src, dst };
  }
  function locate(img, bin, blobs) {
    const { width: w, height: h } = img;
    const scale = Math.max(w, h);
    const top = [...blobs].sort((a, b) => b.n - a.n).slice(0, 18);
    const corners = [TEMPLATE.big[0], TEMPLATE.big[1], TEMPLATE.big[2], TEMPLATE.big[3]];
    const cornerSrc = corners.flatMap((c) => [c[0], c[1]]);
    const want = TEMPLATE.width / TEMPLATE.height;
    let best = null;
    const darkAt = (H, x0, y0, x1, y1) => {
      let dark = 0, total = 0;
      for (let i = 0;i < 5; i++)
        for (let j = 0;j < 11; j++) {
          const [px, py] = project(H, scale, x0 + (i + 0.5) / 5 * (x1 - x0), y0 + (j + 0.5) / 11 * (y1 - y0));
          const xi = Math.round(px), yi = Math.round(py);
          total++;
          if (xi >= 0 && yi >= 0 && xi < w && yi < h && bin[yi * w + xi] !== 0)
            dark++;
        }
      return dark / total;
    };
    const K = top.length;
    for (let a = 0;a < K - 3; a++)
      for (let b = a + 1;b < K - 2; b++)
        for (let c = b + 1;c < K - 1; c++)
          for (let d = c + 1;d < K; d++) {
            const four = [top[a], top[b], top[c], top[d]];
            if (four[0].n > four[3].n * 2.8)
              continue;
            const mx = (four[0].cx + four[1].cx + four[2].cx + four[3].cx) / 4;
            const my = (four[0].cy + four[1].cy + four[2].cy + four[3].cy) / 4;
            four.sort((p, q) => Math.atan2(p.cy - my, p.cx - mx) - Math.atan2(q.cy - my, q.cx - mx));
            const q = four.flatMap((p) => [p.cx, p.cy]);
            if (shoelace(q) < w * h * 0.05)
              continue;
            let convex = true;
            for (let i = 0;i < 4 && convex; i++) {
              const p0 = four[i], p1 = four[(i + 1) % 4], p2 = four[(i + 2) % 4];
              if ((p1.cx - p0.cx) * (p2.cy - p1.cy) - (p1.cy - p0.cy) * (p2.cx - p1.cx) <= 0)
                convex = false;
            }
            if (!convex)
              continue;
            const len = (i) => {
              const p = four[i], n = four[(i + 1) % 4];
              return Math.hypot(p.cx - n.cx, p.cy - n.cy);
            };
            const l0 = len(0), l1 = len(1), l2 = len(2), l3 = len(3);
            if (l0 > l2 * 1.8 || l2 > l0 * 1.8 || l1 > l3 * 1.8 || l3 > l1 * 1.8)
              continue;
            for (let rot = 0;rot < 4; rot++) {
              const ratio = rot % 2 === 0 ? (l0 + l2) / (l1 + l3) : (l1 + l3) / (l0 + l2);
              if (ratio < want * 0.62 || ratio > want * 1.6)
                continue;
              const dst = [];
              for (let i = 0;i < 4; i++)
                dst.push(four[(i + rot) % 4].cx, four[(i + rot) % 4].cy);
              const H = fitHomography(cornerSrc, dst, scale);
              if (!H)
                continue;
              const span = rot % 2 === 0 ? (l0 + l2) / 2 : (l1 + l3) / 2;
              const m = matchExtras(H, scale, blobs, span, 0.03);
              let score = m.src.length / 2;
              const s = TEMPLATE.stair;
              const here = darkAt(H, s[0], s[1], s[2], s[3]);
              const mirror = darkAt(H, TEMPLATE.width - s[2], TEMPLATE.height - s[3], TEMPLATE.width - s[0], TEMPLATE.height - s[1]);
              if (here > 0.38 && mirror < 0.25)
                score += 4;
              if (!best || score > best.score)
                best = { score, H, dst, span };
            }
          }
    if (!best || best.score < 8)
      return null;
    let H = best.H;
    let src = cornerSrc.slice(), dst = best.dst.slice();
    for (let pass = 0;pass < 2; pass++) {
      const m = matchExtras(H, scale, blobs, best.span, pass === 0 ? 0.03 : 0.02);
      src = cornerSrc.concat(m.src);
      dst = best.dst.concat(m.dst);
      const H2 = fitHomography(src, dst, scale);
      if (H2)
        H = H2;
    }
    const ctrl = [];
    for (let k = 0;k < src.length / 2; k++) {
      const [px, py] = project(H, scale, src[k * 2], src[k * 2 + 1]);
      ctrl.push(src[k * 2], src[k * 2 + 1], dst[k * 2] - px, dst[k * 2 + 1] - py);
    }
    return { H, scale, ctrl, markers: src.length / 2 };
  }
  function mapPoint(f, X, Y) {
    const p = project(f.H, f.scale, X, Y);
    let sw = 0, rx = 0, ry = 0;
    const c = f.ctrl;
    for (let i = 0;i < c.length; i += 4) {
      const dx = c[i] - X, dy = c[i + 1] - Y;
      const wgt = 1 / (dx * dx + dy * dy + 2500);
      sw += wgt;
      rx += wgt * c[i + 2];
      ry += wgt * c[i + 3];
    }
    const k = sw / (sw + 1 / 60000);
    return [p[0] + rx / sw * k, p[1] + ry / sw * k];
  }
  function sampler(img) {
    const { data, width: w, height: h } = img;
    return (x, y) => {
      if (x < 0)
        x = 0;
      else if (x > w - 1.001)
        x = w - 1.001;
      if (y < 0)
        y = 0;
      else if (y > h - 1.001)
        y = h - 1.001;
      const x0 = x | 0, y0 = y | 0;
      const fx = x - x0, fy = y - y0;
      const i = y0 * w + x0;
      const a = data[i], b = data[i + 1], c = data[i + w], d = data[i + w + 1];
      return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
    };
  }
  var R = TEMPLATE.bubbleR;
  var RING = [];
  for (let i = 0;i < 20; i++) {
    const a = i / 20 * Math.PI * 2;
    RING.push(Math.cos(a), Math.sin(a));
  }
  var DISC = [];
  {
    const step = R * 0.11, rad = R * 0.62;
    for (let y = -rad;y <= rad; y += step)
      for (let x = -rad;x <= rad; x += step)
        if (x * x + y * y <= rad * rad)
          DISC.push(x, y);
  }
  function placeBlock(f, s, block) {
    let cx = 0, cy = 0;
    for (const p of block.pts) {
      cx += p[0];
      cy += p[1];
    }
    cx /= block.pts.length;
    cy /= block.pts.length;
    const p0 = mapPoint(f, cx, cy), px = mapPoint(f, cx + 20, cy), py = mapPoint(f, cx, cy + 20);
    const ux = (px[0] - p0[0]) / 20, uy = (px[1] - p0[1]) / 20;
    const vx = (py[0] - p0[0]) / 20, vy = (py[1] - p0[1]) / 20;
    const centers = block.pts.map((p) => mapPoint(f, p[0], p[1]));
    const score = (sx, sy) => {
      const ox = sx * ux + sy * vx, oy = sx * uy + sy * vy;
      let total = 0;
      for (const c of centers) {
        const bx = c[0] + ox, by = c[1] + oy;
        for (let i = 0;i < RING.length; i += 2) {
          const ax = RING[i], ay = RING[i + 1];
          const r1 = R * 0.95, r2 = R * 1.33;
          total -= s(bx + (ax * ux + ay * vx) * r1, by + (ax * uy + ay * vy) * r1);
          total += s(bx + (ax * ux + ay * vx) * r2, by + (ax * uy + ay * vy) * r2);
        }
      }
      return total;
    };
    let bx = 0, by = 0, bs = score(0, 0);
    const base = bs;
    for (const step of [3, 1.5, 0.75]) {
      const ox = bx, oy = by;
      for (let j = -2;j <= 2; j++)
        for (let i = -2;i <= 2; i++) {
          if (i === 0 && j === 0)
            continue;
          const sx = ox + i * step, sy = oy + j * step;
          if (Math.abs(sx) > 7.5 || Math.abs(sy) > 7.5)
            continue;
          const v = score(sx, sy);
          if (v > bs) {
            bs = v;
            bx = sx;
            by = sy;
          }
        }
    }
    if (bs < base * 1.02 + 1) {
      bx = 0;
      by = 0;
    }
    const ox = bx * ux + by * vx, oy = bx * uy + by * vy;
    return centers.map((c) => ({ x: c[0] + ox, y: c[1] + oy, ux, uy, vx, vy }));
  }
  function fillOf(s, b) {
    const whites = [];
    for (const [dx, dy] of [[-17, -17], [17, -17], [-17, 17], [17, 17]]) {
      const wx = b.x + dx * b.ux + dy * b.vx, wy = b.y + dx * b.uy + dy * b.vy;
      whites.push((s(wx, wy) + s(wx + 1.5, wy) + s(wx - 1.5, wy) + s(wx, wy + 1.5) + s(wx, wy - 1.5)) / 5);
    }
    whites.sort((a, c) => a - c);
    const white = Math.max(40, whites[2]);
    const limit = white * 0.74;
    let dark = 0;
    for (let i = 0;i < DISC.length; i += 2) {
      const dx = DISC[i], dy = DISC[i + 1];
      if (s(b.x + dx * b.ux + dy * b.vx, b.y + dx * b.uy + dy * b.vy) < limit)
        dark++;
    }
    return dark / (DISC.length / 2);
  }
  function classify(fill) {
    const strong = [], weak = [];
    fill.forEach((v, i) => {
      if (v >= STRONG)
        strong.push(i);
      else if (v >= WEAK)
        weak.push(i);
    });
    if (strong.length === 1)
      return { state: "single", value: strong[0], marks: strong, fill, doubt: weak.some((i) => fill[i] >= 0.38) };
    if (strong.length > 1)
      return { state: "multiple", value: null, marks: strong, fill, doubt: false };
    if (weak.length === 1)
      return { state: "single", value: weak[0], marks: weak, fill, doubt: true };
    if (weak.length > 1)
      return { state: "blank", value: null, marks: [], fill, doubt: true };
    return { state: "blank", value: null, marks: [], fill, doubt: false };
  }
  function readSheet(img, questionCount = 100, keyCount = 5) {
    if (!Number.isInteger(keyCount) || keyCount < 1 || keyCount > 5) throw Error("Quantidade de versões inválida.");
    if (!Number.isInteger(questionCount) || questionCount < 1 || questionCount > 100) throw Error("Quantidade de questões inválida.");
    const bin = binarize(img);
    const blobs = findSquares(bin, img.width, img.height);
    if (blobs.length < 8)
      return { ok: false, reason: "no-markers" };
    const fit = locate(img, bin, blobs);
    if (!fit)
      return { ok: false, reason: "no-markers" };
    const s = sampler(img);
    const read = (pts, blockOf) => {
      const placed = placeBlock(fit, s, { pts: blockOf });
      let k = 0;
      return pts.map((group) => classify(group.map(() => Number(fillOf(s, placed[k++]).toFixed(3)))));
    };
    const idCols = TEMPLATE.id.map((col) => [...col]);
    const idDigits = read(idCols, idCols.flat());
    const keyPoints = TEMPLATE.key.slice(0, keyCount);
    const key = read([keyPoints], keyPoints)[0];
    const answers = new Array(questionCount);
    for (const first of [1, 11, 21, 31, 41, 51, 61, 71, 81, 91]) {
      if (first > questionCount) break;
      const rows = TEMPLATE.q.slice(first - 1, Math.min(first + 9, questionCount)).map((r) => [...r]);
      read(rows, rows.flat()).forEach((r, i) => answers[first - 1 + i] = r);
    }
    const id = idDigits.map((d) => d.state === "single" ? String(d.value) : d.state === "multiple" ? "?" : "").join("");
    const doubts = answers.filter((a) => a.doubt).length + idDigits.filter((d) => d.doubt || d.state === "multiple").length;
    return { ok: true, id, idDigits, key, answers, markers: fit.markers, doubts };
  }


export {TEMPLATE, readSheet, toGray, classify};
