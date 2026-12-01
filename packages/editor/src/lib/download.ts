// Biedt een bestand aan als download. De object-URL wordt pas na de klik
// vrijgegeven: meteen erna intrekken breekt in sommige browsers de download
// af voordat hij begonnen is.
//
// Een Uint8Array staat apart in het type: sinds TypeScript 5.7 kan die ook op
// gedeeld geheugen staan (SharedArrayBuffer), en dan is hij geen BlobPart.
// Wat hier binnenkomt (een zip van het project) staat op gewoon geheugen.
export function downloadBestand(
  inhoud: BlobPart | Uint8Array,
  bestandsnaam: string,
  type: string,
): void {
  const url = URL.createObjectURL(new Blob([inhoud as BlobPart], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = bestandsnaam;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}
