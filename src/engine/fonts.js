// 갈무리 글꼴을 불러온다. 실패해도 게임은 기본 글꼴로 계속 돈다.

const FONTS = [
  ['Galmuri11', 'Galmuri11.woff2'],
  ['Galmuri14', 'Galmuri14.woff2']
];

export async function loadFonts() {
  const base = import.meta.env.BASE_URL;
  await Promise.all(
    FONTS.map(async ([family, file]) => {
      try {
        const face = new FontFace(family, `url(${base}assets/fonts/${file})`);
        await face.load();
        document.fonts.add(face);
      } catch (err) {
        console.warn('글꼴을 불러오지 못했어요:', file, err);
      }
    })
  );
}
