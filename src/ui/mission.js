import { el, place } from '../engine/screen.js';
import { fillNames } from '../engine/names.js';
import { advanceMission, missionDone } from '../systems/missions.js';
import { sound } from '../systems/sound.js';
import { speech } from '../systems/speech.js';
import { iconFor } from '../puzzles/icons.js';

function button(text, click, style = '') {
  const b = el('button', 'mission-btn ' + style, text);
  b.type = 'button';
  b.addEventListener('click', click);
  return b;
}

function sprite(id) {
  const img = el('img', 'mission-host');
  img.src = import.meta.env.BASE_URL + 'assets/ch/ch_' + id + '_idle.png';
  img.alt = '';
  return img;
}

function drawing(viewBox, content) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', viewBox);
  svg.setAttribute('preserveAspectRatio', 'none');
  svg.setAttribute('aria-hidden', 'true');
  svg.innerHTML = content;
  return svg;
}

export class MissionPanel {
  constructor(overlay, game) {
    this.game = game;
    this.root = el('section', 'mission');
    place(this.root, [4, 4, 312, 172]);
    this.root.hidden = true;
    overlay.insertBefore(this.root, game.dialogue.catcher);
    window.addEventListener('keydown', (e) => {
      if (!this.root.hidden && e.key === 'Escape') this.close();
    });
  }

  open(key) {
    const game = this.game;
    if (missionDone(game, key)) return Promise.resolve(true);
    this.key = key;
    this.def = game.data.missions[key];
    this.ui = game.data.missions.ui;
    const records = (game.state.missions ??= {});
    this.progress = (records[key] ??= { step: 0, phase: 0 });
    game.mode = 'mission';
    game.hotspots.setVisible(false);
    game.hud.setVisible(false);
    this.root.hidden = false;
    this.root.setAttribute('aria-label', this.def.title);
    this.render();
    return new Promise((resolve) => { this.resolve = resolve; });
  }

  close() {
    const game = this.game;
    speech.stop();
    this.root.hidden = true;
    this.root.replaceChildren();
    game.mode = 'idle';
    game.hud.setVisible(true);
    game.rebuildHotspots();
    game.hotspots.setVisible(true);
    this.resolve(missionDone(game, this.key));
    this.resolve = null;
  }

  message(text, wrong = false) {
    this.note.classList.toggle('wrong', wrong);
    this.note.textContent = text;
    speech.speak(text);
  }

  submit(value) {
    if (!advanceMission(this.key, this.def, this.progress, value)) {
      sound.sfx('wrong');
      this.misses++;
      const help = this.misses >= 2 ? this.hint : this.instruction;
      this.message(this.ui.retry + ' ' + help, true);
      return;
    }
    const cleared = this.progress.phase === 0;
    sound.sfx(cleared ? (this.key === 'pond' ? 'orb' : 'correct') : 'click');
    this.game.save();
    this.render(cleared);
  }

