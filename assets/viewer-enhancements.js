const supportedImageTypes = new Set([
  "image/png",
  "image/jpeg",
  "image/webp",
]);

/**
 * Let a keyboard paste replace the currently inspected grayscale death image.
 * The existing hidden input feeds the image into the recovered React state,
 * so it follows the same validation, persistence, and backup path as a swipe.
 */
document.addEventListener("paste", (event) => {
  const grayscaleDeathImage = document.querySelector(
    ".cell-viewer-image.is-defeated",
  );
  if (!grayscaleDeathImage || !event.clipboardData) {
    return;
  }

  const imageItem = Array.from(event.clipboardData.items).find(
    (item) => item.kind === "file" && supportedImageTypes.has(item.type),
  );
  const imageFile = imageItem?.getAsFile();
  const imageInput = document.querySelector(
    '.cell-viewer input[type="file"].visually-hidden-input',
  );

  if (!imageFile || !imageInput) {
    return;
  }

  const transfer = new DataTransfer();
  transfer.items.add(imageFile);
  imageInput.files = transfer.files;
  imageInput.dispatchEvent(new Event("change", { bubbles: true }));
  event.preventDefault();
});
