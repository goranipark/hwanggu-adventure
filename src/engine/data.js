// public/data 안의 JSON을 불러와 이름 자리 표시를 바꿔 넣는다.
import { fillDeep } from './names.js';
import { applySettings, readLinkSettings } from './settings.js';

const FILES = ['config', 'scenes', 'puzzles', 'missions', 'rebuttals', 'dialogue', 'credits'];

export async function loadAll() {
  const base = import.meta.env.BASE_URL;
  const entries = await Promise.all(
    FILES.map(async (name) => {
      // 교사가 JSON만 고쳐 올려도 바로 반영되도록 캐시를 쓰지 않는다.
      const res = await fetch(`${base}data/${name}.json`, { cache: 'no-cache' });
      if (!res.ok) throw new Error(`data/${name}.json (${res.status})`);
      return [name, await res.json()];
    })
  );
  const data = Object.fromEntries(entries);
  // 선생님 설정 링크(?s=…)로 들어왔으면 이름·반·옵션을 그 값으로 바꾼다.
  let link;
  try {
    link = await readLinkSettings();
  } catch (err) {
    console.error(err);
    throw new Error(data.dialogue.ui.badSettingsLink);
  }
  if (link) data.config = applySettings(data.config, link, data.dialogue.ui.classNameFormat);
  const names = { ...data.config.names, rani: data.config.characters.rani };
  for (const name of FILES) data[name] = fillDeep(data[name], names);
  return data;
}
