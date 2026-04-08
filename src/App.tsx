import { useState, useCallback } from 'react';
import type { AnalysisResult, ProcessingStatus } from './types';
import { initOpenCV } from './opencvInit';
import { processImage } from './imageProcessing';
import { ImageInput } from './components/ImageInput';
import { Results } from './components/Results';
import './App.css';

function App() {
  const [status, setStatus] = useState<ProcessingStatus>('idle');
  const [result, setResult] = useState<AnalysisResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [cvReady, setCvReady] = useState(false);
  const [selectedImage, setSelectedImage] = useState<HTMLImageElement | null>(null);

  const ensureOpenCV = useCallback(async () => {
    if (cvReady) return;
    setStatus('loading-cv');
    try {
      await initOpenCV();
      setCvReady(true);
    } catch (err) {
      throw new Error('Failed to initialize OpenCV. Please refresh the page.');
    }
  }, [cvReady]);

  const handleImageSelected = useCallback((img: HTMLImageElement) => {
    setSelectedImage(img);
    setResult(null);
    setError(null);
  }, []);

  const handleAnalyze = useCallback(async () => {
    if (!selectedImage) return;
    setError(null);
    setResult(null);

    try {
      await ensureOpenCV();
      setStatus('processing');

      await new Promise(r => setTimeout(r, 50));

      const analysisResult = await processImage(selectedImage);
      setResult(analysisResult);
      setStatus('done');
    } catch (err: any) {
      console.error('Processing error:', err);
      const msg = err instanceof Error ? err.message : typeof err === 'number' ? `OpenCV internal error (code: ${err})` : String(err);
      setError(msg);
      setStatus('error');
    }
  }, [selectedImage, ensureOpenCV]);

  const handleReset = useCallback(() => {
    setResult(null);
    setError(null);
    setSelectedImage(null);
    setStatus('idle');
  }, []);

  return (
    <div className="app">
      <header className="app-header">
        <h1>ART Kit Analyzer</h1>
        <p className="subtitle">Antigen Rapid Test result analysis from photos</p>
      </header>

      <main className="app-main">
        <ImageInput onImageSelected={handleImageSelected} disabled={status === 'processing' || status === 'loading-cv'} />

        {selectedImage && (
          <div className="action-section">
            <button
              className="analyze-btn"
              onClick={handleAnalyze}
              disabled={status === 'processing' || status === 'loading-cv'}
            >
              {status === 'loading-cv' && 'Loading OpenCV...'}
              {status === 'processing' && 'Analyzing...'}
              {(status === 'idle' || status === 'done' || status === 'error') && 'Analyze Image'}
            </button>
            <button className="reset-btn" onClick={handleReset}>
              Reset
            </button>
          </div>
        )}

        {status === 'processing' && (
          <div className="progress-section">
            <div className="spinner" />
            <p>Processing image — detecting kit, correcting perspective, analyzing T-line...</p>
          </div>
        )}

        {error && (
          <div className="error-panel">
            <strong>Error:</strong> {error}
          </div>
        )}

        {result && <Results result={result} />}
      </main>

      <footer className="app-footer">
        <p>ART Kit Analyzer — For informational purposes only. Always verify results visually.</p>
      </footer>
    </div>
  );
}

export default App;