  // 직전에 마친 단계의 결과를 보여 주는 동안에도 저장은 다음 단계까지 끝난 상태다.
  render(cleared = false) {
    const { root, key, def, ui, progress } = this;
    const complete = missionDone(this.game, key);
    const index = progress.step - (cleared ? 1 : 0);
    const step = def.steps[index];
    const head = el('div', 'mission-head');
    head.append(el('span', '', ui.mission), el('strong', '', def.title),
      el('span', 'mission-count', progress.step + ' / ' + def.steps.length));
    const board = el('div', 'mission-board ' + key);
    const image = (id) => 'url("' + import.meta.env.BASE_URL + 'assets/bg/' + this.game.scenes.get(id).bg + '")';
    const background = { sky: 'sky_1', stream: 'stream_3', lab: 'lab_2', farm: 'farm_1', pond: 'pond_1' };
    board.style.backgroundImage = image(background[key]);
    if (key === 'pond') board.style.setProperty('--clean', image('pond_2'));
    const guide = el('div', 'mission-guide');
    const foot = el('div', 'mission-foot');
    this.note = el('div', 'mission-note');
    this.note.setAttribute('role', 'status');
    foot.append(sprite(def.host), this.note);
    root.replaceChildren(head, board, guide, foot);
    const phase = cleared ? -1 : progress.phase;
    this.misses = 0;
    const question = el('div', 'mission-question');
    guide.append(question);
    this.hint = step.hint;
    const options = (list) => {
      for (const [i, label] of list.entries()) {
        guide.append(button(label, () => this.submit(i)));
      }
    };
    let prompt = step.clue;
    let note;
    let result;
    if (key === 'sky') {
      this.sky(board, step, phase);
      this.hint = fillNames(def.hint, { item: step.name, n: step.orbit });
      result = this.hint;
      note = phase === 1 ? fillNames(def.place, { item: step.name }) : def.pick;
    } else if (key === 'stream') {
      this.stream(board, step, phase);
      const item = def.nodes[step.from];
      const consumer = def.nodes[step.to];
      this.hint = fillNames(def.hint, { item, consumer });
      result = item + ' → ' + consumer;
      note = phase === 1 ? fillNames(def.place, { item }) : def.pick;
    } else if (key === 'lab') {
      this.lab(board, step, phase);
      result = step.choices[step.answer] + ' ' + step.observation;
      if (phase === 0) {
        note = def.predict;
        options(def.sizes);
      } else if (phase === 1) {
        this.hint = def.water[step.water];
        prompt = def.predict + ' · ' + def.sizes[progress.prediction];
        note = def.water[step.water] + ' · ' + def.test;
      } else if (phase === 2) {
        prompt = def.why;
        note = (step.size === progress.prediction ? def.matched : def.different) + ' ' + step.observation;
        options(step.choices);
      }
    } else if (key === 'farm') {
      this.farm(board, step, phase);
      result = step.result;
      if (phase === 0) {
        prompt = step.report;
        note = def.forecast;
        this.hint = step.name + ' · ' + step.clue;
        for (const event of def.steps) guide.append(button(event.name, () => this.submit(event.id)));
      } else if (phase === 1) {
        note = def.action;
        options(step.choices);
      } else if (phase === 2) {
        prompt = def.why;
        note = step.choices[step.answer];
        options(step.reasons);
      }
    } else if (key === 'pond') {
      this.pond(board, phase);
      result = this.game.data.config.names[step.id + 'Orb'];
      note = def.quiz;
      if (phase === 0) options(step.choices);
      if (phase === 1) {
        prompt = step.choices[step.answer];
        note = this.hint = fillNames(def.place, { orb: result });
      }
    }

    if (cleared) {
      guide.classList.add('success');
      prompt = '★ ' + result;
      note = complete ? def.done : step.clue;
      guide.append(button(complete ? ui.finish : ui.next, () => complete ? this.close() : this.render(), 'go'));
    } else {
      foot.append(button(ui.hint, () => this.message(this.hint)));
    }
    if (!complete) foot.append(button(ui.leave, () => this.close()));
    question.textContent = prompt;
    this.instruction = note;
    this.note.textContent = note;
    speech.speak(prompt + ' ' + note);
    root.querySelector('button:enabled')?.focus({ preventScroll: true });
  }

  sky(board, step, phase) {
    const { def, progress } = this;
    const track = el('div', 'orbits');
    const tray = el('div', 'planet-tray');
    const sun = el('div', 'sun', def.sun);
    sun.prepend(iconFor('planet:sun'));
    track.append(sun);
    const done = def.steps.slice(0, progress.step);
    for (let n = 1; n <= def.steps.length; n++) {
      const planet = done.find((p) => p.orbit === n);
      const slot = button(n, () => this.submit(n), 'orbit');
      slot.disabled = !!planet || phase !== 1;
      slot.setAttribute('aria-label', fillNames(def.orbit, { n }) + (planet ? ' ' + planet.name : ''));
      if (planet) {
        slot.prepend(iconFor('planet:' + planet.id));
        slot.classList.add('filled');
      }
      track.append(slot);
    }
    const trayOrder = [2, 5, 4, 7, 3, 8, 1, 6];
    for (const orbit of trayOrder) {
      const planet = def.steps.find((p) => p.orbit === orbit);
      const b = button(planet.name, () => this.submit(planet.id));
      b.prepend(iconFor('planet:' + planet.id));
      b.disabled = phase !== 0 || done.includes(planet);
      if (planet === step && phase === 1) b.classList.add('chosen');
      tray.append(b);
    }
    board.append(track, tray);
  }

