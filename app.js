import { Camera, mediaError, openMicrophone, release } from './media.js';
import { effects, defaults } from './effects.js';
import { Renderer } from './renderer.js';
import { SavedMedia, canRecord, recordCanvas, takePhoto } from './recorder.js';

const byId = id => document.getElementById(id);
const ui = Object.fromEntries([
  'studio', 'output', 'source', 'idle', 'start', 'signal', 'adjust', 'panel', 'params', 'reset', 'modes',
  'ratio', 'resolution', 'flip', 'mirror', 'photo', 'record', 'mic', 'stop', 'time', 'notice',
  'clean', 'restore', 'latest'
].map(id => [id, byId(id)]));
const saved = new SavedMedia({
  dialog: byId('save'), close: byId('close'), share: byId('share'), download: byId('download'),
  filename: byId('filename'), playback: byId('playback'), still: byId('still'), note: byId('save-note')
});
const camera = new Camera(ui.source);
const renderer = new Renderer(ui.output, ui.source);
const parameters = Object.fromEntries(effects.map(item => [item.id, defaults(item)]));
const supported = canRecord(ui.output);
let effect = effects[0];
let facing = 'user';
let mirror = true;
let wantMic = false;
let cameraBusy = false;
let recordBusy = false;
let recording = null;
let stopping = false;
let ready = false;
let frame = 0;
let lastFrame = 0;
let started = 0;
let lastTime = '';
let lifecycle = 0;

function notice(message) {
  ui.notice.textContent = message;
}

function controls() {
  const active = Boolean(camera.stream);
  const locked = Boolean(recording || recordBusy);
  ui.idle.hidden = active;
  ui.start.disabled = cameraBusy;
  ui.stop.disabled = (!active && !cameraBusy) || locked;
  ui.flip.disabled = !active || cameraBusy || locked;
  ui.mirror.disabled = facing !== 'user';
  ui.photo.disabled = !ready || locked;
  ui.record.disabled = !supported || !ready || cameraBusy || recordBusy || stopping;
  ui.mic.disabled = locked || !supported;
  ui.ratio.disabled = locked;
  ui.resolution.disabled = locked;
  ui.clean.disabled = !ready;
  ui.flip.textContent = facing === 'user' ? '背面へ' : '前面へ';
  ui.signal.textContent = cameraBusy ? '起動中' : active ? (facing === 'user' ? '前面カメラ' : '背面カメラ') : '待機中';
  ui.record.toggleAttribute('data-active', Boolean(recording));
  ui.record.setAttribute('aria-label', recording ? '録画停止' : '録画開始');
  ui.time.hidden = !recording;
}

function displayOnly(enabled) {
  ui.studio.classList.toggle('clean', enabled);
  ui.restore.hidden = !enabled;
  if (enabled) ui.restore.focus({ preventScroll: true });
  else if (!ui.clean.disabled) ui.clean.focus({ preventScroll: true });
}

function shutdown() {
  lifecycle++;
  camera.close();
  cancelAnimationFrame(frame);
  cameraBusy = false;
  ready = false;
  renderer.clear();
  controls();
  if (ui.studio.classList.contains('clean')) displayOnly(false);
}

function endCamera() {
  if (recording) finishRecording('カメラとの接続が切れたため録画を終了しました。');
  shutdown();
  notice('カメラとの接続が切れました。');
}

function loop(now) {
  if (!camera.stream) return;
  if (now - lastFrame >= 31) {
    lastFrame = now;
    try {
      if (renderer.draw(effect, parameters[effect.id], mirror && facing === 'user') && !ready) {
        ready = true;
        controls();
      }
    } catch (error) {
      console.error(error);
      endCamera();
      notice('映像の加工中にエラーが発生しました。');
      return;
    }
  }
  if (recording) {
    const seconds = Math.floor((now - started) / 1000);
    const time = [Math.floor(seconds / 60), seconds % 60].map(v => String(v).padStart(2, '0')).join(':');
    if (time !== lastTime) {
      lastTime = time;
      ui.time.textContent = time;
    }
  }
  frame = requestAnimationFrame(loop);
}

async function activate(next, exact = false) {
  const operation = ++lifecycle;
  const previous = facing;
  cancelAnimationFrame(frame);
  cameraBusy = true;
  ready = false;
  renderer.clear();
  controls();
  notice('');
  try {
    try {
      await camera.open(next, exact, endCamera);
    } catch (error) {
      if (!exact || operation !== lifecycle) throw error;
      await camera.open(previous, false, endCamera);
      notice(mediaError(error, 'カメラ切り替え'));
    }
    if (operation !== lifecycle) return;
    facing = camera.facing;
    lastFrame = 0;
    frame = requestAnimationFrame(loop);
    if (!supported) notice('このブラウザでは動画を書き出せません。映像だけを表示し、端末の画面収録を使えます。');
  } catch (error) {
    if (operation === lifecycle) notice(mediaError(error, 'カメラ'));
  } finally {
    if (operation === lifecycle) {
      cameraBusy = false;
      controls();
    }
  }
}

