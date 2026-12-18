// 읽어주기: 브라우저 내장 한국어 음성(Web Speech API)으로 대사를 읽는다. 기본은 꺼짐.

export const speech = {
  enabled: false,

  speak(text) {
    if (!this.enabled || !('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = 'ko-KR';
    const voice = window.speechSynthesis.getVoices().find((v) => v.lang && v.lang.startsWith('ko'));
    if (voice) utter.voice = voice;
    window.speechSynthesis.speak(utter);
  },

  stop() {
    if ('speechSynthesis' in window) window.speechSynthesis.cancel();
  }
};
