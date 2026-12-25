// Beytepe Metro durağı sabit konum pini için saf HTML DOM elementi fabrikası.
// Nokta tam (0, 0) koordinat merkezindedir; etiket sağ yanında durur.

/** HTML içine güvenli metin yerleştirmek için özel karakterleri kaçırır. */
function escapeHtml(text: string): string {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

export function createStopMarkerElement(
  stopName: string,
  stopId: string,
): HTMLDivElement {
  const el = document.createElement("div");
  el.style.width = "0";
  el.style.height = "0";
  el.style.zIndex = "25";
  el.title = `${stopName} (#${stopId})`;

  const safeLabel = escapeHtml(stopName);
  el.innerHTML = `
    <div style="position:relative;width:0;height:0;pointer-events:auto;">
      <div style="
        position:absolute;
        left:-10px;
        top:-10px;
        width:20px;
        height:20px;
        display:flex;
        align-items:center;
        justify-content:center;
      ">
        <span style="
          position:absolute;
          inset:0;
          border-radius:9999px;
          background:rgba(11,13,18,0.16);
        "></span>
        <span style="
          position:relative;
          width:11px;
          height:11px;
          border-radius:9999px;
          background:#0b0d12;
          border:2.5px solid #ffffff;
          box-shadow:0 2px 6px rgba(11,13,18,0.32);
        "></span>
      </div>
      <div style="
        position:absolute;
        left:12px;
        top:0;
        transform:translateY(-50%);
        padding:2px 7px;
        border-radius:9999px;
        background:#0b0d12;
        color:#ffffff;
        font-size:10px;
        font-weight:700;
        line-height:1.3;
        white-space:nowrap;
        box-shadow:0 2px 8px rgba(11,13,18,0.22);
      ">${safeLabel}</div>
    </div>
  `;

  return el;
}
