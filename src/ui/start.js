// 시작 화면: 반 코드(학급 선택), 번호, 별명을 받고 「처음부터」 또는 「이어하기」를 고른다.
// 실명은 받지 않는다. 별명은 8자 이내.
import { el, place } from '../engine/screen.js';
import { loadSave, lastPlayer } from '../systems/save.js';

export function showStart(overlay, data) {
  const ui = data.dialogue.ui;
  const root = el('div', 'start');
  place(root, [0, 0, 320, 180]);

  const title = el('h1', 'title', data.config.title);
  const form = el('form', 'start-form');

  const classSelect = el('select');
  for (const c of data.config.classes) {
    const opt = el('option', null, c.label);
    opt.value = c.code;
    classSelect.append(opt);
  }
  const numberInput = el('input');
  Object.assign(numberInput, { type: 'number', min: 1, max: 40, inputMode: 'numeric', required: true });
  const nickInput = el('input');
  Object.assign(nickInput, { type: 'text', maxLength: 8, required: true, autocomplete: 'off' });

  const field = (label, input) => {
    const wrap = el('label', 'field');
    wrap.append(el('span', null, label), input);
    return wrap;
  };

  const buttons = el('div', 'start-buttons');
  const continueBtn = el('button', 'ui-btn', ui.continue);
  continueBtn.type = 'button';
  const newBtn = el('button', 'ui-btn', ui.newGame);
  newBtn.type = 'button';
  buttons.append(continueBtn, newBtn);
  const message = el('p', 'start-message');

  form.append(
    field(ui.classLabel, classSelect),
    field(ui.numberLabel, numberInput),
    field(ui.nicknameLabel, nickInput),
    buttons,
    message
  );
  root.append(title, form);
  overlay.append(root);

  // 마지막으로 한 학생 정보를 미리 채운다.
  const last = lastPlayer();
  if (last) {
    classSelect.value = last.class;
    numberInput.value = last.number;
    nickInput.value = last.nickname;
  }

  const current = () => ({
    class: classSelect.value,
    number: Number(numberInput.value),
    nickname: nickInput.value.trim()
  });
  const existing = () => {
    const p = current();
    return p.number ? loadSave(p.class, p.number) : null;
  };
  const refresh = () => {
    continueBtn.disabled = !existing();
    newBtn.dataset.confirm = '';
    newBtn.textContent = ui.newGame;
    message.textContent = '';
  };
  classSelect.addEventListener('change', refresh);
  numberInput.addEventListener('input', refresh);
  refresh();

  return new Promise((resolve) => {
    const valid = () => {
      const p = current();
      const ok = p.number >= 1 && p.number <= 40 && p.nickname.length > 0 && p.nickname.length <= 8;
      if (!ok) message.textContent = ui.needInfo;
      return ok ? p : null;
    };
    continueBtn.addEventListener('click', () => {
      const save = existing();
      if (!save) return;
      root.remove();
      resolve({ player: save.player, save });
    });
    newBtn.addEventListener('click', () => {
      const p = valid();
      if (!p) return;
      // 이미 저장된 기록이 있으면 한 번 더 눌러야 처음부터 시작한다.
      if (existing() && !newBtn.dataset.confirm) {
        newBtn.dataset.confirm = 'yes';
        newBtn.textContent = ui.confirmRestart;
        return;
      }
      root.remove();
      resolve({ player: p, save: null });
    });
    form.addEventListener('submit', (e) => e.preventDefault());
  });
}
