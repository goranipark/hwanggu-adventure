// 시작 화면: 반 코드(학급 선택), 번호, 별명을 받고 「처음부터」 또는 「이어하기」를 고른다.
// 실명은 받지 않는다. 별명은 config.json의 nickname 설정을 따른다.
//  - random: 「하는 일 + 모습 + 동물」 낱말을 하나씩 뽑아 붙인다(직접 쓸 수 없음, 다시 뽑기는 제한 없음).
//  - free: 학생이 직접 쓴다(8자 이내).
import { el, place } from '../engine/screen.js';
import { readSave, lastPlayer } from '../systems/save.js';
import { LIMITS } from '../engine/settings.js';

// 낱말 묶음에서 하나씩 골라 띄어 붙인다. 글자 수를 넘으면 다시 고른다.
export function randomNickname(parts, maxLength) {
  const pick = (list) => list[Math.floor(Math.random() * list.length)];
  for (let i = 0; i < 50; i++) {
    const name = parts.map(pick).join(' ');
    if (name.length <= maxLength) return name;
  }
  return parts.map((list) => list.reduce((a, b) => a.length <= b.length ? a : b)).join(' ').slice(0, maxLength);
}

export function showStart(overlay, data) {
  const ui = data.dialogue.ui;
  const nickCfg = data.config.nickname ?? { mode: 'free' };
  const random = nickCfg.mode === 'random' && Array.isArray(nickCfg.parts) && nickCfg.parts.length > 0;
  // 예전 설정 파일(16자)도 5글자 낱말 세 개와 공백 두 개를 허용한다.
  const maxLength = random ? Math.max(nickCfg.maxLength ?? 0, 3 * LIMITS.word + 2) : 8;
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
  Object.assign(numberInput, { type: 'number', min: 1, max: 40, step: 1, inputMode: 'numeric', required: true });
  const nickInput = el('input');
  Object.assign(nickInput, { type: 'text', maxLength, required: true, autocomplete: 'off' });
  // 뽑기 모드: 입력칸은 읽기만 하고 옆의 「다시 뽑기」로 바꾼다.
  const rerollBtn = el('button', 'ui-btn reroll-btn', ui.rerollNickname);
  rerollBtn.type = 'button';
  let showingSavedNick = false;
  if (random) {
    nickInput.readOnly = true;
    nickInput.tabIndex = -1;
    nickInput.value = randomNickname(nickCfg.parts, maxLength);
    rerollBtn.addEventListener('click', () => {
      nickInput.value = randomNickname(nickCfg.parts, maxLength);
      showingSavedNick = false;
      continueBtn.dataset.confirm = '';
      message.textContent = existing().failed ? ui.readFailed : '';
    });
  }

  const field = (label, input, extra) => {
    const wrap = el('label', 'field');
    wrap.append(el('span', null, label), input);
    if (extra) wrap.append(extra);
    return wrap;
  };

  const nickField = () => {
    const wrap = field(ui.nicknameRandomLabel, nickInput, rerollBtn);
    wrap.classList.add('nick-random');
    return wrap;
  };

  const buttons = el('div', 'start-buttons');
  const continueBtn = el('button', 'ui-btn', ui.continue);
  continueBtn.type = 'button';
  const newBtn = el('button', 'ui-btn', ui.newGame);
  newBtn.type = 'button';
  buttons.append(continueBtn, newBtn);
  const message = el('p', 'start-message');
  message.setAttribute('role', 'status');

  form.append(
    field(ui.classLabel, classSelect),
    field(ui.numberLabel, numberInput),
    random ? nickField() : field(ui.nicknameLabel, nickInput),
    buttons,
    message
  );
  root.append(title, form);
  overlay.append(root);

  // 마지막으로 한 학생 정보를 미리 채운다.
  const last = lastPlayer();
  // 다른 링크로 했던 반이 지금 목록에 없으면 번호·별명도 채우지 않는다.
  // 다른 학생의 번호로 엉뚱한 반 저장을 이어하거나 덮어쓰지 않게 하려는 것이다.
  const lastClass = last && data.config.classes.find(({ code }) =>
    code === last.class || (code.replaceAll('-', '') === last.class && readSave(code, last.number).ambiguous === false)
  );
  if (lastClass) {
    classSelect.value = lastClass.code;
    numberInput.value = last.number;
    // 뽑기 모드에서는 목록에서 뽑은 별명만 다시 쓴다(예전에 직접 쓴 별명은 새로 뽑음).
    if (!random || isFromParts(last.nickname)) nickInput.value = last.nickname;
  }

  function isFromParts(name) {
    const words = String(name ?? '').split(' ');
    return words.length === nickCfg.parts.length && words.every((w, i) => nickCfg.parts[i].includes(w));
  }

  const current = () => ({
    class: classSelect.value,
    number: Number(numberInput.value),
    nickname: nickInput.value.trim()
  });
  const existing = () => {
    const p = current();
    return p.number ? readSave(p.class, p.number) : {};
  };
  const refresh = () => {
    // 이미 시작한 반·번호면 그때 뽑은 별명을 보여 주고, 새 번호로 바꾸면 새로 뽑는다.
    const { save, failed, ambiguous } = existing();
    if (random) {
      if (!ambiguous && save?.player?.nickname) {
        nickInput.value = save.player.nickname;
        showingSavedNick = true;
      } else if (showingSavedNick) {
        nickInput.value = randomNickname(nickCfg.parts, maxLength);
        showingSavedNick = false;
      }
    }
    continueBtn.disabled = !save;
    continueBtn.dataset.confirm = '';
    newBtn.dataset.confirm = '';
    newBtn.textContent = ui.newGame;
    message.textContent = failed ? ui.readFailed : '';
  };
  classSelect.addEventListener('change', refresh);
  numberInput.addEventListener('input', refresh);
  refresh();

  return new Promise((resolve) => {
    const valid = () => {
      const p = current();
      const ok = Number.isInteger(p.number) && p.number >= 1 && p.number <= 40 && p.nickname.length > 0 && p.nickname.length <= maxLength;
      if (!ok) message.textContent = ui.needInfo;
      return ok ? p : null;
    };
    continueBtn.addEventListener('click', () => {
      const { save, ambiguous } = existing();
      if (!save) return refresh();
      if (ambiguous && !continueBtn.dataset.confirm) {
        newBtn.dataset.confirm = '';
        newBtn.textContent = ui.newGame;
        nickInput.value = save.player.nickname;
        showingSavedNick = true;
        continueBtn.dataset.confirm = 'yes';
        message.textContent = ui.confirmLegacy;
        return;
      }
      root.remove();
      resolve({ player: save.player, save });
    });
    newBtn.addEventListener('click', () => {
      const p = valid();
      if (!p) return;
      // 이미 저장된 기록이 있으면 한 번 더 눌러야 처음부터 시작한다.
      const { save, failed } = existing();
      if ((save || failed) && !newBtn.dataset.confirm) {
        continueBtn.dataset.confirm = '';
        message.textContent = failed ? ui.readFailed : '';
        newBtn.dataset.confirm = 'yes';
        newBtn.textContent = ui.confirmRestart;
        return;
      }
      root.remove();
      resolve({ player: p, save: null, skipSave: failed });
    });
    form.addEventListener('submit', (e) => e.preventDefault());
  });
}
