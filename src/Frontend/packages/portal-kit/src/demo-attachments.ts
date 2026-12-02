// Only existing fictional demo records receive sample attachments. User uploads win.
export const demoDealerNames: Record<string, string> = {
  "DLR-001": "Sample Dealer",
  "DLR-081": "Mitra Decor",
  "DLR-067": "Studio Grain",
  "DLR-204": "Mahesh Décor Hub",
  "DLR-188": "Greenline Surfaces",
  "DLR-176": "Woodstory Chennai",
  "DLR-018": "Mahesh Dealers",
};
export function demoProofPath(id: string) {
  return demoDealerNames[id]
    ? `assets/demo/dealer-proofs/${id}.png`
    : "assets/demo/dealer-proofs/generic.png";
}
export function isDemoProof(path = "") {
  return path.startsWith("assets/demo/dealer-proofs/");
}
