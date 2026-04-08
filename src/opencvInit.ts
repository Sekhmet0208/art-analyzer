declare const cv: any;

let _ready = false;
let _readyPromise: Promise<void> | null = null;

export function isReady(): boolean {
  return _ready;
}

export function initOpenCV(): Promise<void> {
  if (_ready) return Promise.resolve();
  if (_readyPromise) return _readyPromise;

  _readyPromise = new Promise<void>((resolve, reject) => {
    let attempts = 0;
    const maxAttempts = 200;

    const check = () => {
      attempts++;
      try {
        if (typeof cv !== 'undefined' && typeof cv.Mat === 'function') {
          const test = new cv.Mat(1, 1, cv.CV_8UC3);
          test.delete();
          _ready = true;
          resolve();
          return;
        }
      } catch {
        // WASM not ready yet
      }

      if (attempts >= maxAttempts) {
        reject(new Error('OpenCV.js failed to load. Please refresh the page.'));
        return;
      }
      setTimeout(check, 300);
    };

    check();
  });

  return _readyPromise;
}
