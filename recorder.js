import { release } from './media.js';

const formats = [
  'video/mp4;codecs=avc1.42001f,mp4a.40.2',
  'video/mp4', 'video/webm;codecs=vp8,opus', 'video/webm'
];
const limit = 180 * 1024 * 1024;

export function canRecord(canvas) {
  return typeof canvas.captureStream === 'function' &&
    typeof MediaRecorder !== 'undefined' &&
    formats.some(type => MediaRecorder.isTypeSupported(type));
}

export function recordCanvas(canvas, mic, complete) {
  const capture = canvas.captureStream(30);
  let recorder;
  try {
    const stream = new MediaStream([...capture.getVideoTracks(), ...(mic?.getAudioTracks() ?? [])]);
    for (const mimeType of formats) {
      if (!MediaRecorder.isTypeSupported(mimeType)) continue;
      try {
        recorder = new MediaRecorder(stream, {
          mimeType, videoBitsPerSecond: Math.min(canvas.width, canvas.height) > 720 ? 4500000 : 2600000,
          audioBitsPerSecond: 96000
        });
        break;
      } catch (error) {
        if (error.name !== 'NotSupportedError') throw error;
      }
    }
    if (!recorder) throw new DOMException('No supported recorder', 'NotSupportedError');

    const chunks = [];
    let bytes = 0;
    let note = '';
    const stop = reason => {
      if (reason) note = reason;
      if (recorder.state !== 'inactive') recorder.stop();
    };
    const timer = setTimeout(() => stop('10分に達したため録画を終了しました。'), 600000);
    recorder.ondataavailable = event => {
      if (!event.data.size) return;
      chunks.push(event.data);
      bytes += event.data.size;
      if (bytes >= limit) stop('録画データが約180 MiBに達したため終了しました。');
    };
    recorder.onerror = () => {
      note = '録画が中断されました。保存前に再生できるか確認してください。';
    };
    recorder.onstop = () => {
      clearTimeout(timer);
      release(capture);
      release(mic);
      const type = (chunks[0]?.type || recorder.mimeType).split(';')[0];
      const blob = new Blob(chunks, { type });
      chunks.length = 0;
      complete(blob.size ? blob : null, note);
    };
    try {
      recorder.start(1000);
    } catch (error) {
      clearTimeout(timer);
      throw error;
    }
    return { stop };
  } catch (error) {
    release(capture);
    release(mic);
    throw error;
  }
}

export function takePhoto(canvas) {
  return new Promise((resolve, reject) => {
    canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('PNG encoder failed')), 'image/png');
  });
}

export class SavedMedia {
  constructor(elements) {
    Object.assign(this, elements);
    this.close.onclick = () => this.dialog.close();
    this.share.onclick = async () => {
      try {
        await navigator.share({ files: [this.file] });
      } catch (error) {
        if (error.name !== 'AbortError') this.note.textContent = '共有できません。ダウンロードを利用してください。';
      }
    };
    this.dialog.addEventListener('close', () => this.playback.pause());
    this.playback.addEventListener('error', () => {
      if (!this.playback.hidden) this.note.textContent = 'このブラウザで再生できません。ダウンロード後に再生を確認してください。';
    });
  }

  set(blob, note = '') {
    this.playback.pause();
    this.playback.removeAttribute('src');
    this.still.removeAttribute('src');
    if (this.url) URL.revokeObjectURL(this.url);
    const ext = blob.type === 'image/png' ? 'png' : blob.type === 'video/mp4' ? 'mp4' : 'webm';
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    this.file = new File([blob], `void_camera_${stamp}.${ext}`, { type: blob.type });
    this.url = URL.createObjectURL(this.file);
    this.filename.textContent = this.file.name;
    this.playback.hidden = ext === 'png';
    this.still.hidden = ext !== 'png';
    (ext === 'png' ? this.still : this.playback).src = this.url;
    this.download.href = this.url;
    this.download.download = this.file.name;
    this.share.hidden = !navigator.canShare?.({ files: [this.file] });
    this.note.textContent = note;
  }

  show() {
    if (this.file && !this.dialog.open) this.dialog.showModal();
  }
}
