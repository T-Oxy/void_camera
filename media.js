export function release(stream) {
  stream?.getTracks().forEach(track => track.stop());
}

export function mediaError(error, device) {
  const messages = {
    NotAllowedError: '使用が許可されていません。Safariまたはブラウザのサイト設定を確認してください。',
    NotFoundError: '利用できる機器が見つかりません。',
    NotReadableError: '機器を使用できません。ほかのアプリを閉じて再試行してください。',
    OverconstrainedError: '指定した機器を使用できません。',
    SecurityError: 'HTTPSでサイトを開いてください。'
  };
  return device + '：' + (messages[error.name] || '使用できません（' + error.name + '）。');
}

function mediaDevices() {
  if (!navigator.mediaDevices?.getUserMedia) {
    throw new DOMException('Camera requires a secure context', 'SecurityError');
  }
  return navigator.mediaDevices;
}

export class Camera {
  constructor(video) {
    this.video = video;
    this.generation = 0;
  }

  async open(facing, exact, onEnd) {
    this.close();
    const generation = this.generation;
    const stream = await mediaDevices().getUserMedia({
      video: {
        facingMode: exact ? { exact: facing } : { ideal: facing },
        width: { ideal: 1280 }, height: { ideal: 720 },
        frameRate: { ideal: 30, max: 30 }
      },
      audio: false
    });
    if (generation !== this.generation) {
      release(stream);
      throw new DOMException('Camera request cancelled', 'AbortError');
    }
    this.stream = stream;
    const track = stream.getVideoTracks()[0];
    this.facing = track.getSettings().facingMode ?? facing;
    track.addEventListener('ended', onEnd, { once: true });
    this.video.srcObject = stream;
    try {
      await this.video.play();
    } catch (error) {
      if (generation === this.generation) this.close();
      throw error;
    }
    if (generation !== this.generation) throw new DOMException('Camera closed', 'AbortError');
  }

  close() {
    this.generation++;
    release(this.stream);
    this.stream = null;
    this.video.srcObject = null;
  }
}

export function openMicrophone() {
  return mediaDevices().getUserMedia({ audio: true, video: false });
}
