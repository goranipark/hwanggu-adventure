// public/data 안의 JSON 6개를 불러와 이름 자리 표시를 바꿔 넣는다.
import { fillDeep } from './names.js';

const FILES = ['config', 'scenes', 'puzzles', 'rebuttals', 'dialogue', 'credits'];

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
  const names = data.config.names;
  for (const name of FILES) data[name] = fillDeep(data[name], names);
  return data;
}
