// Tira uma fotografia ao que está partilhado — é o único acesso que o browser dá
// ao conteúdo do Nexus e da Talkdesk. Usado pela identificação e pelos dados do cliente.
export async function fotograma(capture) {
  const video = document.createElement("video");
  video.muted = true;
  video.srcObject = new MediaStream(capture.getVideoTracks());
  // Se o navegador não der o primeiro fotograma, a leitura seguinte tenta outra vez.
  await Promise.race([
    video.play().catch(() => {}),
    new Promise((resolve) => setTimeout(resolve, 1500)),
  ]);
  // Um separador acabado de partilhar demora a dar o primeiro fotograma.
  for (let i = 0; i < 20 && !video.videoWidth; i += 1) {
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  if (!video.videoWidth) {
    video.pause();
    video.srcObject = null;
    return null;
  }
  const canvas = document.createElement("canvas");
  canvas.width = video.videoWidth;
  canvas.height = video.videoHeight;
  canvas.getContext("2d").drawImage(video, 0, 0);
  video.pause();
  video.srcObject = null;
  return new Promise((resolve) => {
    let feito = false;
    const fim = (blob) => {
      if (feito) return;
      feito = true;
      resolve(blob);
    };
    setTimeout(() => fim(null), 3000);
    canvas.toBlob(fim, "image/jpeg", 0.9);
  });
}
