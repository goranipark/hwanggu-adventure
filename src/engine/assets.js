// 그림 불러오기: 파일이 있으면 그림을, 없으면 null을 돌려준다.
// 처음 부를 때 불러오기를 시작하고, 다 불러오기 전까지는 null(색 상자로 대신 그림)이다.
// 시작할 때 preloadImages로 미리 불러 두면 장면에 들어갈 때 색 상자가 잠깐 보이지 않는다.

const cache = new Map();

function entryOf(path) {
  let entry = cache.get(path);
  if (!entry) {
    entry = { img: null, ok: null };
    cache.set(path, entry);
    const img = new Image();
    entry.done = new Promise((resolve) => {
      img.onload = () => {
        entry.img = img;
        entry.ok = true;
        resolve();
      };
      // 파일이 없어도 끝난 것으로 친다(색 상자로 그린다).
      img.onerror = () => {
        entry.ok = false;
        resolve();
      };
    });
    img.src = import.meta.env.BASE_URL + path;
  }
  return entry;
}

export function getImage(path) {
  const entry = entryOf(path);
  return entry.ok ? entry.img : null;
}

// 여러 그림을 한꺼번에 불러온다. onProgress(끝난 수, 전체 수)
export function preloadImages(paths, onProgress) {
  const list = [...new Set(paths)];
  let done = 0;
  onProgress?.(0, list.length);
  return Promise.all(
    list.map((p) =>
      entryOf(p).done.then(() => {
        done += 1;
        onProgress?.(done, list.length);
      })
    )
  );
}