  stream(board, step, phase) {
    const { def, progress } = this;
    const points = [[12, 50], [36, 19], [61, 19], [87, 19], [36, 81], [87, 81]];
    const links = def.steps.slice(0, progress.step);
    board.style.setProperty('--mud', 0.88 * (1 - links.length / def.steps.length));
    const paths = links.map(({ from, to }) => {
      const [x, y] = points[from];
      const [u, v] = points[to];
      const dx = u - x, dy = v - y;
      const gap = 1 / Math.max(Math.abs(dx) / 10, Math.abs(dy) / 12);
      return `<line x1="${x}" y1="${y}" x2="${u - gap * dx}" y2="${v - gap * dy}" stroke="#ffe791" stroke-width="1.5" marker-end="url(#food-arrow)"/>`;
    });
    board.append(drawing('0 0 100 100', `<defs><marker id="food-arrow" viewBox="0 0 4 6" refX="4" refY="3" markerWidth="3" markerHeight="4" orient="auto"><path d="M0 0L4 3L0 6Z" fill="#ffe791"/></marker></defs>${paths.join('')}`));
    for (const [i, label] of def.nodes.entries()) {
      const b = button(label, () => this.submit(i), 'web-node');
      b.style.left = points[i][0] + '%';
      b.style.top = points[i][1] + '%';
      if (links.some((l) => l.from === i || l.to === i)) b.classList.add('linked');
      if (phase === 1 && step.from === i) b.classList.add('chosen');
      b.disabled = phase === -1 || (phase === 1 && step.from === i);
      board.append(b);
    }
    if (links.length === def.steps.length) board.append(sprite('minnow'));
  }

  lab(board, step, phase) {
    const testing = phase === 2 || phase === -1;
    const bath = testing ? step.water : step.water === 1 ? 0 : -1;
    const diagram = drawing('0 0 180 110', `
      <g stroke="#1c294c" stroke-width="2">
        <path d="M9 60h70l-5 29H14Z" fill="#fb9967"/>
        <path d="M101 60h70l-5 29h-60Z" fill="#65cdf5"/>
        <g transform="translate(${[44,136][bath] ?? 90} 0)">
          <path fill="#d3f6ff" d="M-6 40h12v12l7 7v20h-26V59l7-7Z"/>
          <path stroke="#fff" d="M-8 62v12"/>
          <g class="${phase === 2 ? (bath === 0 ? 'warming' : 'cooling') : ''}" transform="translate(0 41) scale(${bath === 0 ? 1 : 0.42})">
            <path fill="#ff627d" d="M-4 0C-4-6-16-7-16-22A16 16 0 0 1 16-22C16-7 4-6 4 0Z"/>
            <path stroke="#fff1da" fill="none" d="M-10-21q0-9 8-10"/>
          </g>
          <path stroke="#f64874" stroke-width="4" d="M-7 40h14"/>
        </g>
        <path fill="#ffa55b99" d="M9 65h70l-5 24H14Z"/>
        <path fill="#64cbff99" d="M101 65h70l-5 24h-60Z"/>
      </g>`);
    board.append(diagram);
    for (const [i, name] of this.def.water.entries()) {
      const bathBtn = button(name, () => this.submit(i), 'bath');
      bathBtn.disabled = phase !== 1;
      if (i === bath) bathBtn.classList.add('chosen');
      board.append(bathBtn);
    }
  }

  farm(board, step, phase) {
    board.classList.add(step.id);
    board.append(el('div', 'weather'));
    if (phase === 2 || phase === -1) {
      board.classList.add('protected');
      const measures = {
        heat: '<path stroke="#664025" stroke-width="4" d="M23 48v46m133-46v46"/><path d="M22 34h136l13 24H9Z" fill="#23856a" stroke="#13325a" stroke-width="2"/><path stroke="#a4df75" stroke-width="7" d="M41 35l-8 22m40-22-4 22m38-22 4 22m28-22 8 22"/>',
        dry: '<rect x="26" y="46" width="46" height="47" rx="6" fill="#396cad" stroke="#243b59" stroke-width="3"/><path d="M28 62h42v27H28Z" fill="#55d6f3"/><path d="M69 74h15v7" stroke="#eee" stroke-width="5" fill="none"/><path d="M84 81q0 12 33 12" stroke="#63ccfa" stroke-width="4" fill="none"/>',
        rain: '<path d="M58 110l30-45h10l20 45" fill="#52b5d6" stroke="#77422b" stroke-width="5"/><path d="M85 84l7 5 7-5m-18 12 10 6 10-6" fill="none" stroke="white" stroke-width="2"/>'
      };
      board.append(drawing('0 0 180 110', measures[step.id]));
    }
    if (phase !== 0) board.append(el('span', 'weather-label', phase === 1 ? step.name : step.choices[step.answer]));
  }

  pond(board, phase) {
    const { progress, def } = this;
    const clear = el('div', 'clear-water');
    clear.style.opacity = progress.step / def.steps.length;
    board.append(clear);
    const tray = el('div', 'orb-tray');
    for (const [i, step] of def.steps.entries()) {
      const b = button(this.game.data.config.names[step.id + 'Orb'], () => this.submit(step.id), 'gem ' + step.id);
      b.disabled = phase !== 1 || i < progress.step;
      if (i < progress.step) b.classList.add('lit');
      tray.append(b);
    }
    board.append(tray);
  }
}