function renderParameters() {
  ui.params.replaceChildren();
  for (const param of effect.params) {
    const label = document.createElement('label');
    const title = document.createElement('span');
    title.textContent = param.label;
    const input = document.createElement(param.options ? 'select' : 'input');
    const value = document.createElement('output');
    if (param.options) {
      for (const [key, text] of Object.entries(param.options)) input.add(new Option(text, key));
    } else {
      input.type = 'range';
      input.min = param.min;
      input.max = param.max;
    }
    input.value = parameters[effect.id][param.key];
    value.textContent = input.value;
    label.append(title, input);
    if (!param.options) label.append(value);
    input.addEventListener('input', () => {
      parameters[effect.id][param.key] = param.options ? input.value : input.valueAsNumber;
      value.textContent = input.value;
    });
    ui.params.append(label);
  }
}

for (const item of effects) {
  const button = document.createElement('button');
  button.textContent = item.label;
  button.setAttribute('aria-pressed', item === effect);
  button.onclick = () => {
    effect = item;
    for (const child of ui.modes.children) child.setAttribute('aria-pressed', child === button);
    renderParameters();
  };
  ui.modes.append(button);
}
ui.adjust.onclick = () => {
  ui.panel.hidden = !ui.panel.hidden;
  ui.adjust.setAttribute('aria-expanded', !ui.panel.hidden);
};
ui.reset.onclick = () => {
  parameters[effect.id] = defaults(effect);
  renderParameters();
};
const resize = () => renderer.resize(ui.ratio.value, Number(ui.resolution.value));
ui.ratio.onchange = ui.resolution.onchange = resize;
ui.start.onclick = () => activate(facing);
ui.stop.onclick = () => { shutdown(); notice(''); };
ui.flip.onclick = () => activate(facing === 'user' ? 'environment' : 'user', true);
ui.mirror.onclick = () => {
  mirror = !mirror;
  ui.mirror.setAttribute('aria-pressed', mirror);
};
ui.mic.onclick = () => {
  wantMic = !wantMic;
  ui.mic.setAttribute('aria-pressed', wantMic);
  notice(wantMic ? '録画開始時にマイクの使用を許可してください。' : '');
};
ui.clean.onclick = () => displayOnly(true);
ui.restore.onclick = () => displayOnly(false);
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && ui.studio.classList.contains('clean')) displayOnly(false);
});

function showSaved(blob, message) {
  saved.set(blob, message);
  ui.latest.hidden = false;
  ui.latest.textContent = blob.type.startsWith('video/') ? '最新の録画' : '最新の画像';
  if (!document.hidden) saved.show();
}

ui.latest.onclick = () => saved.show();
ui.photo.onclick = async () => {
  try {
    showSaved(await takePhoto(ui.output), '');
  } catch (error) {
    notice('画像を保存できませんでした。');
  }
};

function finishRecording(reason) {
  if (!recording || stopping) return;
  stopping = true;
  controls();
  recording.stop(reason);
}

ui.record.onclick = async () => {
  if (recording) {
    finishRecording();
    return;
  }
  recordBusy = true;
  controls();
  notice('');
  const operation = lifecycle;
  let mic;
  try {
    if (wantMic) {
      try {
        mic = await openMicrophone();
      } catch (error) {
        notice(mediaError(error, 'マイク') + ' 無音で撮る場合はマイクをオフにしてください。');
        return;
      }
    }
    if (operation !== lifecycle || document.hidden || !ready) return;
    recording = recordCanvas(ui.output, mic, (blob, message) => {
      recording = null;
      stopping = false;
      controls();
      if (ui.studio.classList.contains('clean')) displayOnly(false);
      if (blob) showSaved(blob, message);
      else notice('録画データを取得できませんでした。' + message);
    });
    mic?.getAudioTracks()[0].addEventListener('ended', () => {
      finishRecording('マイクとの接続が切れたため録画を終了しました。');
    }, { once: true });
    mic = null;
    started = performance.now();
    lastTime = '';
    ui.time.textContent = '00:00';
  } catch (error) {
    notice('録画を開始できませんでした（' + error.name + '）。表示を隠して端末の画面収録も使えます。');
  } finally {
    release(mic);
    recordBusy = false;
    controls();
  }
};

document.addEventListener('visibilitychange', () => {
  if (document.hidden && (recording || recordBusy || cameraBusy || camera.stream)) {
    finishRecording('画面を離れたため録画を終了しました。');
    shutdown();
  }
});
window.addEventListener('pagehide', () => {
  finishRecording('ページを閉じたため録画を終了しました。');
  shutdown();
});
renderParameters();
resize();
controls();
if (!supported) notice('動画書き出し非対応。起動後に表示を隠して端末の画面収録を使えます。');
