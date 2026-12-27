// Helpers for issued certificate PDFs (stored on Cloudinary).

// Cloudinary delivery URL → same file served as an attachment (forces a
// download named after the certificate number). Non-Cloudinary URLs are
// returned unchanged.
export const toDownloadUrl = (url, name) => {
  if (!url || !url.includes("/upload/")) return url;
  const flag = name ? `fl_attachment:${String(name).replace(/[^A-Za-z0-9_-]/g, "")}` : "fl_attachment";
  return url.replace("/upload/", `/upload/${flag}/`);
};

let printFrame = null;
let printObjectUrl = null;

// Opens the browser's print dialog for a PDF straight from this page.
// A cross-origin (Cloudinary) PDF can't be printed from an iframe directly,
// so it's fetched (Cloudinary sends CORS *), turned into a same-origin blob
// URL, loaded into a hidden iframe and printed from there. Falls back to
// opening the PDF in a new tab if any step fails.
export const printPdfUrl = async (url) => {
  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const blob = new Blob([await res.arrayBuffer()], { type: "application/pdf" });

    // Clean up the previous print job, if any — kept around until now
    // because removing it while its dialog is open cancels the print.
    if (printFrame) printFrame.remove();
    if (printObjectUrl) URL.revokeObjectURL(printObjectUrl);

    printObjectUrl = URL.createObjectURL(blob);
    printFrame = document.createElement("iframe");
    printFrame.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden";
    printFrame.src = printObjectUrl;

    await new Promise((resolve, reject) => {
      printFrame.onload = () => {
        try {
          printFrame.contentWindow.focus();
          printFrame.contentWindow.print();
          resolve();
        } catch (err) {
          reject(err);
        }
      };
      document.body.appendChild(printFrame);
    });
  } catch (err) {
    console.error("Direct print failed, opening PDF instead:", err);
    window.open(url, "_blank", "noopener");
  }
};
